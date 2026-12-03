import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Inbox,
  Plus,
  RefreshCw,
  SearchX,
  ShieldAlert,
  ShieldCheck,
  Users,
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
import { LabelInput } from '../components/ui/LabelInput';
import { Checkbox } from '../components/ui/Checkbox';
import { Search } from '../components/ui/Search';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { IosSheet } from '../components/ui/IosSheet';
import { useToast } from '../components/ui/ToastStack';
import { RollingCounter } from '../components/RollingCounter';
import './ClientsPage.css';

type ClientTab = 'clients' | 'requests';
type ReviewAction = 'approve' | 'reject';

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

function clientInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return (words[0] ?? '').slice(0, 2).toUpperCase();
  return `${(words[0] ?? '').charAt(0)}${(words[1] ?? '').charAt(0)}`.toUpperCase();
}

function readableError(err: unknown, fallback: string): string {
  if (err instanceof TypeError) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return err instanceof Error && err.message ? err.message : fallback;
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
    <Badge tone={status === 'active' ? 'positive' : 'negative'} dot>
      {status === 'active' ? 'Active' : 'Suspended'}
    </Badge>
  );
}

function RequestStatusBadge({ status }: { status: QrRequestStatus }) {
  if (status === 'approved') {
    return (
      <Badge tone="positive" dot>
        Approved
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge tone="neutral" dot>
        Declined
      </Badge>
    );
  }
  return (
    <Badge tone="warning" dot>
      Pending review
    </Badge>
  );
}

function ClientDetails({
  client,
  latestRequest,
}: {
  client: ClientAccountSummary;
  latestRequest: QrRequestRecord | undefined;
}) {
  return (
    <div className="clients-detail">
      <div className="clients-detail-block">
        <p className="clients-detail-label">Internal note</p>
        <p className="clients-detail-text">
          {client.notes?.trim() ? client.notes.trim() : 'No internal note.'}
        </p>
      </div>

      <div className="clients-detail-block">
        <p className="clients-detail-label">Latest request</p>
        {latestRequest ? (
          <div className="clients-detail-request">
            <div className="clients-detail-request-line">
              <RequestStatusBadge status={latestRequest.status} />
              <span className="clients-detail-request-meta">
                {latestRequest.requested_count}{' '}
                {latestRequest.requested_count === 1 ? 'card' : 'cards'} ·{' '}
                {formatShortDate(latestRequest.created_at)}
              </span>
            </div>
            {latestRequest.client_note && (
              <p className="clients-detail-quote">“{latestRequest.client_note}”</p>
            )}
          </div>
        ) : (
          <p className="clients-detail-text">No requests yet.</p>
        )}
      </div>

      <p className="clients-detail-footnote">
        Created {formatDateTime(client.created_at)}
        <span aria-hidden="true"> · </span>
        Updated {formatDateTime(client.updated_at)}
      </p>
    </div>
  );
}

