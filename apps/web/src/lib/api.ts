import type {
  OverviewResponse,
  QrDetailResponse,
  QrLink,
  QrStatus,
} from '@tapify/core';

export interface AuthStatusResponse {
  configured: boolean;
  authenticated: boolean;
  adminEmail: string | null;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  adminEmail: string;
  token: string;
}

export interface PublicQrResponse {
  code: string;
  serial: string | null;
  status: QrStatus | 'not_found';
  redirectUrl?: string;
}

export interface OverviewWithOrigin extends OverviewResponse {
  publicBaseUrl: string;
}

export interface QrListResponse {
  items: QrLink[];
  publicBaseUrl: string;
}

export interface QrDetailWithOrigin extends QrDetailResponse {
  publicBaseUrl: string;
}

// Session Bearer token held strictly in JS memory (never localStorage or sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `Request failed (${res.status})`;
    const error = new Error(errMsg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return parsed as T;
}

async function requestBlob(url: string, init: RequestInit = {}): Promise<Blob> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    const text = await res.text();
    let msg = `Download failed (${res.status})`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  return res.blob();
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  getAuthStatus: () => requestJson<AuthStatusResponse>('/api/auth/status'),

  setupAdmin: (email: string, password: string) =>
    requestJson<AuthSessionResponse>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    requestJson<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getPublicQr: async (code: string): Promise<PublicQrResponse> => {
    const res = await fetch(`/api/public/qr/${encodeURIComponent(code)}`);
    const data = (await res.json()) as PublicQrResponse;
    return data;
  },

  activateQr: (code: string, destinationUrl: string, label?: string) =>
    requestJson<{ qr: QrLink; redirectUrl: string }>(
      `/api/activate/${encodeURIComponent(code)}`,
      {
        method: 'POST',
        body: JSON.stringify({ destinationUrl, label }),
      }
    ),

  getOverview: () => requestJson<OverviewWithOrigin>('/api/admin/overview'),

  listQrs: (params?: { q?: string; status?: QrStatus | 'all' }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.status && params.status !== 'all') search.set('status', params.status);
    const qs = search.toString();
    return requestJson<QrListResponse>(`/api/admin/qr${qs ? `?${qs}` : ''}`);
  },

  createQr: (input: { label?: string; serial?: string; destinationUrl?: string }) =>
    requestJson<{ qr: QrLink; publicBaseUrl: string }>('/api/admin/qr', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  createBulkQrs: (input: {
    count: number;
    serialPrefix?: string;
    startSequence?: number;
    labelPrefix?: string;
  }) =>
    requestJson<QrListResponse>('/api/admin/qr/bulk', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getQrDetail: (id: number) => requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}`),

  updateQr: (id: number, patch: { label?: string; serial?: string; destinationUrl?: string }) =>
    requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateQrStatus: (id: number, status: QrStatus) =>
    requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  batchUpdateQrs: (input: {
    ids: number[];
    action: 'disable' | 'enable' | 'assign';
    destinationUrl?: string;
    label?: string;
    appendSerialToLabel?: boolean;
  }) =>
    requestJson<{
      action: 'disable' | 'enable' | 'assign';
      updatedIds: number[];
      skippedIds: number[];
      items: QrLink[];
      publicBaseUrl: string;
    }>('/api/admin/qr/batch', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  downloadSvg: async (id: number, filename: string, ec: 'Q' | 'H', caption: boolean) => {
    const blob = await requestBlob(
      `/api/admin/qr/${id}/svg?ec=${ec}&caption=${caption ? '1' : '0'}`
    );
    triggerBrowserDownload(blob, filename);
  },

  downloadPng: async (id: number, filename: string, ec: 'Q' | 'H') => {
    const blob = await requestBlob(`/api/admin/qr/${id}/png?ec=${ec}`);
    triggerBrowserDownload(blob, filename);
  },

  downloadCsv: async (ids?: number[]) => {
    const qs = ids && ids.length > 0 ? `?ids=${ids.join(',')}` : '';
    const blob = await requestBlob(`/api/admin/export.csv${qs}`);
    triggerBrowserDownload(blob, 'tapify-manifest.csv');
  },

  downloadBackupJson: async () => {
    const blob = await requestBlob('/api/admin/backup.json');
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(blob, `tapify-backup-${dateTag}.json`);
  },

  downloadBulkZip: async (options: {
    ids: number[];
    errorCorrectionLevel: 'Q' | 'H';
    includeCaption: boolean;
    includePng: boolean;
  }) => {
    const blob = await requestBlob('/api/admin/qr/bulk-zip', {
      method: 'POST',
      body: JSON.stringify(options),
    });
    triggerBrowserDownload(blob, 'tapify-qr-batch.zip');
  },
};
