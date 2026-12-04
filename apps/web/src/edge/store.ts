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
  type ProfileSummary,
  type QrAnalyticsSummary,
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

interface StoredQrRequest {
  id: number;
  client_id: number;
  requested_count: number;
  approved_count: number | null;
  status: QrRequestStatus;
  client_note: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
}

interface StoredProfile extends ProfileSummary {
  avatar_data: string | null;
  avatar_mime: string | null;
}

/**
 * Local in-memory implementation of QrRepository mirroring migrations/0001_init.sql
 * and migrations/0002_client_accounts.sql for preview and automated tests.
 */
export class TapifyStore implements QrRepository {
  readonly storageEngine = 'memory' as const;
  private nextQrId = 1;
  private nextChangeId = 1;
  private nextClientId = 1;
  private nextRequestId = 1;
  private nextProfileId = 1;
  private nextProfileLinkId = 1;
  private links = new Map<number, QrLink>();
  private codeIndex = new Map<string, number>();
  private dailyStats = new Map<string, QrDailyStat>(); // key: `${qrId}:${day}`
  private changes: QrChange[] = [];
  private clients = new Map<number, ClientAccountInternal>();
  private clientEmailIndex = new Map<string, number>();
  private requests = new Map<number, StoredQrRequest>();
  private profiles = new Map<number, StoredProfile>(); // key: qr_id
  private deletions: QrDeletionRecord[] = [];
  private nextDeletionId = 1;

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
      serial: string | null;
      label: string | null;
      batchId?: string | null;
      batchName?: string | null;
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
        label: null,
        batchId: 'BCH-STAR',
        batchName: 'Starter Stock Batch',
        destinationUrl: null,
        status: 'unassigned',
        daysOld: 5,
        dailyCurve: [],
      },
      {
        code: '7K2M9Q',
        serial: 'TPF-0007',
        label: null,
        batchId: 'BCH-STAR',
        batchName: 'Starter Stock Batch',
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
        batch_id: item.batchId ?? null,
        batch_name: item.batchName ?? null,
        destination_url: item.destinationUrl,
        status: item.status,
        destination_type: 'redirect',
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
      if (this.deletions.some((record) => record.code === normalized)) {
        throw new Error(`Code "${normalized}" was deleted and cannot be reused.`);
      }
      return normalized;
    }

    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateCode(6);
      if (
        !this.codeIndex.has(candidate) &&
        !this.deletions.some((record) => record.code === candidate)
      ) {
        return candidate;
      }
    }
    throw new Error('Could not generate a unique code. Try again.');
  }

  private enrichLink(link: QrLink): QrLink {
    const ownerId = link.owner_client_id ?? null;
    const ownerName = ownerId !== null ? (this.clients.get(ownerId)?.name ?? null) : null;
    return {
      ...link,
      owner_client_id: ownerId,
      owner_client_name: ownerName,
    };
  }

  async listLinks(filter?: {
    q?: string;
    status?: QrStatus | 'all';
    ownerClientId?: number | 'unowned';
  }): Promise<QrLink[]> {
    const query = filter?.q?.trim().toLowerCase() ?? '';
    const status = filter?.status ?? 'all';
    const ownerFilter = filter?.ownerClientId;

    return Array.from(this.links.values())
      .filter((link) => {
        if (status !== 'all' && link.status !== status) return false;
        if (ownerFilter === 'unowned' && link.owner_client_id != null) return false;
        if (typeof ownerFilter === 'number' && link.owner_client_id !== ownerFilter) return false;
        if (!query) return true;
        const ownerName = link.owner_client_id
          ? (this.clients.get(link.owner_client_id)?.name?.toLowerCase() ?? '')
          : '';
        return (
          link.code.toLowerCase().includes(query) ||
          (link.serial?.toLowerCase().includes(query) ?? false) ||
          (link.batch_id?.toLowerCase().includes(query) ?? false) ||
          (link.batch_name?.toLowerCase().includes(query) ?? false) ||
          (link.label?.toLowerCase().includes(query) ?? false) ||
          (link.destination_url?.toLowerCase().includes(query) ?? false) ||
          ownerName.includes(query)
        );
      })
      .sort((a, b) => b.id - a.id)
      .map((l) => this.enrichLink(l));
  }

  async getById(id: number): Promise<QrLink | null> {
    const found = this.links.get(id);
    return found ? this.enrichLink(found) : null;
  }

  async getByCode(rawCode: string): Promise<QrLink | null> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    if (id === undefined) return null;
    const found = this.links.get(id);
    return found ? this.enrichLink(found) : null;
  }

  async createQr(input: CreateQrInput, changedBy: string): Promise<QrLink> {
    const code = this.allocateUniqueCode(input.code);
    const label = cleanOptionalText(input.label, 120);
    const serial = cleanOptionalText(input.serial, 40);
    const batchId = cleanOptionalText(input.batchId, 32);
    const batchName = cleanOptionalText(input.batchName, 80);

    if (serial && this.isSerialTaken(serial)) {
      throw new Error(`Serial "${serial}" is already assigned to another QR code.`);
    }

    let ownerClientId: number | null = null;
    if (input.ownerClientId !== undefined && input.ownerClientId !== null) {
      if (!this.clients.has(input.ownerClientId)) {
        throw new Error('Selected client account was not found.');
      }
      ownerClientId = input.ownerClientId;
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
      batch_id: batchId,
      batch_name: batchName,
      destination_url: normalizedDestination,
      status,
      destination_type: 'redirect',
      redirect_mode: 'direct',
      scan_count: 0,
      last_scan_at: null,
      created_at: now,
      activated_at: status === 'active' ? now : null,
      updated_at: now,
      owner_client_id: ownerClientId,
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

    return this.enrichLink(record);
  }

  async createBulk(input: BulkCreateQrInput): Promise<QrLink[]> {
    const count = Math.floor(input.count);
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      throw new Error('Bulk count must be between 1 and 100.');
    }

    const ownerClientId = input.ownerClientId ?? null;
    if (ownerClientId !== null && !this.clients.has(ownerClientId)) {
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
      const label =
        labelPrefix && !input.batchName
          ? `${labelPrefix} #${String(i + 1).padStart(2, '0')}`
          : null;
      created.push(
        await this.createQr(
          {
            serial,
            label,
            batchId,
            batchName,
            destinationUrl: null,
            ownerClientId,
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
          throw new Error('Active QR codes require a valid https:// destination URL. Disable or reset the card instead.');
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

    const updated: QrLink = {
      ...existing,
      label: nextLabel,
      serial: nextSerial,
      destination_url: nextDestination,
      destination_type: nextDestinationType,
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
        change_kind: 'destination',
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
      destination_type: 'redirect',
      status: 'active',
      activated_at: now,
      updated_at: now,
    };

    this.links.set(id, updated);
    // A new first scan replaces any content left from a reset card.
    this.profiles.delete(id);
    this.changes.push({
      id: this.nextChangeId++,
      qr_id: id,
      old_url: null,
      new_url: check.normalizedUrl,
      changed_by: changedBy,
      changed_at: now,
      change_kind: 'destination',
    });

    return { ...updated };
  }

  async updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink> {
    const existing = this.links.get(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }

    const profile = this.profiles.get(id);
    const hasValidProfile = Boolean(
      profile && profile.display_name.trim() && profile.links.some((link) => link.visible)
    );
    const hasValidDest =
      existing.destination_type === 'profile'
        ? hasValidProfile
        : Boolean(existing.destination_url) &&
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

  async getProfileByQrId(qrId: number): Promise<ProfileSummary | null> {
    const profile = this.profiles.get(qrId);
    return profile ? this.copyProfile(profile) : null;
  }

  async getProfileByCode(rawCode: string): Promise<ProfileSummary | null> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    return id === undefined ? null : this.getProfileByQrId(id);
  }

  async getProfileAvatarByCode(rawCode: string): Promise<ProfileAvatarRecord | null> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    if (id === undefined) return null;
    const link = this.links.get(id);
    if (!link || link.destination_type !== 'profile' || link.status !== 'active') return null;
    const profile = this.profiles.get(id);
    if (!profile?.avatar_data || !profile.avatar_mime) return null;
    return {
      data: profile.avatar_data,
      mime: profile.avatar_mime,
      updated_at: profile.updated_at,
    };
  }

  async saveProfile(
    qrId: number,
    profile: NormalizedProfile,
    changedBy: string,
    activateIfUnassigned = true
  ): Promise<ProfileSummary> {
    const link = this.links.get(qrId);
    if (!link) throw new Error('QR code not found.');

    const now = new Date().toISOString();
    const existing = this.profiles.get(qrId);
    const id = existing?.id ?? this.nextProfileId++;
    const links = profile.links.map((entry) => ({
      id: this.nextProfileLinkId++,
      profile_id: id,
      kind: entry.kind,
      label: entry.label,
      url: entry.url,
      position: entry.position,
      visible: entry.visible,
      created_at: now,
      updated_at: now,
    }));

    const saved: StoredProfile = {
      id,
      qr_id: qrId,
      display_name: profile.displayName,
      headline: profile.headline,
      bio: profile.bio,
      has_avatar: profile.removeAvatar
        ? false
        : Boolean(profile.avatar || existing?.avatar_data),
      avatar_updated_at: profile.removeAvatar
        ? null
        : profile.avatar
          ? now
          : (existing?.avatar_updated_at ?? null),
      avatar_data: profile.removeAvatar
        ? null
        : (profile.avatar?.data ?? existing?.avatar_data ?? null),
      avatar_mime: profile.removeAvatar
        ? null
        : (profile.avatar?.mime ?? existing?.avatar_mime ?? null),
      links,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };

    this.profiles.set(qrId, saved);
    this.links.set(qrId, {
      ...link,
      destination_type: 'profile',
      status: activateIfUnassigned && link.status === 'unassigned' ? 'active' : link.status,
      activated_at:
        activateIfUnassigned && link.status === 'unassigned' ? now : link.activated_at,
      updated_at: now,
    });
    this.changes.push({
      id: this.nextChangeId++,
      qr_id: qrId,
      old_url: existing ? `/p/${link.code}` : link.destination_url,
      new_url: `/p/${link.code}`,
      changed_by: changedBy,
      changed_at: now,
      change_kind: 'profile',
      detail: `${profile.displayName} - ${links.length} ${links.length === 1 ? 'link' : 'links'}`,
    });

    return this.copyProfile(saved);
  }

  async activateProfileByCode(
    rawCode: string,
    profile: NormalizedProfile,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink> {
    const code = normalizeCode(rawCode);
    const id = this.codeIndex.get(code);
    if (id === undefined) throw new Error('QR code not found.');
    const existing = this.links.get(id);
    if (!existing) throw new Error('QR code not found.');
    if (existing.status !== 'unassigned') {
      throw new Error('This QR code is already activated or disabled. Edit it from the admin dashboard.');
    }

    // A reset card may still hold the previous owner's profile. Public setup
    // starts from a clean page, so an old avatar or links can never carry over.
    this.profiles.delete(id);
    await this.saveProfile(id, profile, changedBy, false);
    const now = new Date().toISOString();
    const updated: QrLink = {
      ...existing,
      label: label !== undefined ? cleanOptionalText(label, 120) : existing.label,
      destination_url: null,
      destination_type: 'profile',
      status: 'active',
      activated_at: now,
      updated_at: now,
    };
    this.links.set(id, updated);
    return { ...updated, destination_type: 'profile' };
  }

  private copyProfile(profile: StoredProfile): ProfileSummary {
    const { avatar_data: _avatarData, avatar_mime: _avatarMime, ...summary } = profile;
    return {
      ...summary,
      links: summary.links.map((link) => ({ ...link })),
    };
  }

  async deleteQr(id: number, deletedBy: string): Promise<QrLink> {
    const existing = this.links.get(id);
    if (!existing) {
      throw new Error('QR code not found.');
    }
    const profile = this.profiles.get(id);
    const deletedAt = new Date().toISOString();
    this.deletions.push({
      id: this.nextDeletionId++,
      qr_id: id,
      code: existing.code,
      serial: existing.serial,
      label: existing.label,
      snapshot: JSON.stringify({
        qr: { ...existing },
        profile: profile ? this.copyProfile(profile) : null,
      }),
      deleted_by: deletedBy,
      deleted_at: deletedAt,
    });
    this.links.delete(id);
    this.codeIndex.delete(existing.code);
    this.profiles.delete(id);
    this.changes = this.changes.filter((change) => change.qr_id !== id);
    for (const key of [...this.dailyStats.keys()]) {
      if (key.startsWith(`${id}:`)) this.dailyStats.delete(key);
    }
    return { ...existing };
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

    return {
      qr,
      analytics,
      changes,
      profile: this.profiles.get(id) ? this.copyProfile(this.profiles.get(id)!) : null,
    };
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

  async getOverview(seriesDays = 14, ownerClientId?: number): Promise<OverviewResponse> {
    const all = Array.from(this.links.values()).filter((l) =>
      ownerClientId === undefined ? true : l.owner_client_id === ownerClientId
    );
    const ownedIds = ownerClientId === undefined ? null : new Set(all.map((l) => l.id));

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
      if (ownedIds && !ownedIds.has(stat.qr_id)) continue;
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
      .filter((ch) => (ownedIds ? ownedIds.has(ch.qr_id) : true))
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
      schemaVersion: '0005_qr_deletions',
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
        profiles: Array.from(this.profiles.values())
          .sort((a, b) => a.qr_id - b.qr_id)
          .map((row) => this.copyProfile(row)),
        qr_deletions: this.deletions
          .slice()
          .sort((a, b) => a.id - b.id)
          .map((row) => ({ ...row })),
      },
    };
  }

  private summarizeClient(client: ClientAccountInternal): ClientAccountSummary {
    let qrCount = 0;
    let activeQrCount = 0;
    let unassignedQrCount = 0;
    let totalScans = 0;

    for (const link of this.links.values()) {
      if (link.owner_client_id === client.id) {
        qrCount++;
        if (link.status === 'active') activeQrCount++;
        if (link.status === 'unassigned') unassignedQrCount++;
        totalScans += link.scan_count;
      }
    }

    let pendingRequests = 0;
    for (const req of this.requests.values()) {
      if (req.client_id === client.id && req.status === 'pending') {
        pendingRequests++;
      }
    }

    return {
      id: client.id,
      name: client.name,
      email: client.email,
      status: client.status,
      notes: client.notes,
      qr_count: qrCount,
      active_qr_count: activeQrCount,
      unassigned_qr_count: unassignedQrCount,
      total_scans: totalScans,
      pending_requests: pendingRequests,
      created_at: client.created_at,
      updated_at: client.updated_at,
    };
  }

  private formatRequestRecord(req: StoredQrRequest): QrRequestRecord {
    const client = this.clients.get(req.client_id);
    return {
      ...req,
      client_name: client?.name ?? 'Unknown client',
      client_email: client?.email ?? '',
    };
  }

  async listClients(): Promise<ClientAccountSummary[]> {
    return Array.from(this.clients.values())
      .sort((a, b) => b.id - a.id)
      .map((c) => this.summarizeClient(c));
  }

  async getClientById(id: number): Promise<ClientAccountSummary | null> {
    const client = this.clients.get(id);
    return client ? this.summarizeClient(client) : null;
  }

  async getClientSessionVersion(id: number): Promise<number | null> {
    return this.clients.get(id)?.session_version ?? null;
  }

  async getClientAuthByEmail(email: string): Promise<ClientAccountInternal | null> {
    const normalized = email.trim().toLowerCase();
    const id = this.clientEmailIndex.get(normalized);
    if (id === undefined) return null;
    const client = this.clients.get(id);
    return client ? { ...client } : null;
  }

  async createClient(input: CreateClientInput): Promise<ClientAccountSummary> {
    const name = cleanOptionalText(input.name, 120);
    if (!name) {
      throw new Error('Enter a client or business name.');
    }
    const email = input.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid client email address.');
    }
    if (this.clientEmailIndex.has(email)) {
      throw new Error(`A client account with email "${email}" already exists.`);
    }
    if (!input.passwordHash || !input.passwordHash.startsWith('pbkdf2$')) {
      throw new Error('Valid password hash is required.');
    }

    const now = new Date().toISOString();
    const id = this.nextClientId++;
    const record: ClientAccountInternal = {
      id,
      name,
      email,
      password_hash: input.passwordHash,
      status: 'active',
      notes: cleanOptionalText(input.notes, 400),
      session_version: 1,
      created_at: now,
      updated_at: now,
    };
    this.clients.set(id, record);
    this.clientEmailIndex.set(email, id);
    return this.summarizeClient(record);
  }

  async updateClient(id: number, patch: UpdateClientInput): Promise<ClientAccountSummary> {
    const existing = this.clients.get(id);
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
      const takenBy = this.clientEmailIndex.get(normalized);
      if (takenBy !== undefined && takenBy !== id) {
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

    const updated: ClientAccountInternal = {
      ...existing,
      name: nextName,
      email: nextEmail,
      password_hash: nextHash,
      status: nextStatus,
      notes: nextNotes,
      session_version: revokeSessions ? existing.session_version + 1 : existing.session_version,
      updated_at: new Date().toISOString(),
    };

    if (nextEmail !== existing.email) {
      this.clientEmailIndex.delete(existing.email);
      this.clientEmailIndex.set(nextEmail, id);
    }
    this.clients.set(id, updated);
    return this.summarizeClient(updated);
  }

  async assignQrsToClient(clientId: number | null, qrIds: number[]): Promise<QrLink[]> {
    if (clientId !== null && !this.clients.has(clientId)) {
      throw new Error('Client account not found.');
    }
    const uniqueIds = Array.from(new Set(qrIds.filter((n) => Number.isInteger(n) && n > 0)));
    const now = new Date().toISOString();
    const updated: QrLink[] = [];

    for (const id of uniqueIds) {
      const existing = this.links.get(id);
      if (!existing) continue;
      const next: QrLink = {
        ...existing,
        owner_client_id: clientId,
        updated_at: now,
      };
      this.links.set(id, next);
      updated.push(this.enrichLink(next));
    }

    return updated;
  }

  async listQrRequests(filter?: {
    clientId?: number;
    status?: QrRequestStatus | 'all';
  }): Promise<QrRequestRecord[]> {
    const status = filter?.status ?? 'all';
    const clientId = filter?.clientId;
    return Array.from(this.requests.values())
      .filter((req) => {
        if (clientId !== undefined && req.client_id !== clientId) return false;
        if (status !== 'all' && req.status !== status) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .map((req) => this.formatRequestRecord(req));
  }

  async createQrRequest(
    clientId: number,
    requestedCount: number,
    clientNote?: string | null
  ): Promise<QrRequestRecord> {
    const client = this.clients.get(clientId);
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

    const id = this.nextRequestId++;
    const record: StoredQrRequest = {
      id,
      client_id: clientId,
      requested_count: count,
      approved_count: null,
      status: 'pending',
      client_note: cleanOptionalText(clientNote, 500),
      admin_note: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
    };
    this.requests.set(id, record);
    return this.formatRequestRecord(record);
  }

  async reviewQrRequest(
    requestId: number,
    decision: ReviewQrRequestInput,
    reviewedBy: string
  ): Promise<{ request: QrRequestRecord; assignedQrs: QrLink[] }> {
    const existing = this.requests.get(requestId);
    if (!existing) {
      throw new Error('QR request not found.');
    }
    if (existing.status !== 'pending') {
      throw new Error('This QR request has already been reviewed.');
    }

    const client = this.clients.get(existing.client_id);
    if (!client) {
      throw new Error('Client account no longer exists.');
    }

    const now = new Date().toISOString();
    const adminNote = cleanOptionalText(decision.adminNote, 500);

    if (decision.action === 'reject') {
      const updated: StoredQrRequest = {
        ...existing,
        status: 'rejected',
        approved_count: 0,
        admin_note: adminNote,
        reviewed_at: now,
        reviewed_by: reviewedBy,
      };
      this.requests.set(requestId, updated);
      return { request: this.formatRequestRecord(updated), assignedQrs: [] };
    }

    const approvedCount = Math.floor(decision.approvedCount ?? existing.requested_count);
    if (!Number.isInteger(approvedCount) || approvedCount < 1 || approvedCount > 500) {
      throw new Error('Approved QR count must be a whole number between 1 and 500.');
    }

    const mode = decision.fulfillMode ?? 'generate';
    let assignedQrs: QrLink[] = [];

    if (mode === 'existing') {
      const available = Array.from(this.links.values())
        .filter((l) => l.owner_client_id == null && l.status === 'unassigned')
        .sort((a, b) => a.id - b.id);
      if (available.length < approvedCount) {
        throw new Error(
          `Only ${available.length} unowned unassigned QR code${available.length === 1 ? '' : 's'} available in inventory. Switch to Generate New or lower the approved quantity.`
        );
      }
      const chosenIds = available.slice(0, approvedCount).map((l) => l.id);
      assignedQrs = await this.assignQrsToClient(client.id, chosenIds);
    } else {
      const labelPrefix = decision.labelPrefix?.trim() || client.name;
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
          ownerClientId: client.id,
        });
        assignedQrs.push(...batch);
        remaining -= chunk;
        seqOffset += chunk;
      }
    }

    const updated: StoredQrRequest = {
      ...existing,
      status: 'approved',
      approved_count: approvedCount,
      admin_note: adminNote,
      reviewed_at: now,
      reviewed_by: reviewedBy,
    };
    this.requests.set(requestId, updated);
    return { request: this.formatRequestRecord(updated), assignedQrs };
  }
}
