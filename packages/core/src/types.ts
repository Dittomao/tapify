export type QrStatus = 'unassigned' | 'active' | 'disabled';
export type RedirectMode = 'direct' | 'landing';
export type DestinationType = 'redirect' | 'profile';
export type UserRole = 'admin' | 'client';
export type ClientStatus = 'active' | 'disabled';
export type QrRequestStatus = 'pending' | 'approved' | 'rejected';

export type ProfileLinkKind =
  | 'instagram'
  | 'youtube'
  | 'tiktok'
  | 'x'
  | 'facebook'
  | 'google_review'
  | 'whatsapp'
  | 'email'
  | 'website'
  | 'phone'
  | 'custom';

export interface ProfileLink {
  id: number;
  profile_id: number;
  kind: ProfileLinkKind;
  label: string | null;
  url: string;
  position: number;
  visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfileSummary {
  id: number;
  qr_id: number;
  display_name: string;
  headline: string | null;
  bio: string | null;
  has_avatar: boolean;
  avatar_updated_at: string | null;
  links: ProfileLink[];
  created_at: string;
  updated_at: string;
}

export interface ProfileLinkInput {
  kind: ProfileLinkKind;
  label?: string | null;
  url: string;
}

export interface ProfileInput {
  displayName: string;
  headline?: string | null;
  bio?: string | null;
  avatarDataUrl?: string | null;
  links: ProfileLinkInput[];
}

export interface NormalizedProfileLink {
  kind: ProfileLinkKind;
  label: string;
  url: string;
  position: number;
  visible: boolean;
}

export interface NormalizedProfile {
  displayName: string;
  headline: string | null;
  bio: string | null;
  avatar: { mime: string; data: string } | null;
  /** Explicit null from the editor means "remove the stored picture". */
  removeAvatar?: boolean;
  links: NormalizedProfileLink[];
}

export interface QrLink {
  id: number;
  code: string;
  serial: string | null;
  label: string | null;
  destination_url: string | null;
  destination_type: DestinationType;
  status: QrStatus;
  redirect_mode: RedirectMode;
  scan_count: number;
  last_scan_at: string | null;
  created_at: string;
  activated_at: string | null;
  updated_at: string;
  owner_client_id?: number | null;
  owner_client_name?: string | null;
  batch_id?: string | null;
  batch_name?: string | null;
}

export interface QrBatchGroup {
  batchId: string | null;
  batchName: string;
  items: QrLink[];
  totalCount: number;
  activeCount: number;
  unassignedCount: number;
  disabledCount: number;
  totalScans: number;
  createdAt: string;
  ownerClientId: number | null;
  ownerClientName: string | null;
  mixedOwners: boolean;
}

export interface ClientAccountSummary {
  id: number;
  name: string;
  email: string;
  status: ClientStatus;
  notes: string | null;
  qr_count: number;
  active_qr_count: number;
  unassigned_qr_count: number;
  total_scans: number;
  pending_requests: number;
  created_at: string;
  updated_at: string;
}

export interface QrRequestRecord {
  id: number;
  client_id: number;
  client_name: string;
  client_email: string;
  requested_count: number;
  approved_count: number | null;
  status: QrRequestStatus;
  client_note: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
}

export interface QrDailyStat {
  qr_id: number;
  day: string; // YYYY-MM-DD
  scans: number;
}

export interface QrChange {
  id: number;
  qr_id: number;
  old_url: string | null;
  new_url: string | null;
  changed_by: string | null;
  changed_at: string;
  change_kind?: 'destination' | 'profile';
  detail?: string | null;
}

export interface QrDeletionRecord {
  id: number;
  qr_id: number;
  code: string;
  serial: string | null;
  label: string | null;
  snapshot: string;
  deleted_by: string;
  deleted_at: string;
}

export interface DailySeriesPoint {
  day: string;
  scans: number;
}

export interface QrAnalyticsSummary {
  total: number;
  today: number;
  last7Days: number;
  last30Days: number;
  daily: DailySeriesPoint[];
}

export interface QrDetailResponse {
  qr: QrLink;
  analytics: QrAnalyticsSummary;
  changes: QrChange[];
  profile?: ProfileSummary | null;
}

export interface OverviewResponse {
  counts: {
    total: number;
    active: number;
    unassigned: number;
    disabled: number;
  };
  scans: {
    total: number;
    today: number;
    last7Days: number;
    last30Days: number;
  };
  daily: DailySeriesPoint[];
  recentChanges: Array<QrChange & { code: string; label: string | null }>;
}

export type RedirectDecision =
  | {
      kind: 'redirect';
      status: 302;
      location: string;
      headers: Record<string, string>;
    }
  | {
      kind: 'profile';
      status: 302;
      location: string;
      headers: Record<string, string>;
    }
  | {
      kind: 'activate';
      status: 302;
      location: string;
      headers: Record<string, string>;
    }
  | {
      kind: 'disabled';
      status: 410;
      headers: Record<string, string>;
    }
  | {
      kind: 'not_found';
      status: 404;
      headers: Record<string, string>;
    };