export function ClientsPage() {
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<ClientTab>('clients');
  const [tabTransition, setTabTransition] = useState(false);
  const [tabAnimate, setTabAnimate] = useState(false);
  const [tabIndicator, setTabIndicator] = useState({ x: 0, width: 0 });
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<ClientTab, HTMLButtonElement | null>>({
    clients: null,
    requests: null,
  });

  const [clients, setClients] = useState<ClientAccountSummary[]>([]);
  const [requests, setRequests] = useState<QrRequestRecord[]>([]);
  const [allQrs, setAllQrs] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [clientSearch, setClientSearch] = useState('');
  const [requestFilter, setRequestFilter] = useState<QrRequestStatus | 'all'>('pending');
  const [expandedClientId, setExpandedClientId] = useState<number | null>(null);
  const [recentReviewId, setRecentReviewId] = useState<number | null>(null);

  // The first data arrival may reveal four rows once. It must never replay.
  const [revealRows, setRevealRows] = useState(false);
  const firstLoadRef = useRef(true);
  const revealTimerRef = useRef<number | null>(null);

  // Create client sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [initialMode, setInitialMode] = useState<'none' | 'generate' | 'pick'>('generate');
  const [initialCount, setInitialCount] = useState('5');
  const [initialPickedIds, setInitialPickedIds] = useState<Set<number>>(new Set());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<CreatedCredentials | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const createErrorRef = useRef<HTMLParagraphElement | null>(null);
  const createSuccessRef = useRef<HTMLDivElement | null>(null);

  // Edit client sheet
  const [editOpen, setEditOpen] = useState(false);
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
  const [confirmDisable, setConfirmDisable] = useState(false);
  const disableActionRef = useRef<HTMLButtonElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);
  const drawerErrorRef = useRef<HTMLParagraphElement | null>(null);

  // Assign cards inside the edit sheet
  const [assignMode, setAssignMode] = useState<'generate' | 'auto_inventory' | 'ids'>('generate');
  const [assignCount, setAssignCount] = useState('5');
  const [assignPickSearch, setAssignPickSearch] = useState('');
  const [assignPickedIds, setAssignPickedIds] = useState<Set<number>>(new Set());
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Review request sheet
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewingRequest, setReviewingRequest] = useState<QrRequestRecord | null>(null);
  const [reviewAction, setReviewAction] = useState<ReviewAction>('approve');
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

      if (firstLoadRef.current) {
        firstLoadRef.current = false;
        setRevealRows(true);
        if (revealTimerRef.current !== null) {
          window.clearTimeout(revealTimerRef.current);
        }
        revealTimerRef.current = window.setTimeout(() => {
          revealTimerRef.current = null;
          setRevealRows(false);
        }, 380);
      }
    } catch (err) {
      setError(readableError(err, 'Could not load clients and requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  /* Requests arrive from client portals while this admin page is open.
     Refresh them on demand — when the request tab becomes active or the
     window regains focus — never on a timer. */
  const refreshRequests = useCallback(async () => {
    try {
      const res = await api.listAdminRequests('all');
      setRequests(res.requests);
    } catch {
      // Keep the page's last good request list; a focus refresh is silent.
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'requests') return;
    void refreshRequests();
    const onFocus = () => void refreshRequests();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [activeTab, refreshRequests]);

  useEffect(
    () => () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (tabAnimate) return;
    const frame = window.requestAnimationFrame(() => setTabAnimate(true));
    return () => window.cancelAnimationFrame(frame);
  }, [tabAnimate]);

  useLayoutEffect(() => {
    const measure = () => {
      const selected = tabRefs.current[activeTab];
      if (!selected) return;
      setTabIndicator((previous) => {
        const next = { x: selected.offsetLeft, width: selected.offsetWidth };
        return previous.x === next.x && previous.width === next.width ? previous : next;
      });
    };

    measure();
    const list = tabListRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const tab of Object.values(tabRefs.current)) {
      if (tab) observer.observe(tab);
    }
    return () => observer.disconnect();
  }, [activeTab, clients.length, requests, loading, error]);

  useEffect(() => {
    setDrawerSelectedQrIds(new Set());
    setDrawerDownloadOpen(false);
    setConfirmDisable(false);
  }, [selectedClientId]);

  useEffect(() => {
    if (createError) createErrorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [createError]);

  useEffect(() => {
    if (createdCredentials) createSuccessRef.current?.scrollIntoView({ block: 'start' });
  }, [createdCredentials]);

  useEffect(() => {
    if (drawerError) drawerErrorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [drawerError]);

  const stopReveal = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setRevealRows(false);
  }, []);

  const changeTab = (tab: ClientTab) => {
    if (tab === activeTab) return;
    stopReveal();
    setRecentReviewId(null);
    setExpandedClientId(null);
    setConfirmDisable(false);
    setTabTransition(true);
    setActiveTab(tab);
  };

  const handleClientSearch = (value: string) => {
    stopReveal();
    setClientSearch(value);
  };

  const handleRequestFilter = (value: QrRequestStatus | 'all') => {
    stopReveal();
    setRecentReviewId(null);
    setRequestFilter(value);
  };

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
    const recent = requestFilter === 'pending' ? recentReviewId : null;
    return requests.filter(
      (r) => requestFilter === 'all' || r.status === requestFilter || r.id === recent
    );
  }, [requests, requestFilter, recentReviewId]);

  const requestsByClient = useMemo(() => {
    const map = new Map<number, QrRequestRecord[]>();
    for (const request of requests) {
      const list = map.get(request.client_id);
      if (list) list.push(request);
      else map.set(request.client_id, [request]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return map;
  }, [requests]);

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

  const activeClientCount = clients.filter((c) => c.status === 'active').length;
  const countsUnavailable =
    Boolean(error) && !loading && clients.length === 0 && requests.length === 0;

  const summaryLine = loading
    ? 'Loading client accounts, assigned cards, and requests…'
    : countsUnavailable
      ? 'Client accounts, cards, and requests are unavailable.'
      : clients.length === 0
        ? 'No client accounts yet. Create one to give a buyer a portal login.'
        : `${clients.length} client ${clients.length === 1 ? 'account holds' : 'accounts hold'} ${totalAssignedQrs} ${totalAssignedQrs === 1 ? 'card' : 'cards'}; ${
            pendingRequestCount === 0
              ? 'no requests are waiting for review'
              : `${pendingRequestCount} ${pendingRequestCount === 1 ? 'request is' : 'requests are'} waiting for review`
          }.`;

  const dialogDescriptionId = 'clients-sheet-description';

  const openClientDrawer = (client: ClientAccountSummary) => {
    setSelectedClientId(client.id);
    setEditOpen(true);
    setEditName(client.name);
    setEditEmail(client.email);
    setEditNotes(client.notes ?? '');
    setResetPasswordVal('');
    setDrawerError(null);
    setDrawerNotice(null);
    setConfirmDisable(false);
    setDrawerSelectedQrIds(new Set());
    setDrawerDownloadOpen(false);
    setAssignPickedIds(new Set());
    setAssignPickSearch('');
    setAssignMode('generate');
    setAssignCount('5');
  };

  const closeClientDrawer = () => {
    if (savingClient || assignSubmitting) return;
    setDrawerDownloadOpen(false);
    setConfirmDisable(false);
    setEditOpen(false);
  };

  const openCreateModal = () => {
    setCreateOpen(true);
    setNewName('');
    setNewEmail('');
    setNewPassword(generateStrongPassword(12));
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
          res.assignedQrs.length > 0
            ? ` with ${res.assignedQrs.length} assigned ${
                res.assignedQrs.length === 1 ? 'card' : 'cards'
              }`
            : ''
        }.`
      );
      toast({
        title: 'Client created',
        description: `${res.client.name} can sign in with ${res.client.email}.`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      setCreateError(readableError(err, 'Could not create client account.'));
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const loginUrl = `${window.location.origin}/portal/login`;
    const text = [
      `Tapify client portal login — ${createdCredentials.name}`,
      `Portal URL: ${loginUrl}`,
      `Email: ${createdCredentials.email}`,
      `Password: ${createdCredentials.password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      window.setTimeout(() => setCopiedCreds(false), 2000);
    } catch {
      // Clipboard is blocked in some restricted frames.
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
      toast({
        title: 'Client updated',
        description: resetPasswordVal.trim()
          ? `${selectedClient.name} has a new portal password.`
          : `${selectedClient.name}'s details were saved.`,
        tone: 'success',
      });
      setResetPasswordVal('');
      await loadAll();
    } catch (err) {
      setDrawerError(readableError(err, 'Could not update client.'));
    } finally {
      setSavingClient(false);
    }
  };

  const handleToggleClientStatus = async (client: ClientAccountSummary) => {
    setDrawerError(null);
    setDrawerNotice(null);
    setConfirmDisable(false);
    setSavingClient(true);
    const nextStatus = client.status === 'active' ? 'disabled' : 'active';
    try {
      await api.updateClient(client.id, { status: nextStatus });
      setDrawerNotice(
        nextStatus === 'disabled'
          ? 'Client portal access suspended immediately. Their printed QR cards keep redirecting.'
          : 'Client portal access reactivated.'
      );
      toast({
        title: nextStatus === 'disabled' ? 'Portal access suspended' : 'Portal access restored',
        description: `${client.name} ${
          nextStatus === 'disabled' ? 'cannot sign in' : 'can sign in again'
        }; printed cards keep redirecting.`,
        tone: nextStatus === 'disabled' ? 'warning' : 'success',
      });
      await loadAll();
    } catch (err) {
      setDrawerError(readableError(err, 'Could not update status.'));
    } finally {
      setSavingClient(false);
    }
  };

  const handleAssignModeChange = (mode: 'generate' | 'auto_inventory' | 'ids') => {
    setAssignMode(mode);
    if (mode === 'auto_inventory') {
      const max = Math.max(1, unownedBlankQrs.length);
      setAssignCount((current) => String(Math.min(Math.max(1, Number(current) || 1), max)));
    } else if (mode === 'generate') {
      setAssignCount((current) => String(Math.min(Math.max(1, Number(current) || 1), 100)));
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
        `Assigned ${res.assignedQrs.length} ${
          res.assignedQrs.length === 1 ? 'card' : 'cards'
        } to ${selectedClient.name}.`
      );
      toast({
        title: 'Cards assigned',
        description: `${res.assignedQrs.length} ${
          res.assignedQrs.length === 1 ? 'card' : 'cards'
        } moved to ${selectedClient.name}.`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      setDrawerError(readableError(err, 'Assignment failed.'));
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
      setDrawerSelectedQrIds((previous) => {
        const next = new Set(previous);
        next.delete(qr.id);
        return next;
      });
      setDrawerNotice(`Reclaimed ${qr.code} back to admin inventory.`);
      toast({
        title: 'Card reclaimed',
        description: `${qr.code} is back in admin inventory.`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      setDrawerError(readableError(err, 'Could not reclaim QR.'));
    }
  };

  const openReviewModal = (request: QrRequestRecord) => {
    setReviewingRequest(request);
    setReviewAction(request.status === 'rejected' ? 'reject' : 'approve');
    setApprovedCountInput(String(request.approved_count ?? request.requested_count));
    setFulfillMode('generate');
    setReviewAdminNote('');
    setReviewError(null);
    setReviewOpen(true);
  };

  const closeReviewModal = () => {
    if (reviewSubmitting) return;
    setReviewOpen(false);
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
      setReviewOpen(false);
      setRecentReviewId(reviewingRequest.id);
      setNotice(
        reviewAction === 'approve'
          ? `Approved request from ${reviewingRequest.client_name} and granted ${
              res.assignedQrs.length
            } ${res.assignedQrs.length === 1 ? 'card' : 'cards'}.`
          : `Declined request from ${reviewingRequest.client_name}.`
      );
      toast({
        title: reviewAction === 'approve' ? 'Request approved' : 'Request declined',
        description:
          reviewAction === 'approve'
            ? `${res.assignedQrs.length} ${
                res.assignedQrs.length === 1 ? 'card' : 'cards'
              } granted to ${reviewingRequest.client_name}.`
            : `${reviewingRequest.client_name} was notified.`,
        tone: reviewAction === 'approve' ? 'success' : 'neutral',
      });
      await loadAll();
    } catch (err) {
      setReviewError(readableError(err, 'Review failed.'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const openDisableConfirm = () => {
    setConfirmDisable(true);
    window.requestAnimationFrame(() => confirmCancelRef.current?.focus());
  };

  const cancelDisableConfirm = () => {
    setConfirmDisable(false);
    window.requestAnimationFrame(() => disableActionRef.current?.focus());
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, tab: ClientTab) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    const next: ClientTab =
      event.key === 'Home'
        ? 'clients'
        : event.key === 'End'
          ? 'requests'
          : tab === 'clients'
            ? 'requests'
            : 'clients';
    changeTab(next);
    tabRefs.current[next]?.focus();
  };

  const clientCountChip = loading || countsUnavailable ? '—' : String(clients.length);
  const requestCountChip =
    loading || countsUnavailable ? '—' : `${pendingRequestCount} pending`;

  const clientCaption = loading
    ? 'Loading…'
    : countsUnavailable
      ? 'Unavailable'
      : clientSearch.trim()
        ? `${filteredClients.length} of ${clients.length} accounts`
        : `${clients.length} ${clients.length === 1 ? 'account' : 'accounts'}${
            activeClientCount < clients.length ? ` · ${clients.length - activeClientCount} suspended` : ''
          }`;

  const recentRequestShown =
    requestFilter === 'pending' &&
    recentReviewId !== null &&
    filteredRequests.some((request) => request.id === recentReviewId);

  const requestCaption = loading
    ? 'Loading…'
    : countsUnavailable
      ? 'Unavailable'
      : requestFilter === 'all'
        ? `${requests.length} ${requests.length === 1 ? 'request' : 'requests'}`
        : recentRequestShown
          ? `${pendingRequestCount} pending · 1 just reviewed`
          : `${filteredRequests.length} of ${requests.length} shown`;

  const requestFilterLabel =
    requestFilter === 'all' ? 'requests' : REQUEST_STATUS_LABELS[requestFilter].toLowerCase();

  const safeApprovedCount = (() => {
    const parsed = Math.floor(Number(approvedCountInput));
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  })();

  const latestRequestFor = (clientId: number) => requestsByClient.get(clientId)?.[0];

  const renderClientDetails = (client: ClientAccountSummary) => (
    <ClientDetails client={client} latestRequest={latestRequestFor(client.id)} />
  );

  return (
    <div className="clients-page">
      <PageHeader
        title="Clients"
        description={summaryLine}
        actions={
          <Button
            variant="primary"
            onClick={openCreateModal}
            aria-label="New client account"
            className="clients-new-button"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            New client
          </Button>
        }
      />

      <section
        className="clients-kpis"
        aria-label="Client summary metrics"
        aria-busy={loading}
      >
        <div className="clients-kpi">
          <p className="clients-kpi-label">Client accounts</p>
          <p className="clients-kpi-value">
            {loading ? (
              <span className="clients-skel clients-skel-value" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat value={clients.length} animateOnMount ariaLabel="Client accounts" />
            )}
          </p>
          <p className="clients-kpi-note">
            {loading ? (
              <span className="clients-skel clients-skel-note" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              `${activeClientCount} active`
            )}
          </p>
        </div>

        <div className="clients-kpi">
          <p className="clients-kpi-label">Cards with clients</p>
          <p className="clients-kpi-value">
            {loading ? (
              <span className="clients-skel clients-skel-value" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat
                value={totalAssignedQrs}
                animateOnMount
                ariaLabel="Cards with clients"
              />
            )}
          </p>
          <p className="clients-kpi-note">
            {loading ? (
              <span className="clients-skel clients-skel-note" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              'Assigned across portals'
            )}
          </p>
        </div>

        <div className="clients-kpi">
          <p className="clients-kpi-label">Pending requests</p>
          <p className="clients-kpi-value">
            {loading ? (
              <span className="clients-skel clients-skel-value" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat
                value={pendingRequestCount}
                animateOnMount
                ariaLabel="Pending requests"
              />
            )}
          </p>
          <p
            className={cn(
              'clients-kpi-note',
              !loading && !countsUnavailable && pendingRequestCount > 0 && 'is-warning'
            )}
          >
            {loading ? (
              <span className="clients-skel clients-skel-note" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : pendingRequestCount > 0 ? (
              'Awaiting review'
            ) : (
              'None waiting'
            )}
          </p>
        </div>

        <div className="clients-kpi">
          <p className="clients-kpi-label">Admin inventory</p>
          <p className="clients-kpi-value">
            {loading ? (
              <span className="clients-skel clients-skel-value" aria-hidden="true" />
            ) : countsUnavailable ? (
              '—'
            ) : (
              <RollingStat
                value={unownedBlankQrs.length}
                animateOnMount
                ariaLabel="Admin inventory"
              />
            )}
          </p>
          <p className="clients-kpi-note">
            {loading ? (
              <span className="clients-skel clients-skel-note" aria-hidden="true" />
            ) : countsUnavailable ? (
              'Unavailable'
            ) : (
              'Blank, unassigned cards'
            )}
          </p>
        </div>
      </section>

      {notice && (
        <div className="clients-banner clients-banner-positive" role="status">
          <CheckCircle2 className="clients-banner-icon" size={17} strokeWidth={2} aria-hidden="true" />
          <span className="clients-banner-text">{notice}</span>
          <button
            type="button"
            className="clients-banner-dismiss"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
          >
            <X size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div className="clients-banner clients-banner-error" role="alert">
          <AlertCircle className="clients-banner-icon" size={17} strokeWidth={2} aria-hidden="true" />
          <span className="clients-banner-text">{error}</span>
          <Button
            variant="secondary"
            size="sm"
            className="clients-banner-action"
            onClick={() => {
              setLoading(true);
              void loadAll();
            }}
          >
            Try again
          </Button>
        </div>
      )}

      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Clients section tabs"
        className="clients-tabs"
        data-ready={tabIndicator.width > 0 ? 'true' : undefined}
        data-animate={tabAnimate ? 'true' : undefined}
        style={
          {
            '--clients-tab-x': `${tabIndicator.x}px`,
            '--clients-tab-width': `${tabIndicator.width}px`,
          } as CSSProperties
        }
      >
        <button
          ref={(element) => {
            tabRefs.current.clients = element;
          }}
          type="button"
          role="tab"
          id="clients-tab-clients"
          aria-selected={activeTab === 'clients'}
          aria-controls="clients-panel-clients"
          aria-label={`Client accounts, ${
            loading || countsUnavailable ? 'count unavailable' : clients.length
          }`}
          tabIndex={activeTab === 'clients' ? 0 : -1}
          className="clients-tab"
          onClick={() => changeTab('clients')}
          onKeyDown={(event) => handleTabKeyDown(event, 'clients')}
        >
          <span>Client accounts</span>
          <span className="clients-tab-count" aria-hidden="true">
            {clientCountChip}
          </span>
        </button>

        <button
          ref={(element) => {
            tabRefs.current.requests = element;
          }}
          type="button"
          role="tab"
          id="clients-tab-requests"
          aria-selected={activeTab === 'requests'}
          aria-controls="clients-panel-requests"
          aria-label={`QR requests, ${
            loading || countsUnavailable ? 'count unavailable' : `${pendingRequestCount} pending`
          }`}
          tabIndex={activeTab === 'requests' ? 0 : -1}
          className="clients-tab"
          onClick={() => changeTab('requests')}
          onKeyDown={(event) => handleTabKeyDown(event, 'requests')}
        >
          <span>QR requests</span>
          <span
            className={cn(
              'clients-tab-count',
              !loading && !countsUnavailable && pendingRequestCount > 0 && 'is-pending'
            )}
            aria-hidden="true"
          >
            {requestCountChip}
          </span>
        </button>

        <span className="clients-tabs-indicator" aria-hidden="true" />
      </div>

      {activeTab === 'clients' && (
        <div
          key="clients"
          id="clients-panel-clients"
          role="tabpanel"
          aria-labelledby="clients-tab-clients"
          className="clients-tabpanel"
          data-animate={tabTransition ? 'true' : undefined}
        >
          <div className="clients-toolbar">
            <p className="clients-toolbar-caption" role="status" aria-live="polite">
              {clientCaption}
            </p>
            <div className="clients-toolbar-search">
              <Search
                value={clientSearch}
                onChange={handleClientSearch}
                label="Search client accounts"
                placeholder="Search client name or email…"
              />
            </div>
          </div>

          <section
            className="clients-surface"
            aria-label="Client accounts list"
            aria-busy={loading}
          >
            {loading ? (
              <div className="clients-loading" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="clients-loading-row">
                    <span className="clients-skel clients-skel-avatar" />
                    <span className="clients-loading-lines">
                      <span className="clients-skel clients-skel-line" />
                      <span className="clients-skel clients-skel-line is-short" />
                    </span>
                  </div>
                ))}
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="clients-empty">
                <span className="clients-empty-icon" aria-hidden="true">
                  {countsUnavailable ? (
                    <AlertCircle size={22} strokeWidth={1.8} />
                  ) : clients.length === 0 ? (
                    <Users size={22} strokeWidth={1.8} />
                  ) : (
                    <SearchX size={22} strokeWidth={1.8} />
                  )}
                </span>
                <p className="clients-empty-title">
                  {countsUnavailable
                    ? 'Client accounts could not be loaded'
                    : clients.length === 0
                      ? 'No client accounts yet'
                      : 'No clients match your search'}
                </p>
                <p className="clients-empty-text">
                  {countsUnavailable
                    ? 'Check the error above, then try again.'
                    : clients.length === 0
                      ? 'Create a client to give a buyer a portal login for their assigned cards.'
                      : 'Try a different business name or email address.'}
                </p>
                {clients.length === 0 && !countsUnavailable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="clients-empty-action"
                    onClick={openCreateModal}
                  >
                    <Plus size={15} strokeWidth={2} aria-hidden="true" />
                    New client
                  </Button>
                )}
                {clients.length > 0 && clientSearch.trim() && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="clients-empty-action"
                    onClick={() => handleClientSearch('')}
                  >
                    Clear search
                  </Button>
                )}
              </div>
            ) : (
              <>
                <ul className="clients-list">
                  {filteredClients.map((client, index) => {
                    const expanded = expandedClientId === client.id;
                    const detailId = `client-detail-${client.id}`;
                    const reveal = revealRows && index < 4;
                    return (
                      <li
                        key={client.id}
                        className="clients-row-wrap"
                        data-expanded={expanded ? 'true' : undefined}
                      >
                        <div
                          className="clients-row"
                          data-reveal={reveal ? 'true' : undefined}
                          style={
                            reveal
                              ? ({
                                  '--clients-row-index': index,
                                } as CSSProperties)
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            className="clients-identity clients-identity-toggle"
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            aria-label={`${expanded ? 'Hide' : 'Show'} details for ${client.name}`}
                            onClick={() =>
                              setExpandedClientId((current) =>
                                current === client.id ? null : client.id
                              )
                            }
                          >
                            <span className="clients-avatar" aria-hidden="true">
                              {clientInitials(client.name)}
                            </span>
                            <span className="clients-identity-text">
                              <span className="clients-name">{client.name}</span>
                              <span className="clients-email">{client.email}</span>
                            </span>
                            <ChevronDown
                              className="clients-chevron"
                              size={16}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          </button>

                          <div className="clients-row-action">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openClientDrawer(client)}
                              aria-label={`Manage ${client.name}`}
                            >
                              Manage
                            </Button>
                          </div>

                          <div className="clients-row-meta">
                            <ClientStatusBadge status={client.status} />
                            <span className="clients-meta-item">
                              <span className="clients-meta-figure">{client.qr_count}</span>
                              {client.qr_count === 1 ? 'card' : 'cards'}
                            </span>
                            <span className="clients-meta-item">
                              <span className="clients-meta-figure">
                                {client.total_scans.toLocaleString()}
                              </span>
                              scans
                            </span>
                            {client.pending_requests > 0 && (
                              <span className="clients-meta-item clients-meta-pending">
                                {client.pending_requests} pending
                              </span>
                            )}
                            <span className="clients-meta-item clients-meta-date">
                              Since{' '}
                              <time dateTime={client.created_at}>
                                {formatShortDate(client.created_at)}
                              </time>
                            </span>
                          </div>
                        </div>

                        <div
                          id={detailId}
                          className="clients-expand"
                          aria-hidden={expanded ? undefined : true}
                          inert={expanded ? undefined : true}
                        >
                          <div className="clients-expand-inner">
                            <div className="clients-expand-panel">
                              {renderClientDetails(client)}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="clients-table-wrap">
                  <table className="clients-table">
                    <caption className="sr-only">Client accounts</caption>
                    <thead>
                      <tr>
                        <th scope="col">Client</th>
                        <th scope="col">Status</th>
                        <th scope="col" className="is-num">
                          Assigned cards
                        </th>
                        <th scope="col" className="is-num">
                          Total scans
                        </th>
                        <th scope="col" className="is-num">
                          Requests
                        </th>
                        <th scope="col">Created</th>
                        <th scope="col" className="is-end">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredClients.map((client, index) => {
                        const expanded = expandedClientId === client.id;
                        const detailId = `client-table-detail-${client.id}`;
                        const reveal = revealRows && index < 4;
                        return (
                          <React.Fragment key={client.id}>
                            <tr
                              data-expanded={expanded ? 'true' : undefined}
                              data-reveal={reveal ? 'true' : undefined}
                              style={
                                reveal
                                  ? ({
                                      '--clients-row-index': index,
                                    } as CSSProperties)
                                  : undefined
                              }
                            >
                              <td>
                                <button
                                  type="button"
                                  className="clients-identity clients-identity-toggle"
                                  aria-expanded={expanded}
                                  aria-controls={detailId}
                                  aria-label={`${expanded ? 'Hide' : 'Show'} details for ${
                                    client.name
                                  }`}
                                  onClick={() =>
                                    setExpandedClientId((current) =>
                                      current === client.id ? null : client.id
                                    )
                                  }
                                >
                                  <span className="clients-avatar" aria-hidden="true">
                                    {clientInitials(client.name)}
                                  </span>
                                  <span className="clients-identity-text">
                                    <span className="clients-name">{client.name}</span>
                                    <span className="clients-email">{client.email}</span>
                                  </span>
                                  <ChevronDown
                                    className="clients-chevron"
                                    size={16}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                </button>
                              </td>
                              <td>
                                <ClientStatusBadge status={client.status} />
                              </td>
                              <td className="is-num">
                                <span className="clients-figure">{client.qr_count}</span>
                                <span className="clients-subfigure">
                                  {client.active_qr_count} active
                                </span>
                              </td>
                              <td className="is-num">
                                <span className="clients-figure">
                                  {client.total_scans.toLocaleString()}
                                </span>
                              </td>
                              <td className="is-num">
                                {client.pending_requests > 0 ? (
                                  <span className="clients-pending-text">
                                    {client.pending_requests} pending
                                  </span>
                                ) : (
                                  <span className="clients-muted-text">—</span>
                                )}
                              </td>
                              <td>
                                <span className="clients-created-text">
                                  {formatDateTime(client.created_at)}
                                </span>
                              </td>
                              <td className="is-end">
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
                            <tr
                              className="clients-table-expand"
                              aria-hidden={expanded ? undefined : true}
                            >
                              <td colSpan={7}>
                                <div
                                  id={detailId}
                                  className="clients-expand"
                                  aria-hidden={expanded ? undefined : true}
                                  inert={expanded ? undefined : true}
                                >
                                  <div className="clients-expand-inner">
                                    <div className="clients-expand-panel">
                                      {renderClientDetails(client)}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {activeTab === 'requests' && (
        <div
          key="requests"
          id="clients-panel-requests"
          role="tabpanel"
          aria-labelledby="clients-tab-requests"
          className="clients-tabpanel"
          data-animate={tabTransition ? 'true' : undefined}
        >
          <div className="clients-toolbar clients-toolbar-requests">
            <p className="clients-toolbar-caption" role="status" aria-live="polite">
              {requestCaption}
            </p>
            <div className="clients-toolbar-filter">
              <SegmentedControl
                options={REQUEST_FILTERS}
                value={requestFilter}
                onChange={handleRequestFilter}
                ariaLabel="Filter QR requests"
                fullWidth
              />
            </div>
          </div>

          <section
            className="clients-surface"
            aria-label="Client QR requests"
            aria-busy={loading}
          >
            {loading ? (
              <div className="clients-loading clients-loading-requests" aria-hidden="true">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="clients-loading-request">
                    <span className="clients-skel clients-skel-line" />
                    <span className="clients-skel clients-skel-line is-short" />
                    <span className="clients-skel clients-skel-line is-tiny" />
                  </div>
                ))}
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="clients-empty">
                <span className="clients-empty-icon" aria-hidden="true">
                  {countsUnavailable ? (
                    <AlertCircle size={22} strokeWidth={1.8} />
                  ) : (
                    <Inbox size={22} strokeWidth={1.8} />
                  )}
                </span>
                <p className="clients-empty-title">
                  {countsUnavailable
                    ? 'QR requests could not be loaded'
                    : requestFilter === 'all'
                      ? 'No QR requests yet'
                      : `No ${requestFilterLabel} requests`}
                </p>
                <p className="clients-empty-text">
                  {countsUnavailable
                    ? 'Check the error above, then try again.'
                    : 'When a client requests more cards from their portal, the request appears here for review.'}
                </p>
                {requestFilter !== 'all' && !countsUnavailable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="clients-empty-action"
                    onClick={() => handleRequestFilter('all')}
                  >
                    Show all requests
                  </Button>
                )}
              </div>
            ) : (
              <ul className="clients-requests">
                {filteredRequests.map((request, index) => {
                  const reveal = revealRows && index < 4;
                  return (
                    <li
                      key={request.id}
                      className="clients-request"
                      data-status={request.status}
                      data-reveal={reveal ? 'true' : undefined}
                      style={
                        reveal
                          ? ({
                              '--clients-row-index': index,
                            } as CSSProperties)
                          : undefined
                      }
                    >
                      <div className="clients-request-main">
                        <div className="clients-request-top">
                          <span className="clients-request-name">{request.client_name}</span>
                          <span className="clients-request-email">{request.client_email}</span>
                          <span
                            key={`${request.id}-${request.status}`}
                            className={cn(
                              'clients-request-status',
                              request.id === recentReviewId && 'clients-status-fade'
                            )}
                          >
                            <RequestStatusBadge status={request.status} />
                          </span>
                        </div>

                        <p className="clients-request-meta">
                          <span>
                            <span className="clients-request-count">
                              {request.requested_count}
                            </span>{' '}
                            {request.requested_count === 1 ? 'card requested' : 'cards requested'}
                          </span>
                          <span className="clients-request-sep" aria-hidden="true">
                            ·
                          </span>
                          <time dateTime={request.created_at}>
                            {formatDateTime(request.created_at)}
                          </time>
                          {request.status === 'approved' && (
                            <>
                              <span className="clients-request-sep" aria-hidden="true">
                                ·
                              </span>
                              <span className="clients-request-granted">
                                {request.approved_count ?? request.requested_count} granted
                              </span>
                            </>
                          )}
                        </p>

                        {request.client_note && (
                          <p className="clients-request-note">“{request.client_note}”</p>
                        )}

                        {request.admin_note && (
                          <p className="clients-request-admin-note">
                            <span>Note to client:</span> {request.admin_note}
                            {request.reviewed_at ? ` · ${formatDateTime(request.reviewed_at)}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="clients-request-action">
                        <Button
                          variant="secondary"
                          size="sm"
                          className={cn(
                            request.status !== 'pending' && 'clients-view-button'
                          )}
                          onClick={() => openReviewModal(request)}
                          aria-label={`${
                            request.status === 'pending' ? 'Review' : 'View'
                          } request from ${request.client_name}`}
                        >
                          {request.status === 'pending' ? 'Review' : 'View'}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Create client sheet */}
      <IosSheet
        open={createOpen}
        onClose={() => {
          if (!creating) setCreateOpen(false);
        }}
        title={createdCredentials ? 'Client account ready' : 'Create client account'}
        describedBy={dialogDescriptionId}
        variant="sheet"
        size="lg"
        dismissible={!creating}
        bodyClassName="clients-sheet-body"
        footer={
          createdCredentials ? (
            <div className="clients-sheet-actions">
              <Button
                variant="secondary"
                onClick={() => setCreateOpen(false)}
                className="clients-sheet-button"
              >
                Done
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleCopyCredentials()}
                className="clients-sheet-button"
              >
                {copiedCreds ? (
                  <Check size={16} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Copy size={16} strokeWidth={2} aria-hidden="true" />
                )}
                {copiedCreds ? 'Copied login credentials' : 'Copy login credentials'}
              </Button>
            </div>
          ) : (
            <div className="clients-sheet-actions">
              <Button
                variant="secondary"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
                className="clients-sheet-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="create-client-form"
                variant="primary"
                disabled={creating}
                className="clients-sheet-button"
              >
                {creating ? 'Creating…' : 'Create client'}
              </Button>
            </div>
          )
        }
      >
        {createdCredentials ? (
          <div ref={createSuccessRef} className="clients-sheet-stack">
            <p id={dialogDescriptionId} className="clients-sheet-intro">
              Copy these credentials and share them securely. The password is shown once.
            </p>

            <dl className="clients-credentials">
              <div className="clients-credential-row">
                <dt>Client</dt>
                <dd>{createdCredentials.name}</dd>
              </div>
              <div className="clients-credential-row">
                <dt>Portal URL</dt>
                <dd className="is-mono">{window.location.origin}/portal/login</dd>
              </div>
              <div className="clients-credential-row">
                <dt>Login email</dt>
                <dd className="is-mono">{createdCredentials.email}</dd>
              </div>
              <div className="clients-credential-row">
                <dt>Password</dt>
                <dd className="is-mono is-strong">{createdCredentials.password}</dd>
              </div>
              <div className="clients-credential-row">
                <dt>Initial QR batch</dt>
                <dd>
                  {createdCredentials.assignedCount}{' '}
                  {createdCredentials.assignedCount === 1 ? 'card' : 'cards'} assigned
                </dd>
              </div>
            </dl>

            <p className="clients-sheet-note">
              The client can change nothing outside their own portal. Their cards keep redirecting
              even if portal access is later suspended.
            </p>
          </div>
        ) : (
          <form
            id="create-client-form"
            className="clients-form"
            onSubmit={handleCreateClient}
            noValidate
          >
            <p id={dialogDescriptionId} className="clients-sheet-intro">
              Create a portal login for a client. They see only the cards assigned to them.
            </p>

            {createError && (
              <p ref={createErrorRef} className="clients-form-error" role="alert">
                <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>{createError}</span>
              </p>
            )}

            <div className="clients-form-grid">
              <LabelInput
                id="client-name"
                variant="ios"
                label="Client or business name"
                type="text"
                required
                value={newName}
                onChange={setNewName}
                maxLength={120}
                autoFocus
              />
              <LabelInput
                id="client-email"
                variant="ios"
                label="Login email"
                type="email"
                required
                value={newEmail}
                onChange={setNewEmail}
                autoComplete="off"
                hint="The client uses this email to sign in to the portal."
              />
            </div>

            <div className="clients-field-with-action">
              <LabelInput
                id="client-password"
                variant="ios"
                label="Portal password"
                type="password"
                required
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
                hint="At least 8 characters."
              />
              <button
                type="button"
                className="clients-inline-action"
                onClick={() => setNewPassword(generateStrongPassword(12))}
              >
                <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                Generate
              </button>
            </div>

            <LabelInput
              id="client-notes"
              variant="ios"
              label="Internal notes"
              type="text"
              value={newNotes}
              onChange={setNewNotes}
              maxLength={240}
              hint="Optional. Only admins see this."
            />

            <div className="clients-form-section">
              <div className="clients-form-section-head">
                <h3 className="clients-form-section-title">Initial QR assignment</h3>
                <span className="clients-form-section-aside">Optional</span>
              </div>

              <SegmentedControl
                options={[
                  { value: 'generate', label: 'Generate new' },
                  { value: 'pick', label: `Pick cards (${unownedQrs.length})` },
                  { value: 'none', label: 'None yet' },
                ]}
                value={initialMode}
                onChange={setInitialMode}
                ariaLabel="Initial QR assignment"
                fullWidth
              />

              {initialMode === 'generate' && (
                <div className="clients-counter-field">
                  <p className="clients-form-label">Cards to generate</p>
                  <RollingCounter
                    value={
                      Number.isInteger(Number(initialCount)) ? Number(initialCount) : 5
                    }
                    onChange={(next) => setInitialCount(String(next))}
                    start={5}
                    min={1}
                    max={100}
                    label="Cards to generate"
                    corner={10}
                  />
                  <p className="clients-form-hint">Between 1 and 100.</p>
                </div>
              )}

              {initialMode === 'pick' && (
                <div className="clients-pick">
                  <div className="clients-pick-list">
                    {unownedQrs.length === 0 ? (
                      <p className="clients-pick-empty">
                        No unassigned cards available. Switch to Generate new instead.
                      </p>
                    ) : (
                      unownedQrs.slice(0, 50).map((qr) => {
                        const checked = initialPickedIds.has(qr.id);
                        return (
                          <label key={qr.id} className="clients-pick-item">
                            <span className="clients-pick-main">
                              <Checkbox
                                bare
                                checked={checked}
                                onChange={() => {
                                  setInitialPickedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(qr.id)) next.delete(qr.id);
                                    else next.add(qr.id);
                                    return next;
                                  });
                                }}
                                ariaLabel={`Select ${qr.code}`}
                              />
                              <span className="clients-code">{qr.code}</span>
                              <span className="clients-pick-label">
                                {qr.label ?? qr.batch_name ?? 'Unassigned'}
                              </span>
                            </span>
                            <StatusText status={qr.status} />
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="clients-form-hint">
                    {initialPickedIds.size}{' '}
                    {initialPickedIds.size === 1 ? 'card selected' : 'cards selected'}.
                  </p>
                </div>
              )}

              {initialMode === 'none' && (
                <p className="clients-form-hint">
                  The client starts with no cards. Assign them later from the client sheet.
                </p>
              )}
            </div>

          </form>
        )}
      </IosSheet>

      {/* Edit client sheet */}
      <IosSheet
        open={editOpen}
        onClose={closeClientDrawer}
        title={
          selectedClient ? (
            <span className="clients-sheet-title">
              <span className="sr-only">Manage client </span>
              <span className="clients-sheet-title-name">{selectedClient.name}</span>
              <span className="sr-only">, </span>
              <ClientStatusBadge status={selectedClient.status} />
            </span>
          ) : (
            'Manage client'
          )
        }
        variant="side"
        size="md"
        dismissible={!savingClient && !assignSubmitting}
        bodyClassName="clients-sheet-body clients-edit-body"
      >
        {selectedClient && (
          <div className="clients-sheet-stack">
            <p className="clients-sheet-meta">
              {selectedClient.email}
              <span aria-hidden="true"> · </span>
              <span className="clients-sheet-meta-figure">{selectedClient.qr_count}</span>{' '}
              {selectedClient.qr_count === 1 ? 'card' : 'cards'}
              <span aria-hidden="true"> · </span>
              <span className="clients-sheet-meta-figure">
                {selectedClient.total_scans.toLocaleString()}
              </span>{' '}
              scans
            </p>

            {drawerNotice && (
              <p className="clients-sheet-notice" role="status">
                <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{drawerNotice}</span>
              </p>
            )}

            {drawerError && (
              <p ref={drawerErrorRef} className="clients-sheet-alert" role="alert">
                <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>{drawerError}</span>
              </p>
            )}

            <section className="clients-sheet-section" aria-label="Assigned cards">
              <div className="clients-sheet-section-head">
                <div>
                  <h3 className="clients-sheet-section-title">Assigned cards</h3>
                  <p className="clients-sheet-section-note">
                    {selectedClientQrs.length}{' '}
                    {selectedClientQrs.length === 1 ? 'card' : 'cards'} in this portal
                  </p>
                </div>

                <div className="clients-sheet-section-actions">
                  {selectedClientQrs.length > 0 && (
                    <button
                      type="button"
                      className="clients-inline-action clients-inline-action-plain"
                      onClick={toggleAllDrawerQrs}
                    >
                      {allDrawerQrsSelected ? 'Clear selection' : 'Select all'}
                    </button>
                  )}
                  {drawerSelectedLinks.length > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setDrawerDownloadOpen(true)}
                      aria-label={`Download ${drawerSelectedLinks.length} selected ${
                        drawerSelectedLinks.length === 1 ? 'card' : 'cards'
                      }`}
                    >
                      <Download size={15} strokeWidth={2} aria-hidden="true" />
                      Download cards ({drawerSelectedLinks.length})
                    </Button>
                  )}
                </div>
              </div>

              {selectedClientQrs.length === 0 ? (
                <p className="clients-assigned-empty">
                  No cards assigned yet. Generate a batch or pick from inventory below.
                </p>
              ) : (
                <ul className="clients-assigned-list">
                  {selectedClientQrs.map((qr) => {
                    const isChecked = drawerSelectedQrIds.has(qr.id);
                    return (
                      <li
                        key={qr.id}
                        className="clients-assigned-item"
                        data-selected={isChecked ? 'true' : undefined}
                      >
                        <label className="clients-assigned-main">
                          <Checkbox
                            bare
                            checked={isChecked}
                            onChange={() => toggleDrawerQr(qr.id)}
                            ariaLabel={`Select assigned QR ${qr.code}`}
                          />
                          <span className="clients-assigned-copy">
                            <span className="clients-assigned-line">
                              <span className="clients-code">{qr.code}</span>
                              <StatusText status={qr.status} />
                            </span>
                            <span className="clients-assigned-meta">
                              {qr.batch_name ? `${qr.batch_name} · ` : ''}
                              {qr.destination_url
                                ? truncateUrl(qr.destination_url, 42)
                                : qr.label ?? 'No destination yet'}
                            </span>
                          </span>
                        </label>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleReclaimQr(qr)}
                          aria-label={`Reclaim ${qr.code}`}
                          className="clients-reclaim"
                        >
                          Reclaim
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="clients-sheet-section" aria-label="Assign cards">
              <div className="clients-sheet-section-head">
                <div>
                  <h3 className="clients-sheet-section-title">Assign cards</h3>
                  <p className="clients-sheet-section-note">
                    {unownedBlankQrs.length} blank{' '}
                    {unownedBlankQrs.length === 1 ? 'card' : 'cards'} in inventory
                  </p>
                </div>
              </div>

              <form className="clients-form clients-assign-form" onSubmit={handleAssignQrsToClient}>
                <SegmentedControl
                  options={[
                    { value: 'generate', label: 'Generate new' },
                    { value: 'auto_inventory', label: 'Inventory' },
                    { value: 'ids', label: 'Pick codes' },
                  ]}
                  value={assignMode}
                  onChange={handleAssignModeChange}
                  ariaLabel="Card source"
                  fullWidth
                />

                {assignMode === 'generate' && (
                  <div className="clients-counter-field">
                    <p className="clients-form-label">New cards to generate</p>
                    <RollingCounter
                      value={Math.min(Math.max(1, Number(assignCount) || 1), 100)}
                      onChange={(next) => setAssignCount(String(next))}
                      start={5}
                      min={1}
                      max={100}
                      label="New cards to generate"
                      corner={10}
                    />
                    <p className="clients-form-hint">Between 1 and 100.</p>
                  </div>
                )}

                {assignMode === 'auto_inventory' && (
                  <div className="clients-counter-field">
                    {unownedBlankQrs.length > 0 ? (
                      <>
                        <p className="clients-form-label">Cards from inventory</p>
                        <RollingCounter
                          value={Math.min(
                            Math.max(1, Number(assignCount) || 1),
                            Math.max(1, unownedBlankQrs.length)
                          )}
                          onChange={(next) => setAssignCount(String(next))}
                          start={1}
                          min={1}
                          max={Math.max(1, unownedBlankQrs.length)}
                          label="Cards from inventory"
                          corner={10}
                        />
                        <p className="clients-form-hint">
                          {unownedBlankQrs.length === 1
                            ? '1 blank card available.'
                            : `${unownedBlankQrs.length} blank cards available.`}
                        </p>
                      </>
                    ) : (
                      <p className="clients-form-hint">
                        No blank cards in inventory. Generate new cards or reclaim one from a
                        client first.
                      </p>
                    )}
                  </div>
                )}

                {assignMode === 'ids' && (
                  <div className="clients-pick">
                    <Search
                      value={assignPickSearch}
                      onChange={setAssignPickSearch}
                      label="Filter unowned QR codes"
                      placeholder="Filter by code, batch, or name…"
                    />
                    <div className="clients-pick-list">
                      {filteredUnownedForPick.length === 0 ? (
                        <p className="clients-pick-empty">No cards match.</p>
                      ) : (
                        filteredUnownedForPick.slice(0, 60).map((qr) => (
                          <label key={qr.id} className="clients-pick-item">
                            <span className="clients-pick-main">
                              <Checkbox
                                bare
                                checked={assignPickedIds.has(qr.id)}
                                onChange={() =>
                                  setAssignPickedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(qr.id)) next.delete(qr.id);
                                    else next.add(qr.id);
                                    return next;
                                  })
                                }
                                ariaLabel={`Select ${qr.code}`}
                              />
                              <span className="clients-code">{qr.code}</span>
                              <span className="clients-pick-label">
                                {qr.label ?? qr.batch_name ?? 'Untitled'}
                              </span>
                            </span>
                            <StatusText status={qr.status} />
                          </label>
                        ))
                      )}
                    </div>
                    <p className="clients-form-hint">
                      {assignPickedIds.size}{' '}
                      {assignPickedIds.size === 1 ? 'card selected' : 'cards selected'}.
                    </p>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  disabled={
                    assignSubmitting ||
                    (assignMode === 'auto_inventory' && unownedBlankQrs.length === 0)
                  }
                  className="clients-submit-button"
                >
                  <Plus size={15} strokeWidth={2} aria-hidden="true" />
                  {assignSubmitting ? 'Assigning…' : 'Assign to client'}
                </Button>
              </form>
            </section>

            <form
              className="clients-form clients-account-form"
              onSubmit={handleSaveClientDetails}
              noValidate
            >
              <div className="clients-sheet-section-head">
                <div>
                  <h3 className="clients-sheet-section-title">Account and credentials</h3>
                  <p className="clients-sheet-section-note">
                    Used by the client to sign in at the portal.
                  </p>
                </div>
              </div>

              <div className="clients-form-grid">
                <LabelInput
                  id="edit-client-name"
                  variant="ios"
                  label="Client name"
                  type="text"
                  value={editName}
                  onChange={setEditName}
                />
                <LabelInput
                  id="edit-client-email"
                  variant="ios"
                  label="Login email"
                  type="email"
                  value={editEmail}
                  onChange={setEditEmail}
                  autoComplete="off"
                />
              </div>

              <LabelInput
                id="edit-client-notes"
                variant="ios"
                label="Internal notes"
                type="text"
                value={editNotes}
                onChange={setEditNotes}
                hint="Only admins see this."
              />

              <div className="clients-field-with-action">
                <LabelInput
                  id="reset-client-pw"
                  variant="ios"
                  label="Reset password (optional)"
                  type="password"
                  value={resetPasswordVal}
                  onChange={setResetPasswordVal}
                  autoComplete="new-password"
                  hint="At least 8 characters. The current password is replaced on save."
                />
                <button
                  type="button"
                  className="clients-inline-action"
                  onClick={() => setResetPasswordVal(generateStrongPassword(12))}
                >
                  <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                  Generate new
                </button>
              </div>

              <div className="clients-form-actions">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingClient}
                  className="clients-save-button"
                >
                  {savingClient ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>

            <section className="clients-danger" aria-labelledby="clients-danger-title">
              <div className="clients-danger-copy">
                <h3 id="clients-danger-title" className="clients-danger-title">
                  Danger zone
                </h3>
                <p className="clients-danger-text">
                  {selectedClient.status === 'active'
                    ? 'Suspending portal access stops the client from signing in. Printed cards keep redirecting.'
                    : 'Portal access is suspended. Printed cards still redirect. Restore access to let the client sign in again.'}
                </p>
              </div>

              {selectedClient.status === 'active' && confirmDisable ? (
                <div
                  className="clients-confirm"
                  role="group"
                  aria-labelledby="clients-confirm-title"
                  aria-describedby="clients-confirm-text"
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape') return;
                    event.preventDefault();
                    event.stopPropagation();
                    cancelDisableConfirm();
                  }}
                >
                  <p id="clients-confirm-title" className="clients-confirm-title">
                    Suspend portal access for {selectedClient.name}?
                  </p>
                  <p id="clients-confirm-text" className="clients-confirm-text">
                    They will be signed out and cannot sign in again. Their printed cards keep
                    redirecting.
                  </p>
                  <div className="clients-confirm-actions">
                    <Button
                      ref={confirmCancelRef}
                      variant="secondary"
                      onClick={cancelDisableConfirm}
                      disabled={savingClient}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => void handleToggleClientStatus(selectedClient)}
                      disabled={savingClient}
                    >
                      {savingClient ? 'Suspending…' : 'Suspend access'}
                    </Button>
                  </div>
                </div>
              ) : selectedClient.status === 'active' ? (
                <Button
                  ref={disableActionRef}
                  variant="danger"
                  onClick={openDisableConfirm}
                  disabled={savingClient}
                >
                  <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />
                  Suspend portal access
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => void handleToggleClientStatus(selectedClient)}
                  disabled={savingClient}
                >
                  <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
                  Restore portal access
                </Button>
              )}
            </section>
          </div>
        )}
      </IosSheet>

      {/* Review request sheet */}
      <IosSheet
        open={reviewOpen}
        onClose={closeReviewModal}
        title={
          reviewingRequest ? (
            reviewingRequest.status === 'pending' ? (
              <span>
                <span className="sr-only">Review client QR request: </span>
                {reviewAction === 'approve' ? 'Approve request' : 'Decline request'}
              </span>
            ) : (
              'Request details'
            )
          ) : (
            'Review client QR request'
          )
        }
        describedBy={reviewingRequest ? 'review-request-description' : undefined}
        variant="sheet"
        size="md"
        dismissible={!reviewSubmitting}
        bodyClassName="clients-sheet-body"
        footer={
          reviewingRequest?.status === 'pending' ? (
            <div className="clients-sheet-actions">
              <Button
                variant="secondary"
                onClick={closeReviewModal}
                disabled={reviewSubmitting}
                className="clients-sheet-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="review-request-form"
                variant={reviewAction === 'approve' ? 'primary' : 'danger'}
                disabled={reviewSubmitting}
                className="clients-sheet-button"
              >
                {reviewAction === 'approve'
                  ? reviewSubmitting
                    ? 'Granting…'
                    : `Approve and grant ${safeApprovedCount} ${
                        safeApprovedCount === 1 ? 'card' : 'cards'
                      }`
                  : reviewSubmitting
                    ? 'Declining…'
                    : 'Decline request'}
              </Button>
            </div>
          ) : reviewingRequest ? (
            <div className="clients-sheet-actions">
              <Button
                variant="secondary"
                onClick={closeReviewModal}
                className="clients-sheet-button"
              >
                Done
              </Button>
            </div>
          ) : undefined
        }
      >
        {reviewingRequest && (
          <form id="review-request-form" className="clients-form" onSubmit={handleSubmitReview} noValidate>
            <p id="review-request-description" className="clients-sheet-intro">
              {reviewingRequest.client_name} requested{' '}
              <span className="clients-sheet-meta-figure">
                {reviewingRequest.requested_count}
              </span>{' '}
              {reviewingRequest.requested_count === 1 ? 'card' : 'cards'} on{' '}
              {formatDateTime(reviewingRequest.created_at)}.
            </p>

            <div className="clients-review-summary">
              <div className="clients-review-summary-row">
                <span className="clients-review-summary-label">Client</span>
                <span className="clients-review-summary-value">
                  {reviewingRequest.client_name}
                  <span className="clients-review-summary-email">
                    {reviewingRequest.client_email}
                  </span>
                </span>
              </div>
              <div className="clients-review-summary-row">
                <span className="clients-review-summary-label">Requested</span>
                <span className="clients-review-summary-value is-num">
                  {reviewingRequest.requested_count}{' '}
                  {reviewingRequest.requested_count === 1 ? 'card' : 'cards'}
                </span>
              </div>
              <div className="clients-review-summary-row">
                <span className="clients-review-summary-label">Status</span>
                <span className="clients-review-summary-value">
                  <RequestStatusBadge status={reviewingRequest.status} />
                </span>
              </div>
            </div>

            {reviewingRequest.client_note && (
              <p className="clients-review-quote">“{reviewingRequest.client_note}”</p>
            )}

            {reviewingRequest.status === 'pending' ? (
              <>
                <SegmentedControl
                  options={[
                    { value: 'approve', label: 'Approve' },
                    { value: 'reject', label: 'Decline' },
                  ]}
                  value={reviewAction}
                  onChange={setReviewAction}
                  ariaLabel="Review action"
                  fullWidth
                />

                {reviewAction === 'approve' ? (
                  <>
                    <div className="clients-counter-field">
                      <p className="clients-form-label">Cards to grant</p>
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
                      <p className="clients-form-hint">
                        Grant the requested count, or adjust it.
                      </p>
                    </div>

                    <div className="clients-form-field">
                      <p className="clients-form-label">Fulfillment source</p>
                      <SegmentedControl
                        options={[
                          { value: 'generate', label: 'Generate new' },
                          {
                            value: 'existing',
                            label: `From inventory (${unownedBlankQrs.length})`,
                          },
                        ]}
                        value={fulfillMode}
                        onChange={setFulfillMode}
                        ariaLabel="Fulfillment source"
                        fullWidth
                      />
                      <p className="clients-form-hint">
                        {fulfillMode === 'generate'
                          ? `${safeApprovedCount} new ${
                              safeApprovedCount === 1 ? 'card' : 'cards'
                            } will be assigned to ${reviewingRequest.client_name}.`
                          : `${safeApprovedCount} blank ${
                              safeApprovedCount === 1 ? 'card' : 'cards'
                            } will move from admin inventory.`}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="clients-review-decline">
                    The request will be marked declined. No cards are generated or assigned.
                  </p>
                )}

                <LabelInput
                  id="review-admin-note"
                  variant="ios"
                  label="Note to client"
                  type="text"
                  value={reviewAdminNote}
                  onChange={setReviewAdminNote}
                  maxLength={240}
                  hint="Optional. The client sees this in their portal."
                />

                {reviewError && (
                  <p className="clients-form-error" role="alert">
                    <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{reviewError}</span>
                  </p>
                )}
              </>
            ) : (
              <div className="clients-review-result">
                {reviewingRequest.status === 'approved' ? (
                  <p className="clients-review-result-line">
                    <CheckCircle2 size={17} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {reviewingRequest.approved_count ?? reviewingRequest.requested_count}{' '}
                      {(reviewingRequest.approved_count ??
                      reviewingRequest.requested_count) === 1
                        ? 'card was'
                        : 'cards were'}{' '}
                      granted to {reviewingRequest.client_name}.
                    </span>
                  </p>
                ) : (
                  <p className="clients-review-result-line is-declined">
                    <AlertCircle size={17} strokeWidth={2} aria-hidden="true" />
                    <span>This request was declined. No cards were generated or assigned.</span>
                  </p>
                )}

                {reviewingRequest.admin_note && (
                  <p className="clients-request-admin-note">
                    <span>Note to client:</span> {reviewingRequest.admin_note}
                  </p>
                )}

                {reviewingRequest.reviewed_at && (
                  <p className="clients-review-reviewed">
                    Reviewed {formatDateTime(reviewingRequest.reviewed_at)}
                  </p>
                )}
              </div>
            )}
          </form>
        )}
      </IosSheet>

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
