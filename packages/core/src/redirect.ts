import type { QrLink, QrStatus, RedirectDecision } from './types';
import { isValidCode, normalizeCode } from './code';
import { validateDestinationUrl } from './url';

/**
 * Decision 0002: Always 302 Found with no-store headers, never 301.
 */
export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export function evaluateRedirect(record: QrLink | null | undefined, rawCode: string): RedirectDecision {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code) || !record) {
    return {
      kind: 'not_found',
      status: 404,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  if (record.status === 'unassigned') {
    return {
      kind: 'activate',
      status: 302,
      location: `/activate/${encodeURIComponent(record.code)}`,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  if (record.status === 'disabled') {
    return {
      kind: 'disabled',
      status: 410,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  if (record.destination_type === 'profile') {
    return {
      kind: 'profile',
      status: 302,
      location: `/p/${encodeURIComponent(record.code)}`,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  if (!record.destination_url) {
    return {
      kind: 'activate',
      status: 302,
      location: `/activate/${encodeURIComponent(record.code)}`,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  const check = validateDestinationUrl(record.destination_url);
  if (!check.valid || !check.normalizedUrl) {
    return {
      kind: 'disabled',
      status: 410,
      headers: { ...NO_STORE_HEADERS },
    };
  }

  return {
    kind: 'redirect',
    status: 302,
    location: check.normalizedUrl,
    headers: { ...NO_STORE_HEADERS },
  };
}

export interface TransitionCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * Status transition rules from DATA_MODEL.md:
 * unassigned -> active (requires valid destination)
 * active -> disabled | unassigned (reset)
 * disabled -> active (requires valid destination) | unassigned (reset)
 * Records are never deleted.
 */
export function canTransitionStatus(
  from: QrStatus,
  to: QrStatus,
  hasValidDestination: boolean
): TransitionCheck {
  if (from === to) {
    return { allowed: true };
  }

  if (to === 'active' && !hasValidDestination) {
    return { allowed: false, reason: 'A valid https:// destination URL or a profile page is required to activate a QR code.' };
  }

  return { allowed: true };
}
