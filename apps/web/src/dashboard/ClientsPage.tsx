import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ClientAccountSummary,
  QrLink,
  QrRequestRecord,
  QrRequestStatus,
} from '@tapify/core';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDateTime, truncateUrl } from '../lib/format';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { Badge } from '../components/ui/Badge';
import { RollingStat } from '../components/ui/RollingStat';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageHeader';
import { RollingCounter } from '../components/RollingCounter';

function generateStrongPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[(bytes[i] ?? 0) % chars.length] ?? 'A';
  }
  return out;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

interface CreatedCredentials {
  name: string;
  email: string;
  password: string;
  assignedCount: number;
}

const REQUEST_FILTERS: Array<{ value: QrRequestStatus | 'all'; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Declined' },
  { value: 'all', label: 'All' },
];

const REQUEST_STATUS_LABELS: Record<QrRequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Declined',
};

function ClientStatusBadge({ status }: { status: ClientAccountSummary['status'] }) {
  return (
    <Badge tone={status === 'active' ? 'positive' : 'negative'} dot className="shrink-0">
      {status === 'active' ? 'Active' : 'Suspended'}
    </Badge>
  );
}

function RequestStatusBadge({ status }: { status: QrRequestStatus }) {
  if (status === 'approved') {
    return (
      <Badge tone="positive" dot className="shrink-0">
        Approved
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge tone="neutral" dot className="shrink-0">
        Declined
      </Badge>
    );
  }
  return (
    <Badge tone="warning" dot className="shrink-0">
      Pending review
    </Badge>
  );
}

