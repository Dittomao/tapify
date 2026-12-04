import {
  buildRedirectUrl,
  evaluateRedirect,
  formatQrManifestCsv,
  isValidCode,
  NO_STORE_HEADERS,
  normalizeCode,
  validateProfileInput,
  type QrStatus,
} from '@tapify/core';
import { generateQrSvg, type QrErrorCorrection } from '@tapify/qr';
import { AdminAuthManager, type AuthEnv, type SessionPayload } from './auth';
import { executeBatchQrAction } from './batch';
import {
  assignClientQrsAction,
  authenticateUnifiedLogin,
  createClientAccountWithOptionalBatch,
  reviewQrRequestAction,
  updateClientAccount,
} from './client-ops';
import { D1QrRepository, type D1DatabaseLike } from './d1-repository';
import { renderProfilePage } from './profile-page';
import {
  APP_CSP,
  BASE_SECURITY_HEADERS,
  isHtmlResponse,
  PROFILE_CSP,
  withSecurityHeaders,
} from './security';
import type { QrRepository } from './repository';

export interface WorkerAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface RateLimitBinding {
  limit(input: { key: string; delta?: number }): Promise<{ success: boolean }>;
}

export interface WorkerEnv extends AuthEnv {
  DB: D1DatabaseLike;
  PUBLIC_BASE_URL?: string;
  ASSETS?: WorkerAssetsBinding;
  ALLOW_ADMIN_SETUP?: string;
  AUTH_RATE_LIMITER?: RateLimitBinding;
  PUBLIC_RATE_LIMITER?: RateLimitBinding;
  ADMIN_RATE_LIMITER?: RateLimitBinding;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...BASE_SECURITY_HEADERS,
      ...NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

function getClientIp(request: Request): string {
  // Cloudflare overwrites this header at the edge. Do not trust user-supplied
  // X-Forwarded-For here; a forged header must not reset the rate-limit key.
  return request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

function resolveBaseUrl(request: Request, env: WorkerEnv): string {
  const configured = env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (
        parsed.protocol !== 'https:' ||
        parsed.username ||
        parsed.password ||
        parsed.search ||
        parsed.hash ||
        (parsed.pathname !== '/' && parsed.pathname !== '')
      ) {
        throw new Error('invalid public base URL');
      }
      return parsed.origin;
    } catch {
      throw new RequestError(503, 'Server base URL is not configured correctly.');
    }
  }
  return new URL(request.url).origin;
}

function getAdminSessionVersion(env: WorkerEnv): number {
  const parsed = Number(env.ADMIN_SESSION_VERSION ?? '1');
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function isCurrentAdminSession(
  session: SessionPayload | null,
  env: WorkerEnv
): session is SessionPayload & { role: 'admin' } {
  return Boolean(session && session.role === 'admin' && session.sv === getAdminSessionVersion(env));
}

function hasStrongAuthSecret(env: WorkerEnv): boolean {
  if (typeof env.AUTH_SECRET !== 'string') return false;
  const secret = env.AUTH_SECRET.trim();
  return (
    secret.length >= 32 &&
    !/^(replace|change|example|your)[-_ ]/i.test(secret) &&
    !/placeholder|changeme|example/i.test(secret)
  );
}

function parsePositiveId(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parseStatus(raw: unknown): QrStatus | null {
  if (raw === 'unassigned' || raw === 'active' || raw === 'disabled') return raw;
  return null;
}

class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

function decodePathSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

const MAX_JSON_BODY_BYTES = 512 * 1024;

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (contentType && contentType !== 'application/json') {
    throw new RequestError(415, 'Content-Type must be application/json.');
  }
  const declaredLength = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_JSON_BODY_BYTES) {
    throw new RequestError(413, 'Request body too large.');
  }
  if (!request.body) return {};

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        throw new RequestError(413, 'Request body too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new RequestError(400, 'Invalid JSON body.');
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof RequestError) throw err;
    throw new RequestError(400, 'Invalid JSON body.');
  }
}

async function serveSpaFallback(
  request: Request,
  env: WorkerEnv,
  status = 200
): Promise<Response> {
  if (!env.ASSETS) {
    return new Response(status === 410 ? 'QR code inactive' : 'Not found', {
      status,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        ...BASE_SECURITY_HEADERS,
        ...NO_STORE_HEADERS,
      },
    });
  }
  const indexReq = new Request(new URL('/index.html', request.url), { method: 'GET' });
  const assetRes = await env.ASSETS.fetch(indexReq);
  return new Response(assetRes.body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': APP_CSP,
      ...BASE_SECURITY_HEADERS,
      ...NO_STORE_HEADERS,
    },
  });
}

/**
 * Creates a Cloudflare Worker Fetch handler backed by QrRepository (D1 in production)
 * and Web Crypto AdminAuthManager. Uses ctx.waitUntil() so /q/:code 302 redirects
 * return immediately without blocking on scan counter writes.
 */
