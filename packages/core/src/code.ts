/**
 * Unambiguous uppercase alphanumeric alphabet (excludes 0, O, 1, I, L)
 * so printed serials and short codes are easy to read and type.
 */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const DEFAULT_CODE_LENGTH = 6;
const CODE_PATTERN = /^[A-Z0-9]{4,16}$/;

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidCode(raw: string): boolean {
  const normalized = normalizeCode(raw);
  return CODE_PATTERN.test(normalized);
}

export function generateCode(length = DEFAULT_CODE_LENGTH): string {
  const len = Math.max(4, Math.min(16, Math.floor(length)));
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);

  let out = '';
  for (let i = 0; i < len; i++) {
    const byte = bytes[i] ?? 0;
    out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return out;
}

export function formatSerial(prefix: string, sequence: number, padWidth = 4): string {
  const cleanPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const num = String(Math.max(1, Math.floor(sequence))).padStart(padWidth, '0');
  if (!cleanPrefix) return num;
  return cleanPrefix.endsWith('-') ? `${cleanPrefix}${num}` : `${cleanPrefix}-${num}`;
}

export function generateBatchId(): string {
  return `BCH-${generateCode(4)}`;
}
