import crypto from 'node:crypto';

interface StoredCredential {
  email: string;
  saltHex: string;
  hashHex: string;
}

interface RateLimitEntry {
  attempts: number;
  resetAt: number;
}

export interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Single-admin server-side authentication manager.
 * - Uses ADMIN_PASSWORD (+ optional ADMIN_EMAIL) from process.env when configured.
 * - Otherwise enables a one-time first-run setup/claim flow (atomic scrypt hash, locks once claimed).
 * - Signs Bearer tokens with HMAC-SHA256 using AUTH_SECRET or an ephemeral per-boot random secret.
 * - Enforces IP-based rate limiting on login/setup attempts.
 */
export class AdminAuthManager {
  private readonly signingSecret: string;
  private claimedCredential: StoredCredential | null = null;
  private revokedTokens = new Set<string>();
  private rateLimits = new Map<string, RateLimitEntry>();

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {
    this.signingSecret =
      env.AUTH_SECRET && env.AUTH_SECRET.trim().length >= 16
        ? env.AUTH_SECRET.trim()
        : crypto.randomBytes(32).toString('hex');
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
    return this.getEnvPassword() !== null || this.claimedCredential !== null;
  }

  getConfiguredEmail(): string | null {
    if (this.getEnvPassword() !== null) {
      return this.getEnvEmail();
    }
    return this.claimedCredential?.email ?? null;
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

  /**
   * One-time first-run admin setup. Locks permanently once claimed or when ADMIN_PASSWORD is set.
   */
  claimAdmin(email: string, password: string): { email: string; token: string } {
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

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPassword(password, saltHex);

    this.claimedCredential = {
      email: normalizedEmail,
      saltHex,
      hashHex,
    };

    return {
      email: normalizedEmail,
      token: this.issueToken(normalizedEmail),
    };
  }

  verifyLogin(email: string, password: string): { ok: boolean; email?: string; token?: string } {
    const normalizedEmail = email.trim().toLowerCase();
    const envPass = this.getEnvPassword();

    if (envPass !== null) {
      const expectedEmail = this.getEnvEmail();
      const emailMatches = timingSafeEqualString(normalizedEmail, expectedEmail);
      const passMatches = timingSafeEqualString(password, envPass);
      if (!emailMatches || !passMatches) {
        return { ok: false };
      }
      return { ok: true, email: expectedEmail, token: this.issueToken(expectedEmail) };
    }

    if (!this.claimedCredential) {
      return { ok: false };
    }

    const emailMatches = timingSafeEqualString(normalizedEmail, this.claimedCredential.email);
    const derived = hashPassword(password, this.claimedCredential.saltHex);
    const hashMatches = timingSafeEqualString(derived, this.claimedCredential.hashHex);

    if (!emailMatches || !hashMatches) {
      return { ok: false };
    }

    return {
      ok: true,
      email: this.claimedCredential.email,
      token: this.issueToken(this.claimedCredential.email),
    };
  }

  issueToken(email: string, now = Date.now()): string {
    const payload: SessionPayload = {
      sub: email,
      iat: now,
      exp: now + SESSION_TTL_MS,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encodedPayload)
      .digest('base64url');
    return `${encodedPayload}.${sig}`;
  }

  verifyToken(token: string | null | undefined, now = Date.now()): SessionPayload | null {
    if (!token || this.revokedTokens.has(token)) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, sig] = parts;
    if (!encodedPayload || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encodedPayload)
      .digest('base64url');

    if (!timingSafeEqualString(sig, expectedSig)) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8')
      ) as SessionPayload;
      if (!parsed.sub || typeof parsed.exp !== 'number' || now >= parsed.exp) {
        return null;
      }
      return parsed;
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
