import {
  canTransitionStatus,
  formatSerial,
  generateCode,
  isValidCode,
  normalizeCode,
  validateDestinationUrl,
  type DailySeriesPoint,
  type OverviewResponse,
  type QrChange,
  type QrDailyStat,
  type QrDetailResponse,
  type QrLink,
  type QrStatus,
} from '@tapify/core';
import type {
  BulkCreateQrInput,
  CreateQrInput,
  QrRepository,
  TapifyBackupPayload,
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
 * strictly against migrations/0001_init.sql using parameterized queries only.
 */
export class D1QrRepository implements QrRepository {
  readonly storageEngine = 'd1' as const;

  constructor(private readonly db: D1DatabaseLike) {}

  async ping(): Promise<boolean> {
    const row = await this.db.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return row?.ok === 1;
  }

  async listLinks(filter?: { q?: string; status?: QrStatus | 'all' }): Promise<QrLink[]> {
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (filter?.status && filter.status !== 'all') {
      conditions.push('status = ?');
      bindings.push(filter.status);
    }

    const query = filter?.q?.trim();
    if (query) {
      const pattern = `%${query}%`;
      conditions.push(
        '(code LIKE ? COLLATE NOCASE OR serial LIKE ? COLLATE NOCASE OR label LIKE ? COLLATE NOCASE OR destination_url LIKE ? COLLATE NOCASE)'
      );
      bindings.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT id, code, serial, label, destination_url, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at FROM qr_links ${whereClause} ORDER BY id DESC`;
    const stmt = bindings.length > 0 ? this.db.prepare(sql).bind(...bindings) : this.db.prepare(sql);
    const { results } = await stmt.all<QrLink>();
    return results;
  }

  async getById(id: number): Promise<QrLink | null> {
    return this.db
      .prepare(
        'SELECT id, code, serial, label, destination_url, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at FROM qr_links WHERE id = ?'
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
        'SELECT id, code, serial, label, destination_url, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at FROM qr_links WHERE code = ?'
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
      return normalized;
    }

    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateCode(6);
      const existing = await this.getByCode(candidate);
      if (!existing) {
        return candidate;
      }
    }
    throw new Error('Could not generate a unique code. Try again.');
  }

  async createQr(input: CreateQrInput, changedBy: string): Promise<QrLink> {
    const code = await this.allocateUniqueCode(input.code);
    const label = cleanOptionalText(input.label, 120);
    const serial = cleanOptionalText(input.serial, 40);

    if (serial && (await this.isSerialTaken(serial))) {
      throw new Error(`Serial "${serial}" is already assigned to another QR code.`);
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
        `INSERT INTO qr_links (code, serial, label, destination_url, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'direct', 0, NULL, ?, ?, ?)`
      )
      .bind(code, serial, label, normalizedDestination, status, now, activatedAt, now)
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
    const count = Math.floor(input.count);
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      throw new Error('Bulk count must be between 1 and 100.');
    }

    const serialPrefix = input.serialPrefix?.trim() ?? '';
    const labelPrefix = input.labelPrefix?.trim() ?? '';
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
      const label = labelPrefix ? `${labelPrefix} #${String(i + 1).padStart(2, '0')}` : null;
      created.push(await this.createQr({ serial, label, destinationUrl: null }, 'admin'));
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
    let nextStatus = existing.status;
    let nextActivatedAt = existing.activated_at;

    if (patch.destinationUrl !== undefined) {
      const trimmed = (patch.destinationUrl ?? '').trim();
      if (!trimmed) {
        if (existing.status === 'active') {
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
        if (existing.status === 'unassigned') {
          nextStatus = 'active';
          nextActivatedAt = new Date().toISOString();
        }
      }
    }

    const now = new Date().toISOString();
    const destinationChanged = existing.destination_url !== nextDestination;

    const statements: D1PreparedStatementLike[] = [
      this.db
        .prepare(
          `UPDATE qr_links
           SET label = ?, serial = ?, destination_url = ?, status = ?, activated_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(nextLabel, nextSerial, nextDestination, nextStatus, nextActivatedAt, now, id),
    ];

    if (destinationChanged) {
      statements.push(
        this.db
          .prepare(
            'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at) VALUES (?, ?, ?, ?, ?)'
          )
          .bind(id, existing.destination_url, nextDestination, changedBy, now)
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
         SET label = ?, destination_url = ?, status = 'active', activated_at = ?, updated_at = ?
         WHERE id = ? AND status = 'unassigned'`
      )
      .bind(nextLabel, check.normalizedUrl, now, now, existing.id)
      .run();

    if (updateRes.meta?.changes === 0) {
      throw new Error(
        'This QR code is already activated or disabled. Edit it from the admin dashboard.'
      );
    }

    await this.db
      .prepare(
        'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at) VALUES (?, NULL, ?, ?, ?)'
      )
      .bind(existing.id, check.normalizedUrl, changedBy, now)
      .run();

    const updated = await this.getById(existing.id);
    if (!updated) {
      throw new Error('QR code not found after activation.');
    }
    return updated;
  }

  async updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    const hasValidDest =
      Boolean(existing.destination_url) &&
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
            'INSERT INTO qr_changes (qr_id, old_url, new_url, changed_by, changed_at) VALUES (?, ?, NULL, ?, ?)'
          )
          .bind(id, existing.destination_url, changedBy, now)
      );
    }

    await this.db.batch(statements);
    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('QR code not found after status update.');
    }
    return updated;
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
          'SELECT id, qr_id, old_url, new_url, changed_by, changed_at FROM qr_changes WHERE qr_id = ? ORDER BY id DESC LIMIT 50'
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
    };
  }

  async getOverview(seriesDays = 14): Promise<OverviewResponse> {
    const now = new Date();
    const todayKey = toUtcDay(now);
    const cutoff7 = toUtcDay(daysAgo(6, now));
    const cutoff30 = toUtcDay(daysAgo(29, now));

    const [summaryRow, { results: dayRows }, { results: changeRows }] = await Promise.all([
      this.db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
             SUM(CASE WHEN status = 'unassigned' THEN 1 ELSE 0 END) AS unassigned,
             SUM(CASE WHEN status = 'disabled' THEN 1 ELSE 0 END) AS disabled,
             COALESCE(SUM(scan_count), 0) AS total_scans
           FROM qr_links`
        )
        .first<{
          total: number;
          active: number | null;
          unassigned: number | null;
          disabled: number | null;
          total_scans: number | null;
        }>(),
      this.db
        .prepare(
          'SELECT day, SUM(scans) AS scans FROM qr_daily_stats WHERE day >= ? GROUP BY day ORDER BY day ASC'
        )
        .bind(cutoff30)
        .all<{ day: string; scans: number }>(),
      this.db
        .prepare(
          `SELECT c.id, c.qr_id, c.old_url, c.new_url, c.changed_by, c.changed_at, l.code, l.label
           FROM qr_changes c
           JOIN qr_links l ON l.id = c.qr_id
           ORDER BY c.id DESC
           LIMIT 8`
        )
        .all<QrChange & { code: string; label: string | null }>(),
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
    const [{ results: qrLinks }, { results: dailyStats }, { results: changes }] = await Promise.all([
      this.db
        .prepare(
          'SELECT id, code, serial, label, destination_url, status, redirect_mode, scan_count, last_scan_at, created_at, activated_at, updated_at FROM qr_links ORDER BY id ASC'
        )
        .all<QrLink>(),
      this.db
        .prepare('SELECT qr_id, day, scans FROM qr_daily_stats ORDER BY qr_id ASC, day ASC')
        .all<QrDailyStat>(),
      this.db
        .prepare(
          'SELECT id, qr_id, old_url, new_url, changed_by, changed_at FROM qr_changes ORDER BY id ASC'
        )
        .all<QrChange>(),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '0001_init',
      storage: this.storageEngine,
      tables: {
        qr_links: qrLinks,
        qr_daily_stats: dailyStats,
        qr_changes: changes,
      },
    };
  }
}
