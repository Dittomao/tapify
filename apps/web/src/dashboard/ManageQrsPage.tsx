import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  GripVertical,
  Inbox,
  Layers,
  Package,
  Power,
  Printer,
  SlidersHorizontal,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  collectCatalogFacets,
  extractClientGroup,
  filterAndSortQrs,
  groupQrsByBatch,
  validateDestinationUrl,
  type ClientAccountSummary,
  type QrLink,
  type QrSortKey,
  type QrStatus,
} from '@tapify/core';
import { api } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { Link } from '../lib/router';
import { useReducedMotion } from '../lib/useReducedMotion';
import { StatusText } from '../components/StatusText';
import { ExpandButton } from '../components/ui/ExpandButton';
import { Checkbox } from '../components/ui/Checkbox';
import { LabelInput } from '../components/ui/LabelInput';
import { Search } from '../components/ui/Search';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { IosSheet } from '../components/ui/IosSheet';
import { useToast } from '../components/ui/ToastStack';
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';
import { DeleteQrDialog } from '../components/DeleteQrDialog';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import {
  ClientDropDock,
  serializeQrDrag,
  type QrDragPayload,
} from '../components/ClientDropDock';
import { PageHeader } from '../components/ui/PageHeader';
import { Button, buttonClass } from '../components/ui/Button';
import './ManageQrsPage.css';

const PAGE_SIZE = 25;

const SORT_OPTIONS: Array<{ value: QrSortKey; label: string }> = [
  { value: 'created_desc', label: 'Newest first' },
  { value: 'scans_desc', label: 'Most scanned' },
  { value: 'last_scan_desc', label: 'Recently scanned' },
  { value: 'code_asc', label: 'QR ID (A–Z)' },
  { value: 'client_asc', label: 'Card name (A–Z)' },
  { value: 'destination_asc', label: 'Destination (A–Z)' },
  { value: 'scans_asc', label: 'Least scanned' },
  { value: 'created_asc', label: 'Oldest first' },
];

const STATUS_TABS: Array<{ key: QrStatus | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'unassigned', label: 'Unassigned' },
  { key: 'disabled', label: 'Disabled' },
];

type ViewMode = 'list' | 'batches';

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

function animateOnce(
  node: Element | null | undefined,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
): void {
  if (!node || typeof node.animate !== 'function') return;
  node.animate(keyframes, options);
}

