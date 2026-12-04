import express, { type NextFunction, type Request, type Response, Router } from 'express';
import {
  buildRedirectUrl,
  evaluateRedirect,
  formatQrManifestCsv,
  isValidCode,
  NO_STORE_HEADERS,
  normalizeCode,
  validateProfileInput,
  type QrLink,
  type QrStatus,
} from '@tapify/core';
import {
  buildBulkQrZipBuffer,
  generateQrPngBuffer,
  generateQrSvg,
  type QrErrorCorrection,
} from '@tapify/qr';
import type { QrRepository } from './repository';
import type { AdminAuthManager, SessionPayload } from './auth';
import { executeBatchQrAction } from './batch';
import {
  assignClientQrsAction,
  authenticateUnifiedLogin,
  createClientAccountWithOptionalBatch,
  reviewQrRequestAction,
  updateClientAccount,
} from './client-ops';
import { renderProfilePage } from './profile-page';
import { APP_CSP, BASE_SECURITY_HEADERS, PROFILE_CSP } from './security';

interface AuthenticatedRequest extends Request {
  adminSession?: SessionPayload;
  clientSession?: SessionPayload & { clientId: number };
  rawToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function resolvePublicBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.protocol || 'http';
  return `${proto}://${req.get('host') || 'localhost:3000'}`;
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

export function createTapifyRouter(store: QrRepository, auth: AdminAuthManager): Router {
  const router = Router();

  const requireAdmin = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = extractBearerToken(req);
    const session = await auth.verifyToken(token);
    if (!session) {
      res.status(401).json({ error: 'Admin sign-in required.' });
      return;
    }
    if (session.role !== 'admin') {
      res.status(403).json({ error: 'Main administrator access required.' });
      return;
    }
    if (!auth.isCurrentAdminSession(session)) {
      res.status(401).json({ error: 'Admin session expired. Sign in again.' });
      return;
    }
    req.adminSession = session;
    req.rawToken = token ?? undefined;
    next();
  };

