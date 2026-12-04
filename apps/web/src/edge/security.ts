/**
 * Shared response hardening for Worker, Express preview and local development.
 * Keep this free of Node-only APIs so it can run in workerd.
 */

export const BASE_SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), clipboard-write=(self)',
  'Strict-Transport-Security': 'max-age=31536000',
};

// The inline theme bootstrap in index.html is intentionally hashed so the
// dashboard can be strict without a flash of the wrong theme.
export const APP_CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'sha256-G6kRo4rX1mDKQVVmJHwvrzxXlREjKtXsnoFxWHAHeBU='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
].join('; ');

export const PROFILE_CSP = [
  "default-src 'none'",
  "script-src 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "img-src 'self' https: data:",
  "style-src 'unsafe-inline'",
  "font-src 'self'",
].join('; ');

export function isHtmlResponse(response: Response): boolean {
  return (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
}

export function withSecurityHeaders(
  response: Response,
  options: { csp?: string } = {}
): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  if (options.csp) {
    headers.set('Content-Security-Policy', options.csp);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
