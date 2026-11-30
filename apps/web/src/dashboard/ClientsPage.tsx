import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ClientAccountSummary,
  QrLink,
  QrRequestRecord,
  QrRequestStatus,
} from '@tapify/core';
import { api } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';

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

interface CreatedCredentials {
  name: string;
  email: string;
  password: string;
  assignedCount: number;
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
  const [initialSerialPrefix, setInitialSerialPrefix] = useState('');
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
  const [assignSerialPrefix, setAssignSerialPrefix] = useState('');
  const [assignPickSearch, setAssignPickSearch] = useState('');
  const [assignPickedIds, setAssignPickedIds] = useState<Set<number>>(new Set());
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Review request modal state
  const [reviewingRequest, setReviewingRequest] = useState<QrRequestRecord | null>(null);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject'>('approve');
  const [approvedCountInput, setApprovedCountInput] = useState('');
  const [fulfillMode, setFulfillMode] = useState<'generate' | 'existing'>('generate');
  const [reviewSerialPrefix, setReviewSerialPrefix] = useState('');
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
        (q.serial ?? '').toLowerCase().includes(term) ||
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
    setInitialSerialPrefix('');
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
      if (initialSerialPrefix.trim()) {
        payload.serialPrefix = initialSerialPrefix.trim();
      }
      payload.labelPrefix = name;
    } else if (initialMode === 'pick') {
      const ids = Array.from(initialPickedIds);
      if (ids.length === 0) {
        setCreateError('Select at least one QR code or switch initial assignment to None.');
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
          res.assignedQrs.length > 0 ? ` with ${res.assignedQrs.length} assigned QR codes` : ''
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
          serialPrefix: assignSerialPrefix.trim() || undefined,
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
          throw new Error('Select at least one QR code from inventory.');
        }
        res = await api.assignClientQrs(selectedClient.id, {
          mode: 'ids',
          qrIds: ids,
        });
      }

      setAssignPickedIds(new Set());
      setAssignSerialPrefix('');
      setDrawerNotice(
        `Assigned ${res.assignedQrs.length} QR ${res.assignedQrs.length === 1 ? 'code' : 'codes'} to ${selectedClient.name}.`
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
      setDrawerNotice(`Reclaimed ${qr.code} back to Admin inventory.`);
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
    setReviewSerialPrefix('');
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
        serialPrefix: reviewSerialPrefix.trim() || undefined,
        labelPrefix: reviewingRequest.client_name,
        adminNote: reviewAdminNote.trim() || undefined,
      });
      setReviewingRequest(null);
      setNotice(
        reviewAction === 'approve'
          ? `Approved request from ${reviewingRequest.client_name} and granted ${res.assignedQrs.length} QR codes.`
          : `Declined request from ${reviewingRequest.client_name}.`
      );
      await loadAll();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Client Accounts &amp; QR Requests
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Issue dedicated client logins, assign QR batches, and approve or adjust client QR requests.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Create Client Account
        </button>
      </div>

      {/* KPI Strip */}
      <section aria-label="Client summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Client Accounts</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {clients.length.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">QRs Assigned to Clients</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {totalAssignedQrs.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Pending QR Requests</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              pendingRequestCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {pendingRequestCount.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Blank Admin Inventory</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {unownedBlankQrs.length.toLocaleString()}
          </p>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Segmented View Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Clients section tabs"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'clients'}
            onClick={() => setActiveTab('clients')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 min-h-[38px] sm:min-h-[32px] text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'clients'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Client Accounts</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">
              {clients.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'requests'}
            onClick={() => setActiveTab('requests')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 min-h-[38px] sm:min-h-[32px] text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'requests'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>QR Requests</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                pendingRequestCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'
              }`}
            >
              {pendingRequestCount > 0 ? `${pendingRequestCount} pending` : requests.length}
            </span>
          </button>
        </div>

        {activeTab === 'clients' ? (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Search client name or email…"
              aria-label="Search client accounts"
              className="w-full pl-9 pr-3 min-h-[40px] sm:min-h-[36px] text-base sm:text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        ) : (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setRequestFilter(status)}
                className={`px-2.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  requestFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'pending'
                  ? 'Pending'
                  : status === 'approved'
                    ? 'Approved'
                    : status === 'rejected'
                      ? 'Declined'
                      : 'All'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: CLIENT ACCOUNTS */}
      {activeTab === 'clients' && (
        <section aria-label="Client accounts list" className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 bg-slate-100 rounded-md animate-pulse" />
              ))}
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="p-8 sm:p-12 text-center">
              <p className="text-sm font-medium text-slate-900">
                {clients.length === 0
                  ? 'No client accounts created yet'
                  : 'No clients match your search'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {clients.length === 0
                  ? 'Create a client account when you sell a batch of QR cards so buyers can manage their own destinations and request extra QRs without calling you.'
                  : 'Try searching by a different business name or email address.'}
              </p>
              {clients.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create First Client Account
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile cards */}
              <ul className="md:hidden divide-y divide-slate-200">
                {filteredClients.map((client) => (
                  <li key={client.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{client.name}</p>
                        <p className="text-xs font-mono text-slate-500 truncate">{client.email}</p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          client.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {client.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{client.qr_count} QRs</span>
                      <span className="text-slate-300">·</span>
                      <span>{client.active_qr_count} active</span>
                      <span className="text-slate-300">·</span>
                      <span>{client.total_scans.toLocaleString()} scans</span>
                      {client.pending_requests > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-amber-700 font-semibold">
                            {client.pending_requests} pending req
                          </span>
                        </>
                      )}
                    </div>
                    <div className="pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openClientDrawer(client)}
                        className="flex-1 min-h-[40px] px-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Manage &amp; Assign QRs
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-4 pr-3">Client / Login Email</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Assigned QRs</th>
                      <th className="py-2.5 px-3 text-right">Total Scans</th>
                      <th className="py-2.5 px-3 text-right">Requests</th>
                      <th className="py-2.5 px-3">Created</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredClients.map((client) => (
                      <tr
                        key={client.id}
                        onClick={() => openClientDrawer(client)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pl-4 pr-3">
                          <div className="font-medium text-slate-900">{client.name}</div>
                          <div className="text-xs font-mono text-slate-500 mt-0.5">{client.email}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              client.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {client.status === 'active' ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900">
                            {client.qr_count}
                          </span>
                          <span className="text-xs text-slate-400 ml-1">
                            ({client.active_qr_count} active)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {client.total_scans.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {client.pending_requests > 0 ? (
                            <span className="text-xs font-semibold text-amber-700">
                              {client.pending_requests} pending
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateTime(client.created_at)}
                        </td>
                        <td
                          className="py-3 pl-3 pr-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openClientDrawer(client)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: QR REQUESTS */}
      {activeTab === 'requests' && (
        <section aria-label="Client QR requests" className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">
              {[0, 1].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded-md animate-pulse" />
              ))}
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-8 sm:p-12 text-center">
              <p className="text-sm font-medium text-slate-900">
                No {requestFilter === 'all' ? '' : requestFilter} QR requests
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                When clients request additional QR codes from their portal, their requests appear here for your approval.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {filteredRequests.map((req) => (
                <li
                  key={req.id}
                  className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-slate-900">{req.client_name}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-mono text-slate-500">{req.client_email}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      {req.status === 'pending' ? (
                        <span className="text-xs font-medium text-amber-700">Pending Review</span>
                      ) : req.status === 'approved' ? (
                        <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
                          Approved · {req.approved_count ?? req.requested_count} granted
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">Declined</span>
                      )}
                    </div>

                    <p className="text-sm text-slate-800">
                      Requested{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {req.requested_count}
                      </span>{' '}
                      QR {req.requested_count === 1 ? 'code' : 'codes'}
                      <span className="text-xs text-slate-400 font-mono tabular-nums ml-2">
                        {formatDateTime(req.created_at)}
                      </span>
                    </p>

                    {req.client_note && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded px-2.5 py-1.5 max-w-2xl">
                        Client note: &ldquo;{req.client_note}&rdquo;
                      </p>
                    )}

                    {req.admin_note && (
                      <p className="text-xs text-slate-500">
                        Admin note: {req.admin_note}
                        {req.reviewed_at ? ` · ${formatDateTime(req.reviewed_at)}` : ''}
                      </p>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReviewModal(req, 'approve')}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Grant QRs
                      </button>
                      <button
                        type="button"
                        onClick={() => openReviewModal(req, 'reject')}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* CREATE CLIENT ACCOUNT MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create client account"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !creating && setCreateOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {createdCredentials ? 'Client Account Ready' : 'Create Client Account'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {createdCredentials
                    ? 'Copy these credentials and share them securely with your buyer. The password is only shown once.'
                    : 'Give a buyer their own portal login to manage only the QR cards assigned to them.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdCredentials ? (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Client</span>
                    <span className="font-semibold text-slate-900">{createdCredentials.name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Portal URL</span>
                    <code className="font-mono text-slate-800">{window.location.origin}/login</code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Login Email</span>
                    <code className="font-mono text-slate-900">{createdCredentials.email}</code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Password</span>
                    <code className="font-mono font-semibold text-slate-900">
                      {createdCredentials.password}
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                    <span className="text-slate-500">Initial QR Batch</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {createdCredentials.assignedCount} assigned
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyCredentials()}
                    className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer"
                  >
                    {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCreds ? 'Copied Credentials' : 'Copy Login Credentials'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateClient} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="client-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Client / Business name
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Sharma Dental Clinic"
                    maxLength={120}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="client-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Login email
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="owner@sharmadental.com"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="client-password" className="block text-xs font-medium text-slate-700">
                      Portal password (min. 8 characters)
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPassword(generateStrongPassword(12))}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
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
                      className="w-full pl-3 pr-10 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="client-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Internal notes (optional)
                  </label>
                  <input
                    id="client-notes"
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="e.g. Bought 10 Google review acrylic stands"
                    maxLength={240}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                {/* Initial QR Assignment */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <p className="text-xs font-semibold text-slate-900">Initial QR Assignment</p>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'generate', label: 'Generate new' },
                        { id: 'pick', label: `Existing (${unownedQrs.length})` },
                        { id: 'none', label: 'None yet' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInitialMode(opt.id)}
                        className={`px-2 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                          initialMode === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {initialMode === 'generate' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="init-qr-count" className="block text-xs font-medium text-slate-700 mb-1">
                          Quantity (1–100)
                        </label>
                        <input
                          id="init-qr-count"
                          type="number"
                          min={1}
                          max={100}
                          value={initialCount}
                          onChange={(e) => setInitialCount(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                      </div>
                      <div>
                        <label htmlFor="init-serial-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                          Serial prefix (optional)
                        </label>
                        <input
                          id="init-serial-prefix"
                          type="text"
                          value={initialSerialPrefix}
                          onChange={(e) => setInitialSerialPrefix(e.target.value)}
                          placeholder="e.g. SHARMA"
                          maxLength={20}
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  {initialMode === 'pick' && (
                    <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
                      {unownedQrs.length === 0 ? (
                        <p className="p-3 text-xs text-slate-500">
                          No unowned QR codes available. Switch to &ldquo;Generate new&rdquo; instead.
                        </p>
                      ) : (
                        unownedQrs.slice(0, 50).map((q) => {
                          const checked = initialPickedIds.has(q.id);
                          return (
                            <label
                              key={q.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0">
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
                                  className="rounded border-slate-300 text-blue-600"
                                />
                                <span className="font-mono font-semibold text-slate-900">{q.code}</span>
                                <span className="font-mono text-slate-500">{q.serial ?? `#${q.id}`}</span>
                                <span className="text-slate-600 truncate">{q.label ?? 'Unassigned'}</span>
                              </span>
                              <StatusText status={q.status} />
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {createError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                    {createError}
                  </p>
                )}

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    disabled={creating}
                    className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {creating ? 'Creating…' : 'Create Client Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CLIENT MANAGEMENT SLIDE-OVER DRAWER */}
      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Manage client ${selectedClient.name}`}
        >
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setSelectedClientId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full sm:max-w-xl bg-white border-t sm:border-t-0 sm:border-l border-slate-200 h-[92dvh] sm:h-full rounded-t-2xl sm:rounded-none flex flex-col shadow-xl">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-semibold text-slate-900 truncate">
                    {selectedClient.name}
                  </h2>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span
                    className={`text-xs font-medium ${
                      selectedClient.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {selectedClient.status === 'active' ? 'Active' : 'Suspended'}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-500 mt-0.5 truncate">
                  {selectedClient.email} · {selectedClient.qr_count} QRs ·{' '}
                  {selectedClient.total_scans.toLocaleString()} scans
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close client drawer"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-md cursor-pointer shrink-0"
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-6">
              {drawerNotice && (
                <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                  {drawerNotice}
                </p>
              )}
              {drawerError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {drawerError}
                </p>
              )}

              {/* Assign More QR Codes */}
              <form
                onSubmit={handleAssignQrsToClient}
                className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Assign QR Codes</h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {unownedBlankQrs.length} blank in stock
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-md">
                  {(
                    [
                      { id: 'generate', label: 'Generate new' },
                      { id: 'auto_inventory', label: 'Blank stock' },
                      { id: 'ids', label: 'Pick specific' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAssignMode(opt.id)}
                      className={`px-2 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                        assignMode === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {assignMode === 'generate' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="drawer-gen-count" className="block text-xs font-medium text-slate-700 mb-1">
                        New QRs to generate
                      </label>
                      <input
                        id="drawer-gen-count"
                        type="number"
                        min={1}
                        max={100}
                        value={assignCount}
                        onChange={(e) => setAssignCount(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="drawer-serial-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                        Serial prefix (optional)
                      </label>
                      <input
                        id="drawer-serial-prefix"
                        type="text"
                        value={assignSerialPrefix}
                        onChange={(e) => setAssignSerialPrefix(e.target.value)}
                        placeholder="e.g. BATCH2"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                    </div>
                  </div>
                )}

                {assignMode === 'auto_inventory' && (
                  <div>
                    <label htmlFor="drawer-inv-count" className="block text-xs font-medium text-slate-700 mb-1">
                      Quantity from blank unowned stock ({unownedBlankQrs.length} available)
                    </label>
                    <input
                      id="drawer-inv-count"
                      type="number"
                      min={1}
                      max={Math.max(1, unownedBlankQrs.length)}
                      value={assignCount}
                      onChange={(e) => setAssignCount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                  </div>
                )}

                {assignMode === 'ids' && (
                  <div className="space-y-2">
                    <input
                      type="search"
                      value={assignPickSearch}
                      onChange={(e) => setAssignPickSearch(e.target.value)}
                      placeholder="Filter unowned QRs by code, serial, or label…"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                    <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
                      {filteredUnownedForPick.length === 0 ? (
                        <p className="p-3 text-xs text-slate-500">No unowned QR codes match.</p>
                      ) : (
                        filteredUnownedForPick.slice(0, 60).map((q) => (
                          <label
                            key={q.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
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
                                className="rounded border-slate-300 text-blue-600"
                              />
                              <span className="font-mono font-semibold text-slate-900">{q.code}</span>
                              <span className="font-mono text-slate-500">{q.serial ?? `#${q.id}`}</span>
                              <span className="text-slate-600 truncate">{q.label ?? 'Untitled'}</span>
                            </span>
                            <StatusText status={q.status} />
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={assignSubmitting}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {assignSubmitting ? 'Assigning…' : 'Assign to Client'}
                </button>
              </form>

              {/* Assigned QRs List */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Assigned QR Codes ({selectedClientQrs.length})
                    </h3>
                    {selectedClientQrs.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleAllDrawerQrs}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        {allDrawerQrsSelected ? 'Clear selection' : 'Select all'}
                      </button>
                    )}
                  </div>
                  {drawerSelectedLinks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDrawerDownloadOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Cards ({drawerSelectedLinks.length})
                    </button>
                  )}
                </div>
                {selectedClientQrs.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-md p-3.5">
                    No QR codes assigned yet. Generate or assign a batch above.
                  </p>
                ) : (
                  <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {selectedClientQrs.map((q) => {
                      const isChecked = drawerSelectedQrIds.has(q.id);
                      return (
                        <li
                          key={q.id}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                            isChecked ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleDrawerQr(q.id)}
                              aria-label={`Select assigned QR ${q.code}`}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-slate-900">{q.code}</span>
                                <span className="font-mono text-slate-500">{q.serial ?? `#${q.id}`}</span>
                                <span className="text-slate-300">·</span>
                                <StatusText status={q.status} />
                              </div>
                              <p className="text-slate-600 truncate mt-0.5">
                                {q.destination_url ? truncateUrl(q.destination_url, 42) : q.label ?? 'Unassigned'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleReclaimQr(q)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
                          >
                            Reclaim
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Account Credentials & Status */}
              <form
                onSubmit={handleSaveClientDetails}
                className="pt-5 border-t border-slate-200 space-y-3.5"
              >
                <h3 className="text-sm font-semibold text-slate-900">Account &amp; Credentials</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-client-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Client name
                    </label>
                    <input
                      id="edit-client-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-client-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Login email
                    </label>
                    <input
                      id="edit-client-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-client-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Internal notes
                  </label>
                  <input
                    id="edit-client-notes"
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="reset-client-pw" className="block text-xs font-medium text-slate-700">
                      Reset password (leave blank to keep current)
                    </label>
                    <button
                      type="button"
                      onClick={() => setResetPasswordVal(generateStrongPassword(12))}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      Generate new
                    </button>
                  </div>
                  <input
                    id="reset-client-pw"
                    type="text"
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Enter new password (min. 8 characters)"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                  />
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <button
                    type="submit"
                    disabled={savingClient}
                    className="w-full sm:w-auto px-4 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingClient ? 'Saving…' : 'Save Account Changes'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleClientStatus(selectedClient)}
                    disabled={savingClient}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-[36px] text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      selectedClient.status === 'active'
                        ? 'text-red-700 bg-white border-red-200 hover:bg-red-50'
                        : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {selectedClient.status === 'active' ? (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Suspend Login
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Reactivate Login
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </aside>
        </div>
      )}

      {/* REVIEW QR REQUEST MODAL (ADMIN DISCRETION QUANTITY) */}
      {reviewingRequest && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Review client QR request"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !reviewSubmitting && setReviewingRequest(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSubmitReview}
            className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-xl"
            noValidate
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {reviewAction === 'approve'
                    ? `Approve QR Request — ${reviewingRequest.client_name}`
                    : `Decline Request — ${reviewingRequest.client_name}`}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Client requested{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {reviewingRequest.requested_count}
                  </span>{' '}
                  QR {reviewingRequest.requested_count === 1 ? 'code' : 'codes'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingRequest(null)}
                aria-label="Close review modal"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reviewingRequest.client_note && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                &ldquo;{reviewingRequest.client_note}&rdquo;
              </p>
            )}

            {reviewAction === 'approve' && (
              <>
                <div>
                  <label htmlFor="review-approved-count" className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity to grant (your discretion)
                  </label>
                  <input
                    id="review-approved-count"
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={approvedCountInput}
                    onChange={(e) => setApprovedCountInput(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    You can reimburse the exact requested amount, fewer, or more cards.
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Fulfillment source
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => setFulfillMode('generate')}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                        fulfillMode === 'generate'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Generate fresh QRs
                    </button>
                    <button
                      type="button"
                      onClick={() => setFulfillMode('existing')}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                        fulfillMode === 'existing'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Blank stock ({unownedBlankQrs.length})
                    </button>
                  </div>
                </div>

                {fulfillMode === 'generate' && (
                  <div>
                    <label htmlFor="review-serial-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                      Serial prefix (optional)
                    </label>
                    <input
                      id="review-serial-prefix"
                      type="text"
                      value={reviewSerialPrefix}
                      onChange={(e) => setReviewSerialPrefix(e.target.value)}
                      placeholder="e.g. EXTRA"
                      maxLength={20}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="review-admin-note" className="block text-xs font-medium text-slate-700 mb-1">
                Note to client (optional)
              </label>
              <input
                id="review-admin-note"
                type="text"
                value={reviewAdminNote}
                onChange={(e) => setReviewAdminNote(e.target.value)}
                placeholder={
                  reviewAction === 'approve'
                    ? 'e.g. Approved 6 cards for your new branch.'
                    : 'e.g. Please settle current batch invoice first.'
                }
                maxLength={240}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>

            {reviewError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                {reviewError}
              </p>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReviewingRequest(null)}
                disabled={reviewSubmitting}
                className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewSubmitting}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white rounded-md disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                  reviewAction === 'approve'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {reviewAction === 'approve' ? (
                  <>
                    <Layers className="w-3.5 h-3.5" />
                    {reviewSubmitting
                      ? 'Granting…'
                      : `Approve & Grant ${approvedCountInput || '0'} QRs`}
                  </>
                ) : reviewSubmitting ? (
                  'Declining…'
                ) : (
                  'Decline Request'
                )}
              </button>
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
