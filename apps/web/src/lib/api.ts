import type {
  ClientAccountSummary,
  ClientStatus,
  OverviewResponse,
  ProfileInput,
  QrDetailResponse,
  QrLink,
  QrRequestRecord,
  QrRequestStatus,
  QrStatus,
  UserRole,
} from '@tapify/core';

export interface AuthStatusResponse {
  configured: boolean;
  authenticated: boolean;
  role: UserRole | null;
  adminEmail: string | null;
  clientId: number | null;
  clientName: string | null;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  role: UserRole;
  adminEmail: string;
  clientId: number | null;
  clientName: string | null;
  token: string;
}

export interface PublicQrResponse {
  code: string;
  status: QrStatus | 'not_found';
  destinationType?: 'redirect' | 'profile';
  profileUrl?: string;
  redirectUrl?: string;
}

export interface OverviewWithOrigin extends OverviewResponse {
  publicBaseUrl: string;
}

export interface ClientOverviewResponse extends OverviewResponse {
  client: ClientAccountSummary | null;
  pendingRequests: number;
  publicBaseUrl: string;
}

export interface QrListResponse {
  items: QrLink[];
  publicBaseUrl: string;
}

export interface QrDetailWithOrigin extends QrDetailResponse {
  publicBaseUrl: string;
}

export interface ClientListResponse {
  clients: ClientAccountSummary[];
  pendingRequestCount: number;
}

export interface QrRequestListResponse {
  requests: QrRequestRecord[];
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

  login: (email: string, password: string, expectedRole?: UserRole) =>
    requestJson<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(expectedRole ? { expectedRole } : {}) }),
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
    requestJson<{ qr: QrLink; redirectUrl: string; destinationType?: string }>(
      `/api/activate/${encodeURIComponent(code)}`,
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'redirect', destinationUrl, label }),
      }
    ),

  activateProfile: (code: string, profile: ProfileInput, label?: string) =>
    requestJson<{ qr: QrLink; profileUrl: string; redirectUrl: string; destinationType?: string }>(
      `/api/activate/${encodeURIComponent(code)}`,
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'profile', profile, label }),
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
    batchName?: string;
    serialPrefix?: string;
    startSequence?: number;
    labelPrefix?: string;
    ownerClientId?: number | null;
  }) =>
    requestJson<QrListResponse & { batch?: { id: string | null; name: string | null } }>(
      '/api/admin/qr/bulk',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  getQrDetail: (id: number) => requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}`),

  updateQr: (
    id: number,
    patch: {
      label?: string;
      serial?: string;
      destinationUrl?: string;
      destinationType?: 'redirect' | 'profile';
    }
  ) =>
    requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  saveQrProfile: (id: number, profile: ProfileInput, label?: string) =>
    requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ mode: 'profile', profile, label }),
    }),

  deleteQr: (id: number, confirmCode: string) =>
    requestJson<{ deleted: true; id: number; code: string }>(`/api/admin/qr/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ confirmCode }),
    }),

  updateQrStatus: (id: number, status: QrStatus) =>
    requestJson<QrDetailWithOrigin>(`/api/admin/qr/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  batchUpdateQrs: (input: {
    ids: number[];
    action: 'disable' | 'enable' | 'assign' | 'assign_client';
    destinationUrl?: string;
    label?: string;
    appendSerialToLabel?: boolean;
    clientId?: number | null;
  }) =>
    requestJson<{
      action: 'disable' | 'enable' | 'assign' | 'assign_client';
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

  // --- Admin Client Management & QR Allocation Requests ---
  listClients: () => requestJson<ClientListResponse>('/api/admin/clients'),

  createClient: (input: {
    name: string;
    email: string;
    password: string;
    notes?: string;
    initialQrIds?: number[];
    initialGenerateCount?: number;
    serialPrefix?: string;
    labelPrefix?: string;
  }) =>
    requestJson<{ client: ClientAccountSummary; assignedQrs: QrLink[] }>('/api/admin/clients', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateClient: (
    id: number,
    patch: {
      name?: string;
      email?: string;
      notes?: string | null;
      status?: ClientStatus;
      newPassword?: string;
    }
  ) =>
    requestJson<{ client: ClientAccountSummary }>(`/api/admin/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  assignClientQrs: (
    id: number,
    input: {
      mode: 'generate' | 'auto_inventory' | 'ids';
      count?: number;
      qrIds?: number[];
      serialPrefix?: string;
      labelPrefix?: string;
    }
  ) =>
    requestJson<{ client: ClientAccountSummary; assignedQrs: QrLink[]; publicBaseUrl: string }>(
      `/api/admin/clients/${id}/assign-qrs`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  unassignClientQrs: (id: number, qrIds: number[]) =>
    requestJson<{ client: ClientAccountSummary | null; unassignedQrs: QrLink[] }>(
      `/api/admin/clients/${id}/unassign-qrs`,
      {
        method: 'POST',
        body: JSON.stringify({ qrIds }),
      }
    ),

  listAdminRequests: (status: QrRequestStatus | 'all' = 'all') => {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<QrRequestListResponse>(`/api/admin/requests${qs}`);
  },

  reviewQrRequest: (
    id: number,
    input: {
      action: 'approve' | 'reject';
      approvedCount?: number;
      fulfillMode?: 'generate' | 'existing';
      serialPrefix?: string;
      labelPrefix?: string;
      adminNote?: string;
    }
  ) =>
    requestJson<{ request: QrRequestRecord; assignedQrs: QrLink[]; publicBaseUrl: string }>(
      `/api/admin/requests/${id}/review`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  // --- Client Self-Service Portal API ---
  getClientOverview: () => requestJson<ClientOverviewResponse>('/api/client/overview'),

  listClientQrs: (params?: { q?: string; status?: QrStatus | 'all' }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.status && params.status !== 'all') search.set('status', params.status);
    const qs = search.toString();
    return requestJson<QrListResponse>(`/api/client/qr${qs ? `?${qs}` : ''}`);
  },

  getClientQrDetail: (id: number) => requestJson<QrDetailWithOrigin>(`/api/client/qr/${id}`),

  updateClientQr: (id: number, patch: { label?: string; destinationUrl?: string }) =>
    requestJson<QrDetailWithOrigin>(`/api/client/qr/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateClientQrStatus: (id: number, status: 'active' | 'disabled') =>
    requestJson<QrDetailWithOrigin>(`/api/client/qr/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  downloadClientSvg: async (id: number, filename: string, ec: 'Q' | 'H', caption: boolean) => {
    const blob = await requestBlob(
      `/api/client/qr/${id}/svg?ec=${ec}&caption=${caption ? '1' : '0'}`
    );
    triggerBrowserDownload(blob, filename);
  },

  listClientRequests: () => requestJson<QrRequestListResponse>('/api/client/requests'),

  createClientRequest: (input: { requestedCount: number; note?: string }) =>
    requestJson<{ request: QrRequestRecord }>('/api/client/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
