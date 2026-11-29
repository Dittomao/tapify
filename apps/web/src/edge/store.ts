import {
  canTransitionStatus,
  formatSerial,
  generateCode,
  isValidCode,
  normalizeCode,
  validateDestinationUrl,
  type DailySeriesPoint,
  type OverviewResponse,
  type QrAnalyticsSummary,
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

export type { BulkCreateQrInput, CreateQrInput, UpdateQrInput };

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
 * Local in-memory implementation of QrRepository mirroring migrations/0001_init.sql
 * (`qr_links`, `qr_daily_stats`, `qr_changes`) for preview and automated tests.
 */
export class TapifyStore implements QrRepository {
  readonly storageEngine = 'memory' as const;
  private nextQrId = 1;
  private nextChangeId = 1;
  private links = new Map<number, QrLink>();
  private codeIndex = new Map<string, number>();
  private dailyStats = new Map<string, QrDailyStat>(); // key: `${qrId}:${day}`
  private changes: QrChange[] = [];

  constructor(options: { seed?: boolean } = { seed: true }) {
    if (options.seed !== false) {
      this.seedInitialData();
    }
  }

  async ping(): Promise<boolean> {
    return true;
  }

  private seedInitialData(): void {
    const now = new Date();
    const seeded: Array<{
      code: string;
      serial: string;
      label: string;
      destinationUrl: string | null;
      status: QrStatus;
      daysOld: number;
      dailyCurve: number[];
      changes?: Array<{ oldUrl: string | null; newUrl: string; daysAgo: number }>;
    }> = [
      {
        code: 'B4C7F8',
        serial: 'TPF-0001',
        label: 'Autumn Pop-Up Stand — Retired',
        destinationUrl: 'https://events.example.com/autumn-2026',
        status: 'disabled',
        daysOld: 34,
        dailyCurve: [7, 6, 5, 8, 6, 5, 4, 0, 0, 0, 0, 0, 0, 0],
        changes: [
          { oldUrl: null, newUrl: 'https://events.example.com/autumn-2026', daysAgo: 33 },
        ],
      },
      {
        code: 'D6H2J9',
        serial: 'TPF-0002',
        label: 'Atelier Loom — Window Display',
        destinationUrl: 'https://atelierloom.example.com/catalog',
        status: 'active',
        daysOld: 26,
        dailyCurve: [3, 5, 4, 6, 3, 5, 7, 4, 5, 6, 4, 5, 3, 3],
        changes: [
          { oldUrl: null, newUrl: 'https://atelierloom.example.com/catalog', daysAgo: 25 },
        ],
      },
      {
        code: 'M5T8X4',
        serial: 'TPF-0003',
        label: 'Verve Pilates Studio — Reception',
        destinationUrl: 'https://vervepilates.example.com/book',
        status: 'active',
        daysOld: 22,
        dailyCurve: [4, 7, 6, 8, 9, 5, 6, 8, 7, 10, 6, 8, 7, 5],
        changes: [
          { oldUrl: null, newUrl: 'https://vervepilates.example.com/schedule', daysAgo: 21 },
          {
            oldUrl: 'https://vervepilates.example.com/schedule',
            newUrl: 'https://vervepilates.example.com/book',
            daysAgo: 4,
          },
        ],
      },
      {
        code: 'V3P9W6',
        serial: 'TPF-0004',
        label: 'Kora Coffee Roasters — Counter',
        destinationUrl: 'https://instagram.com/koracoffeeroasters',
        status: 'active',
        daysOld: 18,
        dailyCurve: [11, 14, 16, 12, 19, 22, 18, 15, 13, 17, 16, 14, 19, 12],
        changes: [
          { oldUrl: null, newUrl: 'https://instagram.com/koracoffeeroasters', daysAgo: 17 },
        ],
      },
      {
        code: 'K8R4N2',
        serial: 'TPF-0005',
        label: 'Sharma Dental — Front Desk',
        destinationUrl: 'https://g.page/r/sharma-dental/review',
        status: 'active',
        daysOld: 14,
        dailyCurve: [6, 9, 8, 12, 11, 7, 14, 10, 13, 15, 9, 11, 14, 9],
        changes: [
          { oldUrl: null, newUrl: 'https://sharmadental.example.com', daysAgo: 13 },
          {
            oldUrl: 'https://sharmadental.example.com',
            newUrl: 'https://g.page/r/sharma-dental/review',
            daysAgo: 6,
          },
        ],
      },
      {
        code: '9M4P2X',
        serial: 'TPF-0006',
        label: 'Batch #1 — Unassigned Card 06',
        destinationUrl: null,
        status: 'unassigned',
        daysOld: 5,
        dailyCurve: [],
      },
      {
        code: '7K2M9Q',
        serial: 'TPF-0007',
        label: 'Batch #1 — Unassigned Card 07',
        destinationUrl: null,
        status: 'unassigned',
        daysOld: 4,
        dailyCurve: [],
      },
    ];

    for (const item of seeded) {
      const id = this.nextQrId++;
      const createdAt = daysAgo(item.daysOld, now).toISOString();
      const totalScans = item.dailyCurve.reduce((sum, n) => sum + n, 0);
      const lastScanIdx = item.dailyCurve.reduce((last, count, idx) => (count > 0 ? idx : last), -1);
      const lastScanAt =
        lastScanIdx >= 0
          ? daysAgo(item.dailyCurve.length - 1 - lastScanIdx, now).toISOString()
          : null;
      const activatedAt =
        item.status !== 'unassigned'
          ? daysAgo(Math.max(0, item.daysOld - 1), now).toISOString()
          : null;

      const record: QrLink = {
        id,
        code: item.code,
        serial: item.serial,
        label: item.label,
        destination_url: item.destinationUrl,
        status: item.status,
        redirect_mode: 'direct',
        scan_count: totalScans,
        last_scan_at: lastScanAt,
        created_at: createdAt,
        activated_at: activatedAt,
        updated_at: lastScanAt ?? createdAt,
      };

      this.links.set(id, record);
      this.codeIndex.set(record.code, id);

      item.dailyCurve.forEach((scans, idx) => {
        if (scans > 0) {
          const day = toUtcDay(daysAgo(item.dailyCurve.length - 1 - idx, now));
          this.dailyStats.set(`${id}:${day}`, { qr_id: id, day, scans });
        }
      });

      for (const ch of item.changes ?? []) {
        this.changes.push({
          id: this.nextChangeId++,
          qr_id: id,
          old_url: ch.oldUrl,
          new_url: ch.newUrl,
          changed_by: 'admin',
          changed_at: daysAgo(ch.daysAgo, now).toISOString(),
        });
      }
    }
  }

  private isSerialTaken(serial: string, excludeId?: number): boolean {
    const normalized = serial.trim().toLowerCase();
    for (const link of this.links.values()) {
      if (link.id !== excludeId && link.serial && link.serial.toLowerCase() === normalized) {
        return true;
      }
    }
    return false;
  }

  private allocateUniqueCode(preferred?: string | null): string {
    if (preferred && preferred.trim()) {
      const normalized = normalizeCode(preferred);
      if (!isValidCode(normalized)) {
        throw new Error('Code must be 4–16 alphanumeric characters.');
      }
      if (this.codeIndex.has(normalized)) {
        throw new Error(`Code "${normalized}" already exists.`);
      }
      return normalized;
    }

    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateCode(6);
      if (!this.codeIndex.has(candidate)) {
        return candidate;
      }
    }
    throw new Error('Could not generate a unique code. Try again.');
  }

  async listLinks(filter?: { q?: string; status?: QrStatus | 'all' }): Promise<QrLink[]> {
    const query = filter?.q?.trim().toLowerCase() ?? '';
    const status = filter?.status ?? 'all';

    return Array.from(this.links.values())
      .filter((link) => {
        if (status !== 'all' && link.status !== status) return false;
        if (!query) return true;
        return (
          link.code.toLowerCase().includes(query) ||
          (link.serial?.toLowerCase().includes(query) ?? false) ||
          (link.label?.toLowerCase().includes(query) ?? false) ||
          (link.destination_url?.toLowerCase().includes(query) ?? false)
        );
      })
      .sort((a, b) => b.id - a.id)
      .map((l) => ({ ...l }));
  }

  async getById(id: number): Promise<QrLink | null> {
    const found = this.links.get(id);
    return found ? { ...found } : null;
  }

  async getByCode(rawCode: string): Promise<QrLink | null> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    if (id === undefined) return null;
    const found = this.links.get(id);
    return found ? { ...found } : null;
  }

  async createQr(input: CreateQrInput, changedBy: string): Promise<QrLink> {
    const code = this.allocateUniqueCode(input.code);
    const label = cleanOptionalText(input.label, 120);
    const serial = cleanOptionalText(input.serial, 40);

    if (serial && this.isSerialTaken(serial)) {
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
    const id = this.nextQrId++;
    const record: QrLink = {
      id,
      code,
      serial,
      label,
      destination_url: normalizedDestination,
      status,
      redirect_mode: 'direct',
      scan_count: 0,
      last_scan_at: null,
      created_at: now,
      activated_at: status === 'active' ? now : null,
      updated_at: now,
    };

    this.links.set(id, record);
    this.codeIndex.set(code, id);

    if (normalizedDestination) {
      this.changes.push({
        id: this.nextChangeId++,
        qr_id: id,
        old_url: null,
        new_url: normalizedDestination,
        changed_by: changedBy,
        changed_at: now,
      });
    }

    return { ...record };
  }

  async createBulk(input: BulkCreateQrInput): Promise<QrLink[]> {
    const count = Math.floor(input.count);
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      throw new Error('Bulk count must be between 1 and 100.');
    }

    const serialPrefix = input.serialPrefix?.trim() ?? '';
    const labelPrefix = input.labelPrefix?.trim() ?? '';
    let seq = Math.max(1, Math.floor(input.startSequence ?? 1));

    const plannedSerials: Array<string | null> = [];
    for (let i = 0; i < count; i++) {
      if (!serialPrefix) {
        plannedSerials.push(null);
        continue;
      }
      while (this.isSerialTaken(formatSerial(serialPrefix, seq))) {
        seq++;
      }
      plannedSerials.push(formatSerial(serialPrefix, seq));
      seq++;
    }

    const created: QrLink[] = [];
    for (let i = 0; i < count; i++) {
      const serial = plannedSerials[i] ?? null;
      const label = labelPrefix ? `${labelPrefix} #${String(i + 1).padStart(2, '0')}` : null;
      created.push(
        await this.createQr(
          {
            serial,
            label,
            destinationUrl: null,
          },
          'admin'
        )
      );
    }

    return created;
  }

  async updateQr(id: number, patch: UpdateQrInput, changedBy: string): Promise<QrLink> {
    const existing = this.links.get(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    const nextLabel = patch.label !== undefined ? cleanOptionalText(patch.label, 120) : existing.label;
    const nextSerial = patch.serial !== undefined ? cleanOptionalText(patch.serial, 40) : existing.serial;

    if (nextSerial && this.isSerialTaken(nextSerial, id)) {
      throw new Error(`Serial "${nextSerial}" is already assigned to another QR code.`);
    }

    let nextDestination = existing.destination_url;
    let nextStatus = existing.status;
    let nextActivatedAt = existing.activated_at;

    if (patch.destinationUrl !== undefined) {
      const trimmed = (patch.destinationUrl ?? '').trim();
      if (!trimmed) {
        if (existing.status === 'active') {
          throw new Error('Active QR codes require a valid https:// destination URL. Disable or reset the card instead.');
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

    const updated: QrLink = {
      ...existing,
      label: nextLabel,
      serial: nextSerial,
      destination_url: nextDestination,
      status: nextStatus,
      activated_at: nextActivatedAt,
      updated_at: now,
    };

    this.links.set(id, updated);

    if (destinationChanged) {
      this.changes.push({
        id: this.nextChangeId++,
        qr_id: id,
        old_url: existing.destination_url,
        new_url: nextDestination,
        changed_by: changedBy,
        changed_at: now,
      });
    }

    return { ...updated };
  }

  async activateByCode(
    rawCode: string,
    destinationUrl: string,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    if (id === undefined) {
      throw new Error('QR code not found.');
    }

    const existing = this.links.get(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    if (existing.status !== 'unassigned') {
      throw new Error('This QR code is already activated or disabled. Edit it from the admin dashboard.');
    }

    const check = validateDestinationUrl(destinationUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new Error(check.error ?? 'Invalid destination URL.');
    }

    const now = new Date().toISOString();
    const updated: QrLink = {
      ...existing,
      label: label !== undefined ? cleanOptionalText(label, 120) : existing.label,
      destination_url: check.normalizedUrl,
      status: 'active',
      activated_at: now,
      updated_at: now,
    };

    this.links.set(id, updated);
    this.changes.push({
      id: this.nextChangeId++,
      qr_id: id,
      old_url: null,
      new_url: check.normalizedUrl,
      changed_by: changedBy,
      changed_at: now,
    });

    return { ...updated };
  }

  async updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink> {
    const existing = this.links.get(id);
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

    const updated: QrLink = {
      ...existing,
      status: targetStatus,
      destination_url: nextDest,
      activated_at:
        isReset
          ? null
          : targetStatus === 'active'
            ? (existing.activated_at ?? now)
            : existing.activated_at,
      updated_at: now,
    };

    this.links.set(id, updated);

    if (isReset && existing.destination_url !== null) {
      this.changes.push({
        id: this.nextChangeId++,
        qr_id: id,
        old_url: existing.destination_url,
        new_url: null,
        changed_by: changedBy,
        changed_at: now,
      });
    }

    return { ...updated };
  }

  async recordScan(id: number, now = new Date()): Promise<void> {
    const existing = this.links.get(id);
    if (!existing) return;

    const iso = now.toISOString();
    const day = toUtcDay(now);

    this.links.set(id, {
      ...existing,
      scan_count: existing.scan_count + 1,
      last_scan_at: iso,
    });

    const key = `${id}:${day}`;
    const stat = this.dailyStats.get(key);
    this.dailyStats.set(key, {
      qr_id: id,
      day,
      scans: (stat?.scans ?? 0) + 1,
    });
  }

  async getDetail(id: number, days = 14): Promise<QrDetailResponse | null> {
    const qr = await this.getById(id);
    if (!qr) return null;

    const analytics = this.computeQrAnalytics(id, qr.scan_count, days);
    const changes = this.changes
      .filter((c) => c.qr_id === id)
      .sort((a, b) => b.id - a.id)
      .map((c) => ({ ...c }));

    return { qr, analytics, changes };
  }

  private computeQrAnalytics(qrId: number, total: number, seriesDays = 14): QrAnalyticsSummary {
    const now = new Date();
    const todayKey = toUtcDay(now);
    const cutoff7 = toUtcDay(daysAgo(6, now));
    const cutoff30 = toUtcDay(daysAgo(29, now));

    let today = 0;
    let last7Days = 0;
    let last30Days = 0;

    for (const stat of this.dailyStats.values()) {
      if (stat.qr_id !== qrId) continue;
      if (stat.day === todayKey) today += stat.scans;
      if (stat.day >= cutoff7) last7Days += stat.scans;
      if (stat.day >= cutoff30) last30Days += stat.scans;
    }

    const daily: DailySeriesPoint[] = [];
    for (let offset = seriesDays - 1; offset >= 0; offset--) {
      const day = toUtcDay(daysAgo(offset, now));
      const stat = this.dailyStats.get(`${qrId}:${day}`);
      daily.push({ day, scans: stat?.scans ?? 0 });
    }

    return { total, today, last7Days, last30Days, daily };
  }

  async getOverview(seriesDays = 14): Promise<OverviewResponse> {
    const all = Array.from(this.links.values());
    const counts = {
      total: all.length,
      active: all.filter((l) => l.status === 'active').length,
      unassigned: all.filter((l) => l.status === 'unassigned').length,
      disabled: all.filter((l) => l.status === 'disabled').length,
    };

    const now = new Date();
    const todayKey = toUtcDay(now);
    const cutoff7 = toUtcDay(daysAgo(6, now));
    const cutoff30 = toUtcDay(daysAgo(29, now));

    const totalScans = all.reduce((sum, l) => sum + l.scan_count, 0);
    let today = 0;
    let last7Days = 0;
    let last30Days = 0;

    const byDay = new Map<string, number>();
    for (const stat of this.dailyStats.values()) {
      byDay.set(stat.day, (byDay.get(stat.day) ?? 0) + stat.scans);
      if (stat.day === todayKey) today += stat.scans;
      if (stat.day >= cutoff7) last7Days += stat.scans;
      if (stat.day >= cutoff30) last30Days += stat.scans;
    }

    const daily: DailySeriesPoint[] = [];
    for (let offset = seriesDays - 1; offset >= 0; offset--) {
      const day = toUtcDay(daysAgo(offset, now));
      daily.push({ day, scans: byDay.get(day) ?? 0 });
    }

    const recentChanges = [...this.changes]
      .sort((a, b) => b.id - a.id)
      .slice(0, 8)
      .map((ch) => {
        const link = this.links.get(ch.qr_id);
        return {
          ...ch,
          code: link?.code ?? 'UNKNOWN',
          label: link?.label ?? null,
        };
      });

    return {
      counts,
      scans: {
        total: totalScans,
        today,
        last7Days,
        last30Days,
      },
      daily,
      recentChanges,
    };
  }

  async exportBackup(): Promise<TapifyBackupPayload> {
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '0001_init',
      storage: this.storageEngine,
      tables: {
        qr_links: Array.from(this.links.values())
          .sort((a, b) => a.id - b.id)
          .map((row) => ({ ...row })),
        qr_daily_stats: Array.from(this.dailyStats.values())
          .sort((a, b) => a.qr_id - b.qr_id || a.day.localeCompare(b.day))
          .map((row) => ({ ...row })),
        qr_changes: [...this.changes]
          .sort((a, b) => a.id - b.id)
          .map((row) => ({ ...row })),
      },
    };
  }
}
