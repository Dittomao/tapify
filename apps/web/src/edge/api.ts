import express, { type NextFunction, type Request, type Response, Router } from 'express';
import {
  buildRedirectUrl,
  evaluateRedirect,
  formatQrManifestCsv,
  isValidCode,
  NO_STORE_HEADERS,
  normalizeCode,
  type QrLink,
  type QrStatus,
} from '@tapify/core';
import {
  buildBulkQrZipBuffer,
  generateQrPngBuffer,
  generateQrSvg,
  type QrErrorCorrection,
} from '@tapify/qr';
import type { TapifyStore } from './store';
import type { AdminAuthManager, SessionPayload } from './auth';

interface AuthenticatedRequest extends Request {
  adminSession?: SessionPayload;
  rawToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

function getClientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function resolvePublicBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.header('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = req.header('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function parseStatusParam(raw: unknown): QrStatus | null {
  if (raw === 'unassigned' || raw === 'active' || raw === 'disabled') {
    return raw;
  }
  return null;
}

export function createTapifyRouter(store: TapifyStore, auth: AdminAuthManager): Router {
  const router = Router();

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req);
    const session = auth.verifyToken(token);
    if (!session) {
      res.status(401).json({ error: 'Admin sign-in required.' });
      return;
    }
    req.adminSession = session;
    req.rawToken = token ?? undefined;
    next();
  };

  // =========================================================================
  // 1. PUBLIC REDIRECT ROUTE — GET /q/:code
  //    Rule: Always 302 Found + Cache-Control: no-store, NEVER 301.
  // =========================================================================
  router.get('/q/:code', (req: Request, res: Response, next: NextFunction) => {
    const rawCode = String(req.params.code ?? '');
    const record = isValidCode(rawCode) ? store.getByCode(rawCode) : null;
    const decision = evaluateRedirect(record, rawCode);

    for (const [k, v] of Object.entries(decision.headers)) {
      res.setHeader(k, v);
    }

    if (decision.kind === 'redirect') {
      if (record) {
        store.recordScan(record.id);
      }
      res.redirect(302, decision.location);
      return;
    }

    if (decision.kind === 'activate') {
      res.redirect(302, decision.location);
      return;
    }

    // For disabled (410) or not_found (404), let the SPA render a clean neutral status page
    // while preserving the semantic HTTP status code.
    res.locals.spaStatusCode = decision.status;
    next();
  });

  // =========================================================================
  // 2. AUTH ROUTES
  // =========================================================================
  router.get('/api/auth/status', (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const token = extractBearerToken(req);
    const session = auth.verifyToken(token);
    res.json({
      configured: auth.isConfigured(),
      authenticated: Boolean(session),
      adminEmail: session?.sub ?? null,
    });
  });

