export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

const DISALLOWED_SCHEMES = ['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:'];

/**
 * Validates a QR destination URL.
 * Product rule: https:// only. Rejects http://, javascript:, data:, file:, credentials, and malformed URLs.
 */
export function validateDestinationUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Destination URL is required.' };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of DISALLOWED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return { valid: false, error: `Unsupported URL scheme "${scheme}". Only https:// destinations are allowed.` };
    }
  }

  if (lower.startsWith('http://')) {
    return { valid: false, error: 'Insecure http:// links are not allowed. Use an https:// destination URL.' };
  }

  if (!lower.startsWith('https://')) {
    return { valid: false, error: 'Destination URL must start with https://' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid https:// URL (for example, https://example.com).' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Destination URL must use https://' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Destination URL cannot include embedded credentials.' };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.') || parsed.hostname.startsWith('.') || parsed.hostname.endsWith('.')) {
    return { valid: false, error: 'Destination URL must include a valid domain name.' };
  }

  if (trimmed.length > 2048) {
    return { valid: false, error: 'Destination URL must be 2048 characters or fewer.' };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

/**
 * Builds the permanent redirect URL encoded inside printed QR codes.
 * Rule: QR always encodes https://<domain>/q/<code>, never the final destination.
 */
export function buildRedirectUrl(baseUrl: string, code: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const cleanCode = code.trim().toUpperCase();
  return `${cleanBase}/q/${encodeURIComponent(cleanCode)}`;
}

const TEMPORARY_HOST_SUFFIXES = ['.workers.dev', '.pages.dev', '.run.app', '.local'];
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

/**
 * Returns true when an origin points to a local, preview, or temporary testing host
 * (such as *.workers.dev) rather than a permanent custom domain suitable for physical printing.
 */
export function isTemporaryTestOrigin(originOrUrl: string): boolean {
  const trimmed = originOrUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (LOCAL_HOSTNAMES.has(host)) return true;
    return TEMPORARY_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return true;
  }
}