export function ClientsPage() {
  const [activeTab, setActiveTab] = useState<'clients' | 'requests'>('clients');
  const [clients, setClients] = useState<ClientAccountSummary[]>([]);
  const [requests, setRequests] = useState<QrRequestRecord[]>([]);
  const [allQrs, setAllQrs] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [clientSearch, setClientSearch] = useState('');
  const [requestFilter, setRequestFilter] = useState<QrRequestStatus | 'all'>('pending');

  // Create client modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [newNotes, setNewNotes] = useState('');
  const [initialMode, setInitialMode] = useState<'none' | 'generate' | 'pick'>('generate');
  const [initialCount, setInitialCount] = useState('5');
  const [initialPickedIds, setInitialPickedIds] = useState<Set<number>>(new Set());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<CreatedCredentials | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Selected client drawer state
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);
  const [drawerSelectedQrIds, setDrawerSelectedQrIds] = useState<Set<number>>(new Set());
  const [drawerDownloadOpen, setDrawerDownloadOpen] = useState(false);

  // Assign QRs panel inside client drawer
  const [assignMode, setAssignMode] = useState<'generate' | 'auto_inventory' | 'ids'>('generate');
  const [assignCount, setAssignCount] = useState('5');
  const [assignPickSearch, setAssignPickSearch] = useState('');
  const [assignPickedIds, setAssignPickedIds] = useState<Set<number>>(new Set());
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Review request modal state
  const [reviewingRequest, setReviewingRequest] = useState<QrRequestRecord | null>(null);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject'>('approve');
  const [approvedCountInput, setApprovedCountInput] = useState('');
  const [fulfillMode, setFulfillMode] = useState<'generate' | 'existing'>('generate');
  const [reviewAdminNote, setReviewAdminNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [clientsRes, reqRes, qrRes] = await Promise.all([
        api.listClients(),
        api.listAdminRequests('all'),
        api.listQrs(),
      ]);
      setClients(clientsRes.clients);
      setRequests(reqRes.requests);
      setAllQrs(qrRes.items);
      setPublicBaseUrl(qrRes.publicBaseUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load clients and requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setDrawerSelectedQrIds(new Set());
    setDrawerDownloadOpen(false);
  }, [selectedClientId]);

  const unownedQrs = useMemo(
    () => allQrs.filter((q) => q.owner_client_id === null || q.owner_client_id === undefined),
    [allQrs]
  );

  const unownedBlankQrs = useMemo(
    () => unownedQrs.filter((q) => q.status === 'unassigned'),
    [unownedQrs]
  );

  const pendingRequestCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const totalAssignedQrs = useMemo(
    () => clients.reduce((sum, c) => sum + c.qr_count, 0),
    [clients]
  );

  const filteredClients = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        (c.notes ?? '').toLowerCase().includes(term)
    );
  }, [clients, clientSearch]);

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'all') return requests;
    return requests.filter((r) => r.status === requestFilter);
  }, [requests, requestFilter]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  );

  const selectedClientQrs = useMemo(
    () =>
      selectedClientId === null
        ? []
        : allQrs.filter((q) => q.owner_client_id === selectedClientId),
    [allQrs, selectedClientId]
  );

  const drawerSelectedLinks = useMemo(
    () => selectedClientQrs.filter((q) => drawerSelectedQrIds.has(q.id)),
    [selectedClientQrs, drawerSelectedQrIds]
  );

  const allDrawerQrsSelected =
    selectedClientQrs.length > 0 && drawerSelectedLinks.length === selectedClientQrs.length;

  const toggleDrawerQr = (id: number) => {
    setDrawerSelectedQrIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllDrawerQrs = () => {
    if (allDrawerQrsSelected) {
      setDrawerSelectedQrIds(new Set());
    } else {
      setDrawerSelectedQrIds(new Set(selectedClientQrs.map((q) => q.id)));
    }
  };

  const filteredUnownedForPick = useMemo(() => {
    const term = assignPickSearch.trim().toLowerCase();
    if (!term) return unownedQrs;
    return unownedQrs.filter(
      (q) =>
        q.code.toLowerCase().includes(term) ||
        (q.batch_name ?? '').toLowerCase().includes(term) ||
        (q.batch_id ?? '').toLowerCase().includes(term) ||
        (q.label ?? '').toLowerCase().includes(term)
    );
  }, [unownedQrs, assignPickSearch]);

  const openClientDrawer = (client: ClientAccountSummary) => {
    setSelectedClientId(client.id);
    setEditName(client.name);
    setEditEmail(client.email);
    setEditNotes(client.notes ?? '');
    setResetPasswordVal('');
    setDrawerError(null);
    setDrawerNotice(null);
    setAssignPickedIds(new Set());
    setAssignPickSearch('');
  };

  const openCreateModal = () => {
    setCreateOpen(true);
    setNewName('');
    setNewEmail('');
    setNewPassword(generateStrongPassword(12));
    setShowNewPassword(true);
    setNewNotes('');
    setInitialMode('generate');
    setInitialCount('5');
    setInitialPickedIds(new Set());
    setCreateError(null);
    setCreatedCredentials(null);
    setCopiedCreds(false);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const name = newName.trim();
    const email = newEmail.trim().toLowerCase();
    const password = newPassword;

    if (!name) {
      setCreateError('Enter a client or business name.');
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCreateError('Enter a valid login email address.');
      return;
    }
    if (password.length < 8) {
      setCreateError('Password must be at least 8 characters long.');
      return;
    }

    const payload: Parameters<typeof api.createClient>[0] = {
      name,
      email,
      password,
      notes: newNotes.trim() || undefined,
    };

    if (initialMode === 'generate') {
      const count = Math.floor(Number(initialCount));
      if (!Number.isInteger(count) || count < 1 || count > 100) {
        setCreateError('Initial batch count must be between 1 and 100.');
        return;
      }
      payload.initialGenerateCount = count;
      payload.labelPrefix = name;
    } else if (initialMode === 'pick') {
      const ids = Array.from(initialPickedIds);
      if (ids.length === 0) {
        setCreateError('Select at least one card or switch initial assignment to None.');
        return;
      }
      payload.initialQrIds = ids;
    }

    setCreating(true);
    try {
      const res = await api.createClient(payload);
      setCreatedCredentials({
        name: res.client.name,
        email: res.client.email,
        password,
        assignedCount: res.assignedQrs.length,
      });
      setNotice(
        `Created client account for ${res.client.name}${
          res.assignedQrs.length > 0 ? ` with ${res.assignedQrs.length} assigned cards` : ''
        }.`
      );
      await loadAll();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create client account.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const loginUrl = `${window.location.origin}/login`;
    const text = [
      `Tapify Client Portal Login — ${createdCredentials.name}`,
      `Portal URL: ${loginUrl}`,
      `Email: ${createdCredentials.email}`,
      `Password: ${createdCredentials.password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      window.setTimeout(() => setCopiedCreds(false), 2000);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  const handleSaveClientDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setDrawerError(null);
    setDrawerNotice(null);
    setSavingClient(true);
    try {
      await api.updateClient(selectedClient.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        notes: editNotes.trim() || null,
        ...(resetPasswordVal.trim() ? { newPassword: resetPasswordVal.trim() } : {}),
      });
      setDrawerNotice(
        resetPasswordVal.trim()
          ? 'Client details and password updated.'
          : 'Client details updated.'
      );
      setResetPasswordVal('');
      await loadAll();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not update client.');
    } finally {
      setSavingClient(false);
    }
  };

  const handleToggleClientStatus = async (client: ClientAccountSummary) => {
    setDrawerError(null);
    setDrawerNotice(null);
    setSavingClient(true);
    const nextStatus = client.status === 'active' ? 'disabled' : 'active';
    try {
      await api.updateClient(client.id, { status: nextStatus });
      setDrawerNotice(
        nextStatus === 'disabled'
          ? 'Client portal access suspended immediately. Their printed QR cards keep redirecting.'
          : 'Client portal access reactivated.'
      );
      await loadAll();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setSavingClient(false);
    }
  };

  const handleAssignQrsToClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setDrawerError(null);
    setDrawerNotice(null);
    setAssignSubmitting(true);

    try {
      let res;
      if (assignMode === 'generate') {
        const count = Math.floor(Number(assignCount));
        if (!Number.isInteger(count) || count < 1 || count > 100) {
          throw new Error('Enter a quantity between 1 and 100.');
        }
        res = await api.assignClientQrs(selectedClient.id, {
          mode: 'generate',
          count,
          labelPrefix: selectedClient.name,
        });
      } else if (assignMode === 'auto_inventory') {
        const count = Math.floor(Number(assignCount));
        if (!Number.isInteger(count) || count < 1) {
          throw new Error('Enter a valid quantity to assign.');
        }
        res = await api.assignClientQrs(selectedClient.id, {
          mode: 'auto_inventory',
          count,
        });
      } else {
        const ids = Array.from(assignPickedIds);
        if (ids.length === 0) {
          throw new Error('Select at least one card from inventory.');
        }
        res = await api.assignClientQrs(selectedClient.id, {
          mode: 'ids',
          qrIds: ids,
        });
      }

      setAssignPickedIds(new Set());
      setDrawerNotice(
        `Assigned ${res.assignedQrs.length} ${res.assignedQrs.length === 1 ? 'card' : 'cards'} to ${selectedClient.name}.`
      );
      await loadAll();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleReclaimQr = async (qr: QrLink) => {
    if (!selectedClient) return;
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      await api.unassignClientQrs(selectedClient.id, [qr.id]);
      setDrawerNotice(`Reclaimed ${qr.code} back to admin inventory.`);
      await loadAll();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not reclaim QR.');
    }
  };

  const openReviewModal = (req: QrRequestRecord, action: 'approve' | 'reject') => {
    setReviewingRequest(req);
    setReviewAction(action);
    setApprovedCountInput(String(req.requested_count));
    setFulfillMode('generate');
    setReviewAdminNote('');
    setReviewError(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingRequest) return;
    setReviewError(null);

    let approvedCount: number | undefined;
    if (reviewAction === 'approve') {
      const parsed = Math.floor(Number(approvedCountInput));
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
        setReviewError('Approved quantity must be between 1 and 500.');
        return;
      }
      approvedCount = parsed;
    }

    setReviewSubmitting(true);
    try {
      const res = await api.reviewQrRequest(reviewingRequest.id, {
        action: reviewAction,
        approvedCount,
        fulfillMode: reviewAction === 'approve' ? fulfillMode : undefined,
        labelPrefix: reviewingRequest.client_name,
        adminNote: reviewAdminNote.trim() || undefined,
      });
      setReviewingRequest(null);
      setNotice(
        reviewAction === 'approve'
          ? `Approved request from ${reviewingRequest.client_name} and granted ${res.assignedQrs.length} cards.`
          : `Declined request from ${reviewingRequest.client_name}.`
      );
      await loadAll();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const activeClientCount = clients.filter((c) => c.status === 'active').length;
  const countsUnavailable =
    Boolean(error) && !loading && clients.length === 0 && requests.length === 0;
  const summaryLine = loading
    ? 'Loading client accounts, assigned cards, and requests…'
    : countsUnavailable
      ? 'Client accounts, cards, and requests are unavailable.'
      : `${clients.length} client ${clients.length === 1 ? 'account' : 'accounts'} · ${totalAssignedQrs} assigned ${totalAssignedQrs === 1 ? 'card' : 'cards'} · ${pendingRequestCount} pending ${pendingRequestCount === 1 ? 'request' : 'requests'}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Clients"
        description={summaryLine}
        actions={
          <Button
            variant="primary"
            onClick={openCreateModal}
            className="min-h-[44px] sm:min-h-9"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New client
          </Button>
        }
      />

      <section aria-label="Client summary metrics" aria-busy={loading} className="kpi-strip">
        <div className="kpi-cell">
          <p className="kpi-label">Client accounts</p>
          <p className="kpi-value">
            {loading ? (
              <span className="skeleton inline-block h-7 w-12 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat value={clients.length} animateOnMount ariaLabel="Client accounts" />
            )}
          </p>
          <p className="kpi-note">
            {loading ? (
              <span className="skeleton inline-block h-3 w-16 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              `${activeClientCount} active`
            )}
          </p>
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Cards with clients</p>
          <p className="kpi-value">
            {loading ? (
              <span className="skeleton inline-block h-7 w-12 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat value={totalAssignedQrs} animateOnMount ariaLabel="Cards with clients" />
            )}
          </p>
          <p className="kpi-note">
            {loading ? (
              <span className="skeleton inline-block h-3 w-16 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              'Assigned across portals'
            )}
          </p>
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Pending requests</p>
          <p className={cn('kpi-value', !countsUnavailable && pendingRequestCount > 0 && 'text-warning')}>
            {loading ? (
              <span className="skeleton inline-block h-7 w-12 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat value={pendingRequestCount} animateOnMount ariaLabel="Pending requests" />
            )}
          </p>
          <p className="kpi-note">
            {loading ? (
              <span className="skeleton inline-block h-3 w-16 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : pendingRequestCount > 0 ? (
              'Awaiting review'
            ) : (
              'None waiting'
            )}
          </p>
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Admin inventory</p>
          <p className="kpi-value">
            {loading ? (
              <span className="skeleton inline-block h-7 w-12 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat value={unownedBlankQrs.length} animateOnMount ariaLabel="Admin inventory" />
            )}
          </p>
          <p className="kpi-note">
            {loading ? (
              <span className="skeleton inline-block h-3 w-16 align-middle" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              'Blank, unassigned cards'
            )}
          </p>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-card border border-positive/30 bg-positive-soft px-4 py-3 text-[13px] leading-5 text-positive-ink"
        >
          <span>{notice}</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="-mr-2 -mt-1.5 h-11 w-11 min-h-[44px] shrink-0 text-positive-ink hover:bg-surface sm:h-8 sm:min-h-8 sm:w-8"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-card border border-negative/30 bg-negative-soft px-4 py-3 text-[13px] leading-5 text-negative-ink"
        >
          {error}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Clients section tabs"
        className="flex items-center gap-6 border-b border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'clients'}
          onClick={() => setActiveTab('clients')}
          className={cn(
            '-mb-px inline-flex min-h-[44px] items-center gap-2 border-b-2 px-0.5 text-[13px] font-medium transition-colors',
            activeTab === 'clients'
              ? 'border-accent text-ink'
              : 'border-transparent text-muted hover:text-ink'
          )}
        >
          Client accounts
          <span
            className={cn(
              'font-mono text-[11px] tabular-nums',
              activeTab === 'clients' ? 'text-muted' : 'text-faint'
            )}
          >
            {loading || countsUnavailable ? '—' : clients.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'requests'}
          onClick={() => setActiveTab('requests')}
          className={cn(
            '-mb-px inline-flex min-h-[44px] items-center gap-2 border-b-2 px-0.5 text-[13px] font-medium transition-colors',
            activeTab === 'requests'
              ? 'border-accent text-ink'
              : 'border-transparent text-muted hover:text-ink'
          )}
        >
          QR requests
          <span
            className={cn(
              'font-mono text-[11px] tabular-nums',
              pendingRequestCount > 0 && !loading && !countsUnavailable
                ? 'text-warning'
                : activeTab === 'requests'
                  ? 'text-muted'
                  : 'text-faint'
            )}
          >
            {loading || countsUnavailable
              ? '—'
              : pendingRequestCount > 0
                ? `${pendingRequestCount} pending`
                : requests.length}
          </span>
        </button>
      </div>

      {activeTab === 'clients' && (
        <section aria-label="Client accounts list" className="panel overflow-hidden">
          <div className="panel-header items-center">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[12px] font-medium text-muted">Client accounts</h2>
              <span className="text-[11px] tabular-nums text-faint">
                {loading
                  ? 'Loading…'
                  : countsUnavailable
                    ? 'Unavailable'
                    : clientSearch.trim()
                      ? `${filteredClients.length} of ${clients.length}`
                      : `${clients.length} total`}
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
              <input
                type="search"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Search client name or email…"
                aria-label="Search client accounts"
                className="input h-11 pl-9 sm:h-10"
              />
            </div>
          </div>

          {loading ? (
            <div className="space-y-2 p-5" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-12" />
              ))}
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="p-5">
              <div className="empty-state">
                <p className="text-[14px] font-medium text-ink">
                  {countsUnavailable
                    ? 'Client accounts could not be loaded'
                    : clients.length === 0
                      ? 'No client accounts yet'
                      : 'No clients match your search'}
                </p>
                <p className="max-w-md text-[13px] leading-5 text-muted">
                  {countsUnavailable
                    ? 'Check the error above, then reload the page to try again.'
                    : clients.length === 0
                      ? 'Create a client to give a buyer a portal login for their assigned cards.'
                      : 'Try a different business name or email address.'}
                </p>
                {clients.length === 0 && !countsUnavailable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={openCreateModal}
                    className="mt-2 min-h-[44px] sm:min-h-8"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New client
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile and tablet list */}
              <ul className="divide-y divide-line lg:hidden">
                {filteredClients.map((client) => (
                  <li key={client.id} className="px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-ink">{client.name}</p>
                        <p className="mt-0.5 truncate text-[12px] text-muted">{client.email}</p>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openClientDrawer(client)}
                        aria-label={`Manage ${client.name}`}
                        className="min-h-[44px] shrink-0 sm:min-h-8"
                      >
                        Manage
                      </Button>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
                      <ClientStatusBadge status={client.status} />
                      <span className="text-faint" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        <span className="font-mono tabular-nums text-ink">{client.qr_count}</span>{' '}
                        assigned
                        <span className="text-faint"> · </span>
                        <span className="font-mono tabular-nums text-ink">
                          {client.total_scans.toLocaleString()}
                        </span>{' '}
                        scans
                      </span>
                      {client.pending_requests > 0 && (
                        <>
                          <span className="text-faint" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-warning">{client.pending_requests} pending</span>
                        </>
                      )}
                      <span className="text-faint" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-faint">Created {formatShortDate(client.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop table */}
              <div className="hidden lg:block">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col" className="pl-5">
                          Client
                        </th>
                        <th scope="col">Status</th>
                        <th scope="col" className="num">
                          Assigned cards
                        </th>
                        <th scope="col" className="num">
                          Total scans
                        </th>
                        <th scope="col" className="num">
                          Requests
                        </th>
                        <th scope="col">Created</th>
                        <th scope="col" className="pr-5 text-right">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredClients.map((client) => (
                        <tr
                          key={client.id}
                          onClick={() => openClientDrawer(client)}
                          className="cursor-pointer"
                        >
                          <td className="pl-5">
                            <p className="text-[13px] font-medium text-ink">{client.name}</p>
                            <p className="mt-0.5 truncate text-[12px] text-muted">{client.email}</p>
                          </td>
                          <td className="whitespace-nowrap">
                            <ClientStatusBadge status={client.status} />
                          </td>
                          <td className="num whitespace-nowrap">
                            <span
                              aria-hidden="true"
                              className="font-mono text-[13px] font-medium tabular-nums text-ink"
                            >
                              {client.qr_count}
                            </span>
                            <span
                              aria-hidden="true"
                              className="ml-1.5 text-[11px] tabular-nums text-faint"
                            >
                              · {client.active_qr_count} active
                            </span>
                            <span className="sr-only">
                              {client.qr_count} assigned, {client.active_qr_count} active
                            </span>
                          </td>
                          <td className="num whitespace-nowrap">
                            <span className="font-mono text-[13px] tabular-nums text-ink">
                              {client.total_scans.toLocaleString()}
                            </span>
                          </td>
                          <td className="num whitespace-nowrap">
                            {client.pending_requests > 0 ? (
                              <span className="text-[12px] font-medium text-warning">
                                {client.pending_requests} pending
                              </span>
                            ) : (
                              <span className="text-[12px] text-faint">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap">
                            <span className="text-[12px] tabular-nums text-muted">
                              {formatDateTime(client.created_at)}
                            </span>
                          </td>
                          <td
                            className="pl-3 pr-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openClientDrawer(client)}
                              aria-label={`Manage ${client.name}`}
                            >
                              Manage
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === 'requests' && (
        <section aria-label="Client QR requests" className="panel overflow-hidden">
          <div className="panel-header items-center">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[12px] font-medium text-muted">QR requests</h2>
              <span className="text-[11px] tabular-nums text-faint">
                {loading
                  ? 'Loading…'
                  : countsUnavailable
                    ? 'Unavailable'
                    : `${filteredRequests.length} shown`}
              </span>
            </div>

            <div
              role="group"
              aria-label="Filter QR requests"
              className="flex flex-wrap items-center gap-1"
            >
              {REQUEST_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={requestFilter === filter.value}
                  onClick={() => setRequestFilter(filter.value)}
                  className={cn(
                    'inline-flex min-h-[44px] items-center rounded-control px-2.5 text-[12px] font-medium transition-colors sm:min-h-8',
                    requestFilter === filter.value
                      ? 'bg-active text-ink'
                      : 'text-muted hover:bg-raised hover:text-ink'
                  )}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 p-5" aria-hidden="true">
              {[0, 1].map((i) => (
                <div key={i} className="skeleton h-20" />
              ))}
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-5">
              <div className="empty-state">
                <p className="text-[14px] font-medium text-ink">
                  {countsUnavailable
                    ? 'QR requests could not be loaded'
                    : requestFilter === 'all'
                      ? 'No QR requests yet'
                      : `No ${REQUEST_STATUS_LABELS[requestFilter].toLowerCase()} requests`}
                </p>
                <p className="max-w-md text-[13px] leading-5 text-muted">
                  {countsUnavailable
                    ? 'Check the error above, then reload the page to try again.'
                    : 'When a client requests more cards from their portal, the request appears here for review.'}
                </p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filteredRequests.map((req) => (
                <li key={req.id} className="px-5 py-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[14px] font-medium text-ink">
                          {req.client_name}
                        </span>{' '}
                        <span className="min-w-0 truncate text-[12px] text-muted">
                          {req.client_email}
                        </span>{' '}
                        <RequestStatusBadge status={req.status} />
                        {req.status === 'approved' && (
                          <span className="text-[12px] tabular-nums text-muted">
                            {req.approved_count ?? req.requested_count} granted
                          </span>
                        )}
                      </div>

                      <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] text-muted">
                        <span>Requested</span>
                        <span className="font-mono text-[13px] font-medium tabular-nums text-ink">
                          {req.requested_count}
                        </span>
                        <span>{req.requested_count === 1 ? 'card' : 'cards'}</span>
                        <span className="text-faint" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[12px] tabular-nums text-faint">
                          {formatDateTime(req.created_at)}
                        </span>
                      </p>

                      {req.client_note && (
                        <p className="max-w-2xl rounded-control border border-line bg-raised px-3 py-2 text-[12px] leading-5 text-muted">
                          <span className="text-faint">Client note:</span> &ldquo;
                          {req.client_note}&rdquo;
                        </p>
                      )}

                      {req.admin_note && (
                        <p className="text-[12px] leading-5 text-faint">
                          Admin note: {req.admin_note}
                          {req.reviewed_at ? ` · ${formatDateTime(req.reviewed_at)}` : ''}
                        </p>
                      )}
                    </div>

                    {req.status === 'pending' && (
                      <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:items-center">
                        <Button
                          variant="primary"
                          onClick={() => openReviewModal(req, 'approve')}
                          className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                        >
                          Approve request
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => openReviewModal(req, 'reject')}
                          className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Create client modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create client account"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => !creating && setCreateOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-card sm:p-6 sm:pb-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">
                  {createdCredentials ? 'Client account ready' : 'New client'}
                </h2>
                <p className="mt-1 max-w-[46ch] text-[13px] leading-5 text-muted">
                  {createdCredentials
                    ? 'Copy these credentials and share them securely. The password is shown once.'
                    : 'Create a portal login for a client. They see only the cards assigned to them.'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="-mr-2 -mt-1 h-11 w-11 min-h-[44px] shrink-0 sm:h-9 sm:min-h-9 sm:w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {createdCredentials ? (
              <div className="mt-5 space-y-4">
                <dl className="rounded-card border border-line bg-raised p-4 text-[12px]">
                  <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                    <dt className="shrink-0 text-muted">Client</dt>
                    <dd className="min-w-0 break-words text-right font-medium text-ink">
                      {createdCredentials.name}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-line py-2.5">
                    <dt className="shrink-0 text-muted">Portal URL</dt>
                    <dd className="min-w-0 break-all text-right font-mono text-ink">
                      {window.location.origin}/login
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-line py-2.5">
                    <dt className="shrink-0 text-muted">Login email</dt>
                    <dd className="min-w-0 break-all text-right font-mono text-ink">
                      {createdCredentials.email}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-line py-2.5">
                    <dt className="shrink-0 text-muted">Password</dt>
                    <dd className="min-w-0 break-all text-right font-mono font-medium text-ink">
                      {createdCredentials.password}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 pt-2.5">
                    <dt className="shrink-0 text-muted">Initial QR batch</dt>
                    <dd className="text-right font-mono tabular-nums text-ink">
                      {createdCredentials.assignedCount} assigned
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                  <Button
                    variant="primary"
                    onClick={() => void handleCopyCredentials()}
                    className="min-h-[44px] w-full sm:flex-1 sm:min-h-9"
                  >
                    {copiedCreds ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedCreds ? 'Copied login credentials' : 'Copy login credentials'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setCreateOpen(false)}
                    className="min-h-[44px] w-full sm:w-auto sm:min-h-9"
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateClient} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="client-name" className="label">
                    Client or business name
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Sharma Dental Clinic"
                    maxLength={120}
                    className="input h-11 sm:h-10"
                  />
                </div>

                <div>
                  <label htmlFor="client-email" className="label">
                    Login email
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="owner@sharmadental.com"
                    className="input h-11 sm:h-10"
                  />
                  <p className="hint">The client uses this email to sign in to the portal.</p>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <label htmlFor="client-password" className="label">
                      Portal password
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPassword(generateStrongPassword(12))}
                      className="-mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-ink sm:min-h-7"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="client-password"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="input h-11 pr-11 font-mono sm:h-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-muted transition-colors hover:text-ink sm:right-0.5 sm:h-10 sm:w-10"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="hint">At least 8 characters.</p>
                </div>

                <div>
                  <label htmlFor="client-notes" className="label">
                    Internal notes
                  </label>
                  <input
                    id="client-notes"
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="e.g. Bought 10 Google review acrylic stands"
                    maxLength={240}
                    className="input h-11 sm:h-10"
                  />
                  <p className="hint">Optional. Only admins see this.</p>
                </div>

                <div className="space-y-3 border-t border-line pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-ink">Initial QR assignment</h3>
                    <span className="text-[11px] text-faint">Optional</span>
                  </div>

                  <div
                    role="group"
                    aria-label="Initial QR assignment"
                    className="grid grid-cols-3 gap-1 rounded-control border border-line bg-raised p-1"
                  >
                    {(
                      [
                        { id: 'generate', label: 'Generate new' },
                        { id: 'pick', label: `Pick cards (${unownedQrs.length})` },
                        { id: 'none', label: 'None yet' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={initialMode === opt.id}
                        onClick={() => setInitialMode(opt.id)}
                        className={cn(
                          'inline-flex min-h-[44px] items-center justify-center rounded-[4px] border px-2 text-[12px] font-medium transition-colors sm:min-h-9',
                          initialMode === opt.id
                            ? 'border-line bg-surface text-ink'
                            : 'border-transparent text-muted hover:text-ink'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {initialMode === 'generate' && (
                    <div>
                      <p className="label">Cards to generate</p>
                      <RollingCounter
                        value={Number.isInteger(Number(initialCount)) ? Number(initialCount) : 10}
                        onChange={(next) => setInitialCount(String(next))}
                        start={10}
                        min={1}
                        max={100}
                        label="Cards to generate"
                        corner={10}
                      />
                      <p className="hint">Between 1 and 100.</p>
                    </div>
                  )}

                  {initialMode === 'pick' && (
                    <div className="max-h-44 overflow-y-auto rounded-control border border-line">
                      {unownedQrs.length === 0 ? (
                        <p className="px-3 py-3 text-[12px] text-muted">
                          No unassigned cards available. Switch to Generate new instead.
                        </p>
                      ) : (
                        unownedQrs.slice(0, 50).map((q) => {
                          const checked = initialPickedIds.has(q.id);
                          return (
                            <label
                              key={q.id}
                              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-b border-line px-3 py-2 text-[12px] transition-colors last:border-b-0 hover:bg-raised"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setInitialPickedIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(q.id)) next.delete(q.id);
                                      else next.add(q.id);
                                      return next;
                                    });
                                  }}
                                  className="h-4 w-4 shrink-0 rounded-[3px] border-line-strong accent-[var(--accent)]"
                                />
                                <span className="font-mono font-medium text-ink">{q.code}</span>
                                <span className="truncate text-muted">
                                  {q.label ?? q.batch_name ?? 'Unassigned'}
                                </span>
                              </span>
                              <StatusText status={q.status} />
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}

                  {initialMode === 'none' && (
                    <p className="hint">
                      The client starts with no cards. Assign them later from the client drawer.
                    </p>
                  )}
                </div>

                {createError && (
                  <p
                    className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] leading-5 text-negative-ink"
                    role="alert"
                  >
                    {createError}
                  </p>
                )}

                <div className="flex flex-col-reverse items-stretch gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
                  <Button
                    variant="secondary"
                    onClick={() => setCreateOpen(false)}
                    disabled={creating}
                    className="min-h-[44px] w-full sm:w-auto sm:min-h-9"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={creating}
                    className="min-h-[44px] w-full sm:w-auto sm:min-h-9"
                  >
                    {creating ? 'Creating…' : 'Create client'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Client management drawer */}
      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
          role="dialog"
          aria-modal="true"
          aria-label={`Manage client ${selectedClient.name}`}
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setSelectedClientId(null)}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-surface sm:h-full sm:max-w-xl sm:rounded-none sm:border-y-0 sm:border-r-0">
            <div className="flex shrink-0 justify-center pb-0.5 pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-line-strong" />
            </div>

            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 truncate text-base font-semibold tracking-[-0.01em] text-ink">
                    {selectedClient.name}
                  </h2>
                  <ClientStatusBadge status={selectedClient.status} />
                </div>
                <p className="mt-1 truncate text-[12px] text-muted">
                  <span className="sr-only">
                    {selectedClient.email}, {selectedClient.qr_count} cards,{' '}
                    {selectedClient.total_scans.toLocaleString()} scans
                  </span>
                  <span aria-hidden="true">
                    {selectedClient.email}
                    <span className="mx-1.5 text-faint">·</span>
                    <span className="tabular-nums">{selectedClient.qr_count} cards</span>
                    <span className="mx-1.5 text-faint">·</span>
                    <span className="tabular-nums">
                      {selectedClient.total_scans.toLocaleString()} scans
                    </span>
                  </span>
                </p>
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close client drawer"
                className="-mr-2 -mt-1 h-11 w-11 min-h-[44px] shrink-0 sm:h-9 sm:min-h-9 sm:w-9"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6">
              {drawerNotice && (
                <p
                  role="status"
                  className="rounded-control border border-positive/30 bg-positive-soft px-3 py-2 text-[12px] leading-5 text-positive-ink"
                >
                  {drawerNotice}
                </p>
              )}
              {drawerError && (
                <p
                  role="alert"
                  className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] leading-5 text-negative-ink"
                >
                  {drawerError}
                </p>
              )}

              {/* Assign cards */}
              <section aria-label="Assign cards" className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-ink">Assign cards</h3>
                  <span className="text-[11px] tabular-nums text-faint">
                    {unownedBlankQrs.length} blank in inventory
                  </span>
                </div>

                <form
                  onSubmit={handleAssignQrsToClient}
                  className="space-y-3 rounded-card border border-line bg-raised p-4"
                >
                  <div
                    role="group"
                    aria-label="Card source"
                    className="grid grid-cols-3 gap-1 rounded-control border border-line bg-surface p-1"
                  >
                    {(
                      [
                        { id: 'generate', label: 'Generate new' },
                        { id: 'auto_inventory', label: 'Inventory' },
                        { id: 'ids', label: 'Pick codes' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={assignMode === opt.id}
                        onClick={() => setAssignMode(opt.id)}
                        className={cn(
                          'inline-flex min-h-[44px] items-center justify-center rounded-[4px] border px-2 text-[12px] font-medium transition-colors sm:min-h-9',
                          assignMode === opt.id
                            ? 'border-line bg-raised text-ink'
                            : 'border-transparent text-muted hover:text-ink'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {assignMode === 'generate' && (
                    <div>
                      <label htmlFor="drawer-gen-count" className="label">
                        New cards to generate
                      </label>
                      <input
                        id="drawer-gen-count"
                        type="number"
                        min={1}
                        max={100}
                        value={assignCount}
                        onChange={(e) => setAssignCount(e.target.value)}
                        className="input h-11 font-mono tabular-nums sm:h-10"
                      />
                      <p className="hint">Between 1 and 100.</p>
                    </div>
                  )}

                  {assignMode === 'auto_inventory' && (
                    <div>
                      <label htmlFor="drawer-inv-count" className="label">
                        Cards from inventory
                      </label>
                      <input
                        id="drawer-inv-count"
                        type="number"
                        min={1}
                        max={Math.max(1, unownedBlankQrs.length)}
                        value={assignCount}
                        onChange={(e) => setAssignCount(e.target.value)}
                        className="input h-11 font-mono tabular-nums sm:h-10"
                      />
                      <p className="hint">
                        {unownedBlankQrs.length === 1
                          ? '1 blank card available.'
                          : `${unownedBlankQrs.length} blank cards available.`}
                      </p>
                    </div>
                  )}

                  {assignMode === 'ids' && (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={assignPickSearch}
                          onChange={(e) => setAssignPickSearch(e.target.value)}
                          placeholder="Filter by code, batch, or name…"
                          aria-label="Filter unowned QR codes"
                          className="input h-11 pl-9 sm:h-10"
                        />
                      </div>

                      <div className="max-h-44 overflow-y-auto rounded-control border border-line bg-surface">
                        {filteredUnownedForPick.length === 0 ? (
                          <p className="px-3 py-3 text-[12px] text-muted">
                            No cards match.
                          </p>
                        ) : (
                          filteredUnownedForPick.slice(0, 60).map((q) => (
                            <label
                              key={q.id}
                              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-b border-line px-3 py-2 text-[12px] transition-colors last:border-b-0 hover:bg-raised"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={assignPickedIds.has(q.id)}
                                  onChange={() =>
                                    setAssignPickedIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(q.id)) next.delete(q.id);
                                      else next.add(q.id);
                                      return next;
                                    })
                                  }
                                  className="h-4 w-4 shrink-0 rounded-[3px] border-line-strong accent-[var(--accent)]"
                                />
                                <span className="font-mono font-medium text-ink">{q.code}</span>
                                <span className="truncate text-muted">
                                  {q.label ?? q.batch_name ?? 'Untitled'}
                                </span>
                              </span>
                              <StatusText status={q.status} />
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={assignSubmitting}
                    className="min-h-[44px] w-full sm:min-h-9"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {assignSubmitting ? 'Assigning…' : 'Assign to client'}
                  </Button>
                </form>
              </section>

              {/* Assigned cards */}
              <section aria-label="Assigned cards" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-[13px] font-semibold text-ink">Assigned cards</h3>
                    <span className="text-[11px] tabular-nums text-faint">
                      {selectedClientQrs.length}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedClientQrs.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleAllDrawerQrs}
                        className="inline-flex min-h-[44px] items-center px-1 text-[12px] font-medium text-muted transition-colors hover:text-ink sm:min-h-7"
                      >
                        {allDrawerQrsSelected ? 'Clear selection' : 'Select all'}
                      </button>
                    )}
                    {drawerSelectedLinks.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setDrawerDownloadOpen(true)}
                        className="min-h-[44px] sm:min-h-8"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download cards ({drawerSelectedLinks.length})
                      </Button>
                    )}
                  </div>
                </div>

                {selectedClientQrs.length === 0 ? (
                  <p className="rounded-card border border-dashed border-line-strong px-4 py-3 text-[12px] leading-5 text-muted">
                    No cards assigned yet. Generate a batch or pick from inventory above.
                  </p>
                ) : (
                  <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-card border border-line">
                    {selectedClientQrs.map((q) => {
                      const isChecked = drawerSelectedQrIds.has(q.id);
                      return (
                        <li
                          key={q.id}
                          className={cn(
                            'flex items-start justify-between gap-3 px-3.5 py-3 transition-colors',
                            isChecked && 'bg-accent-soft'
                          )}
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center sm:h-6 sm:w-6">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleDrawerQr(q.id)}
                                aria-label={`Select assigned QR ${q.code}`}
                                className="h-4 w-4 rounded-[3px] border-line-strong accent-[var(--accent)]"
                              />
                            </label>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[12px] font-medium text-ink">
                                  {q.code}
                                </span>
                                <span className="shrink-0">
                                  <StatusText status={q.status} />
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[12px] text-muted">
                                {q.batch_name ? `${q.batch_name} · ` : ''}
                                {q.destination_url
                                  ? truncateUrl(q.destination_url, 42)
                                  : q.label ?? 'No destination yet'}
                              </p>
                            </div>
                          </div>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleReclaimQr(q)}
                            aria-label={`Reclaim ${q.code}`}
                            className="-mr-1 min-h-[44px] shrink-0 px-2 text-muted hover:text-negative sm:min-h-7"
                          >
                            Reclaim
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Credentials */}
              <form
                onSubmit={handleSaveClientDetails}
                className="space-y-4 border-t border-line pt-5"
              >
                <div>
                  <h3 className="text-[13px] font-semibold text-ink">Account and credentials</h3>
                  <p className="mt-0.5 text-[12px] leading-5 text-muted">
                    Used by the client to sign in at the portal.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="edit-client-name" className="label">
                      Client name
                    </label>
                    <input
                      id="edit-client-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="input h-11 sm:h-10"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-client-email" className="label">
                      Login email
                    </label>
                    <input
                      id="edit-client-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="input h-11 sm:h-10"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-client-notes" className="label">
                    Internal notes
                  </label>
                  <input
                    id="edit-client-notes"
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="input h-11 sm:h-10"
                  />
                  <p className="hint">Only admins see this.</p>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <label htmlFor="reset-client-pw" className="label">
                      Reset password
                    </label>
                    <button
                      type="button"
                      onClick={() => setResetPasswordVal(generateStrongPassword(12))}
                      className="-mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-ink sm:min-h-7"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Generate new
                    </button>
                  </div>
                  <input
                    id="reset-client-pw"
                    type="text"
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="input h-11 font-mono sm:h-10"
                  />
                  <p className="hint">At least 8 characters. The current password is replaced on save.</p>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={savingClient}
                    className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                  >
                    {savingClient ? 'Saving…' : 'Save changes'}
                  </Button>
                </div>
              </form>

              {/* Danger zone */}
              <section aria-label="Danger zone" className="space-y-2 border-t border-line pt-5">
                <h3 className="text-[13px] font-semibold text-ink">Danger zone</h3>
                <p className="text-[12px] leading-5 text-muted">
                  {selectedClient.status === 'active'
                    ? 'Suspending portal access stops the client from signing in. Printed cards keep redirecting.'
                    : 'Portal access is suspended. Printed cards still redirect. Reactivate to let the client sign in again.'}
                </p>
                <Button
                  variant={selectedClient.status === 'active' ? 'danger' : 'secondary'}
                  onClick={() => void handleToggleClientStatus(selectedClient)}
                  disabled={savingClient}
                  className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                >
                  {selectedClient.status === 'active' ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      Suspend portal access
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Reactivate portal access
                    </>
                  )}
                </Button>
              </section>
            </div>
          </aside>
        </div>
      )}

      {/* Review request modal */}
      {reviewingRequest && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Review client QR request"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => !reviewSubmitting && setReviewingRequest(null)}
            aria-hidden="true"
          />

          <form
            onSubmit={handleSubmitReview}
            className="relative z-10 max-h-[90dvh] w-full space-y-4 overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-card sm:p-6 sm:pb-6"
            noValidate
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">
                  {reviewAction === 'approve' ? 'Approve request' : 'Decline request'}
                </h2>
                <p className="mt-1 text-[13px] leading-5 text-muted">
                  {reviewingRequest.client_name} requested{' '}
                  <span className="font-mono font-medium tabular-nums text-ink">
                    {reviewingRequest.requested_count}
                  </span>{' '}
                  {reviewingRequest.requested_count === 1 ? 'card' : 'cards'}.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setReviewingRequest(null)}
                aria-label="Close review modal"
                className="-mr-2 -mt-1 h-11 w-11 min-h-[44px] shrink-0 sm:h-9 sm:min-h-9 sm:w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {reviewingRequest.client_note && (
              <p className="rounded-control border border-line bg-raised px-3 py-2 text-[12px] leading-5 text-muted">
                &ldquo;{reviewingRequest.client_note}&rdquo;
              </p>
            )}

            {reviewAction === 'approve' && (
              <>
                <div>
                  <p className="label">Cards to grant</p>
                  <RollingCounter
                    value={
                      Number.isInteger(Number(approvedCountInput))
                        ? Number(approvedCountInput)
                        : 1
                    }
                    onChange={(next) => setApprovedCountInput(String(next))}
                    start={1}
                    min={1}
                    max={500}
                    label="Cards to grant"
                    corner={10}
                  />
                  <p className="hint">Grant the requested count, or adjust it.</p>
                </div>

                <div>
                  <p className="mb-1.5 text-[13px] font-medium text-ink">Fulfillment source</p>
                  <div className="grid grid-cols-2 gap-1 rounded-control border border-line bg-raised p-1">
                    <button
                      type="button"
                      aria-pressed={fulfillMode === 'generate'}
                      onClick={() => setFulfillMode('generate')}
                      className={cn(
                        'inline-flex min-h-[44px] items-center justify-center rounded-[4px] border px-2 text-[12px] font-medium transition-colors sm:min-h-9',
                        fulfillMode === 'generate'
                          ? 'border-line bg-surface text-ink'
                          : 'border-transparent text-muted hover:text-ink'
                      )}
                    >
                      Generate new
                    </button>
                    <button
                      type="button"
                      aria-pressed={fulfillMode === 'existing'}
                      onClick={() => setFulfillMode('existing')}
                      className={cn(
                        'inline-flex min-h-[44px] items-center justify-center rounded-[4px] border px-2 text-[12px] font-medium transition-colors sm:min-h-9',
                        fulfillMode === 'existing'
                          ? 'border-line bg-surface text-ink'
                          : 'border-transparent text-muted hover:text-ink'
                      )}
                    >
                      From inventory ({unownedBlankQrs.length})
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="review-admin-note" className="label">
                Note to client
              </label>
              <input
                id="review-admin-note"
                type="text"
                value={reviewAdminNote}
                onChange={(e) => setReviewAdminNote(e.target.value)}
                placeholder={
                  reviewAction === 'approve'
                    ? 'e.g. Approved 6 cards for your new branch.'
                    : 'e.g. Please settle the current batch invoice first.'
                }
                maxLength={240}
                className="input h-11 sm:h-10"
              />
              <p className="hint">Optional.</p>
            </div>

            {reviewError && (
              <p
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] leading-5 text-negative-ink"
                role="alert"
              >
                {reviewError}
              </p>
            )}

            <div className="flex flex-col-reverse items-stretch gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
              <Button
                variant="secondary"
                onClick={() => setReviewingRequest(null)}
                disabled={reviewSubmitting}
                className="min-h-[44px] w-full sm:w-auto sm:min-h-9"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewAction === 'approve' ? 'primary' : 'danger'}
                disabled={reviewSubmitting}
                className="min-h-[44px] w-full sm:w-auto sm:min-h-9"
              >
                {reviewAction === 'approve'
                  ? reviewSubmitting
                    ? 'Granting…'
                    : `Approve and grant ${approvedCountInput || '0'} cards`
                  : reviewSubmitting
                    ? 'Declining…'
                    : 'Decline request'}
              </Button>
            </div>
          </form>
        </div>
      )}

      <TemplateDownloadModal
        open={drawerDownloadOpen}
        links={drawerSelectedLinks}
        baseUrl={publicBaseUrl || window.location.origin}
        onClose={() => setDrawerDownloadOpen(false)}
        onSuccess={(message) => {
          setDrawerNotice(message);
          setDrawerSelectedQrIds(new Set());
        }}
      />
    </div>
  );
}