function batchPanelId(groupKey: string): string {
  return `batch-cards-${groupKey.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

export function ManageQrsPage() {
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();
  const compactFilters = useMediaQuery('(max-width: 767px)');

  const [links, setLinks] = useState<QrLink[]>([]);
  const [clientAccounts, setClientAccounts] = useState<ClientAccountSummary[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search, multi-parameter filters, and sort state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QrStatus | 'all'>('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [sortBy, setSortBy] = useState<QrSortKey>('created_desc');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // View mode & drag-and-drop state
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<number | null>(null);
  const [recentlyAssignedClientId, setRecentlyAssignedClientId] = useState<number | null>(null);
  const [batchDownloadLinks, setBatchDownloadLinks] = useState<QrLink[] | null>(null);

  // Selection, inspector drawer, delete dialog, and batch modal state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QrLink | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [batchModal, setBatchModal] = useState<
    'assign' | 'assign_client' | 'disable' | 'print' | null
  >(null);
  const [batchClientId, setBatchClientId] = useState<string>('');
  const [batchLabel, setBatchLabel] = useState('');
  const [batchDestUrl, setBatchDestUrl] = useState('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchTargetCount, setBatchTargetCount] = useState(0);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Motion bookkeeping: only user-driven changes animate.
  const pageRef = useRef<HTMLDivElement | null>(null);
  const viewBodyRef = useRef<HTMLDivElement | null>(null);
  const listBodyRef = useRef<HTMLDivElement | null>(null);
  const sortRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const previousFilterSignatureRef = useRef<string | null>(null);
  const viewFadeRef = useRef(false);
  const pageFadeRef = useRef(false);

  const loadLinks = useCallback(async () => {
    setError(null);
    try {
      const [res, clientsRes] = await Promise.all([api.listQrs(), api.listClients()]);
      setLinks(res.items);
      setClientAccounts(clientsRes.clients);
      setPublicBaseUrl(res.publicBaseUrl || window.location.origin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load cards.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    if (compactFilters) setFiltersOpen(false);
    else setFilterSheetOpen(false);
  }, [compactFilters]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let unassigned = 0;
    let disabled = 0;
    for (const item of links) {
      if (item.status === 'active') active += 1;
      else if (item.status === 'unassigned') unassigned += 1;
      else disabled += 1;
    }
    return { all: links.length, active, unassigned, disabled };
  }, [links]);

  const facets = useMemo(() => collectCatalogFacets(links), [links]);
  const profileDomainCount = facets.domains.find((d) => d.value === '__profile__')?.count ?? 0;

  const filteredLinks = useMemo(() => {
    const base = filterAndSortQrs(links, {
      q: search,
      status: statusFilter,
      client: clientFilter,
      domain: domainFilter,
      batch: batchFilter,
      sortBy,
    });
    if (ownerFilter === 'all') return base;
    if (ownerFilter === 'unowned') {
      return base.filter(
        (item) => item.owner_client_id === null || item.owner_client_id === undefined
      );
    }
    const targetOwnerId = Number(ownerFilter);
    return base.filter((item) => item.owner_client_id === targetOwnerId);
  }, [links, search, statusFilter, clientFilter, ownerFilter, domainFilter, batchFilter, sortBy]);

  const batchGroups = useMemo(() => groupQrsByBatch(filteredLinks), [filteredLinks]);

  // Reset pagination whenever filter criteria change.
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, clientFilter, ownerFilter, domainFilter, batchFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredLinks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLinks.slice(start, start + PAGE_SIZE);
  }, [filteredLinks, safePage]);

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    clientFilter !== 'all' ||
    ownerFilter !== 'all' ||
    domainFilter !== 'all' ||
    batchFilter !== 'all';

  const activeFilterCount =
    (ownerFilter !== 'all' ? 1 : 0) +
    (clientFilter !== 'all' ? 1 : 0) +
    (domainFilter !== 'all' ? 1 : 0) +
    (batchFilter !== 'all' ? 1 : 0);

  const filterSignature = [
    search,
    statusFilter,
    clientFilter,
    ownerFilter,
    domainFilter,
    batchFilter,
  ].join('\u0001');

  // Filter changes update the list in place with a 120ms crossfade, never a stagger.
  useEffect(() => {
    const previous = previousFilterSignatureRef.current;
    previousFilterSignatureRef.current = filterSignature;
    if (previous === null || previous === filterSignature || reducedMotion) return;
    animateOnce(listBodyRef.current, [{ opacity: 0.55 }, { opacity: 1 }], {
      duration: 120,
      easing: 'ease-out',
    });
  }, [filterSignature, reducedMotion]);

  // A page change is a 120ms body crossfade, not an entrance.
  useEffect(() => {
    if (!pageFadeRef.current) return;
    pageFadeRef.current = false;
    if (reducedMotion) return;
    animateOnce(listBodyRef.current, [{ opacity: 0.5 }, { opacity: 1 }], {
      duration: 120,
      easing: 'ease-out',
    });
  }, [safePage, reducedMotion]);

  // List ↔ Batches is a 160ms content crossfade.
  useEffect(() => {
    if (!viewFadeRef.current) return;
    viewFadeRef.current = false;
    if (reducedMotion) return;
    animateOnce(viewBodyRef.current, [{ opacity: 0.4 }, { opacity: 1 }], {
      duration: 160,
      easing: 'ease-out',
    });
  }, [viewMode, reducedMotion]);

  // Sort is a 240ms FLIP; no columns animate width.
  useLayoutEffect(() => {
    const before = sortRectsRef.current;
    sortRectsRef.current = null;
    if (!before || reducedMotion) return;
    const nodes = pageRef.current?.querySelectorAll<HTMLElement>('[data-flip-row]');
    if (!nodes) return;
    nodes.forEach((node) => {
      const key = node.dataset.flipRow;
      if (!key) return;
      const first = before.get(key);
      if (!first) return;
      const last = node.getBoundingClientRect();
      if (last.width === 0 && last.height === 0) return;
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      animateOnce(
        node,
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    });
  }, [sortBy, safePage, reducedMotion]);

  const captureSortRects = () => {
    const map = new Map<string, DOMRect>();
    pageRef.current?.querySelectorAll<HTMLElement>('[data-flip-row]').forEach((node) => {
      const key = node.dataset.flipRow;
      if (!key) return;
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) map.set(key, rect);
    });
    sortRectsRef.current = map;
  };

  const changeSort = (next: QrSortKey) => {
    if (next === sortBy) return;
    if (safePage === 1) {
      captureSortRects();
    } else {
      pageFadeRef.current = true;
    }
    setSortBy(next);
    setPage(1);
  };

  const changeView = (next: ViewMode) => {
    if (next === viewMode) return;
    viewFadeRef.current = true;
    setViewMode(next);
  };

  const goToPage = (next: number) => {
    if (next === safePage) return;
    pageFadeRef.current = true;
    setPage(next);
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setClientFilter('all');
    setOwnerFilter('all');
    setDomainFilter('all');
    setBatchFilter('all');
    setSortBy('created_desc');
  };

  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));

  const toggleRowSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePageSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const item of pageItems) next.delete(item.id);
      } else {
        for (const item of pageItems) next.add(item.id);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredLinks.map((item) => item.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleCopyRedirect = async (e: React.MouseEvent, item: QrLink) => {
    e.stopPropagation();
    const url =
      item.destination_type === 'profile'
        ? `${publicBaseUrl.replace(/\/+$/, '')}/p/${encodeURIComponent(item.code)}`
        : buildRedirectUrl(publicBaseUrl, item.code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === item.id ? null : cur));
      }, 1500);
    } catch {
      // Clipboard blocked in restricted frames.
    }
  };

  const handleSingleUpdated = (updated: QrLink) => {
    setLinks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleQrDeleted = (deleted: QrLink) => {
    setLinks((prev) => prev.filter((item) => item.id !== deleted.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(deleted.id);
      return next;
    });
    setInspectingId((current) => (current === deleted.id ? null : current));
    setDeleteTarget(null);
    toast({
      title: 'Card deleted',
      description: `${deleted.code} and its profile were permanently removed.`,
      tone: 'success',
    });
  };

  const retryLoad = () => {
    setLoading(true);
    void loadLinks();
  };

  const handleExportCsv = async (ids?: number[]) => {
    setExportingCsv(true);
    try {
      await api.downloadCsv(ids);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExportingCsv(false);
    }
  };

  const runBatchAction = async (
    action: 'disable' | 'enable' | 'assign' | 'assign_client',
    payload?: {
      destinationUrl?: string;
      label?: string;
      appendSerialToLabel?: boolean;
      clientId?: number | null;
    }
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setBatchSubmitting(true);
    setBatchError(null);
    setFeedbackNotice(null);

    try {
      const res = await api.batchUpdateQrs({
        ids,
        action,
        ...payload,
      });

      const updatedMap = new Map(res.items.map((item) => [item.id, item]));
      setLinks((prev) => prev.map((item) => updatedMap.get(item.id) ?? item));
      setSelectedIds(new Set());
      setBatchModal(null);
      setBatchLabel('');
      setBatchDestUrl('');

      const countText = `${res.updatedIds.length} ${
        res.updatedIds.length === 1 ? 'card' : 'cards'
      }`;
      let message: string;
      if (action === 'disable') {
        const skipped = res.skippedIds.length;
        if (res.updatedIds.length === 0) {
          message = `No cards were disabled. ${skipped} unassigned ${
            skipped === 1 ? 'card stays' : 'cards stay'
          } in inventory.`;
        } else if (skipped > 0) {
          message = `Disabled ${countText}. ${skipped} unassigned ${
            skipped === 1 ? 'card was' : 'cards were'
          } left unchanged in inventory. Printed codes and scan history are preserved.`;
        } else {
          message = `Disabled ${countText}. Printed codes and scan history are preserved.`;
        }
      } else if (action === 'enable') {
        message =
          res.skippedIds.length > 0
            ? `Re-enabled ${countText} (${res.skippedIds.length} unassigned ${
                res.skippedIds.length === 1 ? 'card' : 'cards'
              } skipped — set a destination first).`
            : `Re-enabled ${countText}.`;
      } else if (action === 'assign_client') {
        const targetClient =
          payload?.clientId !== null && payload?.clientId !== undefined
            ? clientAccounts.find((c) => c.id === payload.clientId)
            : null;
        message = targetClient
          ? `Assigned ${countText} to client portal "${targetClient.name}".`
          : `Reclaimed ${countText} back to Admin inventory.`;
      } else {
        message = `Updated ${countText}.`;
      }
      setFeedbackNotice(message);
      toast({
        title:
          action === 'disable'
            ? res.updatedIds.length > 0
              ? 'Cards disabled'
              : 'No cards disabled'
            : action === 'enable'
              ? 'Cards re-enabled'
              : action === 'assign_client'
                ? 'Cards reassigned'
                : 'Cards updated',
        description: message,
        tone: action !== 'disable' || res.updatedIds.length > 0 ? 'success' : 'neutral',
      });
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Batch update failed.');
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleBatchAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError(null);

    const trimmedUrl = batchDestUrl.trim();
    const trimmedLabel = batchLabel.trim();

    if (!trimmedUrl && !trimmedLabel) {
      setBatchError('Enter a customer label, a destination URL, or both.');
      return;
    }

    if (trimmedUrl) {
      const check = validateDestinationUrl(trimmedUrl);
      if (!check.valid) {
        setBatchError(check.error ?? 'Destination URL must start with https://');
        return;
      }
    }

    void runBatchAction('assign', {
      destinationUrl: trimmedUrl || undefined,
      label: trimmedLabel || undefined,
      appendSerialToLabel: false,
    });
  };

  const closeBatchSheet = () => {
    if (batchSubmitting) return;
    setBatchModal(null);
    setBatchError(null);
  };

  const toggleBatchExpanded = (batchKey: string) => {
    setExpandedBatches((prev) => {
      const next = new Set(prev);
      if (next.has(batchKey)) next.delete(batchKey);
      else next.add(batchKey);
      return next;
    });
  };

  const selectBatchItems = (batchItems: QrLink[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = batchItems.every((i) => next.has(i.id));
      for (const item of batchItems) {
        if (allSelected) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  };

  const handleDropAssignToClient = async (
    client: ClientAccountSummary,
    payload: QrDragPayload
  ) => {
    setAssigningClientId(client.id);
    setError(null);
    setFeedbackNotice(null);
    try {
      await api.assignClientQrs(client.id, {
        mode: 'ids',
        qrIds: payload.qrIds,
      });
      const assignedSet = new Set(payload.qrIds);
      setLinks((prev) =>
        prev.map((item) =>
          assignedSet.has(item.id)
            ? { ...item, owner_client_id: client.id, owner_client_name: client.name }
            : item
        )
      );
      const clientsRes = await api.listClients();
      setClientAccounts(clientsRes.clients);
      setRecentlyAssignedClientId(client.id);
      setFeedbackNotice(
        `Assigned ${payload.qrIds.length} ${
          payload.qrIds.length === 1 ? 'card' : 'cards'
        } (${payload.label}) to ${client.name}.`
      );
      window.setTimeout(() => {
        setRecentlyAssignedClientId((cur) => (cur === client.id ? null : cur));
      }, 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign cards to client.');
    } finally {
      setAssigningClientId(null);
      setActiveDrag(null);
      setDraggingKey(null);
    }
  };

  const selectedLinks = useMemo(
    () => links.filter((item) => selectedIds.has(item.id)),
    [links, selectedIds]
  );

  /* Blank cards stay unassigned. They are not part of the disable count
     and the confirmation does not claim they will be disabled. */
  const selectedUnassignedCount = useMemo(
    () => selectedLinks.filter((item) => item.status === 'unassigned').length,
    [selectedLinks]
  );
  const selectedDisableableCount = selectedLinks.length - selectedUnassignedCount;

  const handleSortHeader = (primary: QrSortKey, alternate?: QrSortKey) => {
    const next = sortBy === primary && alternate ? alternate : primary;
    changeSort(next);
  };

  const renderSortIcon = (...entries: Array<[QrSortKey, 'asc' | 'desc']>) => {
    const match = entries.find(([key]) => key === sortBy);
    if (!match) {
      return <ArrowUpDown className="cards-sort-icon" aria-hidden="true" />;
    }
    return match[1] === 'asc' ? (
      <ArrowUp className="cards-sort-icon cards-sort-icon--active" aria-hidden="true" />
    ) : (
      <ArrowDown className="cards-sort-icon cards-sort-icon--active" aria-hidden="true" />
    );
  };

  const renderFilterFields = (prefix: string) => (
    <div
      className={`cards-filter-grid${
        prefix === 'filter-sheet' ? ' cards-filter-grid--sheet' : ''
      }`}
    >
      {clientAccounts.length > 0 && (
        <div className="cards-filter-field">
          <label htmlFor={`${prefix}-owner`} className="label">
            Owner
          </label>
          <select
            id={`${prefix}-owner`}
            aria-label="Filter by client account"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="select cards-filter-select"
          >
            <option value="all">All owners</option>
            <option value="unowned">Admin only (unowned)</option>
            {clientAccounts.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} ({c.qr_count})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="cards-filter-field">
        <label htmlFor={`${prefix}-customer`} className="label">
          Customer
        </label>
        <select
          id={`${prefix}-customer`}
          aria-label="Filter by customer"
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="select cards-filter-select"
        >
          <option value="all">All customers</option>
          {facets.clients.map((c) => (
            <option key={c.value} value={c.value}>
              {c.value} ({c.count})
            </option>
          ))}
          <option value="__unlabeled__">Unassigned / No customer</option>
        </select>
      </div>

      <div className="cards-filter-field">
        <label htmlFor={`${prefix}-domain`} className="label">
          Destination
        </label>
        <select
          id={`${prefix}-domain`}
          aria-label="Filter by destination domain"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="select cards-filter-select"
        >
          <option value="all">All domains</option>
          <option value="__profile__">
            Tapify profile pages{profileDomainCount > 0 ? ` (${profileDomainCount})` : ''}
          </option>
          {facets.domains
            .filter((d) => d.value !== '__profile__')
            .map((d) => (
              <option key={d.value} value={d.value}>
                {d.value} ({d.count})
              </option>
            ))}
          <option value="__none__">No destination link</option>
        </select>
      </div>

      {facets.batches.length > 0 && (
        <div className="cards-filter-field">
          <label htmlFor={`${prefix}-batch`} className="label">
            Batch
          </label>
          <select
            id={`${prefix}-batch`}
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="select cards-filter-select"
          >
            <option value="all">All batches</option>
            {facets.batches.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label ?? b.value} ({b.count})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );

  const selectedCount = selectedIds.size;
  const loadFailed = Boolean(error) && links.length === 0 && !loading;
  const catalogSummary = `${statusCounts.all.toLocaleString()} ${
    statusCounts.all === 1 ? 'card' : 'cards'
  } · ${statusCounts.active.toLocaleString()} active · ${statusCounts.unassigned.toLocaleString()} waiting for a destination · ${statusCounts.disabled.toLocaleString()} disabled`;

  const viewOptions: Array<{ label: string; value: ViewMode; count: number }> = [
    { label: 'List', value: 'list', count: filteredLinks.length },
    { label: 'Batches', value: 'batches', count: batchGroups.length },
  ];

  const statusOptions: Array<{
    label: string;
    value: QrStatus | 'all';
    count: number;
  }> = STATUS_TABS.map((tab) => ({
    label: tab.label,
    value: tab.key,
    count: statusCounts[tab.key],
  }));

  const emptyTitle = links.length === 0 ? 'No cards yet' : 'No cards match these filters';
  const emptyText =
    links.length === 0
      ? 'Create your first card or generate a bulk batch to start managing destinations and scans.'
      : 'Try a different code, name, client, or domain, or clear the active filters.';

  return (
    <div
      ref={pageRef}
      className="cards-page"
      data-batch-active={selectedCount > 0 ? 'true' : undefined}
    >
      <PageHeader
        title="Cards"
        description={
          loading ? (
            <>
              <span className="cards-header-skeleton skeleton" aria-hidden="true" />
              <span className="sr-only">Loading card counts</span>
            </>
          ) : (
            loadFailed ? 'Card counts are unavailable.' : catalogSummary
          )
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                void handleExportCsv(
                  hasActiveFilters ? filteredLinks.map((item) => item.id) : undefined
                )
              }
              disabled={exportingCsv || filteredLinks.length === 0}
            >
              <Download className="cards-btn-icon" aria-hidden="true" />
              {exportingCsv
                ? 'Exporting…'
                : hasActiveFilters
                  ? `Export ${filteredLinks.length} CSV`
                  : 'Export all CSV'}
            </Button>
            <ExpandButton
              to="/admin/qr/bulk"
              label="Bulk generate"
              icon={Layers}
              tone="accent"
              expandWidth={180}
              size={40}
              ariaLabel="Bulk generate QR codes"
            />
          </>
        }
      />

      {feedbackNotice && (
        <div
          role="status"
          className="cards-notice"
          data-tone="success"
        >
          <Check className="cards-notice-icon" aria-hidden="true" />
          <span className="cards-notice-text">{feedbackNotice}</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setFeedbackNotice(null)}
            aria-label="Dismiss notice"
            className="cards-notice-action"
          >
            <X className="cards-notice-action-icon" aria-hidden="true" />
          </Button>
        </div>
      )}

      {error && !loadFailed && (
        <div role="alert" className="cards-notice" data-tone="error">
          <AlertTriangle className="cards-notice-icon" aria-hidden="true" />
          <span className="cards-notice-text">{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={retryLoad}
            className="cards-notice-action"
          >
            Reload
          </Button>
        </div>
      )}

      {/* Toolbar: view switch, search, status, sort, filters */}
      <section className="cards-toolbar ui-group" aria-label="Search and filter QR codes">
        <div className="cards-toolbar-head">
          <SegmentedControl
            options={viewOptions}
            value={viewMode}
            onChange={changeView}
            ariaLabel="Catalog view mode"
            fullWidth={compactFilters}
          />
          <p className="cards-toolbar-count">
            {filteredLinks.length.toLocaleString()}{' '}
            {filteredLinks.length === 1 ? 'card' : 'cards'}
            {hasActiveFilters ? ' in view' : ' in the catalog'}
          </p>
        </div>

        <div className="cards-toolbar-controls">
          <Search
            value={search}
            onChange={setSearch}
            label="Search QR codes by any parameter"
            placeholder="Search code, card, batch…"
            className="cards-search"
          />

          <SegmentedControl
            options={statusOptions}
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            ariaLabel="Filter by status"
            className="cards-status"
          />

          <div className="cards-sort-group">
            <div className="cards-sort">
              <label htmlFor="qr-sort-select" className="sr-only">
                Sort QR codes
              </label>
              <select
                id="qr-sort-select"
                aria-label="Sort QR codes"
                value={sortBy}
                onChange={(e) => changeSort(e.target.value as QrSortKey)}
                className="select cards-sort-select"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="secondary"
              onClick={() =>
                compactFilters
                  ? setFilterSheetOpen(true)
                  : setFiltersOpen((prev) => !prev)
              }
              aria-expanded={compactFilters ? filterSheetOpen : filtersOpen}
              aria-haspopup={compactFilters ? 'dialog' : undefined}
              aria-controls={compactFilters ? undefined : 'catalog-filters'}
              aria-label={
                activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Filters'
              }
              className={`cards-filter-button${
                activeFilterCount > 0 || filtersOpen || filterSheetOpen
                  ? ' cards-filter-button--active'
                  : ''
              }`}
            >
              <SlidersHorizontal className="cards-btn-icon" aria-hidden="true" />
              Filters
              {activeFilterCount > 0 && (
                <span className="cards-filter-count" aria-hidden="true">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
        </div>

        {!compactFilters && filtersOpen && (
          <div id="catalog-filters" className="cards-filter-panel">
            {renderFilterFields('filter')}
            <div className="cards-filter-foot">
              <p className="cards-filter-hint">
                {activeFilterCount === 0
                  ? 'No extra filters applied.'
                  : `${activeFilterCount} ${
                      activeFilterCount === 1 ? 'filter' : 'filters'
                    } applied.`}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
              >
                Clear filters
              </Button>
            </div>
          </div>
        )}
      </section>

      <div ref={viewBodyRef} className="cards-view-body">
        {viewMode === 'batches' ? (
          <div className="cards-batches">
            <section aria-label="QR code batches" className="cards-batch-list">
              {loading ? (
                <div className="cards-list ui-group" aria-busy="true">
                  <div className="cards-batch-skeletons">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="skeleton cards-batch-skeleton" />
                    ))}
                  </div>
                </div>
              ) : loadFailed ? (
                <div className="cards-list ui-group">
                  <div className="cards-empty" data-tone="error">
                    <span className="cards-empty-icon" aria-hidden="true">
                      <AlertTriangle />
                    </span>
                    <p className="cards-empty-title">Could not load cards</p>
                    <p className="cards-empty-text">{error}</p>
                    <div className="cards-empty-action">
                      <Button variant="secondary" size="sm" onClick={retryLoad}>
                        Try again
                      </Button>
                    </div>
                  </div>
                </div>
              ) : batchGroups.length === 0 ? (
                <div className="cards-list ui-group">
                  <div className="cards-empty">
                    <span className="cards-empty-icon" aria-hidden="true">
                      <Package />
                    </span>
                    <p className="cards-empty-title">
                      {links.length === 0 ? 'No batches yet' : 'No batches match these filters'}
                    </p>
                    <p className="cards-empty-text">
                      {links.length === 0
                        ? 'Generate a bulk batch, or create a single card, and it will be grouped here.'
                        : 'Clear a search or filter to see the batches in this catalog.'}
                    </p>
                    <div className="cards-empty-action">
                      {links.length === 0 ? (
                        <Link
                          to="/admin/qr/bulk"
                          className={buttonClass({ variant: 'primary', size: 'sm' })}
                        >
                          Bulk generate cards
                        </Link>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={resetFilters}>
                          Clear filters
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                batchGroups.map((group) => {
                  const groupKey = group.batchId ?? '__single__';
                  const expanded = expandedBatches.has(groupKey);
                  const allBatchChecked =
                    group.items.length > 0 &&
                    group.items.every((item) => selectedIds.has(item.id));
                  const ownerSummary = group.mixedOwners
                    ? 'Multiple owners'
                    : group.ownerClientName
                      ? `Owner: ${group.ownerClientName}`
                      : 'Admin inventory';
                  const panelId = batchPanelId(groupKey);

                  return (
                    <article
                      key={groupKey}
                      data-testid={`batch-group-${groupKey}`}
                      data-flip-row={`batch-${groupKey}`}
                      data-dragging={draggingKey === groupKey ? 'true' : undefined}
                      draggable
                      onDragStart={(e) => {
                        const payload: QrDragPayload = {
                          qrIds: group.items.map((i) => i.id),
                          label: group.batchName,
                        };
                        serializeQrDrag(e, payload);
                        setActiveDrag(payload);
                        setDraggingKey(groupKey);
                      }}
                      onDragEnd={() => {
                        setActiveDrag(null);
                        setDraggingKey(null);
                      }}
                      className="cards-batch ui-group"
                    >
                      <div className="cards-batch-head">
                        <div className="cards-batch-identity">
                          <span
                            className="cards-drag-handle"
                            title="Drag this batch onto a client"
                            aria-hidden="true"
                          >
                            <GripVertical className="cards-drag-icon" />
                          </span>
                          <div className="cards-batch-text">
                            <div className="cards-batch-title-row">
                              <h2 className="cards-batch-name">{group.batchName}</h2>
                              {group.batchId && (
                                <span className="cards-batch-id">{group.batchId}</span>
                              )}
                            </div>
                            <p className="cards-batch-meta">
                              <span>
                                {group.totalCount} {group.totalCount === 1 ? 'card' : 'cards'}
                              </span>
                              <span aria-hidden="true" className="cards-batch-dot">
                                ·
                              </span>
                              <span>{group.activeCount} active</span>
                              <span aria-hidden="true" className="cards-batch-dot">
                                ·
                              </span>
                              <span>{group.unassignedCount} unassigned</span>
                              <span aria-hidden="true" className="cards-batch-dot">
                                ·
                              </span>
                              <span>{group.disabledCount} disabled</span>
                              {group.totalScans > 0 && (
                                <>
                                  <span aria-hidden="true" className="cards-batch-dot">
                                    ·
                                  </span>
                                  <span>{group.totalScans.toLocaleString()} scans</span>
                                </>
                              )}
                            </p>
                            <p className="cards-batch-owner">{ownerSummary}</p>
                          </div>
                        </div>

                        <div className="cards-batch-actions">
                          <Button
                            variant={allBatchChecked ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => selectBatchItems(group.items)}
                            aria-pressed={allBatchChecked}
                          >
                            {allBatchChecked ? 'Selected' : 'Select'}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setBatchDownloadLinks(group.items);
                              setBatchModal('print');
                            }}
                          >
                            <Printer className="cards-btn-icon" aria-hidden="true" />
                            Download
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleBatchExpanded(groupKey)}
                            aria-expanded={expanded}
                            aria-controls={panelId}
                          >
                            {expanded ? 'Hide cards' : 'Show cards'}
                            <ChevronDown
                              className={`cards-expand-icon${
                                expanded ? ' cards-expand-icon--open' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </div>

                      <div
                        id={panelId}
                        className="cards-batch-expand"
                        data-expanded={expanded ? 'true' : 'false'}
                        aria-hidden={!expanded || undefined}
                        inert={!expanded || undefined}
                      >
                        <div className="cards-batch-expand-inner">
                          <ul className="cards-batch-row-list">
                            {group.items.map((item) => (
                              <li
                                key={item.id}
                                draggable
                                data-selected={
                                  selectedIds.has(item.id) ? 'true' : undefined
                                }
                                data-dragging={
                                  draggingKey === `row-${item.id}` ? 'true' : undefined
                                }
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  const payload: QrDragPayload = {
                                    qrIds: [item.id],
                                    label: item.code,
                                  };
                                  serializeQrDrag(e, payload);
                                  setActiveDrag(payload);
                                  setDraggingKey(`row-${item.id}`);
                                }}
                                onDragEnd={() => {
                                  setActiveDrag(null);
                                  setDraggingKey(null);
                                }}
                                className="cards-batch-row"
                              >
                                <span
                                  className="cards-drag-handle cards-drag-handle--small"
                                  title="Drag this card onto a client"
                                  aria-hidden="true"
                                >
                                  <GripVertical className="cards-drag-icon" />
                                </span>
                                <Checkbox
                                  checked={selectedIds.has(item.id)}
                                  onChange={() => toggleRowSelection(item.id)}
                                  ariaLabel={`Select QR ${item.code}`}
                                  className="cards-row-checkbox"
                                />
                                <span className="cards-batch-row-main">
                                  <span className="cards-batch-row-code">{item.code}</span>
                                  <span
                                    className="cards-batch-row-label"
                                    title={item.label ?? item.destination_url ?? undefined}
                                  >
                                    {item.label ?? item.destination_url ?? 'No destination'}
                                  </span>
                                  <span className="cards-batch-row-owner">
                                    {item.owner_client_name ?? 'Admin'}
                                  </span>
                                </span>
                                <StatusText status={item.status} />
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setInspectingId(item.id)}
                                  aria-label={`Inspect QR ${item.code}`}
                                  className="cards-batch-inspect"
                                >
                                  <ChevronRight
                                    className="cards-inspect-chevron"
                                    aria-hidden="true"
                                  />
                                  <span className="cards-inspect-label">Inspect</span>
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>

            <div className="cards-dock">
              <ClientDropDock
                clients={clientAccounts}
                activeDrag={activeDrag}
                quickAssignPayload={
                  selectedLinks.length > 0
                    ? {
                        qrIds: selectedLinks.map((l) => l.id),
                        label: `${selectedLinks.length} selected ${
                          selectedLinks.length === 1 ? 'card' : 'cards'
                        }`,
                      }
                    : null
                }
                assigningClientId={assigningClientId}
                recentlyAssignedClientId={recentlyAssignedClientId}
                onAssignToClient={handleDropAssignToClient}
                title="Assign to client"
                subtitle="Drag a batch from the list onto a client to assign it."
              />
            </div>
          </div>
        ) : (
          <section aria-label="QR code catalog" className="cards-list ui-group">
            <div className="cards-list-head">
              <div className="cards-list-head-left">
                {pageItems.length > 0 && (
                  <Checkbox
                    checked={allPageSelected}
                    onChange={togglePageSelection}
                    className="cards-compact-selectall"
                  >
                    Select all
                  </Checkbox>
                )}
                <span className="cards-showing">
                  Showing {filteredLinks.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredLinks.length)} of{' '}
                  {filteredLinks.length.toLocaleString()}
                </span>
              </div>
              <span className="cards-list-hint">Click any row to inspect</span>
            </div>

            <div ref={listBodyRef} className="cards-list-body">
              {loading ? (
                <div className="cards-loading" aria-busy="true">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="skeleton cards-skeleton-row" />
                  ))}
                </div>
              ) : loadFailed ? (
                <div className="cards-empty" data-tone="error">
                  <span className="cards-empty-icon" aria-hidden="true">
                    <AlertTriangle />
                  </span>
                  <p className="cards-empty-title">Could not load cards</p>
                  <p className="cards-empty-text">{error}</p>
                  <div className="cards-empty-action">
                    <Button variant="secondary" size="sm" onClick={retryLoad}>
                      Try again
                    </Button>
                  </div>
                </div>
              ) : pageItems.length === 0 ? (
                <div className="cards-empty">
                  <span className="cards-empty-icon" aria-hidden="true">
                    <Inbox />
                  </span>
                  <p className="cards-empty-title">{emptyTitle}</p>
                  <p className="cards-empty-text">{emptyText}</p>
                  <div className="cards-empty-action">
                    {hasActiveFilters ? (
                      <Button variant="secondary" size="sm" onClick={resetFilters}>
                        Clear filters
                      </Button>
                    ) : (
                      <Link
                        to="/admin/qr/new"
                        className={buttonClass({ variant: 'primary', size: 'sm' })}
                      >
                        Create your first card
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Compact two-line list below the desktop breakpoint */}
                  <ul className="cards-compact">
                    {pageItems.map((item) => {
                      const isChecked = selectedIds.has(item.id);
                      const isInspecting = inspectingId === item.id;
                      const clientName = extractClientGroup(item);
                      const owner = item.owner_client_name ?? clientName;

                      return (
                        <li
                          key={item.id}
                          data-flip-row={`card-${item.id}`}
                          data-selected={isChecked ? 'true' : undefined}
                          data-inspecting={isInspecting ? 'true' : undefined}
                          className="cards-compact-row"
                        >
                          <div className="cards-compact-check">
                            <Checkbox
                              checked={isChecked}
                              onChange={() => toggleRowSelection(item.id)}
                              ariaLabel={`Select QR ${item.code}`}
                              className="cards-row-checkbox"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => setInspectingId(item.id)}
                            className="cards-compact-main"
                          >
                            <span className="cards-compact-line1">
                              <span className="cards-code">{item.code}</span>
                              <span
                                className="cards-compact-label"
                                title={
                                  owner
                                    ? `${item.label ?? 'Untitled card'} · ${owner}`
                                    : undefined
                                }
                              >
                                {item.label ?? 'Untitled card'}
                              </span>
                              <StatusText status={item.status} />
                            </span>
                            <span className="cards-compact-line2">
                              <span
                                className="cards-compact-destination"
                                title={item.destination_url ?? undefined}
                              >
                                {item.destination_type === 'profile'
                                  ? `/p/${item.code}`
                                  : item.destination_url
                                    ? truncateUrl(item.destination_url, 30)
                                    : 'No destination yet'}
                              </span>
                              <span className="cards-compact-figures">
                                <span className="cards-compact-scans">
                                  <span className="cards-code-figure">
                                    {item.scan_count.toLocaleString()}
                                  </span>{' '}
                                  {item.scan_count === 1 ? 'scan' : 'scans'}
                                </span>
                                <span aria-hidden="true" className="cards-batch-dot">
                                  ·
                                </span>
                                <span>{formatDateTime(item.last_scan_at)}</span>
                              </span>
                            </span>
                          </button>

                          <div className="cards-compact-tools">
                            <button
                              type="button"
                              onClick={(e) => void handleCopyRedirect(e, item)}
                              aria-label={`${
                                item.destination_type === 'profile'
                                  ? 'Copy profile link'
                                  : 'Copy redirect URL'
                              } for ${item.code}`}
                              title={
                                item.destination_type === 'profile'
                                  ? 'Copy profile link'
                                  : 'Copy permanent redirect link'
                              }
                              className="cards-icon-action"
                            >
                              {copiedId === item.id ? (
                                <Check
                                  className="cards-action-icon cards-copied"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy className="cards-action-icon" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectingId(item.id)}
                              aria-label={`Inspect QR ${item.code}`}
                              title="Inspect card"
                              className="cards-icon-action"
                            >
                              <ChevronRight
                                className="cards-action-icon"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Desktop table */}
                  <div className="cards-table-scroll">
                    <table className="cards-table">
                      <caption className="sr-only">Cards in the catalog</caption>
                      <colgroup>
                        <col className="cards-col-select" />
                        <col className="cards-col-code" />
                        <col />
                        <col />
                        <col className="cards-col-status" />
                        <col className="cards-col-scans" />
                        <col className="cards-col-last" />
                        <col className="cards-col-actions" />
                      </colgroup>
                      <thead>
                        <tr>
                          <th scope="col" className="cards-th-select">
                            <Checkbox
                              checked={allPageSelected}
                              onChange={togglePageSelection}
                              ariaLabel="Select all QR codes on this page"
                            />
                          </th>
                          <th scope="col" aria-sort={sortBy === 'code_asc' ? 'ascending' : undefined}>
                            <button
                              type="button"
                              onClick={() => handleSortHeader('code_asc', 'created_desc')}
                              className="cards-sort-button"
                            >
                              QR ID
                              {renderSortIcon(['code_asc', 'asc'])}
                            </button>
                          </th>
                          <th scope="col" aria-sort={sortBy === 'client_asc' ? 'ascending' : undefined}>
                            <button
                              type="button"
                              onClick={() => handleSortHeader('client_asc', 'created_desc')}
                              className="cards-sort-button"
                            >
                              Card / owner
                              {renderSortIcon(['client_asc', 'asc'])}
                            </button>
                          </th>
                          <th
                            scope="col"
                            aria-sort={
                              sortBy === 'destination_asc' ? 'ascending' : undefined
                            }
                          >
                            <button
                              type="button"
                              onClick={() => handleSortHeader('destination_asc', 'created_desc')}
                              className="cards-sort-button"
                            >
                              Destination
                              {renderSortIcon(['destination_asc', 'asc'])}
                            </button>
                          </th>
                          <th scope="col">Status</th>
                          <th
                            scope="col"
                            className="cards-th-num"
                            aria-sort={
                              sortBy === 'scans_desc'
                                ? 'descending'
                                : sortBy === 'scans_asc'
                                  ? 'ascending'
                                  : undefined
                            }
                          >
                            <button
                              type="button"
                              onClick={() => handleSortHeader('scans_desc', 'scans_asc')}
                              className="cards-sort-button"
                            >
                              Scans
                              {renderSortIcon(['scans_asc', 'asc'], ['scans_desc', 'desc'])}
                            </button>
                          </th>
                          <th
                            scope="col"
                            className="cards-th-num"
                            aria-sort={
                              sortBy === 'last_scan_desc' ? 'descending' : undefined
                            }
                          >
                            <button
                              type="button"
                              onClick={() => handleSortHeader('last_scan_desc', 'created_desc')}
                              className="cards-sort-button"
                            >
                              Last scan
                              {renderSortIcon(['last_scan_desc', 'desc'])}
                            </button>
                          </th>
                          <th scope="col" className="cards-th-actions">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageItems.map((item) => {
                          const isChecked = selectedIds.has(item.id);
                          const isInspecting = inspectingId === item.id;
                          const clientName = extractClientGroup(item);

                          return (
                            <tr
                              key={item.id}
                              data-flip-row={`card-${item.id}`}
                              data-selected={isChecked ? 'true' : undefined}
                              data-inspecting={isInspecting ? 'true' : undefined}
                              onClick={() => setInspectingId(item.id)}
                            >
                              <td className="cards-cell-select" onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={isChecked}
                                  onChange={() => toggleRowSelection(item.id)}
                                  ariaLabel={`Select QR ${item.code}`}
                                  className="cards-row-checkbox"
                                />
                              </td>

                              <td>
                                <div className="cards-code">{item.code}</div>
                                {item.batch_name && (
                                  <div
                                    className="cards-subtle"
                                    title={
                                      item.batch_id
                                        ? `${item.batch_name} (${item.batch_id})`
                                        : item.batch_name
                                    }
                                  >
                                    {item.batch_name}
                                  </div>
                                )}
                              </td>

                              <td>
                                <div className="cards-primary-cell" title={item.label ?? ''}>
                                  {item.label ?? 'Untitled card'}
                                </div>
                                {(item.owner_client_name || clientName) && (
                                  <div className="cards-subtle">
                                    {item.owner_client_name
                                      ? `Portal: ${item.owner_client_name}`
                                      : clientName}
                                  </div>
                                )}
                              </td>

                              <td>
                                {item.destination_type === 'profile' ? (
                                  <div className="cards-destination">/p/{item.code}</div>
                                ) : item.destination_url ? (
                                  <div
                                    className="cards-destination"
                                    title={item.destination_url}
                                  >
                                    {truncateUrl(item.destination_url, 38)}
                                  </div>
                                ) : (
                                  <span className="cards-faint">No destination yet</span>
                                )}
                              </td>

                              <td>
                                <StatusText status={item.status} />
                              </td>

                              <td className="cards-cell-num">
                                {item.scan_count.toLocaleString()}
                              </td>

                              <td className="cards-cell-num cards-cell-date">
                                {formatDateTime(item.last_scan_at)}
                              </td>

                              <td
                                className="cards-cell-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="cards-row-actions">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={(e) => void handleCopyRedirect(e, item)}
                                    title={
                                      item.destination_type === 'profile'
                                        ? 'Copy profile link'
                                        : 'Copy permanent redirect link'
                                    }
                                    aria-label={`${
                                      item.destination_type === 'profile'
                                        ? 'Copy profile link'
                                        : 'Copy redirect URL'
                                    } for ${item.code}`}
                                    className="cards-row-action"
                                  >
                                    {copiedId === item.id ? (
                                      <Check
                                        className="cards-action-icon cards-copied"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy
                                        className="cards-action-icon"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setInspectingId(item.id)}
                                    title="Inspect card"
                                    aria-label={`Inspect QR ${item.code}`}
                                    className="cards-row-action"
                                  >
                                    <Eye className="cards-action-icon" aria-hidden="true" />
                                  </Button>
                                  <ExpandButton
                                    overlay
                                    label="Delete"
                                    icon={Trash2}
                                    tone="danger"
                                    size={32}
                                    expandWidth={92}
                                    onClick={() => setDeleteTarget(item)}
                                    ariaLabel={`Delete QR ${item.code}`}
                                  />
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {filteredLinks.length > PAGE_SIZE && (
              <div className="cards-pagination">
                <span className="cards-page-label">
                  Page {safePage} of {totalPages}
                </span>
                <div className="cards-page-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => goToPage(Math.max(1, safePage - 1))}
                    disabled={safePage <= 1}
                  >
                    <ChevronLeft className="cards-btn-icon" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
                    disabled={safePage >= totalPages}
                  >
                    Next
                    <ChevronRight className="cards-btn-icon" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {selectedCount > 0 && (
        <section
          role="region"
          aria-label="Batch actions"
          className="cards-batchbar ui-glass"
        >
          <div className="cards-batchbar-inner">
            <div className="cards-batchbar-info">
              <span className="cards-batchbar-count">{selectedCount} selected</span>
              {filteredLinks.length > selectedCount && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="cards-batchbar-link"
                >
                  Select all {filteredLinks.length} matching
                </button>
              )}
              <button type="button" onClick={clearSelection} className="cards-batchbar-link">
                Clear
              </button>
            </div>

            <div className="cards-batchbar-actions">
              <div className="cards-batchbar-scroll">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setBatchError(null);
                    setBatchDownloadLinks(null);
                    setBatchModal('print');
                  }}
                  disabled={batchSubmitting}
                >
                  <Printer className="cards-btn-icon" aria-hidden="true" />
                  Download cards
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setBatchError(null);
                    setBatchTargetCount(selectedCount);
                    setBatchClientId(
                      clientAccounts[0] ? String(clientAccounts[0].id) : '__unowned__'
                    );
                    setBatchModal('assign_client');
                  }}
                  disabled={batchSubmitting}
                >
                  <Users className="cards-btn-icon" aria-hidden="true" />
                  Assign to client
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void runBatchAction('enable')}
                  disabled={batchSubmitting}
                >
                  <Power className="cards-btn-icon" aria-hidden="true" />
                  Re-enable
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setBatchError(null);
                    setBatchTargetCount(selectedCount);
                    setBatchModal('assign');
                  }}
                  disabled={batchSubmitting}
                  aria-label="Assign customer / link"
                >
                  <Tag className="cards-btn-icon" aria-hidden="true" />
                  <span className="cards-action-label-full">Assign customer / link</span>
                  <span className="cards-action-label-short">Customer / link</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleExportCsv(Array.from(selectedIds))}
                  disabled={exportingCsv}
                >
                  <Download className="cards-btn-icon" aria-hidden="true" />
                  Export CSV
                </Button>
              </div>
              <span className="cards-batchbar-sep" aria-hidden="true" />
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setBatchError(null);
                  setBatchTargetCount(selectedDisableableCount);
                  setBatchModal('disable');
                }}
                disabled={batchSubmitting || selectedDisableableCount === 0}
                title={
                  selectedDisableableCount === 0
                    ? 'Unassigned cards stay in inventory; there is no active or disabled card to disable.'
                    : undefined
                }
                className="cards-batchbar-destructive"
              >
                <Power className="cards-btn-icon" aria-hidden="true" />
                Disable
              </Button>
            </div>
          </div>
        </section>
      )}

      <QrInspectorDrawer
        qrId={inspectingId}
        onClose={() => setInspectingId(null)}
        onUpdated={handleSingleUpdated}
        onRequestDelete={(qr) => {
          setInspectingId(null);
          setDeleteTarget(qr);
        }}
      />

      <DeleteQrDialog
        qr={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={handleQrDeleted}
      />

      <TemplateDownloadModal
        open={batchModal === 'print'}
        links={batchDownloadLinks ?? selectedLinks}
        baseUrl={publicBaseUrl}
        onClose={() => {
          setBatchModal(null);
          setBatchDownloadLinks(null);
        }}
        onSuccess={(msg) => {
          setFeedbackNotice(msg);
          setSelectedIds(new Set());
          setBatchDownloadLinks(null);
        }}
      />

      {/* Assign customer / destination */}
      <IosSheet
        open={batchModal === 'assign'}
        onClose={closeBatchSheet}
        title="Assign customer or link"
        size="md"
        dismissible={!batchSubmitting}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={closeBatchSheet}
              disabled={batchSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="batch-assign-form"
              variant="primary"
              disabled={batchSubmitting}
            >
              {batchSubmitting
                ? 'Applying…'
                : `Apply to ${batchTargetCount} ${
                    batchTargetCount === 1 ? 'card' : 'cards'
                  }`}
            </Button>
          </>
        }
      >
        <form
          id="batch-assign-form"
          onSubmit={handleBatchAssignSubmit}
          className="cards-form"
          noValidate
        >
          <p className="cards-form-note">
            {batchTargetCount} {batchTargetCount === 1 ? 'card' : 'cards'} selected. Update a
            shared customer label, a destination URL, or both. Blank fields keep their
            current value.
          </p>

          <LabelInput
            variant="ios"
            id="batch-customer-label"
            label="Card name (optional)"
            type="text"
            value={batchLabel}
            onChange={setBatchLabel}
            maxLength={100}
          />

          <LabelInput
            variant="ios"
            id="batch-dest-url"
            label="Destination URL (optional)"
            type="url"
            value={batchDestUrl}
            onChange={setBatchDestUrl}
            hint="HTTPS only. Unassigned cards become active once a destination is set."
          />

          {batchError && (
            <p className="cards-form-error" role="alert">
              {batchError}
            </p>
          )}
        </form>
      </IosSheet>

      {/* Disable confirmation */}
      <IosSheet
        open={batchModal === 'disable'}
        onClose={closeBatchSheet}
        variant="alert"
        size="sm"
        dismissible={!batchSubmitting}
        title={`Disable ${batchTargetCount} selected ${
          batchTargetCount === 1 ? 'card' : 'cards'
        }?`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={closeBatchSheet}
              disabled={batchSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void runBatchAction('disable')}
              disabled={batchSubmitting}
            >
              {batchSubmitting
                ? 'Disabling…'
                : `Disable ${batchTargetCount} ${
                    batchTargetCount === 1 ? 'card' : 'cards'
                  }`}
            </Button>
          </>
        }
      >
        <div className="cards-form">
          <p className="cards-form-note">
            Scans stop redirecting immediately and show an inactive notice. The records are
            kept — codes and scan history stay intact, and you can re-enable a card anytime.
          </p>
          {selectedUnassignedCount > 0 ? (
            <p className="cards-form-note">
              {selectedUnassignedCount} unassigned{' '}
              {selectedUnassignedCount === 1 ? 'card stays' : 'cards stay'} in inventory. Blank
              cards are not disabled.
            </p>
          ) : null}

          {batchError && (
            <p className="cards-form-error" role="alert">
              {batchError}
            </p>
          )}
        </div>
      </IosSheet>

      {/* Assign to client portal */}
      <IosSheet
        open={batchModal === 'assign_client'}
        onClose={closeBatchSheet}
        title="Assign to client portal"
        size="md"
        dismissible={!batchSubmitting}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={closeBatchSheet}
              disabled={batchSubmitting}
            >
              Cancel
            </Button>
            {clientAccounts.length > 0 && (
              <Button
                variant="primary"
                onClick={() =>
                  void runBatchAction('assign_client', {
                    clientId:
                      batchClientId === '__unowned__' ? null : Number(batchClientId),
                  })
                }
                disabled={batchSubmitting}
              >
                {batchSubmitting
                  ? 'Updating…'
                  : `Assign ${batchTargetCount} ${
                      batchTargetCount === 1 ? 'card' : 'cards'
                    }`}
              </Button>
            )}
          </>
        }
      >
        <div className="cards-form">
          <p className="cards-form-note">
            {batchTargetCount} {batchTargetCount === 1 ? 'card' : 'cards'} selected. The client
            can manage these destinations from their own dashboard.
          </p>

          {clientAccounts.length === 0 ? (
            <div className="cards-form-empty">
              <p>No client accounts exist yet.</p>
              <Link to="/admin/clients" className="cards-link">
                Create a client account →
              </Link>
            </div>
          ) : (
            <div className="cards-filter-field">
              <label htmlFor="batch-client-select" className="label">
                Target client account
              </label>
              <select
                id="batch-client-select"
                value={batchClientId}
                onChange={(e) => setBatchClientId(e.target.value)}
                className="select cards-form-select"
              >
                {clientAccounts.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.email})
                  </option>
                ))}
                <option value="__unowned__">Unassign — return to admin inventory</option>
              </select>
            </div>
          )}

          {batchError && (
            <p className="cards-form-error" role="alert">
              {batchError}
            </p>
          )}
        </div>
      </IosSheet>

      {/* Mobile filter sheet */}
      <IosSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filters"
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
            >
              Clear all
            </Button>
            <Button variant="primary" onClick={() => setFilterSheetOpen(false)}>
              Show {filteredLinks.length.toLocaleString()}{' '}
              {filteredLinks.length === 1 ? 'card' : 'cards'}
            </Button>
          </>
        }
      >
        <div className="cards-filter-sheet">
          <p className="cards-filter-hint">
            Narrow the catalog by owner, customer, destination, or batch.
          </p>
          {renderFilterFields('filter-sheet')}
        </div>
      </IosSheet>
    </div>
  );
}
