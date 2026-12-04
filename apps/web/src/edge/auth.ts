interface StoredCredential {
  email: string;
  iterations: number;
  saltHex: string;
  hashHex: string;
}

interface RateLimitEntry {
  attempts: number;
  resetAt: number;
}

export interface SessionPayload {
  sub: string;
  role: 'admin' | 'client';
  clientId?: number;
  clientName?: string;
  /** Credential/session generation. Bumped to revoke old tokens. */
  sv: number;
  iat: number;
  exp: number;
}

export interface AuthEnv {
  AUTH_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_VERSION?: string;
}

const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const CLIENT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
// Cloudflare Workers currently rejects PBKDF2 iteration counts above 100,000.
// Do not raise this without verifying the runtime; stored hashes carry their
// own iteration count so a future platform increase can be migrated on login.
const PBKDF2_ITERATIONS = 100_000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

function constantTimeEqualString(a: string, b: string): boolean {
  return constantTimeEqualBytes(textEncoder.encode(a), textEncoder.encode(b));
}

async function derivePbkdf2Hex(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

/**
 * Produces a portable Web Crypto PBKDF2 hash string (`pbkdf2$100000$<saltHex>$<hashHex>`)
 * suitable for storing in Cloudflare Worker secrets (`ADMIN_PASSWORD_HASH`).
 */
export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const saltHex = randomHex(16);
  const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${saltHex}$${hashHex}`;
}

function parsePbkdf2Hash(
  raw: string
): { iterations: number; saltHex: string; hashHex: string } | null {
  const parts = raw.trim().split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return null;
  const iterations = Number(parts[1]);
  const saltHex = parts[2] ?? '';
  const hashHex = parts[3] ?? '';
  if (!Number.isInteger(iterations) || iterations < 10_000 || !saltHex || !hashHex) {
    return null;
  }
  return { iterations, saltHex, hashHex };
}

/**
 * Verifies a plaintext password against a stored PBKDF2 hash string in constant time.
 */
export async function verifyPasswordPbkdf2(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parsed = parsePbkdf2Hash(storedHash);
  if (!parsed) return false;
  const derived = await derivePbkdf2Hex(password, parsed.saltHex, parsed.iterations);
  return constantTimeEqualString(derived, parsed.hashHex);
}

/**
 * Web-Standard Crypto admin authentication manager.
 * Works identically in Node.js 22 and Cloudflare Workers (no Node-only crypto modules).
 *
 * Credential priority:
 * 1. ADMIN_PASSWORD_HASH (PBKDF2 hash stored in Worker/server secret)
 * 2. ADMIN_PASSWORD (plain secret from environment)
 * 3. One-time first-run admin setup claim (PBKDF2-hashed in memory, locks once claimed)
 */
export class AdminAuthManager {
  private readonly signingSecret: string;
  private claimedCredential: StoredCredential | null = null;
  private revokedTokens = new Set<string>();
  private rateLimits = new Map<string, RateLimitEntry>();
  private hmacKeyPromise: Promise<CryptoKey> | null = null;

  constructor(private readonly env: AuthEnv = {}) {
    this.signingSecret =
      env.AUTH_SECRET && env.AUTH_SECRET.trim().length >= 16
        ? env.AUTH_SECRET.trim()
        : randomHex(32);
  }

  private getHmacKey(): Promise<CryptoKey> {
    if (!this.hmacKeyPromise) {
      this.hmacKeyPromise = globalThis.crypto.subtle.importKey(
        'raw',
        textEncoder.encode(this.signingSecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify']
      );
    }
    return this.hmacKeyPromise;
  }

  private getEnvPasswordHash(): { iterations: number; saltHex: string; hashHex: string } | null {
    const raw = this.env.ADMIN_PASSWORD_HASH?.trim();
    if (!raw) return null;
    return parsePbkdf2Hash(raw);
  }

  private getEnvPassword(): string | null {
    const val = this.env.ADMIN_PASSWORD?.trim();
    return val ? val : null;
  }

  private getEnvEmail(): string {
    const val = this.env.ADMIN_EMAIL?.trim().toLowerCase();
    return val || 'admin@tapify.local';
  }

  isConfigured(): boolean {
    return (
      this.getEnvPasswordHash() !== null ||
      this.getEnvPassword() !== null ||
      this.claimedCredential !== null
    );
  }

  getConfiguredEmail(): string | null {
    if (this.getEnvPasswordHash() !== null || this.getEnvPassword() !== null) {
      return this.getEnvEmail();
    }
    return this.claimedCredential?.email ?? null;
  }

  isCurrentAdminSession(session: SessionPayload | null): boolean {
    return Boolean(
      session && session.role === 'admin' && session.sv === this.getAdminSessionVersion()
    );
  }

  checkRateLimit(clientKey: string, now = Date.now()): { allowed: boolean; retryAfterSec?: number } {
    const entry = this.rateLimits.get(clientKey);
    if (!entry || now >= entry.resetAt) {
      return { allowed: true };
    }
    if (entry.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      };
    }
    return { allowed: true };
  }

  recordFailedAttempt(clientKey: string, now = Date.now()): void {
    const entry = this.rateLimits.get(clientKey);
    if (!entry || now >= entry.resetAt) {
      this.rateLimits.set(clientKey, { attempts: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      return;
    }
    entry.attempts += 1;
  }

  clearRateLimit(clientKey: string): void {
    this.rateLimits.delete(clientKey);
  }

  async claimAdmin(email: string, password: string): Promise<{ email: string; token: string }> {
    if (this.isConfigured()) {
      throw new Error('Admin credentials are already configured.');
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid admin email address.');
    }

    if (password.length < 8) {
      throw new Error('Admin password must be at least 8 characters long.');
    }

    const saltHex = randomHex(16);
    const hashHex = await derivePbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);

    this.claimedCredential = {
      email: normalizedEmail,
      iterations: PBKDF2_ITERATIONS,
      saltHex,
      hashHex,
    };

    return {
      email: normalizedEmail,
      token: await this.issueToken(normalizedEmail),
    };
  }

  async verifyLogin(
    email: string,
    password: string
  ): Promise<{ ok: boolean; email?: string; token?: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const envHash = this.getEnvPasswordHash();

    if (envHash) {
      const expectedEmail = this.getEnvEmail();
      const emailMatches = constantTimeEqualString(normalizedEmail, expectedEmail);
      const derived = await derivePbkdf2Hex(password, envHash.saltHex, envHash.iterations);
      const hashMatches = constantTimeEqualString(derived, envHash.hashHex);
      if (!emailMatches || !hashMatches) {
        return { ok: false };
      }
      return { ok: true, email: expectedEmail, token: await this.issueToken(expectedEmail) };
    }

    const envPass = this.getEnvPassword();
    if (envPass !== null) {
      const expectedEmail = this.getEnvEmail();
      const emailMatches = constantTimeEqualString(normalizedEmail, expectedEmail);
      const passMatches = constantTimeEqualString(password, envPass);
      if (!emailMatches || !passMatches) {
        return { ok: false };
      }
      return { ok: true, email: expectedEmail, token: await this.issueToken(expectedEmail) };
    }

    if (!this.claimedCredential) {
      return { ok: false };
    }

    const emailMatches = constantTimeEqualString(normalizedEmail, this.claimedCredential.email);
    const derived = await derivePbkdf2Hex(
      password,
      this.claimedCredential.saltHex,
      this.claimedCredential.iterations
    );
    const hashMatches = constantTimeEqualString(derived, this.claimedCredential.hashHex);

    if (!emailMatches || !hashMatches) {
      return { ok: false };
    }

    return {
      ok: true,
      email: this.claimedCredential.email,
      token: await this.issueToken(this.claimedCredential.email),
    };
  }

  private async signPayload(payload: SessionPayload): Promise<string> {
    const encodedPayload = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
    const key = await this.getHmacKey();
    const sigBuffer = await globalThis.crypto.subtle.sign(
      'HMAC',
      key,
      textEncoder.encode(encodedPayload)
    );
    const sig = bytesToBase64Url(new Uint8Array(sigBuffer));
    return `${encodedPayload}.${sig}`;
  }

  private getAdminSessionVersion(): number {
    const parsed = Number(this.env.ADMIN_SESSION_VERSION ?? '1');
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
  }

  async issueToken(email: string, now = Date.now()): Promise<string> {
    return this.signPayload({
      sub: email,
      role: 'admin',
      sv: this.getAdminSessionVersion(),
      iat: now,
      exp: now + ADMIN_SESSION_TTL_MS,
    });
  }

  async issueClientToken(
    client: { id: number; email: string; name: string; sessionVersion: number },
    now = Date.now()
  ): Promise<string> {
    return this.signPayload({
      sub: client.email,
      role: 'client',
      clientId: client.id,
      clientName: client.name,
      sv: client.sessionVersion,
      iat: now,
      exp: now + CLIENT_SESSION_TTL_MS,
    });
  }

  async verifyToken(token: string | null | undefined, now = Date.now()): Promise<SessionPayload | null> {
    if (!token || this.revokedTokens.has(token)) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, sig] = parts;
    if (!encodedPayload || !sig) return null;

    const key = await this.getHmacKey();
    const expectedBuffer = await globalThis.crypto.subtle.sign(
      'HMAC',
      key,
      textEncoder.encode(encodedPayload)
    );
    const expectedSig = bytesToBase64Url(new Uint8Array(expectedBuffer));

    if (!constantTimeEqualString(sig, expectedSig)) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        textDecoder.decode(base64UrlToBytes(encodedPayload))
      ) as Partial<SessionPayload>;
      if (
        !parsed.sub ||
        typeof parsed.exp !== 'number' ||
        typeof parsed.iat !== 'number' ||
        parsed.iat > now + 60_000 ||
        parsed.exp <= parsed.iat ||
        now >= parsed.exp ||
        (parsed.role !== 'admin' && parsed.role !== 'client') ||
        typeof parsed.sv !== 'number' ||
        !Number.isInteger(parsed.sv) ||
        parsed.sv < 1
      ) {
        return null;
      }
      const role = parsed.role;
      if (
        role === 'client' &&
        (typeof parsed.clientId !== 'number' || !Number.isInteger(parsed.clientId))
      ) {
        return null;
      }
      return {
        sub: parsed.sub,
        role,
        ...(role === 'client'
          ? { clientId: parsed.clientId, clientName: parsed.clientName }
          : {}),
        sv: parsed.sv,
        iat: parsed.iat,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  revokeToken(token: string | null | undefined): void {
    if (token) {
      this.revokedTokens.add(token);
    }
  }
}