  const requireClient = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = extractBearerToken(req);
    const session = await auth.verifyToken(token);
    if (!session) {
      res.status(401).json({ error: 'Sign-in required.' });
      return;
    }
    if (session.role !== 'client' || typeof session.clientId !== 'number') {
      res.status(403).json({ error: 'Client portal account required.' });
      return;
    }
    const [client, clientSessionVersion] = await Promise.all([
      store.getClientById(session.clientId),
      store.getClientSessionVersion(session.clientId),
    ]);
    if (!client || client.status !== 'active') {
      res.status(403).json({ error: 'This client account is currently suspended.' });
      return;
    }
    if (clientSessionVersion === null || session.sv !== clientSessionVersion) {
      res.status(401).json({ error: 'Client session expired. Sign in again.' });
      return;
    }
    req.clientSession = { ...session, clientId: session.clientId };
    req.rawToken = token ?? undefined;
    next();
  };

  // =========================================================================
  // 0. HEALTH CHECK — GET /health (for uptime monitors)
  // =========================================================================
  router.get('/health', async (_req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const ok = await store.ping();
      res.status(ok ? 200 : 503).json({
        ok,
        storage: store.storageEngine,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({ ok: false, storage: store.storageEngine });
    }
  });

  // =========================================================================
  // 1. PUBLIC REDIRECT ROUTE — GET /q/:code
  //    Rule: Always 302 Found + Cache-Control: no-store, NEVER 301.
  // =========================================================================
  router.get('/q/:code', async (req: Request, res: Response, next: NextFunction) => {
    const rawCode = String(req.params.code ?? '');
    const record = isValidCode(rawCode) ? await store.getByCode(rawCode) : null;
    const decision = evaluateRedirect(record, rawCode);

    for (const [k, v] of Object.entries(decision.headers)) {
      res.setHeader(k, v);
    }

    if (decision.kind === 'redirect') {
      if (record && req.method !== 'HEAD') {
        await store.recordScan(record.id);
      }
      res.redirect(302, decision.location);
      return;
    }

    if (decision.kind === 'profile') {
      if (record && req.method !== 'HEAD') {
        await store.recordScan(record.id);
      }
      res.redirect(302, decision.location);
      return;
    }

    if (decision.kind === 'activate') {
      res.redirect(302, decision.location);
      return;
    }

    res.locals.spaStatusCode = decision.status;
    next();
  });

  // =========================================================================
  // 2. AUTH ROUTES
  // =========================================================================
  router.get('/api/auth/status', async (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const token = extractBearerToken(req);
    const session = await auth.verifyToken(token);
    let activeSession = session;
    if (activeSession?.role === 'admin' && !auth.isCurrentAdminSession(activeSession)) {
      activeSession = null;
    }
    if (activeSession?.role === 'client' && typeof activeSession.clientId === 'number') {
      const [client, clientSessionVersion] = await Promise.all([
        store.getClientById(activeSession.clientId),
        store.getClientSessionVersion(activeSession.clientId),
      ]);
      if (
        !client ||
        client.status !== 'active' ||
        clientSessionVersion === null ||
        activeSession.sv !== clientSessionVersion
      ) {
        activeSession = null;
      }
    }
    res.json({
      configured: auth.isConfigured(),
      authenticated: Boolean(activeSession),
      role: activeSession?.role ?? null,
      adminEmail: activeSession?.sub ?? null,
      clientId: activeSession?.role === 'client' ? (activeSession.clientId ?? null) : null,
      clientName: activeSession?.role === 'client' ? (activeSession.clientName ?? null) : null,
    });
  });

  router.post('/api/auth/setup', async (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_ADMIN_SETUP !== 'true'
    ) {
      res.status(403).json({ error: 'Admin setup is disabled.' });
      return;
    }
    if (auth.isConfigured()) {
      res.status(409).json({ error: 'Admin account is already set up. Sign in instead.' });
      return;
    }
    const clientIp = getClientIp(req);
    const limit = auth.checkRateLimit(clientIp);
    if (!limit.allowed) {
      res
        .status(429)
        .setHeader('Retry-After', String(limit.retryAfterSec ?? 60))
        .json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    try {
      const result = await auth.claimAdmin(email, password);
      res.status(201).json({
        authenticated: true,
        role: 'admin',
        adminEmail: result.email,
        clientId: null,
        clientName: null,
        token: result.token,
      });
    } catch (err) {
      auth.recordFailedAttempt(clientIp);
      res.status(400).json({ error: err instanceof Error ? err.message : 'Setup failed.' });
    }
  });

  router.post('/api/auth/login', async (req: Request, res: Response) => {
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
    const expectedRole =
      req.body?.expectedRole === 'admin' || req.body?.expectedRole === 'client'
        ? req.body.expectedRole
        : null;
    const result = await authenticateUnifiedLogin(store, auth, email, password);

    if (!result.ok) {
      auth.recordFailedAttempt(clientIp);
      if (result.suspended) {
        res.status(403).json({
          error: 'This client account has been suspended. Contact your administrator.',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (expectedRole && result.role !== expectedRole) {
      auth.revokeToken(result.token);
      res.status(403).json({
        error:
          expectedRole === 'admin'
            ? 'This is a client portal account. Use the client portal sign-in.'
            : 'This is the workspace admin account. Use the admin sign-in.',
      });
      return;
    }

    if (result.role === 'client') {
      res.json({
        authenticated: true,
        role: 'client',
        adminEmail: result.email,
        clientId: result.clientId,
        clientName: result.clientName,
        token: result.token,
      });
      return;
    }

    res.json({
      authenticated: true,
      role: 'admin',
      adminEmail: result.email,
      clientId: null,
      clientName: null,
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
  router.get('/api/public/qr/:code', async (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawCode = String(req.params.code ?? '');
    const normalized = normalizeCode(rawCode);
    if (!isValidCode(normalized)) {
      res.status(404).json({ status: 'not_found', code: normalized });
      return;
    }

    const record = await store.getByCode(normalized);
    if (!record) {
      res.status(404).json({ status: 'not_found', code: normalized });
      return;
    }

    res.json({
      code: record.code,
      serial: record.serial,
      status: record.status,
      destinationType: record.destination_type,
      profileUrl: `${resolvePublicBaseUrl(req)}/p/${encodeURIComponent(record.code)}`,
      redirectUrl: buildRedirectUrl(resolvePublicBaseUrl(req), record.code),
    });
  });

  // =========================================================================
  // 3b. HOSTED PROFILE PAGE (public, server-rendered for link previews)
  // =========================================================================
  router.get('/p/:code/avatar', async (req: Request, res: Response) => {
    const rawCode = String(req.params.code ?? '');
    const avatar = await store.getProfileAvatarByCode(rawCode);
    if (!avatar) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', avatar.mime);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(avatar.data, 'base64'));
  });

  router.get('/p/:code', async (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawCode = String(req.params.code ?? '');
    const record = await store.getByCode(rawCode);
    if (!record || record.status === 'unassigned') {
      res.status(404).type('html').send('<!doctype html><title>Profile not found</title><p>This profile page is not available.</p>');
      return;
    }
    if (record.status === 'disabled') {
      res.status(410).type('html').send('<!doctype html><title>Profile disabled</title><p>This profile page is disabled.</p>');
      return;
    }
    if (record.destination_type !== 'profile') {
      res.status(404).type('html').send('<!doctype html><title>Profile not found</title><p>This card does not have a profile page.</p>');
      return;
    }
    const profile = await store.getProfileByQrId(record.id);
    if (!profile) {
      res.status(404).type('html').send('<!doctype html><title>Profile not found</title><p>This profile page has not been set up.</p>');
      return;
    }
    res
      .status(200)
      .set('X-Content-Type-Options', 'nosniff')
      .type('html')
      .send(
        renderProfilePage(profile, {
          code: record.code,
          baseUrl: resolvePublicBaseUrl(req),
          hasAvatar: profile.has_avatar,
        })
      );
  });

  router.post('/api/activate/:code', async (req: Request, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rateKey = `activate:${getClientIp(req)}`;
    const limit = auth.checkRateLimit(rateKey);
    if (!limit.allowed) {
      res.set('Retry-After', String(limit.retryAfterSec ?? 60));
      res.status(429).json({
        error: 'Too many activation attempts. Please wait before trying again.',
      });
      return;
    }

    const rawCode = String(req.params.code ?? '');
    const mode = req.body?.mode === 'profile' ? 'profile' : 'redirect';
    const destinationUrl =
      typeof req.body?.destinationUrl === 'string' ? req.body.destinationUrl : '';
    const trimmedLabel = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const label = trimmedLabel ? trimmedLabel : undefined;

    const session = await auth.verifyToken(extractBearerToken(req));
    const changedBy = session?.sub ?? 'first-scan';

    try {
      if (mode === 'profile') {
        const validation = validateProfileInput(
          (req.body?.profile ?? {}) as Parameters<typeof validateProfileInput>[0]
        );
        if (!validation.valid) {
          auth.recordFailedAttempt(rateKey);
          res.status(400).json({ error: validation.errors[0] ?? 'Invalid profile.', errors: validation.errors });
          return;
        }
        const activated = await store.activateProfileByCode(
          rawCode,
          validation.value,
          label,
          changedBy
        );
        auth.clearRateLimit(rateKey);
        res.json({
          qr: session
            ? activated
            : {
                id: activated.id,
                code: activated.code,
                serial: activated.serial,
                label: activated.label,
                destination_url: activated.destination_url,
                destination_type: activated.destination_type,
                status: activated.status,
              },
          destinationType: 'profile',
          profileUrl: `${resolvePublicBaseUrl(req)}/p/${encodeURIComponent(activated.code)}`,
          redirectUrl: buildRedirectUrl(resolvePublicBaseUrl(req), activated.code),
        });
        return;
      }

      const activated = await store.activateByCode(
        rawCode,
        destinationUrl,
        label,
        changedBy
      );
      auth.clearRateLimit(rateKey);
      res.json({
        qr: session
          ? activated
          : {
              id: activated.id,
              code: activated.code,
              serial: activated.serial,
              label: activated.label,
              destination_url: activated.destination_url,
              destination_type: activated.destination_type,
              status: activated.status,
            },
        destinationType: 'redirect',
        redirectUrl: buildRedirectUrl(resolvePublicBaseUrl(req), activated.code),
      });
    } catch (err) {
      auth.recordFailedAttempt(rateKey);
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
  router.get('/api/admin/overview', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    res.json({
      ...(await store.getOverview(14)),
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.get('/api/admin/qr', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status = rawStatus === 'all' ? 'all' : (parseStatusParam(rawStatus) ?? 'all');
    const items = await store.listLinks({ q, status });
    res.json({
      items,
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.post('/api/admin/qr', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const created = await store.createQr(
        {
          label: typeof req.body?.label === 'string' ? req.body.label : null,
          serial: typeof req.body?.serial === 'string' ? req.body.serial : null,
          destinationUrl:
            typeof req.body?.destinationUrl === 'string' ? req.body.destinationUrl : null,
          code: typeof req.body?.code === 'string' ? req.body.code : null,
        },
        req.adminSession?.sub ?? 'admin'
      );
      res.status(201).json({
        qr: created,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Could not create QR code.' });
    }
  });

  router.post('/api/admin/qr/bulk', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const count = Number(req.body?.count);
      const startSequence =
        req.body?.startSequence !== undefined && req.body?.startSequence !== ''
          ? Number(req.body.startSequence)
          : 1;
      const rawOwner = req.body?.ownerClientId;
      const ownerClientId =
        typeof rawOwner === 'number' && Number.isInteger(rawOwner) && rawOwner > 0
          ? rawOwner
          : null;
      const items = await store.createBulk({
        count,
        serialPrefix: typeof req.body?.serialPrefix === 'string' ? req.body.serialPrefix : '',
        startSequence,
        labelPrefix: typeof req.body?.labelPrefix === 'string' ? req.body.labelPrefix : '',
        batchName: typeof req.body?.batchName === 'string' ? req.body.batchName : undefined,
        ownerClientId,
      });
      res.status(201).json({
        items,
        batch: {
          id: items[0]?.batch_id ?? null,
          name: items[0]?.batch_name ?? null,
        },
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk creation failed.' });
    }
  });

  router.post(
    '/api/admin/qr/batch',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      try {
        const body =
          typeof req.body === 'object' && req.body !== null
            ? (req.body as Record<string, unknown>)
            : {};
        const result = await executeBatchQrAction(
          store,
          body,
          req.adminSession?.sub ?? 'admin'
        );
        res.json({
          ...result,
          publicBaseUrl: resolvePublicBaseUrl(req),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Batch update failed.' });
      }
    }
  );

  router.post(
    '/api/admin/qr/bulk-zip',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      try {
        const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
        const ids = rawIds
          .map((v: unknown) => Number(v))
          .filter((n: number) => Number.isInteger(n) && n > 0);

        const links: QrLink[] =
          ids.length > 0
            ? (await Promise.all(ids.map((id: number) => store.getById(id)))).filter(
                (item: QrLink | null): item is QrLink => item !== null
              )
            : await store.listLinks();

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
    }
  );

  router.get(
    '/api/admin/export.csv',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
      const parsedIds = rawIds
        ? rawIds
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
        : [];

      const links: QrLink[] =
        parsedIds.length > 0
          ? (await Promise.all(parsedIds.map((id) => store.getById(id)))).filter(
              (item: QrLink | null): item is QrLink => item !== null
            )
          : await store.listLinks();

      const csv = formatQrManifestCsv(links, resolvePublicBaseUrl(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="tapify-manifest.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/api/admin/backup.json',
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const backup = await store.exportBackup();
      const dateTag = backup.exportedAt.slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="tapify-backup-${dateTag}.json"`
      );
      res.send(JSON.stringify(backup, null, 2));
    }
  );

  router.get('/api/admin/qr/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const detail = await store.getDetail(id, 14);
    if (!detail) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    res.json({
      ...detail,
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.patch(
    '/api/admin/qr/:id',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR ID.' });
        return;
      }

      try {
        const requestedType = req.body?.mode ?? req.body?.destinationType;
        const mode =
          requestedType === 'profile'
            ? 'profile'
            : requestedType === 'redirect'
              ? 'redirect'
              : null;
        if (mode === 'profile') {
          const validation = validateProfileInput(
            (req.body?.profile ?? {}) as Parameters<typeof validateProfileInput>[0]
          );
          if (!validation.valid) {
            res.status(400).json({ error: validation.errors[0] ?? 'Invalid profile.', errors: validation.errors });
            return;
          }
          await store.saveProfile(id, validation.value, req.adminSession?.sub ?? 'admin');
          if (req.body?.label !== undefined) {
            await store.updateQr(id, { label: String(req.body.label ?? '') }, req.adminSession?.sub ?? 'admin');
          }
        } else {
          await store.updateQr(
            id,
            {
              label: req.body?.label !== undefined ? String(req.body.label ?? '') : undefined,
              serial: req.body?.serial !== undefined ? String(req.body.serial ?? '') : undefined,
              destinationUrl:
                req.body?.destinationUrl !== undefined
                  ? String(req.body.destinationUrl ?? '')
                  : undefined,
              destinationType: mode === 'redirect' ? 'redirect' : undefined,
            },
            req.adminSession?.sub ?? 'admin'
          );
        }
        const detail = await store.getDetail(id, 14);
        res.json({
          ...detail,
          publicBaseUrl: resolvePublicBaseUrl(req),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
      }
    }
  );

  router.delete(
    '/api/admin/qr/:id',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR ID.' });
        return;
      }
      try {
        const existing = await store.getById(id);
        if (!existing) {
          res.status(404).json({ error: 'QR code not found.' });
          return;
        }
        const confirmCode =
          typeof req.body?.confirmCode === 'string'
            ? req.body.confirmCode.trim().toUpperCase()
            : '';
        if (!confirmCode || confirmCode !== existing.code.toUpperCase()) {
          res.status(400).json({ error: 'Type the card code to confirm deletion.' });
          return;
        }
        const deleted = await store.deleteQr(id, req.adminSession?.sub ?? 'admin');
        res.json({ deleted: true, id: deleted.id, code: deleted.code });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Delete failed.';
        res.status(message.includes('not found') ? 404 : 400).json({ error: message });
      }
    }
  );

  router.post(
    '/api/admin/qr/:id/status',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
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
        await store.updateStatus(id, status, req.adminSession?.sub ?? 'admin');
        const detail = await store.getDetail(id, 14);
        res.json({
          ...detail,
          publicBaseUrl: resolvePublicBaseUrl(req),
        });
      } catch (err) {
        res
          .status(400)
          .json({ error: err instanceof Error ? err.message : 'Status update failed.' });
      }
    }
  );

  router.get(
    '/api/admin/qr/:id/svg',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR ID.' });
        return;
      }
      const record = await store.getById(id);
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
    }
  );

  router.get(
    '/api/admin/qr/:id/png',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR ID.' });
        return;
      }
      const record = await store.getById(id);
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
    }
  );

  // =========================================================================
  // 5. ADMIN CLIENT MANAGEMENT & QR ALLOCATION REQUESTS
  // =========================================================================
  router.get('/api/admin/clients', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const [clients, pendingRequests] = await Promise.all([
      store.listClients(),
      store.listQrRequests({ status: 'pending' }),
    ]);
    res.json({
      clients,
      pendingRequestCount: pendingRequests.length,
    });
  });

  router.post('/api/admin/clients', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    try {
      const result = await createClientAccountWithOptionalBatch(
        store,
        (req.body ?? {}) as Record<string, unknown>
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create client.' });
    }
  });

  router.patch('/api/admin/clients/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    try {
      const client = await updateClientAccount(
        store,
        id,
        (req.body ?? {}) as Record<string, unknown>
      );
      res.json({ client });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update client.';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post(
    '/api/admin/clients/:id/assign-qrs',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid client ID.' });
        return;
      }
      try {
        const result = await assignClientQrsAction(
          store,
          id,
          (req.body ?? {}) as Record<string, unknown>
        );
        res.json({ ...result, publicBaseUrl: resolvePublicBaseUrl(req) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not assign QR codes.';
        res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
      }
    }
  );

  router.post(
    '/api/admin/clients/:id/unassign-qrs',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid client ID.' });
        return;
      }
      const rawIds = Array.isArray(req.body?.qrIds) ? req.body.qrIds : [];
      const qrIds = rawIds.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n) && n > 0);
      if (qrIds.length === 0) {
        res.status(400).json({ error: 'Select at least one QR code to unassign.' });
        return;
      }
      const owned = await store.listLinks({ ownerClientId: id });
      const ownedSet = new Set(owned.map((q) => q.id));
      const allowedIds = qrIds.filter((qId: number) => ownedSet.has(qId));
      const updated = await store.assignQrsToClient(null, allowedIds);
      const client = await store.getClientById(id);
      res.json({ client, unassignedQrs: updated });
    }
  );

  router.get('/api/admin/requests', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status =
      rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected'
        ? rawStatus
        : 'all';
    const requests = await store.listQrRequests({ status });
    res.json({ requests });
  });

  router.post(
    '/api/admin/requests/:id/review',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid request ID.' });
        return;
      }
      try {
        const result = await reviewQrRequestAction(
          store,
          id,
          (req.body ?? {}) as Record<string, unknown>,
          req.adminSession?.sub ?? 'admin'
        );
        res.json({ ...result, publicBaseUrl: resolvePublicBaseUrl(req) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not review request.';
        const status = msg.includes('not found') ? 404 : msg.includes('already been reviewed') ? 409 : 400;
        res.status(status).json({ error: msg });
      }
    }
  );

  // =========================================================================
  // 6. CLIENT PORTAL API ROUTES (STRICTLY TENANT-ISOLATED TO session.clientId)
  // =========================================================================
  router.get('/api/client/overview', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const clientId = req.clientSession!.clientId;
    const [overview, client, requests] = await Promise.all([
      store.getOverview(14, clientId),
      store.getClientById(clientId),
      store.listQrRequests({ clientId }),
    ]);
    res.json({
      ...overview,
      client,
      pendingRequests: requests.filter((r) => r.status === 'pending').length,
      publicBaseUrl: resolvePublicBaseUrl(req),
    });
  });

  router.get('/api/client/qr', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const clientId = req.clientSession!.clientId;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status = rawStatus === 'all' ? 'all' : (parseStatusParam(rawStatus) ?? 'all');
    const items = await store.listLinks({ q, status, ownerClientId: clientId });
    res.json({ items, publicBaseUrl: resolvePublicBaseUrl(req) });
  });

  router.get('/api/client/qr/:id', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const detail = await store.getDetail(id, 14);
    if (!detail || detail.qr.owner_client_id !== req.clientSession!.clientId) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    res.json({ ...detail, publicBaseUrl: resolvePublicBaseUrl(req) });
  });

  router.patch('/api/client/qr/:id', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const existing = await store.getById(id);
    if (!existing || existing.owner_client_id !== req.clientSession!.clientId) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    res.status(403).json({ error: 'Only an administrator can edit a card after activation.' });
  });

  router.post(
    '/api/client/qr/:id/status',
    requireClient,
    async (req: AuthenticatedRequest, res: Response) => {
      res.set(NO_STORE_HEADERS);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR ID.' });
        return;
      }
      const existing = await store.getById(id);
      if (!existing || existing.owner_client_id !== req.clientSession!.clientId) {
        res.status(404).json({ error: 'QR code not found.' });
        return;
      }
      res.status(403).json({ error: 'Only an administrator can change a card status.' });
    }
  );

  router.get('/api/client/qr/:id/svg', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid QR ID.' });
      return;
    }
    const record = await store.getById(id);
    if (!record || record.owner_client_id !== req.clientSession!.clientId) {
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

  router.get('/api/client/requests', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const requests = await store.listQrRequests({ clientId: req.clientSession!.clientId });
    res.json({ requests });
  });

  router.post('/api/client/requests', requireClient, async (req: AuthenticatedRequest, res: Response) => {
    res.set(NO_STORE_HEADERS);
    const requestedCount = Math.floor(Number(req.body?.requestedCount));
    const clientNote = typeof req.body?.note === 'string' ? req.body.note : null;
    try {
      const request = await store.createQrRequest(
        req.clientSession!.clientId,
        requestedCount,
        clientNote
      );
      res.status(201).json({ request });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not submit request.' });
    }
  });

  router.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return router;
}

export function createTapifyApp(store: QrRepository, auth: AdminAuthManager): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(express.json({ limit: '512kb' }));
  app.use((req: Request, res: Response, next) => {
    res.set(BASE_SECURITY_HEADERS);
    res.set('Content-Security-Policy', req.path.startsWith('/p/') ? PROFILE_CSP : APP_CSP);
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });
  app.use(createTapifyRouter(store, auth));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const status =
      typeof err === 'object' &&
      err !== null &&
      ((err as { type?: string }).type === 'entity.too.large' ||
        (err as { status?: number }).status === 413)
        ? 413
        : 400;
    res
      .status(status)
      .set(NO_STORE_HEADERS)
      .json({ error: status === 413 ? 'Request body too large.' : 'Invalid request.' });
  });
  return app;
}
