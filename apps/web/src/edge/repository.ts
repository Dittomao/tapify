import type {
  OverviewResponse,
  QrChange,
  QrDailyStat,
  QrDetailResponse,
  QrLink,
  QrStatus,
} from '@tapify/core';

export interface CreateQrInput {
  label?: string | null;
  serial?: string | null;
  destinationUrl?: string | null;
  code?: string | null;
}

export interface BulkCreateQrInput {
  count: number;
  serialPrefix?: string;
  startSequence?: number;
  labelPrefix?: string;
}

export interface UpdateQrInput {
  label?: string | null;
  serial?: string | null;
  destinationUrl?: string | null;
}

export interface TapifyBackupPayload {
  exportedAt: string;
  schemaVersion: '0001_init';
  storage: 'd1' | 'memory';
  tables: {
    qr_links: QrLink[];
    qr_daily_stats: QrDailyStat[];
    qr_changes: QrChange[];
  };
}

/**
 * Database-agnostic async repository contract matching migrations/0001_init.sql.
 * Implemented by D1QrRepository (Cloudflare Workers + D1) and TapifyStore (local preview & tests).
 */
export interface QrRepository {
  readonly storageEngine: 'd1' | 'memory';
  ping(): Promise<boolean>;
  listLinks(filter?: { q?: string; status?: QrStatus | 'all' }): Promise<QrLink[]>;
  getById(id: number): Promise<QrLink | null>;
  getByCode(rawCode: string): Promise<QrLink | null>;
  createQr(input: CreateQrInput, changedBy: string): Promise<QrLink>;
  createBulk(input: BulkCreateQrInput): Promise<QrLink[]>;
  updateQr(id: number, patch: UpdateQrInput, changedBy: string): Promise<QrLink>;
  activateByCode(
    rawCode: string,
    destinationUrl: string,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink>;
  updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink>;
  recordScan(id: number, now?: Date): Promise<void>;
  getDetail(id: number, days?: number): Promise<QrDetailResponse | null>;
  getOverview(seriesDays?: number): Promise<OverviewResponse>;
  exportBackup(): Promise<TapifyBackupPayload>;
}