export function createWorkerHandler(
  createRepo: (env: WorkerEnv) => QrRepository = (env) => new D1QrRepository(env.DB),
  sharedAuth?: AdminAuthManager
) {
  let cachedAuth = sharedAuth;

  return {
    async fetch(
      request: Request,
      env: WorkerEnv,
      ctx: WorkerExecutionContext
    ): Promise<Response> {
      const url = new URL(request.url);
      const { pathname, searchParams } = url;
      try {
      const method = request.method.toUpperCase();
      const isHead = method === 'HEAD';
      const isGetOrHead = method === 'GET' || isHead;
      const repo = createRepo(env);
      const auth = cachedAuth ?? (cachedAuth = new AdminAuthManager(env));
      const baseUrl = resolveBaseUrl(request, env);

      // A production Worker must never mint tokens from an ephemeral/absent
      // signing key. Tests inject sharedAuth and are exempt.
      if (
        !sharedAuth &&
        !hasStrongAuthSecret(env) &&
        (pathname.startsWith('/api/auth/') ||
          pathname.startsWith('/api/admin/') ||
          pathname.startsWith('/api/client/'))
      ) {
        return jsonResponse({ error: 'Server authentication is not configured.' }, 503);
      }

      if (method === 'POST' || method === 'PATCH' || method === 'DELETE' || method === 'PUT') {
        const origin = request.headers.get('origin');
        if (origin && origin !== url.origin && origin !== baseUrl) {
          return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
        }
        if (request.headers.get('sec-fetch-site') === 'cross-site') {
          return jsonResponse({ error: 'Cross-site request rejected.' }, 403);
        }
      }

      const clientIp = getClientIp(request);
      if (
        env.AUTH_RATE_LIMITER &&
        (pathname === '/api/auth/login' || pathname === '/api/auth/setup')
      ) {
        const result = await env.AUTH_RATE_LIMITER.limit({ key: `auth:${clientIp}` });
        if (!result.success) {
          return jsonResponse(
            { error: 'Too many sign-in attempts. Please wait before trying again.' },
            429,
            { 'Retry-After': '60' }
          );
        }
      }
      if (
        env.PUBLIC_RATE_LIMITER &&
        (pathname === '/api/activate' || pathname.startsWith('/api/activate/') ||
          pathname === '/api/public/qr' || pathname.startsWith('/api/public/qr/'))
      ) {
        const result = await env.PUBLIC_RATE_LIMITER.limit({ key: `public:${clientIp}` });
        if (!result.success) {
          return jsonResponse(
            { error: 'Too many requests. Please wait before trying again.' },
            429,
            { 'Retry-After': '60' }
          );
        }
      }
      if (env.ADMIN_RATE_LIMITER && pathname.startsWith('/api/admin/')) {
        const result = await env.ADMIN_RATE_LIMITER.limit({ key: `admin:${clientIp}` });
        if (!result.success) {
          return jsonResponse(
            { error: 'Too many admin requests. Please wait before trying again.' },
            429,
            { 'Retry-After': '60' }
          );
        }
      }

      // 1. Health check (for external uptime monitors)
      if (method === 'GET' && pathname === '/health') {
        try {
          const ok = await repo.ping();
          return jsonResponse({ ok, storage: repo.storageEngine, timestamp: new Date().toISOString() }, ok ? 200 : 503);
        } catch {
          return jsonResponse({ ok: false, storage: repo.storageEngine }, 503);
        }
      }

      // 2. Public QR Redirect Bridge — GET /q/:code (302 Found + Cache-Control: no-store)
      const scanMatch = pathname.match(/^\/q\/([^/]+)\/?$/);
      if (isGetOrHead && scanMatch?.[1]) {
        const rawCode = decodePathSegment(scanMatch[1]);
        if (rawCode === null) return serveSpaFallback(request, env, 404);
        const record = isValidCode(rawCode) ? await repo.getByCode(rawCode) : null;
        const decision = evaluateRedirect(record, rawCode);

        if (decision.kind === 'redirect') {
          if (record && !isHead) {
            ctx.waitUntil(repo.recordScan(record.id));
          }
          return new Response(null, {
            status: 302,
            headers: {
              Location: decision.location,
              ...BASE_SECURITY_HEADERS,
              ...decision.headers,
            },
          });
        }

        if (decision.kind === 'activate') {
          const activateLocation = new URL(decision.location, url.origin).toString();
          return new Response(null, {
            status: 302,
            headers: {
              Location: activateLocation,
              ...BASE_SECURITY_HEADERS,
              ...decision.headers,
            },
          });
        }

        if (decision.kind === 'profile') {
          if (record && !isHead) {
            ctx.waitUntil(repo.recordScan(record.id));
          }
          return new Response(null, {
            status: 302,
            headers: {
              Location: new URL(decision.location, url.origin).toString(),
              ...BASE_SECURITY_HEADERS,
              ...decision.headers,
            },
          });
        }

        return serveSpaFallback(request, env, decision.status);
      }

      // 2b. Hosted profile page and avatar (public, server-rendered for link previews)
      const profileAvatarMatch = pathname.match(/^\/p\/([^/]+)\/avatar\/?$/);
      if (isGetOrHead && profileAvatarMatch?.[1]) {
        const avatarCode = decodePathSegment(profileAvatarMatch[1]);
        if (avatarCode === null) {
          return new Response('Not found', {
            status: 404,
            headers: { ...BASE_SECURITY_HEADERS, ...NO_STORE_HEADERS },
          });
        }
        const avatar = await repo.getProfileAvatarByCode(avatarCode);
        const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
        if (!avatar || !allowedMimes.has(avatar.mime)) {
          return new Response('Not found', { status: 404, headers: BASE_SECURITY_HEADERS });
        }
        let binary: Uint8Array;
        try {
          binary = Uint8Array.from(atob(avatar.data), (char) => char.charCodeAt(0));
        } catch {
          return new Response('Not found', { status: 404, headers: BASE_SECURITY_HEADERS });
        }
        return new Response(isHead ? null : (binary.buffer as ArrayBuffer), {
          status: 200,
          headers: {
            'Content-Type': avatar.mime,
            'Content-Disposition': 'inline; filename="avatar"',
            'Cache-Control': 'public, max-age=300',
            ...BASE_SECURITY_HEADERS,
          },
        });
      }

      const profileMatch = pathname.match(/^\/p\/([^/]+)\/?$/);
      if (isGetOrHead && profileMatch?.[1]) {
        const profileCode = decodePathSegment(profileMatch[1]);
        if (profileCode === null) {
          return new Response('<!doctype html><title>Profile not found</title><p>This profile page is not available.</p>', {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': PROFILE_CSP,
              ...BASE_SECURITY_HEADERS,
              ...NO_STORE_HEADERS,
            },
          });
        }
        const record = await repo.getByCode(profileCode);
        if (!record || record.status === 'unassigned') {
          return new Response('<!doctype html><title>Profile not found</title><p>This profile page is not available.</p>', {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': PROFILE_CSP,
              ...BASE_SECURITY_HEADERS,
              ...NO_STORE_HEADERS,
            },
          });
        }
        if (record.status === 'disabled') {
          return new Response('<!doctype html><title>Profile disabled</title><p>This profile page is disabled.</p>', {
            status: 410,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': PROFILE_CSP,
              ...BASE_SECURITY_HEADERS,
              ...NO_STORE_HEADERS,
            },
          });
        }
        if (record.destination_type !== 'profile') {
          return new Response('<!doctype html><title>Profile not found</title><p>This card does not have a profile page.</p>', {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': PROFILE_CSP,
              ...BASE_SECURITY_HEADERS,
              ...NO_STORE_HEADERS,
            },
          });
        }
        const profile = await repo.getProfileByQrId(record.id);
        if (!profile) {
          return new Response('<!doctype html><title>Profile not found</title><p>This profile page has not been set up.</p>', {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': PROFILE_CSP,
              ...BASE_SECURITY_HEADERS,
              ...NO_STORE_HEADERS,
            },
          });
        }
        const html = renderProfilePage(profile, {
          code: record.code,
          baseUrl,
          hasAvatar: profile.has_avatar,
        });
        return new Response(isHead ? null : html, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': PROFILE_CSP,
            ...BASE_SECURITY_HEADERS,
            ...NO_STORE_HEADERS,
          },
        });
      }

      // 3. Auth API
      if (method === 'GET' && pathname === '/api/auth/status') {
        let session = await auth.verifyToken(extractBearerToken(request));
        if (session?.role === 'admin' && !isCurrentAdminSession(session, env)) {
          session = null;
        }
        if (session?.role === 'client' && typeof session.clientId === 'number') {
          const [client, clientSessionVersion] = await Promise.all([
            repo.getClientById(session.clientId),
            repo.getClientSessionVersion(session.clientId),
          ]);
          if (
            !client ||
            client.status !== 'active' ||
            clientSessionVersion === null ||
            session.sv !== clientSessionVersion
          ) {
            session = null;
          }
        }
        return jsonResponse({
          configured: auth.isConfigured(),
          authenticated: Boolean(session),
          role: session?.role ?? null,
          adminEmail: session?.sub ?? null,
          clientId: session?.role === 'client' ? (session.clientId ?? null) : null,
          clientName: session?.role === 'client' ? (session.clientName ?? null) : null,
        });
      }

      if (method === 'POST' && pathname === '/api/auth/setup') {
        if (auth.isConfigured()) {
          return jsonResponse({ error: 'Admin account is already set up. Sign in instead.' }, 409);
        }
        if (env.ALLOW_ADMIN_SETUP !== 'true') {
          return jsonResponse({ error: 'Admin setup is disabled.' }, 403);
        }
        const clientIp = getClientIp(request);
        const limit = auth.checkRateLimit(clientIp);
        if (!limit.allowed) {
          return jsonResponse(
            { error: 'Too many attempts. Please wait a few minutes and try again.' },
            429,
            { 'Retry-After': String(limit.retryAfterSec ?? 60) }
          );
        }
        const body = await readJsonBody(request);
        try {
          const res = await auth.claimAdmin(
            typeof body.email === 'string' ? body.email : '',
            typeof body.password === 'string' ? body.password : ''
          );
          return jsonResponse(
            {
              authenticated: true,
              role: 'admin',
              adminEmail: res.email,
              clientId: null,
              clientName: null,
              token: res.token,
            },
            201
          );
        } catch (err) {
          auth.recordFailedAttempt(clientIp);
          return jsonResponse({ error: err instanceof Error ? err.message : 'Setup failed.' }, 400);
        }
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const clientIp = getClientIp(request);
        const limit = auth.checkRateLimit(clientIp);
        if (!limit.allowed) {
          return jsonResponse(
            { error: 'Too many sign-in attempts. Please wait before trying again.' },
            429,
            { 'Retry-After': String(limit.retryAfterSec ?? 60) }
          );
        }
        if (!auth.isConfigured()) {
          return jsonResponse({ error: 'Admin account has not been set up yet.' }, 409);
        }
        const body = await readJsonBody(request);
        const expectedRole =
          body.expectedRole === 'admin' || body.expectedRole === 'client'
            ? body.expectedRole
            : null;
        const emailKey = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (env.AUTH_RATE_LIMITER && emailKey) {
          const perEmail = await env.AUTH_RATE_LIMITER.limit({
            key: `auth-email:${emailKey}`,
          });
          if (!perEmail.success) {
            return jsonResponse(
              { error: 'Too many sign-in attempts. Please wait before trying again.' },
              429,
              { 'Retry-After': '60' }
            );
          }
        }
        const result = await authenticateUnifiedLogin(
          repo,
          auth,
          typeof body.email === 'string' ? body.email : '',
          typeof body.password === 'string' ? body.password : ''
        );
        if (!result.ok) {
          auth.recordFailedAttempt(clientIp);
          if (result.suspended) {
            return jsonResponse(
              { error: 'This client account has been suspended. Contact your administrator.' },
              403
            );
          }
          return jsonResponse({ error: 'Invalid email or password.' }, 401);
        }
        if (expectedRole && result.role !== expectedRole) {
          auth.revokeToken(result.token);
          return jsonResponse(
            {
              error:
                expectedRole === 'admin'
                  ? 'This is a client portal account. Use the client portal sign-in.'
                  : 'This is the workspace admin account. Use the admin sign-in.',
            },
            403
          );
        }
        if (result.role === 'client') {
          return jsonResponse({
            authenticated: true,
            role: 'client',
            adminEmail: result.email,
            clientId: result.clientId,
            clientName: result.clientName,
            token: result.token,
          });
        }
        return jsonResponse({
          authenticated: true,
          role: 'admin',
          adminEmail: result.email,
          clientId: null,
          clientName: null,
          token: result.token,
        });
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        auth.revokeToken(extractBearerToken(request));
        return jsonResponse({ ok: true });
      }

      // 4. Public QR Status & First-Scan Activation (unassigned cards only)
      const publicQrMatch = pathname.match(/^\/api\/public\/qr\/([^/]+)\/?$/);
      if (method === 'GET' && publicQrMatch?.[1]) {
        const decoded = decodePathSegment(publicQrMatch[1]);
        if (decoded === null) {
          return jsonResponse({ status: 'not_found', code: '' }, 404);
        }
        const normalized = normalizeCode(decoded);
        if (!isValidCode(normalized)) {
          return jsonResponse({ status: 'not_found', code: normalized }, 404);
        }
        const record = await repo.getByCode(normalized);
        if (!record) {
          return jsonResponse({ status: 'not_found', code: normalized }, 404);
        }
        return jsonResponse({
          code: record.code,
          status: record.status,
          destinationType: record.destination_type,
          profileUrl: `${baseUrl}/p/${encodeURIComponent(record.code)}`,
          redirectUrl: buildRedirectUrl(baseUrl, record.code),
        });
      }

      const activateMatch = pathname.match(/^\/api\/activate\/([^/]+)\/?$/);
      if (method === 'POST' && activateMatch?.[1]) {
        const activateCode = decodePathSegment(activateMatch[1]);
        if (activateCode === null || !isValidCode(activateCode)) {
          return jsonResponse({ error: 'QR code not found.' }, 404);
        }
        if (env.PUBLIC_RATE_LIMITER) {
          const perCode = await env.PUBLIC_RATE_LIMITER.limit({
            key: `activate-code:${activateCode}`,
          });
          if (!perCode.success) {
            return jsonResponse(
              { error: 'Too many activation attempts. Please wait before trying again.' },
              429,
              { 'Retry-After': '60' }
            );
          }
        }
        const rateKey = `activate:${getClientIp(request)}`;
        const limit = auth.checkRateLimit(rateKey);
        if (!limit.allowed) {
          return jsonResponse(
            { error: 'Too many activation attempts. Please wait before trying again.' },
            429,
            { 'Retry-After': String(limit.retryAfterSec ?? 60) }
          );
        }

        const body = await readJsonBody(request);
        const trimmedLabel = typeof body.label === 'string' ? body.label.trim() : '';
        const label = trimmedLabel ? trimmedLabel : undefined;
        const session = await auth.verifyToken(extractBearerToken(request));
        // Activation is a public, anonymous action. Authenticated client tokens
        // must not turn it into a tenant/admin read or influence the audit actor.
        const adminSession = isCurrentAdminSession(session, env) ? session : null;
        const changedBy = adminSession?.sub ?? 'first-scan';

        try {
          const mode = body.mode === 'profile' ? 'profile' : 'redirect';
          if (mode === 'profile') {
            const validation = validateProfileInput(
              (body.profile ?? {}) as Parameters<typeof validateProfileInput>[0]
            );
            if (!validation.valid) {
              auth.recordFailedAttempt(rateKey);
              return jsonResponse(
                { error: validation.errors[0] ?? 'Invalid profile.', errors: validation.errors },
                400
              );
            }
            const activated = await repo.activateProfileByCode(
              activateCode,
              validation.value,
              label,
              changedBy
            );
            auth.clearRateLimit(rateKey);
            return jsonResponse({
              qr: adminSession
                ? activated
                : {
                    id: activated.id,
                    code: activated.code,
                    destination_url: activated.destination_url,
                    destination_type: activated.destination_type,
                    status: activated.status,
                  },
              destinationType: 'profile',
              profileUrl: `${baseUrl}/p/${encodeURIComponent(activated.code)}`,
              redirectUrl: buildRedirectUrl(baseUrl, activated.code),
            });
          }

          const activated = await repo.activateByCode(
            activateCode,
            typeof body.destinationUrl === 'string' ? body.destinationUrl : '',
            label,
            changedBy
          );
          auth.clearRateLimit(rateKey);
          return jsonResponse({
            qr: adminSession
              ? activated
              : {
                  id: activated.id,
                  code: activated.code,
                  destination_url: activated.destination_url,
                  destination_type: activated.destination_type,
                  status: activated.status,
                },
            destinationType: 'redirect',
            redirectUrl: buildRedirectUrl(baseUrl, activated.code),
          });
        } catch (err) {
          auth.recordFailedAttempt(rateKey);
          const msg = err instanceof Error ? err.message : 'Activation failed.';
          const status = msg.includes('not found')
            ? 404
            : msg.includes('already activated')
              ? 409
              : 400;
          return jsonResponse({ error: msg }, status);
        }
      }

      // 5. Protected routes (/api/admin/*) — main admin ONLY
      if (pathname.startsWith('/api/admin/')) {
        const session = await auth.verifyToken(extractBearerToken(request));
        if (!session) {
          return jsonResponse({ error: 'Admin sign-in required.' }, 401);
        }
        if (session.role !== 'admin') {
          return jsonResponse({ error: 'Main administrator access required.' }, 403);
        }
        if (!isCurrentAdminSession(session, env)) {
          return jsonResponse({ error: 'Admin session expired. Sign in again.' }, 401);
        }

        if (method === 'GET' && pathname === '/api/admin/overview') {
          return jsonResponse({ ...(await repo.getOverview(14)), publicBaseUrl: baseUrl });
        }

        if (method === 'GET' && pathname === '/api/admin/qr') {
          const q = searchParams.get('q') ?? '';
          const rawStatus = searchParams.get('status') ?? 'all';
          const status = rawStatus === 'all' ? 'all' : (parseStatus(rawStatus) ?? 'all');
          const items = await repo.listLinks({ q, status });
          return jsonResponse({ items, publicBaseUrl: baseUrl });
        }

        if (method === 'POST' && pathname === '/api/admin/qr') {
          const body = await readJsonBody(request);
          try {
            const qr = await repo.createQr(
              {
                label: typeof body.label === 'string' ? body.label : null,
                serial: typeof body.serial === 'string' ? body.serial : null,
                destinationUrl: typeof body.destinationUrl === 'string' ? body.destinationUrl : null,
                code: typeof body.code === 'string' ? body.code : null,
              },
              session.sub
            );
            return jsonResponse({ qr, publicBaseUrl: baseUrl }, 201);
          } catch (err) {
            return jsonResponse({ error: err instanceof Error ? err.message : 'Create failed.' }, 400);
          }
        }

        if (method === 'POST' && pathname === '/api/admin/qr/bulk') {
          const body = await readJsonBody(request);
          try {
            const rawOwner = body.ownerClientId;
            const ownerClientId =
              typeof rawOwner === 'number' && Number.isInteger(rawOwner) && rawOwner > 0
                ? rawOwner
                : null;
            const items = await repo.createBulk({
              count: Number(body.count),
              serialPrefix: typeof body.serialPrefix === 'string' ? body.serialPrefix : '',
              startSequence:
                body.startSequence !== undefined && body.startSequence !== ''
                  ? Number(body.startSequence)
                  : 1,
              labelPrefix: typeof body.labelPrefix === 'string' ? body.labelPrefix : '',
              batchName: typeof body.batchName === 'string' ? body.batchName : undefined,
              ownerClientId,
            });
            return jsonResponse(
              {
                items,
                batch: {
                  id: items[0]?.batch_id ?? null,
                  name: items[0]?.batch_name ?? null,
                },
                publicBaseUrl: baseUrl,
              },
              201
            );
          } catch (err) {
            return jsonResponse({ error: err instanceof Error ? err.message : 'Bulk failed.' }, 400);
          }
        }

        if (method === 'POST' && pathname === '/api/admin/qr/batch') {
          const body = await readJsonBody(request);
          try {
            const result = await executeBatchQrAction(repo, body, session.sub);
            return jsonResponse({ ...result, publicBaseUrl: baseUrl });
          } catch (err) {
            return jsonResponse(
              { error: err instanceof Error ? err.message : 'Batch update failed.' },
              400
            );
          }
        }

        if (method === 'GET' && pathname === '/api/admin/export.csv') {
          const rawIds = searchParams.get('ids') ?? '';
          const ids = rawIds
            ? rawIds
                .split(',')
                .map((s) => Number(s.trim()))
                .filter((n) => Number.isInteger(n) && n > 0)
            : [];
          const links =
            ids.length > 0
              ? (await Promise.all(ids.map((id) => repo.getById(id)))).filter(
                  (item): item is NonNullable<typeof item> => item !== null
                )
              : await repo.listLinks();
          const csv = formatQrManifestCsv(links, baseUrl);
          return new Response(csv, {
            status: 200,
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': 'attachment; filename="tapify-manifest.csv"',
              ...NO_STORE_HEADERS,
            },
          });
        }

        if (method === 'GET' && pathname === '/api/admin/backup.json') {
          const backup = await repo.exportBackup();
          const dateTag = backup.exportedAt.slice(0, 10);
          return new Response(JSON.stringify(backup, null, 2), {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': `attachment; filename="tapify-backup-${dateTag}.json"`,
              ...NO_STORE_HEADERS,
            },
          });
        }

        const qrIdMatch = pathname.match(/^\/api\/admin\/qr\/(\d+)\/?$/);
        if (qrIdMatch?.[1]) {
          const id = parsePositiveId(qrIdMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);

          if (method === 'GET') {
            const detail = await repo.getDetail(id, 14);
            if (!detail) return jsonResponse({ error: 'QR code not found.' }, 404);
            return jsonResponse({ ...detail, publicBaseUrl: baseUrl });
          }

          if (method === 'PATCH') {
            const body = await readJsonBody(request);
            try {
              const requestedType = body.mode ?? body.destinationType;
              const mode =
                requestedType === 'profile'
                  ? 'profile'
                  : requestedType === 'redirect'
                    ? 'redirect'
                    : null;
              if (mode === 'profile') {
                const validation = validateProfileInput(
                  (body.profile ?? {}) as Parameters<typeof validateProfileInput>[0]
                );
                if (!validation.valid) {
                  return jsonResponse(
                    { error: validation.errors[0] ?? 'Invalid profile.', errors: validation.errors },
                    400
                  );
                }
                await repo.saveProfile(id, validation.value, session.sub);
                if (body.label !== undefined) {
                  await repo.updateQr(id, { label: String(body.label ?? '') }, session.sub);
                }
              } else {
                await repo.updateQr(
                  id,
                  {
                    label: body.label !== undefined ? String(body.label ?? '') : undefined,
                    serial: body.serial !== undefined ? String(body.serial ?? '') : undefined,
                    destinationUrl:
                      body.destinationUrl !== undefined ? String(body.destinationUrl ?? '') : undefined,
                    destinationType: mode === 'redirect' ? 'redirect' : undefined,
                  },
                  session.sub
                );
              }
              const detail = await repo.getDetail(id, 14);
              return jsonResponse({ ...detail, publicBaseUrl: baseUrl });
            } catch (err) {
              return jsonResponse({ error: err instanceof Error ? err.message : 'Update failed.' }, 400);
            }
          }
          if (method === 'DELETE') {
            try {
              const existing = await repo.getById(id);
              if (!existing) {
                return jsonResponse({ error: 'QR code not found.' }, 404);
              }
              const body = await readJsonBody(request);
              const confirmCode =
                typeof body.confirmCode === 'string' ? body.confirmCode.trim().toUpperCase() : '';
              if (!confirmCode || confirmCode !== existing.code.toUpperCase()) {
                return jsonResponse({ error: 'Type the card code to confirm deletion.' }, 400);
              }
              const deleted = await repo.deleteQr(id, session.sub);
              return jsonResponse({ deleted: true, id: deleted.id, code: deleted.code });
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Delete failed.';
              return jsonResponse({ error: message }, message.includes('not found') ? 404 : 400);
            }
          }
        }

        const statusMatch = pathname.match(/^\/api\/admin\/qr\/(\d+)\/status\/?$/);
        if (method === 'POST' && statusMatch?.[1]) {
          const id = parsePositiveId(statusMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);
          const body = await readJsonBody(request);
          const target = parseStatus(body.status);
          if (!target) {
            return jsonResponse({ error: 'Status must be unassigned, active, or disabled.' }, 400);
          }
          try {
            await repo.updateStatus(id, target, session.sub);
            const detail = await repo.getDetail(id, 14);
            return jsonResponse({ ...detail, publicBaseUrl: baseUrl });
          } catch (err) {
            return jsonResponse(
              { error: err instanceof Error ? err.message : 'Status update failed.' },
              400
            );
          }
        }

        const svgMatch = pathname.match(/^\/api\/admin\/qr\/(\d+)\/svg\/?$/);
        if (method === 'GET' && svgMatch?.[1]) {
          const id = parsePositiveId(svgMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);
          const record = await repo.getById(id);
          if (!record) return jsonResponse({ error: 'QR code not found.' }, 404);
          const ec: QrErrorCorrection = searchParams.get('ec') === 'H' ? 'H' : 'Q';
          const caption = searchParams.get('caption') !== '0';
          const svg = await generateQrSvg(buildRedirectUrl(baseUrl, record.code), {
            errorCorrectionLevel: ec,
            margin: 4,
            captionCode: caption ? record.code : undefined,
            captionSerial: caption ? record.serial : undefined,
          });
          const filename = `${record.serial ? `${record.serial}_` : ''}${record.code}.svg`.replace(
            /[^A-Za-z0-9._-]/g,
            '-'
          );
          return new Response(svg, {
            status: 200,
            headers: {
              'Content-Type': 'image/svg+xml; charset=utf-8',
              'Content-Disposition': `attachment; filename="${filename}"`,
              ...NO_STORE_HEADERS,
            },
          });
        }

        // Admin Client Management & QR Allocation Requests
        if (method === 'GET' && pathname === '/api/admin/clients') {
          const [clients, pendingRequests] = await Promise.all([
            repo.listClients(),
            repo.listQrRequests({ status: 'pending' }),
          ]);
          return jsonResponse({ clients, pendingRequestCount: pendingRequests.length });
        }

        if (method === 'POST' && pathname === '/api/admin/clients') {
          const body = await readJsonBody(request);
          try {
            const result = await createClientAccountWithOptionalBatch(repo, body);
            return jsonResponse(result, 201);
          } catch (err) {
            return jsonResponse(
              { error: err instanceof Error ? err.message : 'Could not create client.' },
              400
            );
          }
        }

        const clientPatchMatch = pathname.match(/^\/api\/admin\/clients\/(\d+)\/?$/);
        if (method === 'PATCH' && clientPatchMatch?.[1]) {
          const id = parsePositiveId(clientPatchMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid client ID.' }, 400);
          const body = await readJsonBody(request);
          try {
            const client = await updateClientAccount(repo, id, body);
            return jsonResponse({ client });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Could not update client.';
            return jsonResponse({ error: msg }, msg.includes('not found') ? 404 : 400);
          }
        }

        const clientAssignMatch = pathname.match(/^\/api\/admin\/clients\/(\d+)\/assign-qrs\/?$/);
        if (method === 'POST' && clientAssignMatch?.[1]) {
          const id = parsePositiveId(clientAssignMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid client ID.' }, 400);
          const body = await readJsonBody(request);
          try {
            const result = await assignClientQrsAction(repo, id, body);
            return jsonResponse({ ...result, publicBaseUrl: baseUrl });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Could not assign QR codes.';
            return jsonResponse({ error: msg }, msg.includes('not found') ? 404 : 400);
          }
        }

        const clientUnassignMatch = pathname.match(/^\/api\/admin\/clients\/(\d+)\/unassign-qrs\/?$/);
        if (method === 'POST' && clientUnassignMatch?.[1]) {
          const id = parsePositiveId(clientUnassignMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid client ID.' }, 400);
          const body = await readJsonBody(request);
          const rawIds = Array.isArray(body.qrIds) ? body.qrIds : [];
          const qrIds = rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
          if (qrIds.length === 0) {
            return jsonResponse({ error: 'Select at least one QR code to unassign.' }, 400);
          }
          const owned = await repo.listLinks({ ownerClientId: id });
          const ownedSet = new Set(owned.map((q) => q.id));
          const allowedIds = qrIds.filter((qId) => ownedSet.has(qId));
          const unassignedQrs = await repo.assignQrsToClient(null, allowedIds);
          const client = await repo.getClientById(id);
          return jsonResponse({ client, unassignedQrs });
        }

        if (method === 'GET' && pathname === '/api/admin/requests') {
          const rawStatus = searchParams.get('status') ?? 'all';
          const status =
            rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected'
              ? rawStatus
              : 'all';
          const requests = await repo.listQrRequests({ status });
          return jsonResponse({ requests });
        }

        const reviewMatch = pathname.match(/^\/api\/admin\/requests\/(\d+)\/review\/?$/);
        if (method === 'POST' && reviewMatch?.[1]) {
          const id = parsePositiveId(reviewMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid request ID.' }, 400);
          const body = await readJsonBody(request);
          try {
            const result = await reviewQrRequestAction(repo, id, body, session.sub);
            return jsonResponse({ ...result, publicBaseUrl: baseUrl });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Could not review request.';
            const status = msg.includes('not found')
              ? 404
              : msg.includes('already been reviewed')
                ? 409
                : 400;
            return jsonResponse({ error: msg }, status);
          }
        }

        return jsonResponse({ error: 'API endpoint not found.' }, 404);
      }

      // 5b. Protected Client Portal Routes (/api/client/*) — strictly scoped to session.clientId
      if (pathname.startsWith('/api/client/')) {
        const session = await auth.verifyToken(extractBearerToken(request));
        if (!session) {
          return jsonResponse({ error: 'Sign-in required.' }, 401);
        }
        if (session.role !== 'client' || typeof session.clientId !== 'number') {
          return jsonResponse({ error: 'Client portal account required.' }, 403);
        }
        const [clientAccount, clientSessionVersion] = await Promise.all([
          repo.getClientById(session.clientId),
          repo.getClientSessionVersion(session.clientId),
        ]);
        if (!clientAccount || clientAccount.status !== 'active') {
          return jsonResponse({ error: 'This client account is currently suspended.' }, 403);
        }
        if (clientSessionVersion === null || session.sv !== clientSessionVersion) {
          return jsonResponse({ error: 'Client session expired. Sign in again.' }, 401);
        }
        const clientId = session.clientId;

        if (method === 'GET' && pathname === '/api/client/overview') {
          const [overview, requests] = await Promise.all([
            repo.getOverview(14, clientId),
            repo.listQrRequests({ clientId }),
          ]);
          return jsonResponse({
            ...overview,
            recentChanges: overview.recentChanges.map((change) => ({
              id: change.id,
              qr_id: change.qr_id,
              old_url: change.old_url,
              new_url: change.new_url,
              changed_at: change.changed_at,
              change_kind: change.change_kind,
              detail: change.detail,
              code: change.code,
              label: change.label,
            })),
            client: {
              id: clientAccount.id,
              name: clientAccount.name,
              email: clientAccount.email,
              status: clientAccount.status,
              qr_count: clientAccount.qr_count,
              active_qr_count: clientAccount.active_qr_count,
              unassigned_qr_count: clientAccount.unassigned_qr_count,
              total_scans: clientAccount.total_scans,
              pending_requests: clientAccount.pending_requests,
              created_at: clientAccount.created_at,
              updated_at: clientAccount.updated_at,
            },
            pendingRequests: requests.filter((r) => r.status === 'pending').length,
            publicBaseUrl: baseUrl,
          });
        }

        if (method === 'GET' && pathname === '/api/client/qr') {
          const q = searchParams.get('q') ?? '';
          const rawStatus = searchParams.get('status') ?? 'all';
          const status = rawStatus === 'all' ? 'all' : (parseStatus(rawStatus) ?? 'all');
          const items = await repo.listLinks({ q, status, ownerClientId: clientId });
          return jsonResponse({ items, publicBaseUrl: baseUrl });
        }

        const clientQrMatch = pathname.match(/^\/api\/client\/qr\/(\d+)\/?$/);
        if (clientQrMatch?.[1]) {
          const id = parsePositiveId(clientQrMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);

          if (method === 'GET') {
            const detail = await repo.getDetail(id, 14);
            if (!detail || detail.qr.owner_client_id !== clientId) {
              return jsonResponse({ error: 'QR code not found.' }, 404);
            }
            return jsonResponse({
              ...detail,
              changes: detail.changes.map((change) => ({
                id: change.id,
                qr_id: change.qr_id,
                old_url: change.old_url,
                new_url: change.new_url,
                changed_at: change.changed_at,
                change_kind: change.change_kind,
                detail: change.detail,
              })),
              publicBaseUrl: baseUrl,
            });
          }

          if (method === 'PATCH') {
            const existing = await repo.getById(id);
            if (!existing || existing.owner_client_id !== clientId) {
              return jsonResponse({ error: 'QR code not found.' }, 404);
            }
            return jsonResponse(
              { error: 'Only an administrator can edit a card after activation.' },
              403
            );
          }
        }

        const clientStatusMatch = pathname.match(/^\/api\/client\/qr\/(\d+)\/status\/?$/);
        if (method === 'POST' && clientStatusMatch?.[1]) {
          const id = parsePositiveId(clientStatusMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);
          const existing = await repo.getById(id);
          if (!existing || existing.owner_client_id !== clientId) {
            return jsonResponse({ error: 'QR code not found.' }, 404);
          }
          return jsonResponse(
            { error: 'Only an administrator can change a card status.' },
            403
          );
        }

        const clientSvgMatch = pathname.match(/^\/api\/client\/qr\/(\d+)\/svg\/?$/);
        if (method === 'GET' && clientSvgMatch?.[1]) {
          const id = parsePositiveId(clientSvgMatch[1]);
          if (!id) return jsonResponse({ error: 'Invalid QR ID.' }, 400);
          const record = await repo.getById(id);
          if (!record || record.owner_client_id !== clientId) {
            return jsonResponse({ error: 'QR code not found.' }, 404);
          }
          const ec: QrErrorCorrection = searchParams.get('ec') === 'H' ? 'H' : 'Q';
          const caption = searchParams.get('caption') !== '0';
          const svg = await generateQrSvg(buildRedirectUrl(baseUrl, record.code), {
            errorCorrectionLevel: ec,
            margin: 4,
            captionCode: caption ? record.code : undefined,
            captionSerial: caption ? record.serial : undefined,
          });
          const filename = `${record.serial ? `${record.serial}_` : ''}${record.code}.svg`.replace(
            /[^A-Za-z0-9._-]/g,
            '-'
          );
          return new Response(svg, {
            status: 200,
            headers: {
              'Content-Type': 'image/svg+xml; charset=utf-8',
              'Content-Disposition': `attachment; filename="${filename}"`,
              ...NO_STORE_HEADERS,
            },
          });
        }

        if (method === 'GET' && pathname === '/api/client/requests') {
          const requests = await repo.listQrRequests({ clientId });
          return jsonResponse({
            requests: requests.map((request) => ({
              id: request.id,
              client_id: request.client_id,
              client_name: request.client_name,
              requested_count: request.requested_count,
              approved_count: request.approved_count,
              status: request.status,
              client_note: request.client_note,
              admin_note: request.admin_note,
              created_at: request.created_at,
              reviewed_at: request.reviewed_at,
            })),
          });
        }

        if (method === 'POST' && pathname === '/api/client/requests') {
          const body = await readJsonBody(request);
          const requestedCount = Math.floor(Number(body.requestedCount));
          const clientNote = typeof body.note === 'string' ? body.note : null;
          try {
            const reqRecord = await repo.createQrRequest(clientId, requestedCount, clientNote);
            return jsonResponse({ request: reqRecord }, 201);
          } catch (err) {
            return jsonResponse(
              { error: err instanceof Error ? err.message : 'Could not submit request.' },
              400
            );
          }
        }

        return jsonResponse({ error: 'API endpoint not found.' }, 404);
      }

      if (pathname === '/api' || pathname.startsWith('/api/')) {
        return jsonResponse({ error: 'API endpoint not found.' }, 404);
      }

      // 6. Serve static Vite assets + SPA fallback
      if (env.ASSETS) {
        const assetResponse = await env.ASSETS.fetch(request);
        if (assetResponse.status !== 404) {
          return withSecurityHeaders(assetResponse, {
            csp: isHtmlResponse(assetResponse) ? APP_CSP : undefined,
          });
        }
      }
      return serveSpaFallback(request, env, 200);
      } catch (err) {
        if (err instanceof RequestError) {
          return jsonResponse({ error: err.message }, err.status);
        }
        console.error(
          'worker-request-failed',
          err instanceof Error ? `${err.name}: ${err.message}` : String(err)
        );
        return jsonResponse({ error: 'Internal server error.' }, 500);
      }
    },
  };
}

export default createWorkerHandler();
