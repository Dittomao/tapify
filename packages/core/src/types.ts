export type QrStatus = 'unassigned' | 'active' | 'disabled';
export type RedirectMode = 'direct' | 'landing';

export interface QrLink {
  id: number;
  code: string;
  serial: string | null;
  label: string | null;
  destination_url: string | null;
  status: QrStatus;
  redirect_mode: RedirectMode;
  scan_count: number;
  last_scan_at: string | null;
  created_at: string;
  activated_at: string | null;
  updated_at: string;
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
