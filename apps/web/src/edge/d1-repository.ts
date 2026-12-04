import {
  canTransitionStatus,
  formatSerial,
  generateBatchId,
  generateCode,
  isValidCode,
  normalizeCode,
  validateDestinationUrl,
  type ClientAccountSummary,
  type DailySeriesPoint,
  type NormalizedProfile,
  type OverviewResponse,
  type ProfileLink,
  type ProfileSummary,
  type QrChange,
  type QrDailyStat,
  type QrDeletionRecord,
  type QrDetailResponse,
  type QrLink,
  type QrRequestRecord,
  type QrRequestStatus,
  type QrStatus,
} from '@tapify/core';
import type {
  BulkCreateQrInput,
  ClientAccountInternal,
  CreateClientInput,
  CreateQrInput,
  ProfileAvatarRecord,
  QrRepository,
  ReviewQrRequestInput,
  TapifyBackupPayload,
  UpdateClientInput,
  UpdateQrInput,
} from './repository';

/**
 * Minimal structural interface matching Cloudflare D1Database & D1PreparedStatement
 * so this adapter compiles cleanly in both Node.js and Cloudflare Workers without
 * requiring @cloudflare/workers-types as a runtime/build dependency.
 */
export interface D1ResultLike<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: {
    changes?: number;
    last_row_id?: number;
  };
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>;
  run(): Promise<D1ResultLike>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<Array<D1ResultLike<T>>>;
}

function toUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysAgo(days: number, now = new Date()): Date {
  const copy = new Date(now.getTime());
  copy.setUTCDate(copy.getUTCDate() - days);
  return copy;
}

function cleanOptionalText(value: string | null | undefined, maxLen = 120): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Production Cloudflare D1 (SQLite) repository implementing QrRepository
 * strictly against migrations/0001_init.sql & migrations/0002_client_accounts.sql
 * using parameterized queries only.
 */
export class D1QrRepository implements QrRepository {
  readonly storageEngine = 'd1' as const;
  private clientSchemaReady = false;
  private profileSchemaReady = false;

  constructor(private readonly db: D1DatabaseLike) {}