  router.post('/api/auth/setup', (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const clientIp = getClientIp(req);
    const limit = auth.checkRateLimit(clientIp);
    if (!limit.allowed) {
      res
        .status(429)
        .setHeader('Retry-After', String(limit.retryAfterSec ?? 60))
        .json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }

    if (auth.isConfigured()) {
      res.status(409).json({ error: 'Admin account is already set up. Sign in instead.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    try {
      const result = auth.claimAdmin(email, password);
      auth.clearRateLimit(clientIp);
      res.status(201).json({
        authenticated: true,
        adminEmail: result.email,
        token: result.token,
      });
    } catch (err) {
      auth.recordFailedAttempt(clientIp);
      res.status(400).json({ error: err instanceof Error ? err.message : 'Setup failed.' });
    }
  });

  router.post('/api/auth/login', (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const clientIp = getClientIp(req);
    const limit = auth.checkRateLimit(clientIp);
    if (!limit.allowed) {
      res
        .status(429)
        .setHeader('Retry-After', String(limit.retryAfterSec ?? 60))
        .json({ error: 'Too many sign-in attempts. Please wait before trying again.' });
      return;
    }

    if (!auth.isConfigured()) {
      res.status(409).json({ error: 'Admin account has not been set up yet.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = auth.verifyLogin(email, password);

    if (!result.ok || !result.token || !result.email) {
      auth.recordFailedAttempt(clientIp);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    auth.clearRateLimit(clientIp);
    res.json({
      authenticated: true,
      adminEmail: result.email,
      token: result.token,
    });
  });

  router.post('/api/auth/logout', (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const token = extractBearerToken(req);
    auth.revokeToken(token);
    res.json({ ok: true });
  });

  // =========================================================================
  // 3. PUBLIC STATUS & FIRST-SCAN ACTIVATION ROUTES (Decision 0005)
  // =========================================================================
  router.get('/api/public/qr/:code', (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawCode = String(req.params.code ?? '');
    const normalized = normalizeCode(rawCode);
    if (!isValidCode(normalized)) {
      res.status(404).json({ status: 'not_found', code: normalized });
      return;
    }

    const record = store.getByCode(normalized);
    if (!record) {
      res.status(404).json({ status: 'not_found', code: normalized });
      return;
    }

    // Never expose destination_url or private admin metadata publicly
    res.json({
      code: record.code,
      serial: record.serial,
      status: record.status,
      redirectUrl: buildRedirectUrl(resolvePublicBaseUrl(req), record.code),
    });
  });

  router.post('/api/activate/:code', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawCode = String(req.params.code ?? '');
    const destinationUrl = typeof req.body?.destinationUrl === 'string' ? req.body.destinationUrl : '';
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;

    try {
      const activated = store.activateByCode(
        rawCode,
        destinationUrl,
        label,
        req.adminSession?.sub ?? 'admin'
      );
      res.json({
        qr: activated,
        redirectUrl: buildRedirectUrl(resolvePublicBaseUrl(req), activated.code),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Activation failed.';
      const status = message.includes('not found')
        ? 404
        : message.includes('already activated')
          ? 409
          : 400;
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // 4. PROTECTED ADMIN API ROUTES
  // =========================================================================
  router.get('/api/admin/overview', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    res.json({
      ...store.getOverview(14),
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.get('/api/admin/qr', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status = rawStatus === 'all' ? 'all' : (parseStatusParam(rawStatus) ?? 'all');
    const items = store.listLinks({ q, status });
    res.json({
      items,
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.post('/api/admin/qr', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const created = store.createQr(
        {
          label: typeof req.body?.label === 'string' ? req.body.label : null,
          serial: typeof req.body?.serial === 'string' ? req.body.serial : null,
          destinationUrl: typeof req.body?.destinationUrl === 'string' ? req.body.destinationUrl : null,
          code: typeof req.body?.code === 'string' ? req.body.code : null,
        },
        req.adminSession?.sub ?? 'admin'
      );
      res.status(201).json({
        qr: created,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create QR code.' });
    }
  });

  router.post('/api/admin/qr/bulk', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const count = Number(req.body?.count);
      const startSequence =
        req.body?.startSequence !== undefined && req.body?.startSequence !== ''
          ? Number(req.body.startSequence)
          : 1;
      const items = store.createBulk({
        count,
        serialPrefix: typeof req.body?.serialPrefix === 'string' ? req.body.serialPrefix : '',
        startSequence,
        labelPrefix: typeof req.body?.labelPrefix === 'string' ? req.body.labelPrefix : '',
      });
      res.status(201).json({
        items,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk creation failed.' });
    }
  });

  router.post('/api/admin/qr/bulk-zip', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = rawIds
        .map((v: unknown) => Number(v))
        .filter((n: number) => Number.isInteger(n) && n > 0);

      const links: QrLink[] =
        ids.length > 0
          ? ids
              .map((id: number) => store.getById(id))
              .filter((item: QrLink | null): item is QrLink => item !== null)
          : store.listLinks();

      if (links.length === 0) {
        res.status(400).json({ error: 'No QR codes selected for ZIP export.' });
        return;
      }

      const ecLevel: QrErrorCorrection = req.body?.errorCorrectionLevel === 'H' ? 'H' : 'Q';
      const includeCaption = req.body?.includeCaption !== false;
      const includePng = req.body?.includePng !== false;

      const zipBuffer = await buildBulkQrZipBuffer(links, resolvePublicBaseUrl(req), {
        errorCorrectionLevel: ecLevel,
        includeCaption,
        includePng,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="tapify-qr-batch.zip"');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ZIP export failed.' });
    }
  });

  router.get('/api/admin/export.csv', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const parsedIds = rawIds
      ? rawIds
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
      : [];

    const links =
      parsedIds.length > 0
        ? parsedIds
            .map((id) => store.getById(id))
            .filter((item): item is NonNullable<typeof item> => item !== null)
        : store.listLinks();

    const csv = formatQrManifestCsv(links, resolvePublicBaseUrl(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tapify-manifest.csv"');
    res.send(csv);
  });

  router.get('/api/admin/qr/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const detail = store.getDetail(id, 14);
    if (!detail) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    res.json({
      ...detail,
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.patch('/api/admin/qr/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }

    try {
      store.updateQr(
        id,
        {
          label: req.body?.label !== undefined ? String(req.body.label ?? '') : undefined,
          serial: req.body?.serial !== undefined ? String(req.body.serial ?? '') : undefined,
          destinationUrl:
            req.body?.destinationUrl !== undefined
              ? String(req.body.destinationUrl ?? '')
              : undefined,
        },
        req.adminSession?.sub ?? 'admin'
      );
      const detail = store.getDetail(id, 14);
      res.json({
        ...detail,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
    }
  });

  router.post('/api/admin/qr/:id/status', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }

    const status = parseStatusParam(req.body?.status);
    if (!status) {
      res.status(400).json({ error: 'Status must be unassigned, active, or disabled.' });
      return;
    }

    try {
      store.updateStatus(id, status, req.adminSession?.sub ?? 'admin');
      const detail = store.getDetail(id, 14);
      res.json({
        ...detail,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Status update failed.' });
    }
  });

  router.get('/api/admin/qr/:id/svg', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const record = store.getById(id);
    if (!record) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    const ecLevel: QrErrorCorrection = req.query.ec === 'H' ? 'H' : 'Q';
    const caption = req.query.caption !== '0';
    const redirectUrl = buildRedirectUrl(resolvePublicBaseUrl(req), record.code);
    const svg = await generateQrSvg(redirectUrl, {
      errorCorrectionLevel: ecLevel,
      margin: 4,
      captionCode: caption ? record.code : undefined,
      captionSerial: caption ? record.serial : undefined,
    });
    const filename = `${record.serial ? `${record.serial}_` : ''}${record.code}.svg`.replace(
      /[^A-Za-z0-9._-]/g,
      '-'
    );
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(svg);
  });

  router.get('/api/admin/qr/:id/png', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const record = store.getById(id);
    if (!record) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    const ecLevel: QrErrorCorrection = req.query.ec === 'H' ? 'H' : 'Q';
    const redirectUrl = buildRedirectUrl(resolvePublicBaseUrl(req), record.code);
    const png = await generateQrPngBuffer(redirectUrl, {
      errorCorrectionLevel: ecLevel,
      margin: 4,
      width: 1024,
    });
    const filename = `${record.serial ? `${record.serial}_` : ''}${record.code}.png`.replace(
      /[^A-Za-z0-9._-]/g,
      '-'
    );
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(png);
  });

  // Catch-all for unknown /api/* routes so they return JSON 404 rather than HTML
  router.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return router;
}

export function createTapifyApp(store: TapifyStore, auth: AdminAuthManager): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(createTapifyRouter(store, auth));
  return app;
}
