import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  GripVertical,
  Layers,
  List,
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
  extractDestinationHost,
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
import { StatusText } from '../components/StatusText';
import { ExpandButton } from '../components/ui/ExpandButton';
import { Checkbox } from '../components/ui/Checkbox';
import { LabelInput } from '../components/ui/LabelInput';
import { Search } from '../components/ui/Search';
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

const PAGE_SIZE = 25;

const SORT_OPTIONS: Array<{ value: QrSortKey; label: string }> = [
  { value: 'created_desc', label: 'Newest first' },
  { value: 'scans_desc', label: 'Most scanned' },
  { value: 'last_scan_desc', label: 'Recently scanned' },
  { value: 'code_asc', label: 'QR ID (A–Z)' },
  { value: 'client_asc', label: 'Card name (A–Z)' },
  { value: 'destination_asc', label: 'Destination (Aâ€“Z)' },
  { value: 'scans_asc', label: 'Least scanned' },
  { value: 'created_asc', label: 'Oldest first' },
];

const STATUS_TABS: Array<{ key: QrStatus | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'unassigned', label: 'Unassigned' },
  { key: 'disabled', label: 'Disabled' },
];

const MODAL_PANEL =
  'relative z-10 max-h-[90dvh] w-full space-y-4 overflow-y-auto rounded-t-sheet border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:max-w-md sm:rounded-card sm:p-6 sm:pb-6';

