import type {
  ClientAccountSummary,
  ClientStatus,
  DestinationType,
  NormalizedProfile,
  OverviewResponse,
  ProfileSummary,
  QrChange,
  QrDailyStat,
  QrDeletionRecord,
  QrDetailResponse,
  QrLink,
  QrRequestRecord,
  QrRequestStatus,
  QrStatus,
} from '@tapify/core';

export interface CreateQrInput {
  label?: string | null;
  serial?: string | null;
  destinationUrl?: string | null;
  code?: string | null;
  ownerClientId?: number | null;
  batchId?: string | null;
  batchName?: string | null;
}

export interface BulkCreateQrInput {
  count: number;
  serialPrefix?: string;
  startSequence?: number;
  labelPrefix?: string;
  batchName?: string;
  ownerClientId?: number | null;
}

export interface UpdateQrInput {
  label?: string | null;
  serial?: string | null;
  destinationUrl?: string | null;
  destinationType?: DestinationType;
}

export interface ProfileAvatarRecord {
  data: string;
  mime: string;
  updated_at: string;
}

export interface ClientAccountInternal {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  status: ClientStatus;
  notes: string | null;
  session_version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateClientInput {
  name: string;
  email: string;
  passwordHash: string;
  notes?: string | null;
}

export interface UpdateClientInput {
  name?: string;
  email?: string;
  passwordHash?: string;
  status?: ClientStatus;
  notes?: string | null;
}

export interface ReviewQrRequestInput {
  action: 'approve' | 'reject';
  approvedCount?: number;
  fulfillMode?: 'generate' | 'existing';
  serialPrefix?: string;
  labelPrefix?: string;
  adminNote?: string | null;
}

export interface TapifyBackupPayload {
  exportedAt: string;
  schemaVersion: '0005_qr_deletions';
  storage: 'd1' | 'memory';
  tables: {
    qr_links: QrLink[];
    qr_daily_stats: QrDailyStat[];
    qr_changes: QrChange[];
    profiles: ProfileSummary[];
    qr_deletions: QrDeletionRecord[];
  };
}

/**
 * Database-agnostic async repository contract matching migrations/0001_init.sql
 * and migrations/0002_client_accounts.sql.
 * Implemented by D1QrRepository (Cloudflare Workers + D1) and TapifyStore (local preview & tests).
 */
export interface QrRepository {
  readonly storageEngine: 'd1' | 'memory';
  ping(): Promise<boolean>;
  listLinks(filter?: {
    q?: string;
    status?: QrStatus | 'all';
    ownerClientId?: number | 'unowned';
  }): Promise<QrLink[]>;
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
  activateProfileByCode(
    rawCode: string,
    profile: NormalizedProfile,
    label: string | null | undefined,
    changedBy: string
  ): Promise<QrLink>;
  getProfileByQrId(qrId: number): Promise<ProfileSummary | null>;
  getProfileByCode(rawCode: string): Promise<ProfileSummary | null>;
  getProfileAvatarByCode(rawCode: string): Promise<ProfileAvatarRecord | null>;
  saveProfile(
    qrId: number,
    profile: NormalizedProfile,
    changedBy: string,
    activateIfUnassigned?: boolean
  ): Promise<ProfileSummary>;
  updateStatus(id: number, targetStatus: QrStatus, changedBy: string): Promise<QrLink>;
  deleteQr(id: number, deletedBy: string): Promise<QrLink>;
  recordScan(id: number, now?: Date): Promise<void>;
  getDetail(id: number, days?: number): Promise<QrDetailResponse | null>;
  getOverview(seriesDays?: number, ownerClientId?: number): Promise<OverviewResponse>;
  exportBackup(): Promise<TapifyBackupPayload>;

  // Client accounts & QR batch assignment
  listClients(): Promise<ClientAccountSummary[]>;
  getClientById(id: number): Promise<ClientAccountSummary | null>;
  getClientSessionVersion(id: number): Promise<number | null>;
  getClientAuthByEmail(email: string): Promise<ClientAccountInternal | null>;
  createClient(input: CreateClientInput): Promise<ClientAccountSummary>;
  updateClient(id: number, patch: UpdateClientInput): Promise<ClientAccountSummary>;
  assignQrsToClient(clientId: number | null, qrIds: number[]): Promise<QrLink[]>;

  // Client QR allocation requests & admin fulfillment
  listQrRequests(filter?: {
    clientId?: number;
    status?: QrRequestStatus | 'all';
  }): Promise<QrRequestRecord[]>;
  createQrRequest(
    clientId: number,
    requestedCount: number,
    clientNote?: string | null
  ): Promise<QrRequestRecord>;
  reviewQrRequest(
    requestId: number,
    decision: ReviewQrRequestInput,
    reviewedBy: string
  ): Promise<{ request: QrRequestRecord; assignedQrs: QrLink[] }>;
}