  /**
   * Idempotently ensures migrations/0002_client_accounts.sql tables & columns exist
   * so deployments stay seamless even before manual `wrangler d1 migrations apply`.
   * Not called on the /q/:code redirect hot path.
   */
  private async ensureClientSchema(): Promise<void> {
    if (this.clientSchemaReady) return;
    await this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS client_accounts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
          notes TEXT,
          session_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      )
      .run();
    const { results: clientCols } = await this.db
      .prepare('PRAGMA table_info(client_accounts)')
      .all<{ name: string }>();
    if (!clientCols.some((column) => column.name === 'session_version')) {
      try {
        await this.db
          .prepare('ALTER TABLE client_accounts ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1')
          .run();
      } catch {
        // Column may already have been added concurrently
      }
    }
    await this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS qr_requests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          client_id INTEGER NOT NULL,
          requested_count INTEGER NOT NULL CHECK (requested_count > 0 AND requested_count <= 500),
          approved_count INTEGER,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
          client_note TEXT,
          admin_note TEXT,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          reviewed_at TEXT,
          reviewed_by TEXT,
          FOREIGN KEY (client_id) REFERENCES client_accounts (id) ON DELETE CASCADE
        )`
      )
      .run();

    const { results: cols } = await this.db
      .prepare('PRAGMA table_info(qr_links)')
      .all<{ name: string }>();
    const existingCols = new Set(cols.map((c) => c.name));
    if (!existingCols.has('owner_client_id')) {
      try {
        await this.db
          .prepare('ALTER TABLE qr_links ADD COLUMN owner_client_id INTEGER')
          .run();
      } catch {
        // Column may already have been added concurrently
      }
    }
    if (!existingCols.has('batch_id')) {
      try {
        await this.db.prepare('ALTER TABLE qr_links ADD COLUMN batch_id TEXT').run();
      } catch {
        // Column may already have been added concurrently
      }
    }
    if (!existingCols.has('batch_name')) {
      try {
        await this.db.prepare('ALTER TABLE qr_links ADD COLUMN batch_name TEXT').run();
      } catch {
        // Column may already have been added concurrently
      }
    }
    await this.db
      .prepare('CREATE INDEX IF NOT EXISTS idx_qr_links_owner ON qr_links (owner_client_id)')
      .run();
    await this.db
      .prepare('CREATE INDEX IF NOT EXISTS idx_qr_links_batch ON qr_links (batch_id)')
      .run();
    this.clientSchemaReady = true;
  }

  /**
   * Idempotently ensures the profile tables and the destination_type column exist.
   * Mirrors migrations/0004_profile_pages.sql for local/partial deployments.
   */
  private async ensureProfileSchema(): Promise<void> {
    if (this.profileSchemaReady) return;
    const { results: cols } = await this.db
      .prepare('PRAGMA table_info(qr_links)')
      .all<{ name: string }>();
    const existingCols = new Set(cols.map((column) => column.name));
    if (!existingCols.has('destination_type')) {
      try {
        await this.db
          .prepare(
            "ALTER TABLE qr_links ADD COLUMN destination_type TEXT NOT NULL DEFAULT 'redirect'"
          )
          .run();
      } catch {
        // Concurrent deployment may have added it.
      }
    }

    await this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS profiles (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          qr_id INTEGER NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          headline TEXT,
          bio TEXT,
          avatar_data TEXT,
          avatar_mime TEXT,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (qr_id) REFERENCES qr_links (id) ON DELETE CASCADE
        )`
      )
      .run();
    await this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS profile_links (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          profile_id INTEGER NOT NULL,
          kind TEXT NOT NULL,
          label TEXT,
          url TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          visible INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE
        )`
      )
      .run();
    await this.db
      .prepare('CREATE INDEX IF NOT EXISTS idx_profile_links_profile ON profile_links (profile_id, position)')
      .run();

    await this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS qr_deletions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          qr_id INTEGER NOT NULL,
          code TEXT NOT NULL,
          serial TEXT,
          label TEXT,
          snapshot TEXT NOT NULL,
          deleted_by TEXT NOT NULL,
          deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      )
      .run();
    await this.db
      .prepare('CREATE INDEX IF NOT EXISTS idx_qr_deletions_code ON qr_deletions (code)')
      .run();
    await this.db
      .prepare(
        'CREATE INDEX IF NOT EXISTS idx_qr_deletions_deleted_at ON qr_deletions (deleted_at)'
      )
      .run();

    const { results: changeCols } = await this.db
      .prepare('PRAGMA table_info(qr_changes)')
      .all<{ name: string }>();
    const changeNames = new Set(changeCols.map((column) => column.name));
    if (!changeNames.has('change_kind')) {
      try {
        await this.db
          .prepare("ALTER TABLE qr_changes ADD COLUMN change_kind TEXT NOT NULL DEFAULT 'destination'")
          .run();
      } catch {
        // Already added.
      }
    }
    if (!changeNames.has('detail')) {
      try {
        await this.db.prepare('ALTER TABLE qr_changes ADD COLUMN detail TEXT').run();
      } catch {
        // Already added.
      }
    }
    this.profileSchemaReady = true;
  }

  async ping(): Promise<boolean> {
    const row = await this.db.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return row?.ok === 1;
  }

  async listLinks(filter?: {
    q?: string;
    status?: QrStatus | 'all';
    ownerClientId?: number | 'unowned';
  }): Promise<QrLink[]> {
    await this.ensureClientSchema();
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (filter?.status && filter.status !== 'all') {
      conditions.push('q.status = ?');
      bindings.push(filter.status);
    }

    if (filter?.ownerClientId === 'unowned') {
      conditions.push('q.owner_client_id IS NULL');
    } else if (typeof filter?.ownerClientId === 'number') {
      conditions.push('q.owner_client_id = ?');
      bindings.push(filter.ownerClientId);
    }

    const query = filter?.q?.trim();
    if (query) {
      const pattern = `%${query}%`;
      conditions.push(
        '(q.code LIKE ? COLLATE NOCASE OR q.serial LIKE ? COLLATE NOCASE OR q.batch_id LIKE ? COLLATE NOCASE OR q.batch_name LIKE ? COLLATE NOCASE OR q.label LIKE ? COLLATE NOCASE OR q.destination_url LIKE ? COLLATE NOCASE OR c.name LIKE ? COLLATE NOCASE)'
      );
      bindings.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT q.id, q.code, q.serial, q.label, q.batch_id, q.batch_name, q.destination_url, q.destination_type, q.status, q.redirect_mode, q.scan_count, q.last_scan_at, q.created_at, q.activated_at, q.updated_at, q.owner_client_id, c.name AS owner_client_name
      FROM qr_links q
      LEFT JOIN client_accounts c ON c.id = q.owner_client_id
      ${whereClause}
      ORDER BY q.id DESC`;
    const stmt = bindings.length > 0 ? this.db.prepare(sql).bind(...bindings) : this.db.prepare(sql);
    const { results } = await stmt.all<QrLink>();
    return results;
  }

  async getById(id: number): Promise<QrLink | null> {
    await this.ensureClientSchema();
    return this.db
      .prepare(
        `SELECT q.id, q.code, q.serial, q.label, q.batch_id, q.batch_name, q.destination_url, q.destination_type, q.status, q.redirect_mode, q.scan_count, q.last_scan_at, q.created_at, q.activated_at, q.updated_at, q.owner_client_id, c.name AS owner_client_name
         FROM qr_links q
         LEFT JOIN client_accounts c ON c.id = q.owner_client_id
         WHERE q.id = ?`
      )
      .bind(id)
      .first<QrLink>();
  }

  /**
   * Hot path for /q/:code: single indexed lookup on UNIQUE(code) = 1 D1 row read.
   */
  async getByCode(rawCode: string): Promise<QrLink | null> {
    const code = normalizeCode(rawCode);
    return this.db
      .prepare(
        'SELECT id, code, serial, label, destination_url, destination_type, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at FROM qr_links WHERE code = ?'
      )
      .bind(code)
      .first<QrLink>();
  }

  private async isSerialTaken(serial: string, excludeId?: number): Promise<boolean> {
    const sql = excludeId
      ? 'SELECT id FROM qr_links WHERE lower(serial) = lower(?) AND id != ? LIMIT 1'
      : 'SELECT id FROM qr_links WHERE lower(serial) = lower(?) LIMIT 1';
    const stmt = excludeId
      ? this.db.prepare(sql).bind(serial.trim(), excludeId)
      : this.db.prepare(sql).bind(serial.trim());
    const found = await stmt.first<{ id: number }>();
    return found !== null;
  }

  private async isCodeTombstoned(code: string): Promise<boolean> {
    try {
      const row = await this.db
        .prepare('SELECT 1 AS found FROM qr_deletions WHERE code = ? LIMIT 1')
        .bind(code)
        .first<{ found: number }>();
      return row !== null;
    } catch {
      // A partially migrated database must not silently reuse deleted codes.
      return true;
    }
  }

  private async allocateUniqueCode(preferred?: string | null): Promise<string> {
    if (preferred && preferred.trim()) {
      const normalized = normalizeCode(preferred);
      if (!isValidCode(normalized)) {
        throw new Error('Code must be 4–16 alphanumeric characters.');
      }
      const existing = await this.getByCode(normalized);
      if (existing) {
        throw new Error(`Code "${normalized}" already exists.`);
      }
      if (await this.isCodeTombstoned(normalized)) {
        throw new Error(`Code "${normalized}" was deleted and cannot be reused.`);
      }
      return normalized;
    }

    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateCode(6);
      const existing = await this.getByCode(candidate);
      if (!existing && !(await this.isCodeTombstoned(candidate))) {
        return candidate;
      }
    }
    throw new Error('Could not generate a unique code. Try again.');
  }

  async createQr(input: CreateQrInput, changedBy: string): Promise<QrLink> {
    await this.ensureClientSchema();
    const code = await this.allocateUniqueCode(input.code);
    const label = cleanOptionalText(input.label, 120);
    const serial = cleanOptionalText(input.serial, 40);
    const batchId = cleanOptionalText(input.batchId, 32);
    const batchName = cleanOptionalText(input.batchName, 80);

    if (serial && (await this.isSerialTaken(serial))) {
      throw new Error(`Serial "${serial}" is already assigned to another QR code.`);
    }

    let ownerClientId: number | null = null;
    if (input.ownerClientId !== undefined && input.ownerClientId !== null) {
      const client = await this.getClientById(input.ownerClientId);
      if (!client) {
        throw new Error('Selected client account was not found.');
      }
      ownerClientId = client.id;
    }

    let normalizedDestination: string | null = null;
    let status: QrStatus = 'unassigned';

    if (input.destinationUrl && input.destinationUrl.trim()) {
      const check = validateDestinationUrl(input.destinationUrl);
      if (!check.valid || !check.normalizedUrl) {
        throw new Error(check.error ?? 'Invalid destination URL.');
      }
      normalizedDestination = check.normalizedUrl;
      status = 'active';
    }

    const now = new Date().toISOString();
    const activatedAt = status === 'active' ? now : null;

    const insertRes = await this.db
      .prepare(
        `INSERT INTO qr_links (code, serial, label, batch_id, batch_name, destination_url, destination_type, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at, owner_client_id)
         VALUES (?, ?, ?, ?, ?, ?, 'redirect', ?, 'direct', 0, NULL, ?, ?, ?, ?)`
      )
      .bind(
        code,
        serial,
        label,
        batchId,
        batchName,
        normalizedDestination,
        status,
        now,
        activatedAt,
        now,
        ownerClientId
      )
      .run();

    const created =
      insertRes.meta?.last_row_id !== undefined
        ? await this.getById(insertRes.meta.last_row_id)
        : await this.getByCode(code);

    if (!created) {
      throw new Error('Failed to read newly created QR record.');
    }

    if (normalizedDestination) {
      await this.db
        .prepare(
          'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at) VALUES (?, NULL, ?, ?, ?)'
        )
        .bind(created.id, normalizedDestination, changedBy, now)
        .run();
    }

    return created;
  }

  async createBulk(input: BulkCreateQrInput): Promise<QrLink[]> {
    await this.ensureClientSchema();
    const count = Math.floor(input.count);
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      throw new Error('Bulk count must be between 1 and 100.');
    }

    const ownerClientId = input.ownerClientId ?? null;
    if (ownerClientId !== null && !(await this.getClientById(ownerClientId))) {
      throw new Error('Selected client account was not found.');
    }

    const serialPrefix = input.serialPrefix?.trim() ?? '';
    const labelPrefix = input.labelPrefix?.trim() ?? '';
    const batchId = generateBatchId();
    const batchName =
      cleanOptionalText(input.batchName, 80) ??
      cleanOptionalText(labelPrefix, 80) ??
      `Batch ${batchId}`;
    let seq = Math.max(1, Math.floor(input.startSequence ?? 1));

    const created: QrLink[] = [];
    for (let i = 0; i < count; i++) {
      let serial: string | null = null;
      if (serialPrefix) {
        while (await this.isSerialTaken(formatSerial(serialPrefix, seq))) {
          seq++;
        }
        serial = formatSerial(serialPrefix, seq);
        seq++;
      }
      const label =
        labelPrefix && !input.batchName
          ? `${labelPrefix} #${String(i + 1).padStart(2, '0')}`
          : null;
      created.push(
        await this.createQr(
          { serial, label, batchId, batchName, destinationUrl: null, ownerClientId },
          'admin'
        )
      );
    }

    return created;
  }

  async updateQr(id: number, patch: UpdateQrInput, changedBy: string): Promise<QrLink> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    const nextLabel = patch.label !== undefined ? cleanOptionalText(patch.label, 120) : existing.label;
    const nextSerial = patch.serial !== undefined ? cleanOptionalText(patch.serial, 40) : existing.serial;

    if (nextSerial && (await this.isSerialTaken(nextSerial, id))) {
      throw new Error(`Serial "${nextSerial}" is already assigned to another QR code.`);
    }

    let nextDestination = existing.destination_url;
    let nextDestinationType = existing.destination_type;
    let nextStatus = existing.status;
    let nextActivatedAt = existing.activated_at;

    if (patch.destinationType !== undefined) {
      nextDestinationType = patch.destinationType;
    }

    if (patch.destinationUrl !== undefined) {
      const trimmed = (patch.destinationUrl ?? '').trim();
      if (!trimmed) {
        if (
          existing.status === 'active' &&
          nextDestinationType === 'redirect' &&
          existing.destination_type === 'redirect'
        ) {
          throw new Error(
            'Active QR codes require a valid https:// destination URL. Disable or reset the card instead.'
          );
        }
        nextDestination = null;
      } else {
        const check = validateDestinationUrl(trimmed);
        if (!check.valid || !check.normalizedUrl) {
          throw new Error(check.error ?? 'Invalid destination URL.');
        }
        nextDestination = check.normalizedUrl;
        nextDestinationType = 'redirect';
        if (existing.status === 'unassigned') {
          nextStatus = 'active';
          nextActivatedAt = new Date().toISOString();
        }
      }
    }

    const now = new Date().toISOString();
    const destinationChanged = existing.destination_url !== nextDestination;

    if (nextDestinationType === 'redirect' && nextStatus === 'active' && !nextDestination) {
      throw new Error('Add a https:// destination URL before switching this card to redirect mode.');
    }

    const statements: D1PreparedStatementLike[] = [
      this.db
        .prepare(
          `UPDATE qr_links
           SET label = ?, serial = ?, destination_url = ?, destination_type = ?, status = ?, activated_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(nextLabel, nextSerial, nextDestination, nextDestinationType, nextStatus, nextActivatedAt, now, id),
    ];

    if (destinationChanged) {
      statements.push(
        this.db
          .prepare(
            'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at, change_kind) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .bind(id, existing.destination_url, nextDestination, changedBy, now, 'destination')
      );
    }

    await this.db.batch(statements);
    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('QR code not found after update.');
    }
    return updated;
  }

  /**
   * First-scan activation (Decision 0005). Atomic status guard (`WHERE id = ? AND status = 'unassigned'`).
   */
  async activateByCode(
    rawCode: string,
    destinationUrl: string,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink> {
    const existing = await this.getByCode(rawCode);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    if (existing.status !== 'unassigned') {
      throw new Error(
        'This QR code is already activated or disabled. Edit it from the admin dashboard.'
      );
    }

    const check = validateDestinationUrl(destinationUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new Error(check.error ?? 'Invalid destination URL.');
    }

    const now = new Date().toISOString();
    const nextLabel = label !== undefined ? cleanOptionalText(label, 120) : existing.label;

    const updateRes = await this.db
      .prepare(
        `UPDATE qr_links
         SET label = ?, destination_url = ?, destination_type = 'redirect', status = 'active', activated_at = ?, updated_at = ?
         WHERE id = ? AND status = 'unassigned'`
      )
      .bind(nextLabel, check.normalizedUrl, now, now, existing.id)
      .run();

    if (updateRes.meta?.changes !== 1) {
      throw new Error(
        'This QR code is already activated or disabled. Edit it from the admin dashboard.'
      );
    }

    await this.db.batch([
      this.db
        .prepare(
          'DELETE FROM profile_links WHERE profile_id IN (SELECT id FROM profiles WHERE qr_id = ?)'
        )
        .bind(existing.id),
      this.db.prepare('DELETE FROM profiles WHERE qr_id = ?').bind(existing.id),
      this.db
        .prepare(
          'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at, change_kind) VALUES (?, NULL, ?, ?, ?, ?)'
        )
        .bind(existing.id, check.normalizedUrl, changedBy, now, 'destination'),
    ]);

    const updated = await this.getById(existing.id);
    if (!updated) {
      throw new Error('QR code not found after activation.');
    }
    return updated;
  }

  async getProfileByQrId(qrId: number): Promise<ProfileSummary | null> {
    await this.ensureProfileSchema();
    const profile = await this.db
      .prepare(
        `SELECT id, qr_id, display_name, headline, bio,
                CASE WHEN avatar_data IS NOT NULL THEN 1 ELSE 0 END AS has_avatar,
                updated_at AS avatar_updated_at,
                created_at, updated_at
         FROM profiles WHERE qr_id = ?`
      )
      .bind(qrId)
      .first<Omit<ProfileSummary, 'has_avatar' | 'links'> & { has_avatar: number }>();
    if (!profile) return null;
    const { results: links } = await this.db
      .prepare(
        `SELECT id, profile_id, kind, label, url, position, visible, created_at, updated_at
         FROM profile_links WHERE profile_id = ? AND visible = 1 ORDER BY position ASC, id ASC`
      )
      .bind(profile.id)
      .all<Omit<ProfileLink, 'visible'> & { visible: number }>();
    return {
      ...profile,
      has_avatar: Boolean(profile.has_avatar),
      avatar_updated_at: profile.has_avatar ? profile.updated_at : null,
      links: links.map((link) => ({ ...link, visible: Boolean(link.visible) })),
    };
  }

  async getProfileByCode(rawCode: string): Promise<ProfileSummary | null> {
    const record = await this.getByCode(rawCode);
    return record ? this.getProfileByQrId(record.id) : null;
  }

  async getProfileAvatarByCode(rawCode: string): Promise<ProfileAvatarRecord | null> {
    const code = normalizeCode(rawCode);
    const row = await this.db
      .prepare(
        `SELECT p.avatar_data, p.avatar_mime, p.updated_at
         FROM profiles p JOIN qr_links q ON q.id = p.qr_id
         WHERE q.code = ? AND q.destination_type = 'profile' AND q.status = 'active' AND p.avatar_data IS NOT NULL`
      )
      .bind(code)
      .first<{ avatar_data: string; avatar_mime: string; updated_at: string }>();
    if (!row?.avatar_data || !row.avatar_mime) return null;
    return { data: row.avatar_data, mime: row.avatar_mime, updated_at: row.updated_at };
  }

  async saveProfile(
    qrId: number,
    profile: NormalizedProfile,
    changedBy: string,
    activateIfUnassigned = true
  ): Promise<ProfileSummary> {
    await this.ensureProfileSchema();
    const link = await this.getById(qrId);
    if (!link) throw new Error('QR code not found.');

    const existing = await this.db
      .prepare('SELECT avatar_data, avatar_mime FROM profiles WHERE qr_id = ?')
      .bind(qrId)
      .first<{ avatar_data: string | null; avatar_mime: string | null }>();

    const now = new Date().toISOString();
    const avatarData = profile.removeAvatar
      ? null
      : (profile.avatar?.data ?? existing?.avatar_data ?? null);
    const avatarMime = profile.removeAvatar
      ? null
      : (profile.avatar?.mime ?? existing?.avatar_mime ?? null);

    const statements: D1PreparedStatementLike[] = [
      this.db
        .prepare(
          `INSERT INTO profiles (qr_id, display_name, headline, bio, avatar_data, avatar_mime, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(qr_id) DO UPDATE SET
             display_name = excluded.display_name,
             headline = excluded.headline,
             bio = excluded.bio,
             avatar_data = excluded.avatar_data,
             avatar_mime = excluded.avatar_mime,
             updated_at = excluded.updated_at`
        )
        .bind(
          qrId,
          profile.displayName,
          profile.headline,
          profile.bio,
          avatarData,
          avatarMime,
          now,
          now
        ),
      this.db
        .prepare(
          'DELETE FROM profile_links WHERE profile_id = (SELECT id FROM profiles WHERE qr_id = ?)'
        )
        .bind(qrId),
      this.db
        .prepare(
          `UPDATE qr_links
           SET destination_type = 'profile',
               status = CASE WHEN status = 'unassigned' AND ? = 1 THEN 'active' ELSE status END,
               activated_at = CASE WHEN status = 'unassigned' AND ? = 1 THEN ? ELSE activated_at END,
               updated_at = ?
           WHERE id = ?`
        )
        .bind(activateIfUnassigned ? 1 : 0, activateIfUnassigned ? 1 : 0, now, now, qrId),
      this.db
        .prepare(
          `INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at, change_kind, detail)
           VALUES (?, ?, ?, ?, ?, 'profile', ?)`
        )
        .bind(
          qrId,
          existing ? `/p/${link.code}` : (link.destination_url ?? null),
          `/p/${link.code}`,
          changedBy,
          now,
          `${profile.displayName} - ${profile.links.length} ${
            profile.links.length === 1 ? 'link' : 'links'
          }`
        ),
    ];
    profile.links.forEach((entry) => {
      statements.push(
        this.db
          .prepare(
            `INSERT INTO profile_links (profile_id, kind, label, url, position, visible, created_at, updated_at)
             VALUES ((SELECT id FROM profiles WHERE qr_id = ?), ?, ?, ?, ?, 1, ?, ?)`
          )
          .bind(qrId, entry.kind, entry.label, entry.url, entry.position, now, now)
      );
    });
    await this.db.batch(statements);

    const saved = await this.getProfileByQrId(qrId);
    if (!saved) throw new Error('Could not read the saved profile page.');
    return saved;
  }

  async activateProfileByCode(
    rawCode: string,
    profile: NormalizedProfile,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink> {
    const existing = await this.getByCode(rawCode);
    if (!existing) throw new Error('QR code not found.');
    if (existing.status !== 'unassigned') {
      throw new Error('This QR code is already activated or disabled. Edit it from the admin dashboard.');
    }

    const now = new Date().toISOString();
    const nextLabel = label !== undefined ? cleanOptionalText(label, 120) : existing.label;

    // Atomically claim the card before writing profile content. Two concurrent
    // first scans must not both be able to activate the same printed code.
    const claim = await this.db
      .prepare(
        `UPDATE qr_links SET status = 'active', activated_at = ?, updated_at = ?
         WHERE id = ? AND status = 'unassigned'`
      )
      .bind(now, now, existing.id)
      .run();
    if ((claim.meta?.changes ?? 0) === 0) {
      throw new Error('This QR code is already activated or disabled. Edit it from the admin dashboard.');
    }

    let profileWritten = false;
    try {
      // A reset card may still hold the previous owner's profile. Public setup
      // starts from a clean page, so an old avatar or links can never carry over.
      await this.db.batch([
        this.db
          .prepare(
            'DELETE FROM profile_links WHERE profile_id IN (SELECT id FROM profiles WHERE qr_id = ?)'
          )
          .bind(existing.id),
        this.db.prepare('DELETE FROM profiles WHERE qr_id = ?').bind(existing.id),
      ]);
      await this.saveProfile(existing.id, profile, changedBy, false);
      profileWritten = true;
      const finalUpdate = await this.db
        .prepare(
          `UPDATE qr_links
           SET label = ?, destination_url = NULL, destination_type = 'profile', status = 'active', activated_at = COALESCE(activated_at, ?), updated_at = ?
           WHERE id = ? AND status = 'active'`
        )
        .bind(nextLabel, now, now, existing.id)
        .run();
      if (finalUpdate.meta?.changes !== 1) {
        throw new Error('This QR code was changed during activation. Try again.');
      }
    } catch (err) {
      // Put the card back into first-scan setup when the profile write did not
      // complete. Once saveProfile has committed, the page is usable, so keep
      // the card active even if the later label update failed.
      if (!profileWritten) {
        try {
          await this.db.batch([
            this.db
              .prepare(
                'DELETE FROM profile_links WHERE profile_id IN (SELECT id FROM profiles WHERE qr_id = ?)'
              )
              .bind(existing.id),
            this.db.prepare('DELETE FROM profiles WHERE qr_id = ?').bind(existing.id),
            this.db
              .prepare(
                `UPDATE qr_links
                 SET status = 'unassigned', activated_at = NULL, destination_type = 'redirect', updated_at = ?
                 WHERE id = ?`
              )
              .bind(now, existing.id),
          ]);
        } catch {
          // Best-effort rollback; surface the original activation error.
        }
      }
      throw err;
    }

    const updated = await this.getById(existing.id);
    if (!updated) throw new Error('QR code not found after activation.');
    return updated;
  }

  async updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    const profile =
      existing.destination_type === 'profile' ? await this.getProfileByQrId(id) : null;
    const hasValidDest =
      existing.destination_type === 'profile'
        ? Boolean(profile && profile.display_name.trim() && profile.links.some((link) => link.visible))
        : Boolean(existing.destination_url) &&
          validateDestinationUrl(existing.destination_url ?? '').valid;

    const transition = canTransitionStatus(existing.status, targetStatus, hasValidDest);
    if (!transition.allowed) {
      throw new Error(transition.reason ?? 'Status transition not allowed.');
    }

    const now = new Date().toISOString();
    const isReset = targetStatus === 'unassigned';
    const nextDest = isReset ? null : existing.destination_url;
    const nextActivatedAt = isReset
      ? null
      : targetStatus === 'active'
        ? (existing.activated_at ?? now)
        : existing.activated_at;

    const statements: D1PreparedStatementLike[] = [
      this.db
        .prepare(
          `UPDATE qr_links
           SET status = ?, destination_url = ?, activated_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(targetStatus, nextDest, nextActivatedAt, now, id),
    ];

    if (isReset && existing.destination_url !== null) {
      statements.push(
        this.db
          .prepare(
            'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at, change_kind) VALUES (?, ?, NULL, ?, ?, ?)'
          )
          .bind(id, existing.destination_url, changedBy, now, 'destination')
      );
    }

    await this.db.batch(statements);
    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('QR code not found after status update.');
    }
    return updated;
  }

  async deleteQr(id: number, deletedBy: string): Promise<QrLink> {
    await this.ensureProfileSchema();
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }
    const profile = await this.getProfileByQrId(id);
    const deletedAt = new Date().toISOString();
    const snapshot = JSON.stringify({ qr: existing, profile });

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO qr_deletions (qr_id, code, serial, label, snapshot, deleted_by, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          existing.code,
          existing.serial,
          existing.label,
          snapshot,
          deletedBy,
          deletedAt
        ),
      this.db
        .prepare(
          'DELETE FROM profile_links WHERE profile_id IN (SELECT id FROM profiles WHERE qr_id = ?)'
        )
        .bind(id),
      this.db.prepare('DELETE FROM profiles WHERE qr_id = ?').bind(id),
      this.db.prepare('DELETE FROM qr_daily_stats WHERE qr_id = ?').bind(id),
      this.db.prepare('DELETE FROM qr_changes WHERE qr_id = ?').bind(id),
      this.db.prepare('DELETE FROM qr_links WHERE id = ?').bind(id),
    ]);
    return existing;
  }

  /**
   * Batched 2-write scan counter update meant to run inside ctx.waitUntil() on Workers.
   */
  async recordScan(id: number, now = new Date()): Promise<void> {
    const iso = now.toISOString();
    const day = toUtcDay(now);

    await this.db.batch([
      this.db
        .prepare('UPDATE qr_links SET scan_count = scan_count + 1, last_scan_at = ? WHERE id = ?')
        .bind(iso, id),
      this.db
        .prepare(
          `INSERT INTO qr_daily_stats (qr_id, day, scans)
           VALUES (?, ?, 1)
           ON CONFLICT(qr_id, day) DO UPDATE SET scans = scans + 1`
        )
        .bind(id, day),
    ]);
  }

  async getDetail(id: number, seriesDays = 14): Promise<QrDetailResponse | null> {
    const qr = await this.getById(id);
    if (!qr) return null;

    const now = new Date();
    const todayKey = toUtcDay(now);
    const cutoff7 = toUtcDay(daysAgo(6, now));
    const cutoff30 = toUtcDay(daysAgo(29, now));

    const [{ results: statRows }, { results: changeRows }] = await Promise.all([
      this.db
        .prepare(
          'SELECT qr_id, day, scans FROM qr_daily_stats WHERE qr_id = ? AND day >= ? ORDER BY day ASC'
        )
        .bind(id, cutoff30)
        .all<QrDailyStat>(),
      this.db
        .prepare(
          'SELECT id, qr_id, old_url, new_url, changed_by, changed_at, change_kind, detail FROM qr_changes WHERE qr_id = ? ORDER BY id DESC LIMIT 50'
        )
        .bind(id)
        .all<QrChange>(),
    ]);

    const byDay = new Map<string, number>();
    let today = 0;
    let last7Days = 0;
    let last30Days = 0;

    for (const row of statRows) {
      byDay.set(row.day, row.scans);
      if (row.day === todayKey) today += row.scans;
      if (row.day >= cutoff7) last7Days += row.scans;
      if (row.day >= cutoff30) last30Days += row.scans;
    }

    const daily: DailySeriesPoint[] = [];
    for (let offset = seriesDays - 1; offset >= 0; offset--) {
      const day = toUtcDay(daysAgo(offset, now));
      daily.push({ day, scans: byDay.get(day) ?? 0 });
    }

    return {
      qr,
      analytics: {
        total: qr.scan_count,
        today,
        last7Days,
        last30Days,
        daily,
      },
      changes: changeRows,
      profile: await this.getProfileByQrId(id),
    };
  }

  async getOverview(seriesDays = 14, ownerClientId?: number): Promise<OverviewResponse> {
    await this.ensureClientSchema();
    const now = new Date();
    const todayKey = toUtcDay(now);
    const cutoff7 = toUtcDay(daysAgo(6, now));
    const cutoff30 = toUtcDay(daysAgo(29, now));

    const scoped = ownerClientId !== undefined;

    const summaryStmt = scoped
      ? this.db
          .prepare(
            `SELECT
               COUNT(*) AS total,
               SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
               SUM(CASE WHEN status = 'unassigned' THEN 1 ELSE 0 END) AS unassigned,
               SUM(CASE WHEN status = 'disabled' THEN 1 ELSE 0 END) AS disabled,
               COALESCE(SUM(scan_count), 0) AS total_scans
             FROM qr_links WHERE owner_client_id = ?`
          )
          .bind(ownerClientId)
      : this.db.prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
             SUM(CASE WHEN status = 'unassigned' THEN 1 ELSE 0 END) AS unassigned,
             SUM(CASE WHEN status = 'disabled' THEN 1 ELSE 0 END) AS disabled,
             COALESCE(SUM(scan_count), 0) AS total_scans
           FROM qr_links`
        );

    const dayStmt = scoped
      ? this.db
          .prepare(
            `SELECT s.day, SUM(s.scans) AS scans
             FROM qr_daily_stats s
             JOIN qr_links l ON l.id = s.qr_id
             WHERE l.owner_client_id = ? AND s.day >= ?
             GROUP BY s.day ORDER BY s.day ASC`
          )
          .bind(ownerClientId, cutoff30)
      : this.db
          .prepare(
            'SELECT day, SUM(scans) AS scans FROM qr_daily_stats WHERE day >= ? GROUP BY day ORDER BY day ASC'
          )
          .bind(cutoff30);

    const changeStmt = scoped
      ? this.db
          .prepare(
            `SELECT c.id, c.qr_id, c.old_url, c.new_url, c.changed_by, c.changed_at, l.code, l.label
             FROM qr_changes c
             JOIN qr_links l ON l.id = c.qr_id
             WHERE l.owner_client_id = ?
             ORDER BY c.id DESC
             LIMIT 8`
          )
          .bind(ownerClientId)
      : this.db.prepare(
          `SELECT c.id, c.qr_id, c.old_url, c.new_url, c.changed_by, c.changed_at, l.code, l.label
           FROM qr_changes c
           JOIN qr_links l ON l.id = c.qr_id
           ORDER BY c.id DESC
           LIMIT 8`
        );

    const [summaryRow, { results: dayRows }, { results: changeRows }] = await Promise.all([
      summaryStmt.first<{
        total: number;
        active: number | null;
        unassigned: number | null;
        disabled: number | null;
        total_scans: number | null;
      }>(),
      dayStmt.all<{ day: string; scans: number }>(),
      changeStmt.all<QrChange & { code: string; label: string | null }>(),
    ]);

    const byDay = new Map<string, number>();
    let today = 0;
    let last7Days = 0;
    let last30Days = 0;

    for (const row of dayRows) {
      const count = Number(row.scans ?? 0);
      byDay.set(row.day, count);
      if (row.day === todayKey) today += count;
      if (row.day >= cutoff7) last7Days += count;
      if (row.day >= cutoff30) last30Days += count;
    }

    const daily: DailySeriesPoint[] = [];
    for (let offset = seriesDays - 1; offset >= 0; offset--) {
      const day = toUtcDay(daysAgo(offset, now));
      daily.push({ day, scans: byDay.get(day) ?? 0 });
    }

    return {
      counts: {
        total: Number(summaryRow?.total ?? 0),
        active: Number(summaryRow?.active ?? 0),
        unassigned: Number(summaryRow?.unassigned ?? 0),
        disabled: Number(summaryRow?.disabled ?? 0),
      },
      scans: {
        total: Number(summaryRow?.total_scans ?? 0),
        today,
        last7Days,
        last30Days,
      },
      daily,
      recentChanges: changeRows,
    };
  }

  async exportBackup(): Promise<TapifyBackupPayload> {
    await this.ensureClientSchema();
    await this.ensureProfileSchema();
    const [
      { results: qrLinks },
      { results: dailyStats },
      { results: changes },
      { results: deletions },
    ] = await Promise.all([
      this.db
        .prepare(
          'SELECT id, code, serial, label, batch_id, batch_name, destination_url, destination_type, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at, owner_client_id FROM qr_links ORDER BY id ASC'
        )
        .all<QrLink>(),
      this.db
        .prepare('SELECT qr_id, day, scans FROM qr_daily_stats ORDER BY qr_id ASC, day ASC')
        .all<QrDailyStat>(),
      this.db
        .prepare(
          'SELECT id, qr_id, old_url, new_url, changed_by, changed_at, change_kind, detail FROM qr_changes ORDER BY id ASC'
        )
        .all<QrChange>(),
      this.db
        .prepare(
          'SELECT id, qr_id, code, serial, label, snapshot, deleted_by, deleted_at FROM qr_deletions ORDER BY id ASC'
        )
        .all<QrDeletionRecord>(),
    ]);
    const profileRows = (
      await Promise.all(
        qrLinks
          .filter((link) => link.destination_type === 'profile')
          .map((link) => this.getProfileByQrId(link.id))
      )
    ).filter((profile): profile is ProfileSummary => profile !== null);

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '0005_qr_deletions',
      storage: this.storageEngine,
      tables: {
        qr_links: qrLinks,
        qr_daily_stats: dailyStats,
        qr_changes: changes,
        profiles: profileRows,
        qr_deletions: deletions,
      },
    };
  }

  private normalizeClientSummary(row: Record<string, unknown>): ClientAccountSummary {
    return {
      id: Number(row.id),
      name: String(row.name ?? ''),
      email: String(row.email ?? ''),
      status: row.status === 'disabled' ? 'disabled' : 'active',
      notes: typeof row.notes === 'string' ? row.notes : null,
      qr_count: Number(row.qr_count ?? 0),
      active_qr_count: Number(row.active_qr_count ?? 0),
      unassigned_qr_count: Number(row.unassigned_qr_count ?? 0),
      total_scans: Number(row.total_scans ?? 0),
      pending_requests: Number(row.pending_requests ?? 0),
      created_at: String(row.created_at ?? ''),
      updated_at: String(row.updated_at ?? ''),
    };
  }

  async listClients(): Promise<ClientAccountSummary[]> {
    await this.ensureClientSchema();
    const { results } = await this.db
      .prepare(
        `SELECT
           c.id, c.name, c.email, c.status, c.notes, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id) AS qr_count,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id AND q.status = 'active') AS active_qr_count,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id AND q.status = 'unassigned') AS unassigned_qr_count,
           (SELECT COALESCE(SUM(q.scan_count), 0) FROM qr_links q WHERE q.owner_client_id = c.id) AS total_scans,
           (SELECT COUNT(*) FROM qr_requests r WHERE r.client_id = c.id AND r.status = 'pending') AS pending_requests
         FROM client_accounts c
         ORDER BY c.id DESC`
      )
      .all<Record<string, unknown>>();
    return results.map((r) => this.normalizeClientSummary(r));
  }

  async getClientById(id: number): Promise<ClientAccountSummary | null> {
    await this.ensureClientSchema();
    const row = await this.db
      .prepare(
        `SELECT
           c.id, c.name, c.email, c.status, c.notes, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id) AS qr_count,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id AND q.status = 'active') AS active_qr_count,
           (SELECT COUNT(*) FROM qr_links q WHERE q.owner_client_id = c.id AND q.status = 'unassigned') AS unassigned_qr_count,
           (SELECT COALESCE(SUM(q.scan_count), 0) FROM qr_links q WHERE q.owner_client_id = c.id) AS total_scans,
           (SELECT COUNT(*) FROM qr_requests r WHERE r.client_id = c.id AND r.status = 'pending') AS pending_requests
         FROM client_accounts c
         WHERE c.id = ?`
      )
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? this.normalizeClientSummary(row) : null;
  }

  async getClientSessionVersion(id: number): Promise<number | null> {
    await this.ensureClientSchema();
    const row = await this.db
      .prepare('SELECT session_version FROM client_accounts WHERE id = ?')
      .bind(id)
      .first<{ session_version: number }>();
    return row ? Number(row.session_version) : null;
  }

  async getClientAuthByEmail(email: string): Promise<ClientAccountInternal | null> {
    await this.ensureClientSchema();
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    return this.db
      .prepare(
        'SELECT id, name, email, password_hash, status, notes, session_version, created_at, updated_at FROM client_accounts WHERE lower(email) = lower(?) LIMIT 1'
      )
      .bind(normalized)
      .first<ClientAccountInternal>();
  }

  async createClient(input: CreateClientInput): Promise<ClientAccountSummary> {
    await this.ensureClientSchema();
    const name = cleanOptionalText(input.name, 120);
    if (!name) {
      throw new Error('Enter a client or business name.');
    }
    const email = input.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid client email address.');
    }
    if (!input.passwordHash || !input.passwordHash.startsWith('pbkdf2$')) {
      throw new Error('Valid password hash is required.');
    }
    const existing = await this.getClientAuthByEmail(email);
    if (existing) {
      throw new Error(`A client account with email "${email}" already exists.`);
    }

    const now = new Date().toISOString();
    const notes = cleanOptionalText(input.notes, 400);
    const res = await this.db
      .prepare(
        `INSERT INTO client_accounts (name, email, password_hash, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?)`
      )
      .bind(name, email, input.passwordHash, notes, now, now)
      .run();

    const createdId = res.meta?.last_row_id;
    const summary =
      createdId !== undefined
        ? await this.getClientById(createdId)
        : await this.getClientAuthByEmail(email).then((c) => (c ? this.getClientById(c.id) : null));

    if (!summary) {
      throw new Error('Failed to load newly created client account.');
    }
    return summary;
  }

  async updateClient(id: number, patch: UpdateClientInput): Promise<ClientAccountSummary> {
    await this.ensureClientSchema();
    const existing = await this.db
      .prepare(
        'SELECT id, name, email, password_hash, status, notes, session_version, created_at, updated_at FROM client_accounts WHERE id = ?'
      )
      .bind(id)
      .first<ClientAccountInternal>();
    if (!existing) {
      throw new Error('Client account not found.');
    }

    let nextName = existing.name;
    if (patch.name !== undefined) {
      const cleaned = cleanOptionalText(patch.name, 120);
      if (!cleaned) throw new Error('Client name cannot be empty.');
      nextName = cleaned;
    }

    let nextEmail = existing.email;
    if (patch.email !== undefined) {
      const normalized = patch.email.trim().toLowerCase();
      if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('Enter a valid client email address.');
      }
      const conflict = await this.db
        .prepare('SELECT id FROM client_accounts WHERE lower(email) = lower(?) AND id != ? LIMIT 1')
        .bind(normalized, id)
        .first<{ id: number }>();
      if (conflict) {
        throw new Error(`Another client already uses "${normalized}".`);
      }
      nextEmail = normalized;
    }

    const nextStatus = patch.status ?? existing.status;
    if (nextStatus !== 'active' && nextStatus !== 'disabled') {
      throw new Error('Client status must be active or disabled.');
    }

    const nextNotes =
      patch.notes !== undefined ? cleanOptionalText(patch.notes, 400) : existing.notes;
    const nextHash = patch.passwordHash ?? existing.password_hash;
    const revokeSessions =
      patch.passwordHash !== undefined ||
      nextEmail !== existing.email ||
      nextStatus !== existing.status;
    const nextSessionVersion = revokeSessions
      ? existing.session_version + 1
      : existing.session_version;
    const now = new Date().toISOString();

    await this.db
      .prepare(
        `UPDATE client_accounts
         SET name = ?, email = ?, password_hash = ?, status = ?, notes = ?, session_version = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(nextName, nextEmail, nextHash, nextStatus, nextNotes, nextSessionVersion, now, id)
      .run();

    const updated = await this.getClientById(id);
    if (!updated) {
      throw new Error('Client account not found after update.');
    }
    return updated;
  }

  async assignQrsToClient(clientId: number | null, qrIds: number[]): Promise<QrLink[]> {
    await this.ensureClientSchema();
    if (clientId !== null && !(await this.getClientById(clientId))) {
      throw new Error('Client account not found.');
    }
    const uniqueIds = Array.from(new Set(qrIds.filter((n) => Number.isInteger(n) && n > 0)));
    if (uniqueIds.length === 0) return [];

    const now = new Date().toISOString();
    const statements = uniqueIds.map((qrId) =>
      this.db
        .prepare('UPDATE qr_links SET owner_client_id = ?, updated_at = ? WHERE id = ?')
        .bind(clientId, now, qrId)
    );
    await this.db.batch(statements);

    const out: QrLink[] = [];
    for (const qrId of uniqueIds) {
      const found = await this.getById(qrId);
      if (found) out.push(found);
    }
    return out;
  }

  async listQrRequests(filter?: {
    clientId?: number;
    status?: QrRequestStatus | 'all';
  }): Promise<QrRequestRecord[]> {
    await this.ensureClientSchema();
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (filter?.clientId !== undefined) {
      conditions.push('r.client_id = ?');
      bindings.push(filter.clientId);
    }
    if (filter?.status && filter.status !== 'all') {
      conditions.push('r.status = ?');
      bindings.push(filter.status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT
        r.id, r.client_id, c.name AS client_name, c.email AS client_email,
        r.requested_count, r.approved_count, r.status,
        r.client_note, r.admin_note, r.created_at, r.reviewed_at, r.reviewed_by
      FROM qr_requests r
      JOIN client_accounts c ON c.id = r.client_id
      ${where}
      ORDER BY r.id DESC`;
    const stmt = bindings.length > 0 ? this.db.prepare(sql).bind(...bindings) : this.db.prepare(sql);
    const { results } = await stmt.all<QrRequestRecord>();
    return results;
  }

  async createQrRequest(
    clientId: number,
    requestedCount: number,
    clientNote?: string | null
  ): Promise<QrRequestRecord> {
    await this.ensureClientSchema();
    const client = await this.getClientById(clientId);
    if (!client) {
      throw new Error('Client account not found.');
    }
    if (client.status !== 'active') {
      throw new Error('Suspended accounts cannot submit new QR requests.');
    }
    const count = Math.floor(requestedCount);
    if (!Number.isInteger(count) || count < 1 || count > 500) {
      throw new Error('Requested QR count must be a whole number between 1 and 500.');
    }

    const now = new Date().toISOString();
    const note = cleanOptionalText(clientNote, 500);
    const res = await this.db
      .prepare(
        `INSERT INTO qr_requests (client_id, requested_count, approved_count, status, client_note, admin_note, created_at)
         VALUES (?, ?, NULL, 'pending', ?, NULL, ?)`
      )
      .bind(clientId, count, note, now)
      .run();

    const id = res.meta?.last_row_id;
    const rows = await this.listQrRequests({ clientId });
    const created = id !== undefined ? rows.find((r) => r.id === id) : rows[0];
    if (!created) {
      throw new Error('Failed to load newly created QR request.');
    }
    return created;
  }

  async reviewQrRequest(
    requestId: number,
    decision: ReviewQrRequestInput,
    reviewedBy: string
  ): Promise<{ request: QrRequestRecord; assignedQrs: QrLink[] }> {
    await this.ensureClientSchema();
    const existing = await this.db
      .prepare(
        `SELECT r.id, r.client_id, c.name AS client_name, c.email AS client_email,
                r.requested_count, r.approved_count, r.status,
                r.client_note, r.admin_note, r.created_at, r.reviewed_at, r.reviewed_by
         FROM qr_requests r
         JOIN client_accounts c ON c.id = r.client_id
         WHERE r.id = ?`
      )
      .bind(requestId)
      .first<QrRequestRecord>();

    if (!existing) {
      throw new Error('QR request not found.');
    }
    if (existing.status !== 'pending') {
      throw new Error('This QR request has already been reviewed.');
    }

    const now = new Date().toISOString();
    const adminNote = cleanOptionalText(decision.adminNote, 500);

    if (decision.action === 'reject') {
      const updateRes = await this.db
        .prepare(
          `UPDATE qr_requests
           SET status = 'rejected', approved_count = 0, admin_note = ?, reviewed_at = ?, reviewed_by = ?
           WHERE id = ? AND status = 'pending'`
        )
        .bind(adminNote, now, reviewedBy, requestId)
        .run();
      if (updateRes.meta?.changes === 0) {
        throw new Error('This QR request has already been reviewed.');
      }
      const updated = (await this.listQrRequests({ clientId: existing.client_id })).find(
        (r) => r.id === requestId
      );
      if (!updated) throw new Error('Failed to reload reviewed request.');
      return { request: updated, assignedQrs: [] };
    }

    const approvedCount = Math.floor(decision.approvedCount ?? existing.requested_count);
    if (!Number.isInteger(approvedCount) || approvedCount < 1 || approvedCount > 500) {
      throw new Error('Approved QR count must be a whole number between 1 and 500.');
    }

    const mode = decision.fulfillMode ?? 'generate';
    let existingChosenIds: number[] = [];

    if (mode === 'existing') {
      const { results: available } = await this.db
        .prepare(
          `SELECT id FROM qr_links
           WHERE owner_client_id IS NULL AND status = 'unassigned'
           ORDER BY id ASC
           LIMIT ?`
        )
        .bind(approvedCount)
        .all<{ id: number }>();
      if (available.length < approvedCount) {
        throw new Error(
          `Only ${available.length} unowned unassigned QR code${available.length === 1 ? '' : 's'} available in inventory. Switch to Generate New or lower the approved quantity.`
        );
      }
      existingChosenIds = available.map((a) => a.id);
    }

    // Atomically lock request from 'pending' -> 'approved' before creating/assigning QRs
    const lockRes = await this.db
      .prepare(
        `UPDATE qr_requests
         SET status = 'approved', approved_count = ?, admin_note = ?, reviewed_at = ?, reviewed_by = ?
         WHERE id = ? AND status = 'pending'`
      )
      .bind(approvedCount, adminNote, now, reviewedBy, requestId)
      .run();

    if (lockRes.meta?.changes === 0) {
      throw new Error('This QR request has already been reviewed.');
    }

    let assignedQrs: QrLink[] = [];
    if (mode === 'existing') {
      assignedQrs = await this.assignQrsToClient(existing.client_id, existingChosenIds);
    } else {
      const labelPrefix = decision.labelPrefix?.trim() || existing.client_name;
      const serialPrefix = decision.serialPrefix?.trim() || undefined;
      let remaining = approvedCount;
      let seqOffset = 1;
      while (remaining > 0) {
        const chunk = Math.min(100, remaining);
        const batch = await this.createBulk({
          count: chunk,
          serialPrefix,
          startSequence: seqOffset,
          labelPrefix,
          ownerClientId: existing.client_id,
        });
        assignedQrs.push(...batch);
        remaining -= chunk;
        seqOffset += chunk;
      }
    }

    const updated = (await this.listQrRequests({ clientId: existing.client_id })).find(
      (r) => r.id === requestId
    );
    if (!updated) throw new Error('Failed to reload approved request.');
    return { request: updated, assignedQrs };
  }
}