export function ManageQrsPage() {
  const { toast } = useToast();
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

  // View mode & drag-and-drop state
  const [viewMode, setViewMode] = useState<'list' | 'batches'>('list');
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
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
  const [batchError, setBatchError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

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
      return base.filter((item) => item.owner_client_id === null || item.owner_client_id === undefined);
    }
    const targetOwnerId = Number(ownerFilter);
    return base.filter((item) => item.owner_client_id === targetOwnerId);
  }, [links, search, statusFilter, clientFilter, ownerFilter, domainFilter, batchFilter, sortBy]);

  const batchGroups = useMemo(() => groupQrsByBatch(filteredLinks), [filteredLinks]);

  // Reset pagination whenever filter criteria change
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
      // Clipboard blocked in restricted frames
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

      const countText = `${res.updatedIds.length} ${res.updatedIds.length === 1 ? 'card' : 'cards'}`;
      let message: string;
      if (action === 'disable') {
        message = `Disabled ${countText}. Printed codes and scan history are preserved.`;
      } else if (action === 'enable') {
        message =
          res.skippedIds.length > 0
            ? `Re-enabled ${countText} (${res.skippedIds.length} unassigned ${res.skippedIds.length === 1 ? 'card' : 'cards'} skipped — assign a link first).`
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
            ? 'Cards disabled'
            : action === 'enable'
              ? 'Cards re-enabled'
              : action === 'assign_client'
                ? 'Cards reassigned'
                : 'Cards updated',
        description: message,
        tone: 'success',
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
        `Assigned ${payload.qrIds.length} ${payload.qrIds.length === 1 ? 'card' : 'cards'} (${payload.label}) to ${client.name}.`
      );
      window.setTimeout(() => {
        setRecentlyAssignedClientId((cur) => (cur === client.id ? null : cur));
      }, 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign cards to client.');
    } finally {
      setAssigningClientId(null);
      setActiveDrag(null);
    }
  };

  const selectedLinks = useMemo(
    () => links.filter((item) => selectedIds.has(item.id)),
    [links, selectedIds]
  );

  const handleSortHeader = (primary: QrSortKey, alternate?: QrSortKey) => {
    setSortBy((current) => {
      if (current === primary && alternate) return alternate;
      return primary;
    });
  };

  const renderSortIcon = (...entries: Array<[QrSortKey, 'asc' | 'desc']>) => {
    const match = entries.find(([key]) => key === sortBy);
    if (!match) return <ArrowUpDown className="h-3 w-3 text-faint" aria-hidden="true" />;
    return match[1] === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
    );
  };

  const selectedCount = selectedIds.size;
  const catalogSummary = `${statusCounts.all.toLocaleString()} ${
    statusCounts.all === 1 ? 'card' : 'cards'
  } · ${statusCounts.active.toLocaleString()} active · ${statusCounts.unassigned.toLocaleString()} waiting for a destination · ${statusCounts.disabled.toLocaleString()} disabled`;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Cards"
        description={
          loading ? (
            <>
              <span
                className="skeleton inline-block h-3.5 w-72 max-w-full align-middle"
                aria-hidden="true"
              />
              <span className="sr-only">Loading card counts</span>
            </>
          ) : (
            catalogSummary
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
              className="min-h-11 sm:min-h-9"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportingCsv
                ? 'Exportingâ€¦'
                : hasActiveFilters
                  ? `Export ${filteredLinks.length} CSV`
                  : 'Export all CSV'}
            </Button>
            <ExpandButton
              to="/admin/qr/bulk"
              label="Bulk generate"
              icon={Layers}
              tone="warning"
              expandWidth={180}
              ariaLabel="Bulk generate QR codes"
            />
          </>
        }
      />

      {feedbackNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-card border border-positive/30 bg-positive-soft px-4 py-2.5 text-[13px] leading-5 text-positive-ink"
        >
          <span className="min-w-0">{feedbackNotice}</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setFeedbackNotice(null)}
            aria-label="Dismiss notice"
            className="-my-0.5 -mr-1.5 min-h-11 min-w-11 shrink-0 text-positive-ink hover:text-ink sm:min-h-9 sm:min-w-9"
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

      {/* Search, filters, and view switch */}
      <section aria-label="Search and filter QR codes" className="panel p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="segmented" role="tablist" aria-label="Catalog view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className="min-h-11 whitespace-nowrap px-3 sm:min-h-7"
            >
              <List className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'batches'}
              onClick={() => setViewMode('batches')}
              className="min-h-11 whitespace-nowrap px-3 sm:min-h-7"
            >
              <Package className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
              Batches
              <span className="font-mono text-[11px] tabular-nums text-faint">
                {batchGroups.length}
              </span>
            </button>
          </div>

          <p className="hidden text-[12px] text-muted tabular-nums sm:block">
            {filteredLinks.length.toLocaleString()}{' '}
            {filteredLinks.length === 1 ? 'card' : 'cards'}
            {hasActiveFilters ? ' in view' : ' in the catalog'}
          </p>
        </div>

        {/* one toolbar: search, status, sort, filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Search
            value={search}
            onChange={setSearch}
            label="Search QR codes by any parameter"
            placeholder="Search code, card, batch…"
            compact
            give={20}
          />

          <div
            className="segmented no-scrollbar w-full max-w-full overflow-x-auto sm:w-auto"
            role="tablist"
            aria-label="Filter by status"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.key)}
                  className="min-h-11 flex-1 whitespace-nowrap px-2 sm:min-h-7 lg:flex-none lg:px-2.5"
                >
                  {tab.label}
                  <span className="ml-1 hidden font-mono text-[11px] tabular-nums text-faint sm:inline">
                    {statusCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="ms-auto flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            <select
              id="qr-sort-select"
              aria-label="Sort QR codes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as QrSortKey)}
              className="select h-11 min-w-0 flex-1 pl-2.5 pr-7 sm:h-10 sm:w-auto sm:flex-none sm:pl-3 sm:pr-8"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters"
              aria-label={
                activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Filters'
              }
              className={`min-h-11 gap-1.5 sm:min-h-10 ${
                activeFilterCount > 0 || filtersOpen
                  ? 'border-accent/40 bg-accent-soft text-ink'
                  : ''
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-surface px-1.5 font-mono text-[11px] leading-4 tabular-nums text-accent">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* the four facets, folded behind one control */}
        <div
          id="catalog-filters"
          className={filtersOpen ? 'mt-3 border-t border-line pt-3' : 'hidden'}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {clientAccounts.length > 0 && (
              <div>
                <label htmlFor="filter-owner" className="label">
                  Owner
                </label>
                <select
                  id="filter-owner"
                  aria-label="Filter by client account"
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value)}
                  className="select h-11 w-full sm:h-10"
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

            <div>
              <label htmlFor="filter-customer" className="label">
                Customer
              </label>
              <select
                id="filter-customer"
                aria-label="Filter by customer"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="select h-11 w-full sm:h-10"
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

            <div>
              <label htmlFor="filter-domain" className="label">
                Destination
              </label>
              <select
                id="filter-domain"
                aria-label="Filter by destination domain"
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="select h-11 w-full sm:h-10"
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
              <div>
                <label htmlFor="filter-batch" className="label">
                  Batch
                </label>
                <select
                  id="filter-batch"
                  aria-label="Filter by batch"
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="select h-11 w-full sm:h-10"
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

          {hasActiveFilters && (
            <div className="mt-3 flex justify-end">
              <Button
                variant="ghost"
                onClick={resetFilters}
                className="min-h-11 text-muted sm:min-h-9"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Selection bar */}
      {selectedCount > 0 && (
        <section
          role="region"
          aria-label="Batch actions"
          className="sticky top-14 z-20 rounded-card border border-accent/25 bg-accent-soft p-3.5 sm:px-4 sm:py-3 lg:static"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
              <span className="font-mono font-medium tabular-nums text-ink">
                {selectedCount} selected
              </span>
              {filteredLinks.length > selectedCount && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="min-h-11 whitespace-nowrap text-[12px] font-medium text-accent hover:underline sm:min-h-8"
                >
                  Select all {filteredLinks.length} matching
                </button>
              )}
              <button
                type="button"
                onClick={clearSelection}
                className="min-h-11 min-w-11 whitespace-nowrap px-1 text-[12px] text-muted transition-colors hover:text-ink sm:min-h-8"
              >
                Clear
              </button>
            </div>

            <div className="grid grid-cols-[1.35fr_1fr] gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setBatchError(null);
                  setBatchModal('print');
                }}
                disabled={batchSubmitting}
                className="col-span-2 min-h-11 sm:col-span-1 sm:min-h-8"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Download cards
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBatchError(null);
                  setBatchClientId(
                    clientAccounts[0] ? String(clientAccounts[0].id) : '__unowned__'
                  );
                  setBatchModal('assign_client');
                }}
                disabled={batchSubmitting}
                className="min-h-11 sm:min-h-8"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Assign to client
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void runBatchAction('enable')}
                disabled={batchSubmitting}
                className="min-h-11 sm:min-h-8"
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                Re-enable
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBatchError(null);
                  setBatchModal('assign');
                }}
                disabled={batchSubmitting}
                className="col-span-2 min-h-11 sm:col-span-1 sm:min-h-8"
              >
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                Assign customer / link
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleExportCsv(Array.from(selectedIds))}
                disabled={exportingCsv}
                className="min-h-11 text-muted hover:text-ink sm:min-h-8"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setBatchError(null);
                  setBatchModal('disable');
                }}
                disabled={batchSubmitting}
                className="min-h-11 sm:min-h-8"
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                Disable
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* Batches view */}
      {viewMode === 'batches' ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <section aria-label="QR code batches" className="space-y-3 lg:col-span-8">
            {loading ? (
              <div className="panel space-y-3 p-4" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-24 w-full" />
                ))}
              </div>
            ) : batchGroups.length === 0 ? (
              <div className="empty-state">
                <p className="text-sm font-medium text-ink">
                  {links.length === 0 ? 'No cards yet' : 'No batches match these filters'}
                </p>
                <p className="max-w-md text-[12px] leading-5 text-muted">
                  {links.length === 0
                    ? 'Generate a bulk batch, or create a single card, and it will be grouped here.'
                    : 'Clear a search or filter to see the batches in this catalog.'}
                </p>
                {links.length === 0 ? (
                  <Link
                    to="/admin/qr/bulk"
                    className={buttonClass({
                      variant: 'primary',
                      size: 'sm',
                      className: 'mt-1 min-h-11 sm:min-h-8',
                    })}
                  >
                    Bulk generate cards
                  </Link>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={resetFilters}
                    className="mt-1 min-h-11 sm:min-h-8"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            ) : (
              batchGroups.map((group) => {
                const groupKey = group.batchId ?? '__single__';
                const expanded = expandedBatches.has(groupKey);
                const allBatchChecked =
                  group.items.length > 0 && group.items.every((item) => selectedIds.has(item.id));
                const ownerSummary = group.mixedOwners
                  ? 'Multiple owners'
                  : group.ownerClientName
                    ? `Owner: ${group.ownerClientName}`
                    : 'Admin inventory';

                return (
                  <article
                    key={groupKey}
                    data-testid={`batch-group-${groupKey}`}
                    draggable
                    onDragStart={(e) => {
                      const payload: QrDragPayload = {
                        qrIds: group.items.map((i) => i.id),
                        label: group.batchName,
                      };
                      serializeQrDrag(e, payload);
                      setActiveDrag(payload);
                    }}
                    onDragEnd={() => setActiveDrag(null)}
                    className="panel overflow-hidden transition-colors hover:border-line-strong"
                  >
                    <div className="p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className="mt-0.5 shrink-0 cursor-grab text-faint active:cursor-grabbing"
                            title="Drag this batch onto a client"
                            aria-hidden="true"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h2 className="truncate text-[15px] font-semibold leading-[1.3] text-ink">
                                {group.batchName}
                              </h2>
                              {group.batchId && (
                                <span className="mono-id text-[11px] text-faint">
                                  {group.batchId}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-muted tabular-nums">
                              <span>
                                {group.totalCount} {group.totalCount === 1 ? 'card' : 'cards'}
                              </span>
                              <span aria-hidden="true" className="text-faint">
                                Â·
                              </span>
                              <span>{group.activeCount} active</span>
                              <span aria-hidden="true" className="text-faint">
                                Â·
                              </span>
                              <span>{group.unassignedCount} unassigned</span>
                              <span aria-hidden="true" className="text-faint">
                                Â·
                              </span>
                              <span>{group.disabledCount} disabled</span>
                              {group.totalScans > 0 && (
                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <span aria-hidden="true" className="text-faint">
                                    Â·
                                  </span>
                                  <span>{group.totalScans.toLocaleString()} scans</span>
                                </span>
                              )}
                            </p>
                            <p className="mt-1 truncate text-[12px] text-faint">{ownerSummary}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:shrink-0 sm:pl-0">
                          <Button
                            variant={allBatchChecked ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => selectBatchItems(group.items)}
                            aria-pressed={allBatchChecked}
                            className="min-h-11 sm:min-h-8"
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
                            className="min-h-11 sm:min-h-8"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Download
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleBatchExpanded(groupKey)}
                            aria-expanded={expanded}
                            className="min-h-11 text-muted hover:text-ink sm:min-h-8"
                          >
                            {expanded ? 'Hide cards' : 'Show cards'}
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${
                                expanded ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-line bg-raised">
                        <ul className="divide-y divide-line">
                          {group.items.map((item) => (
                            <li
                              key={item.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                const payload: QrDragPayload = {
                                  qrIds: [item.id],
                                  label: item.code,
                                };
                                serializeQrDrag(e, payload);
                                setActiveDrag(payload);
                              }}
                              onDragEnd={() => setActiveDrag(null)}
                              className={`flex min-h-12 items-center justify-between gap-3 px-3 py-1.5 transition-colors hover:bg-surface sm:px-4 ${
                                selectedIds.has(item.id) ? 'bg-active/60' : ''
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className="shrink-0 cursor-grab text-faint active:cursor-grabbing"
                                  aria-hidden="true"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                </span>
                                <Checkbox
                                  checked={selectedIds.has(item.id)}
                                  onChange={() => toggleRowSelection(item.id)}
                                  ariaLabel={`Select QR ${item.code}`}
                                  className="min-h-11 min-w-11 shrink-0 justify-center"
                                />
                                <span className="mono-id shrink-0 text-[12px] font-medium text-ink">
                                  {item.code}
                                </span>
                                <span className="truncate text-[12px] text-muted">
                                  {item.label ?? item.destination_url ?? 'No destination'}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="hidden text-[12px] text-faint sm:inline">
                                  {item.owner_client_name ?? 'Admin'}
                                </span>
                                <StatusText status={item.status} />
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setInspectingId(item.id)}
                                  aria-label={`Inspect QR ${item.code}`}
                                  className="min-h-11 min-w-11 px-0 text-muted hover:text-ink sm:min-h-8 sm:min-w-0 sm:px-2.5"
                                >
                                  <ChevronRight className="h-4 w-4 sm:hidden" aria-hidden="true" />
                                  <span className="hidden sm:inline">Inspect</span>
                                </Button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>

          <div className="lg:sticky lg:top-20 lg:col-span-4">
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
        /* Card catalog */
        <section aria-label="QR code catalog" className="panel overflow-hidden">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-3 py-1 sm:px-4 sm:py-2">
            <div className="flex min-w-0 items-center gap-3">
              {pageItems.length > 0 && (
                <Checkbox
                  checked={allPageSelected}
                  onChange={togglePageSelection}
                  className="min-h-11 md:hidden"
                >
                  Select all
                </Checkbox>
              )}
              <span className="truncate text-[12px] text-muted tabular-nums">
                Showing {filteredLinks.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredLinks.length)} of{' '}
                {filteredLinks.length.toLocaleString()}
              </span>
            </div>
            <span className="hidden shrink-0 text-[12px] text-muted sm:inline">
              Click any row to inspect
            </span>
          </div>

          {loading ? (
            <div className="space-y-2 p-4" aria-busy="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : pageItems.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <p className="text-sm font-medium text-ink">
                {links.length === 0
                  ? 'No cards yet'
                  : 'No cards match these filters'}
              </p>
              <p className="max-w-md text-[12px] leading-5 text-muted">
                {links.length === 0
                  ? 'Create your first card or generate a bulk batch to start managing destinations and scans.'
                  : 'Try a different code, name, client, or domain, or clear the active filters.'}
              </p>
              <div className="mt-2">
                {hasActiveFilters ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={resetFilters}
                    className="min-h-11 sm:min-h-8"
                  >
                    Clear filters
                  </Button>
                ) : (
                  <Link
                    to="/admin/qr/new"
                    className={buttonClass({
                      variant: 'primary',
                      size: 'sm',
                      className: 'min-h-11 sm:min-h-8',
                    })}
                  >
                    Create your first card
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile list: identity + status, then destination + figures */}
              <ul className="md:hidden">
                {pageItems.map((item) => {
                  const isChecked = selectedIds.has(item.id);
                  const isInspecting = inspectingId === item.id;
                  const clientName = extractClientGroup(item);
                  const owner = item.owner_client_name ?? clientName;

                  return (
                    <li
                      key={item.id}
                      className={`border-b border-line last:border-b-0 ${
                        isInspecting ? 'bg-active/60' : isChecked ? 'bg-raised' : ''
                      }`}
                    >
                      <div className="flex items-stretch gap-0.5 px-1.5 py-1.5">
                        <Checkbox
                          checked={isChecked}
                          onChange={() => toggleRowSelection(item.id)}
                          ariaLabel={`Select QR ${item.code}`}
                          className="min-h-11 min-w-11 shrink-0 justify-center"
                        />

                        <button
                          type="button"
                          onClick={() => setInspectingId(item.id)}
                          className="flex min-w-0 flex-1 flex-col justify-center rounded-control px-1.5 py-1 text-left transition-colors hover:bg-raised"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="mono-id shrink-0 text-[12px] font-medium text-ink">
                              {item.code}
                            </span>
                            <span
                              className="min-w-0 truncate text-[13px] font-medium text-ink"
                              title={owner ? `${item.label ?? 'Untitled card'} Â· ${owner}` : undefined}
                            >
                              {item.label ?? 'Untitled card'}
                            </span>
                            <span className="ml-auto shrink-0">
                              <StatusText status={item.status} />
                            </span>
                          </span>
                          <span className="mt-1 flex min-w-0 items-center justify-between gap-2 text-[11px] leading-4">
                            <span className="min-w-0 truncate font-mono text-muted">
                              {item.destination_type === 'profile'
                                ? `/p/${item.code}`
                                : item.destination_url
                                  ? truncateUrl(item.destination_url, 30)
                                  : 'No destination yet'}
                            </span>
                            <span className="shrink-0 whitespace-nowrap text-faint tabular-nums">
                              <span className="font-mono font-medium text-ink">
                                {item.scan_count.toLocaleString()}
                              </span>{' '}
                              {item.scan_count === 1 ? 'scan' : 'scans'}
                              <span aria-hidden="true" className="mx-1 text-line-strong">
                                Â·
                              </span>
                              {formatDateTime(item.last_scan_at)}
                            </span>
                          </span>
                        </button>

                        <div className="flex shrink-0 flex-col justify-center gap-0.5 self-center">
                          <button
                            type="button"
                            onClick={(e) => void handleCopyRedirect(e, item)}
                            aria-label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                            title={item.destination_type === 'profile' ? 'Copy profile link' : 'Copy permanent redirect link'}
                            className="flex h-11 w-11 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-4 w-4 text-positive" aria-hidden="true" />
                            ) : (
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectingId(item.id)}
                            aria-label={`Inspect QR ${item.code}`}
                            title="Inspect card"
                            className="flex h-11 w-11 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                          >
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="hidden md:block">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col" className="w-14 py-2.5 pl-4 pr-2">
                          <Checkbox
                            checked={allPageSelected}
                            onChange={togglePageSelection}
                            ariaLabel="Select all QR codes on this page"
                          />
                        </th>
                        <th scope="col" className="py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSortHeader('code_asc', 'created_desc')}
                            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap transition-colors hover:text-ink"
                          >
                            QR ID
                            {renderSortIcon(['code_asc', 'asc'])}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSortHeader('client_asc', 'created_desc')}
                            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap transition-colors hover:text-ink"
                          >
                            Card name &amp; owner
                            {renderSortIcon(['client_asc', 'asc'])}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSortHeader('destination_asc', 'created_desc')}
                            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap transition-colors hover:text-ink"
                          >
                            Destination
                            {renderSortIcon(['destination_asc', 'asc'])}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5 whitespace-nowrap">
                          Status
                        </th>
                        <th scope="col" className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSortHeader('scans_desc', 'scans_asc')}
                            className="ml-auto inline-flex cursor-pointer items-center gap-1 whitespace-nowrap transition-colors hover:text-ink"
                          >
                            Scans
                            {renderSortIcon(['scans_asc', 'asc'], ['scans_desc', 'desc'])}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSortHeader('last_scan_desc', 'created_desc')}
                            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap transition-colors hover:text-ink"
                          >
                            Last scan
                            {renderSortIcon(['last_scan_desc', 'desc'])}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5 pr-4 text-right whitespace-nowrap">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((item) => {
                        const isChecked = selectedIds.has(item.id);
                        const isInspecting = inspectingId === item.id;
                        const clientName = extractClientGroup(item);
                        const host = extractDestinationHost(item.destination_url);

                        return (
                          <tr
                            key={item.id}
                            onClick={() => setInspectingId(item.id)}
                            className={`cursor-pointer ${
                              isInspecting ? 'bg-active/60' : isChecked ? 'bg-raised' : ''
                            }`}
                          >
                            <td className="py-2 pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={isChecked}
                                onChange={() => toggleRowSelection(item.id)}
                                ariaLabel={`Select QR ${item.code}`}
                              />
                            </td>

                            <td className="px-3 py-2 whitespace-nowrap">
                              <div className="mono-id text-[12px] font-medium text-ink">
                                {item.code}
                              </div>
                              {item.batch_name && (
                                <div
                                  className="mt-0.5 max-w-[10rem] truncate text-[11px] text-faint"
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

                            <td className="max-w-[14rem] px-3 py-2">
                              <div
                                className="truncate text-[13px] font-medium text-ink"
                                title={item.label ?? ''}
                              >
                                {item.label ?? 'Untitled card'}
                              </div>
                              {(item.owner_client_name || clientName) && (
                                <div className="mt-0.5 truncate text-[11px] text-faint">
                                  {item.owner_client_name
                                    ? `Portal: ${item.owner_client_name}`
                                    : clientName}
                                </div>
                              )}
                            </td>

                            <td className="max-w-[16rem] px-3 py-2">
                              {item.destination_type === 'profile' ? (
                                <div className="mono-id truncate text-[12px] text-muted">
                                  /p/{item.code}
                                </div>
                              ) : item.destination_url ? (
                                <div
                                  className="mono-id truncate text-[12px] text-muted"
                                  title={item.destination_url}
                                >
                                  {truncateUrl(item.destination_url, 38)}
                                </div>
                              ) : (
                                <span className="text-[12px] text-faint">No destination yet</span>
                              )}
                              {host && (
                                <div className="mt-0.5 truncate text-[11px] text-faint">{host}</div>
                              )}
                            </td>

                            <td className="px-3 py-2 whitespace-nowrap">
                              <StatusText status={item.status} />
                            </td>

                            <td className="num px-3 py-2 font-mono text-[12px] font-medium text-ink whitespace-nowrap">
                              {item.scan_count.toLocaleString()}
                            </td>

                            <td className="px-3 py-2 text-[12px] text-muted whitespace-nowrap tabular-nums">
                              {formatDateTime(item.last_scan_at)}
                            </td>

                            <td
                              className="py-2 pl-2 pr-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={(e) => void handleCopyRedirect(e, item)}
                                  title={item.destination_type === 'profile' ? 'Copy profile link' : 'Copy permanent redirect link'}
                                  aria-label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                                  className="h-8 w-8 min-h-8 min-w-8 text-muted hover:text-ink"
                                >
                                  {copiedId === item.id ? (
                                    <Check className="h-3.5 w-3.5 text-positive" aria-hidden="true" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setInspectingId(item.id)}
                                  className="text-muted hover:text-ink"
                                >
                                  Inspect
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteTarget(item)}
                                  title="Delete card"
                                  aria-label={`Delete QR ${item.code}`}
                                  className="h-8 w-8 min-h-8 min-w-8 text-muted hover:bg-negative-soft hover:text-negative-ink"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {filteredLinks.length > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5 sm:px-4">
              <span className="text-[12px] text-muted tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="min-h-11 sm:min-h-8"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="min-h-11 sm:min-h-8"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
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

      {/* Assign customer / destination */}
      {batchModal === 'assign' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign customer or destination to selected QR codes"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleBatchAssignSubmit}
            className={MODAL_PANEL}
            noValidate
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold leading-[1.3] text-ink">
                  Assign customer or link
                </h2>
                <p className="mt-1 text-[12px] leading-5 text-muted">
                  {selectedCount} {selectedCount === 1 ? 'card' : 'cards'} selected. Update a shared
                  customer label, a destination URL, or both. Blank fields keep their current value.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setBatchModal(null)}
                aria-label="Close modal"
                className="-mr-2 -mt-1 min-h-11 min-w-11 shrink-0 text-muted sm:min-h-9 sm:min-w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div>
              <LabelInput
                id="batch-customer-label"
                label="Card name (optional)"
                type="text"
                value={batchLabel}
                onChange={setBatchLabel}
                maxLength={100}
              />
            </div>

            <div>
              <LabelInput
                id="batch-dest-url"
                label="Destination URL (optional)"
                type="url"
                value={batchDestUrl}
                onChange={setBatchDestUrl}
              />
              <p className="hint">
                HTTPS only. Unassigned cards become active once a destination is set.
              </p>
            </div>

            {batchError && (
              <p
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] text-negative-ink"
                role="alert"
              >
                {batchError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
              <Button
                variant="secondary"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="min-h-11 w-full sm:min-h-9 sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={batchSubmitting}
                className="min-h-11 w-full sm:min-h-9 sm:w-auto"
              >
                {batchSubmitting
                  ? 'Applyingâ€¦'
                  : `Apply to ${selectedCount} ${selectedCount === 1 ? 'card' : 'cards'}`}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Disable confirmation */}
      {batchModal === 'disable' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm disabling selected QR codes"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <div className={MODAL_PANEL}>
            <h2 className="text-[15px] font-semibold leading-[1.3] text-ink">
              Disable {selectedCount} selected {selectedCount === 1 ? 'card' : 'cards'}?
            </h2>
            <p className="text-[13px] leading-6 text-muted">
              Scans stop redirecting immediately and show an inactive notice. The records are
              kept â€” codes and scan history stay intact, and you can re-enable a card anytime.
            </p>

            {batchError && (
              <p
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] text-negative-ink"
                role="alert"
              >
                {batchError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
              <Button
                variant="secondary"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="min-h-11 w-full sm:min-h-9 sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => void runBatchAction('disable')}
                disabled={batchSubmitting}
                className="min-h-11 w-full sm:min-h-9 sm:w-auto"
              >
                {batchSubmitting
                  ? 'Disablingâ€¦'
                  : `Disable ${selectedCount} ${selectedCount === 1 ? 'card' : 'cards'}`}
              </Button>
            </div>
          </div>
        </div>
      )}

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

      {/* Assign to client portal */}
      {batchModal === 'assign_client' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign selected QR codes to a client portal"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <div className={MODAL_PANEL}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold leading-[1.3] text-ink">
                  Assign to client portal
                </h2>
                <p className="mt-1 text-[12px] leading-5 text-muted">
                  {selectedCount} {selectedCount === 1 ? 'card' : 'cards'} selected. The client can
                  manage these destinations from their own dashboard.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setBatchModal(null)}
                aria-label="Close modal"
                className="-mr-2 -mt-1 min-h-11 min-w-11 shrink-0 text-muted sm:min-h-9 sm:min-w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {clientAccounts.length === 0 ? (
              <div className="rounded-card border border-line bg-raised p-4 text-[12px] leading-5 text-muted">
                <p>No client accounts exist yet.</p>
                <Link
                  to="/admin/clients"
                  className="mt-1 inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Create a client account â†’
                </Link>
              </div>
            ) : (
              <div>
                <label htmlFor="batch-client-select" className="label">
                  Target client account
                </label>
                <select
                  id="batch-client-select"
                  value={batchClientId}
                  onChange={(e) => setBatchClientId(e.target.value)}
                  className="select h-11 sm:h-10"
                >
                  {clientAccounts.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.email})
                    </option>
                  ))}
                  <option value="__unowned__">Unassign â€” return to admin inventory</option>
                </select>
              </div>
            )}

            {batchError && (
              <p
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] text-negative-ink"
                role="alert"
              >
                {batchError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
              <Button
                variant="secondary"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="min-h-11 w-full sm:min-h-9 sm:w-auto"
              >
                Cancel
              </Button>
              {clientAccounts.length > 0 && (
                <Button
                  variant="primary"
                  onClick={() =>
                    void runBatchAction('assign_client', {
                      clientId: batchClientId === '__unowned__' ? null : Number(batchClientId),
                    })
                  }
                  disabled={batchSubmitting}
                  className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                >
                  {batchSubmitting
                    ? 'Updatingâ€¦'
                    : `Assign ${selectedCount} ${selectedCount === 1 ? 'card' : 'cards'}`}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

