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
  Search,
  SlidersHorizontal,
  Tag,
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
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import {
  ClientDropDock,
  serializeQrDrag,
  type QrDragPayload,
} from '../components/ClientDropDock';

const PAGE_SIZE = 25;

const SORT_OPTIONS: Array<{ value: QrSortKey; label: string }> = [
  { value: 'created_desc', label: 'Newest first' },
  { value: 'scans_desc', label: 'Most scanned' },
  { value: 'last_scan_desc', label: 'Recently scanned' },
  { value: 'code_asc', label: 'QR ID (A–Z)' },
  { value: 'client_asc', label: 'Card Name (A–Z)' },
  { value: 'destination_asc', label: 'Destination link (A–Z)' },
  { value: 'scans_asc', label: 'Least scanned' },
  { value: 'created_asc', label: 'Oldest first' },
];

export function ManageQrsPage() {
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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // View mode & drag-and-drop state
  const [viewMode, setViewMode] = useState<'list' | 'batches'>('list');
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<number | null>(null);
  const [recentlyAssignedClientId, setRecentlyAssignedClientId] = useState<number | null>(null);
  const [batchDownloadLinks, setBatchDownloadLinks] = useState<QrLink[] | null>(null);

  // Selection, inspector drawer, and batch modal state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [inspectingId, setInspectingId] = useState<number | null>(null);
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
      setError(err instanceof Error ? err.message : 'Could not load QR codes.');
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
    const url = buildRedirectUrl(publicBaseUrl, item.code);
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

      const countText = `${res.updatedIds.length} ${res.updatedIds.length === 1 ? 'QR code' : 'QR codes'}`;
      if (action === 'disable') {
        setFeedbackNotice(`Disabled ${countText}. Printed codes and scan history are preserved.`);
      } else if (action === 'enable') {
        setFeedbackNotice(
          res.skippedIds.length > 0
            ? `Re-enabled ${countText} (${res.skippedIds.length} unassigned ${res.skippedIds.length === 1 ? 'card' : 'cards'} skipped — assign a link first).`
            : `Re-enabled ${countText}.`
        );
      } else if (action === 'assign_client') {
        const targetClient =
          payload?.clientId !== null && payload?.clientId !== undefined
            ? clientAccounts.find((c) => c.id === payload.clientId)
            : null;
        setFeedbackNotice(
          targetClient
            ? `Assigned ${countText} to client portal "${targetClient.name}".`
            : `Reclaimed ${countText} back to Admin inventory.`
        );
      } else {
        setFeedbackNotice(`Updated ${countText}.`);
      }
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
        `Assigned ${payload.qrIds.length} ${payload.qrIds.length === 1 ? 'QR code' : 'QR codes'} (${payload.label}) to ${client.name}.`
      );
      window.setTimeout(() => {
        setRecentlyAssignedClientId((cur) => (cur === client.id ? null : cur));
      }, 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign QR codes to client.');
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

  const renderSortIcon = (ascKey: QrSortKey, descKey?: QrSortKey) => {
    if (sortBy === ascKey) return <ArrowUp className="w-3.5 h-3.5 text-slate-900" />;
    if (descKey && sortBy === descKey) return <ArrowDown className="w-3.5 h-3.5 text-slate-900" />;
    return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
  };

  const selectedCount = selectedIds.size;
  const activeFacetCount =
    (clientFilter !== 'all' ? 1 : 0) +
    (ownerFilter !== 'all' ? 1 : 0) +
    (domainFilter !== 'all' ? 1 : 0) +
    (batchFilter !== 'all' ? 1 : 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Manage QR Codes
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {statusCounts.all.toLocaleString()} total · {statusCounts.active.toLocaleString()} active ·{' '}
            {statusCounts.unassigned.toLocaleString()} unassigned ·{' '}
            {statusCounts.disabled.toLocaleString()} disabled
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Catalog view mode"
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[34px] sm:min-h-[28px] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'batches'}
              onClick={() => setViewMode('batches')}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[34px] sm:min-h-[28px] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'batches'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Batches
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                {batchGroups.length}
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleExportCsv(
                hasActiveFilters ? filteredLinks.map((item) => item.id) : undefined
              )
            }
            disabled={exportingCsv || filteredLinks.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv
              ? 'Exporting…'
              : hasActiveFilters
                ? `Export ${filteredLinks.length} CSV`
                : 'Export All CSV'}
          </button>
          <Link
            to="/admin/qr/bulk"
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5" />
            Bulk Generate
          </Link>
        </div>
      </div>

      {feedbackNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span>{feedbackNotice}</span>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 p-1.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Search, Multi-Parameter Filter & Sort Toolbar */}
      <section
        aria-label="Search and filter QR codes"
        className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 space-y-3"
      >
        {/* Row 1: Universal Search + Sort */}
        <div className="flex flex-col md:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search QR ID, card name, batch, client, or link…"
              aria-label="Search QR codes by any parameter"
              className="w-full pl-9 pr-10 min-h-[44px] sm:min-h-[38px] py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="qr-sort-select" className="hidden sm:inline text-xs font-medium text-slate-600 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="qr-sort-select"
              aria-label="Sort QR codes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as QrSortKey)}
              className="flex-1 md:flex-none px-3 min-h-[44px] sm:min-h-[38px] py-2 text-base sm:text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className={`md:hidden inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mobileFiltersOpen || activeFacetCount > 0
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeFacetCount > 0 ? ` (${activeFacetCount})` : ''}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Status Segments + Customer / Domain / Batch Facet Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto no-scrollbar w-full lg:w-auto"
            role="tablist"
            aria-label="Filter by status"
          >
            {(['all', 'active', 'unassigned', 'disabled'] as const).map((tab) => {
              const active = statusFilter === tab;
              const label =
                tab === 'all'
                  ? 'All'
                  : tab === 'active'
                    ? 'Active'
                    : tab === 'unassigned'
                      ? 'Unassigned'
                      : 'Disabled';
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab)}
                  className={`flex-1 lg:flex-none px-2.5 min-h-[36px] sm:min-h-[30px] py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 ml-0.5">
                    {statusCounts[tab]}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className={`${
              mobileFiltersOpen ? 'grid' : 'hidden'
            } md:grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2 w-full lg:w-auto`}
          >
            {clientAccounts.length > 0 && (
              <select
                aria-label="Filter by client account"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="w-full lg:w-auto lg:max-w-[190px] px-2.5 min-h-[42px] sm:min-h-[34px] py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
              >
                <option value="all">All portal owners</option>
                <option value="unowned">Admin only (unowned)</option>
                {clientAccounts.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.qr_count})
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by customer"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full lg:w-auto lg:max-w-[190px] px-2.5 min-h-[42px] sm:min-h-[34px] py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
            >
              <option value="all">All customers ({facets.clients.length})</option>
              {facets.clients.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.value} ({c.count})
                </option>
              ))}
              <option value="__unlabeled__">Unassigned / No customer</option>
            </select>

            <select
              aria-label="Filter by destination domain"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="w-full lg:w-auto lg:max-w-[180px] px-2.5 min-h-[42px] sm:min-h-[34px] py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
            >
              <option value="all">All link domains</option>
              {facets.domains.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.value} ({d.count})
                </option>
              ))}
              <option value="__none__">No destination link</option>
            </select>

            {facets.batches.length > 0 && (
              <select
                aria-label="Filter by batch"
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="w-full lg:w-auto lg:max-w-[210px] px-2.5 min-h-[42px] sm:min-h-[34px] py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
              >
                <option value="all">All batches</option>
                {facets.batches.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label ?? b.value} ({b.count})
                  </option>
                ))}
              </select>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="w-full sm:w-auto px-2.5 min-h-[40px] sm:min-h-[34px] py-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap cursor-pointer text-center"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Contextual Batch Action Bar (visible only when rows are checked) */}
      {selectedCount > 0 && (
        <div
          role="region"
          aria-label="Batch actions"
          className="bg-slate-900 text-white rounded-lg p-3.5 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold font-mono tabular-nums">
              {selectedCount} selected
            </span>
            {filteredLinks.length > selectedCount && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="text-blue-300 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap py-1"
              >
                Select all {filteredLinks.length} matching
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              className="text-slate-300 hover:text-white cursor-pointer whitespace-nowrap py-1"
            >
              Clear
            </button>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBatchError(null);
                setBatchModal('print');
              }}
              disabled={batchSubmitting}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Download Cards
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchError(null);
                setBatchModal('assign');
              }}
              disabled={batchSubmitting}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" />
              Assign Customer / Link
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchError(null);
                setBatchClientId(clientAccounts[0] ? String(clientAccounts[0].id) : '__unowned__');
                setBatchModal('assign_client');
              }}
              disabled={batchSubmitting}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Assign to Client
            </button>
            <button
              type="button"
              onClick={() => void runBatchAction('enable')}
              disabled={batchSubmitting}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              Re-enable
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchError(null);
                setBatchModal('disable');
              }}
              disabled={batchSubmitting}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              Disable Selected
            </button>
            <button
              type="button"
              onClick={() => void handleExportCsv(Array.from(selectedIds))}
              disabled={exportingCsv}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>
      )}

      {/* Batches View with Drag-and-Drop Client Credential Dock */}
      {viewMode === 'batches' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section aria-label="QR code batches" className="lg:col-span-8 space-y-3">
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 bg-slate-100 rounded-md animate-pulse" />
                ))}
              </div>
            ) : batchGroups.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-8 sm:p-12 text-center">
                <p className="text-sm font-medium text-slate-900">No batches match your filters</p>
                <p className="text-xs text-slate-500 mt-1">
                  Generate a bulk batch or clear your active search filters.
                </p>
              </div>
            ) : (
              batchGroups.map((group) => {
                const groupKey = group.batchId ?? '__single__';
                const expanded = expandedBatches.has(groupKey);
                const allBatchChecked =
                  group.items.length > 0 && group.items.every((item) => selectedIds.has(item.id));
                const ownerSummary = group.mixedOwners
                  ? 'Multiple owners'
                  : group.ownerClientName ?? 'Admin inventory';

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
                    className="bg-white border border-slate-200 rounded-lg overflow-hidden hover:border-slate-300 transition-colors"
                  >
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="mt-0.5 text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                          title="Drag this batch onto a client credential"
                          aria-hidden="true"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h2 className="text-sm font-semibold text-slate-900 truncate">
                              {group.batchName}
                            </h2>
                            {group.batchId && (
                              <span className="text-xs font-mono text-slate-500">
                                {group.batchId}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                            {group.totalCount} {group.totalCount === 1 ? 'QR' : 'QRs'} ·{' '}
                            {group.activeCount} active · {group.unassignedCount} unassigned ·{' '}
                            <span className="font-sans text-slate-700 font-medium">
                              {ownerSummary}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => selectBatchItems(group.items)}
                          className={`px-2.5 min-h-[34px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                            allBatchChecked
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {allBatchChecked ? 'Selected' : 'Select'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBatchDownloadLinks(group.items);
                            setBatchModal('print');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBatchExpanded(groupKey)}
                          aria-expanded={expanded}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {expanded ? 'Hide QRs' : 'Show QRs'}
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              expanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-200 divide-y divide-slate-100 bg-slate-50/40">
                        {group.items.map((item) => (
                          <div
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
                            className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-white transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical
                                className="w-3.5 h-3.5 text-slate-300 cursor-grab shrink-0"
                                aria-hidden="true"
                              />
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleRowSelection(item.id)}
                                aria-label={`Select QR ${item.code}`}
                                className="rounded border-slate-300 text-blue-600 cursor-pointer shrink-0"
                              />
                              <span className="font-mono font-semibold text-slate-900 shrink-0">
                                {item.code}
                              </span>
                              <span className="text-slate-600 truncate">
                                {item.label ?? item.destination_url ?? 'Not assigned yet'}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="hidden sm:inline text-slate-500">
                                {item.owner_client_name ?? 'Admin'}
                              </span>
                              <StatusText status={item.status} />
                              <button
                                type="button"
                                onClick={() => setInspectingId(item.id)}
                                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                              >
                                Inspect
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>

          <div className="lg:col-span-4 lg:sticky lg:top-20">
            <ClientDropDock
              clients={clientAccounts}
              activeDrag={activeDrag}
              quickAssignPayload={
                selectedLinks.length > 0
                  ? {
                      qrIds: selectedLinks.map((l) => l.id),
                      label: `${selectedLinks.length} selected ${selectedLinks.length === 1 ? 'QR' : 'QRs'}`,
                    }
                  : null
              }
              assigningClientId={assigningClientId}
              recentlyAssignedClientId={recentlyAssignedClientId}
              onAssignToClient={handleDropAssignToClient}
              title="Drop Batch onto Client"
              subtitle="Drag any batch card on the left and drop it onto a client credential to assign ownership instantly."
            />
          </div>
        </div>
      ) : (
        /* Main QR Catalog (Mobile Cards + Desktop Table) */
        <section
          aria-label="QR code catalog"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/50 text-xs text-slate-500">
          <div className="flex items-center gap-3 min-w-0">
            {pageItems.length > 0 && (
              <label className="md:hidden inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={togglePageSelection}
                  aria-label="Select all QR codes on this page"
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                />
                Select all
              </label>
            )}
            <span className="font-mono tabular-nums truncate">
              Showing {filteredLinks.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredLinks.length)} of {filteredLinks.length}
            </span>
          </div>
          <span className="hidden sm:inline shrink-0">Click any row to inspect analytics &amp; edit</span>
          <span className="sm:hidden shrink-0">Tap to inspect</span>
        </div>

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 md:h-11 bg-slate-100 rounded-md animate-pulse" />
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <div className="p-8 sm:p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {links.length === 0
                ? 'No QR codes created yet'
                : 'No QR codes match your current filters'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {links.length === 0
                ? 'Create your first QR code or generate a print batch to start managing links and scan analytics.'
                : 'Try clearing a filter or searching by a different code, serial, customer name, or domain.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2.5">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Clear all filters
                </button>
              ) : (
                <Link
                  to="/admin/qr/new"
                  className="inline-flex items-center px-4 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                >
                  Create your first QR
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-slate-200">
              {pageItems.map((item) => {
                const isChecked = selectedIds.has(item.id);
                const isInspecting = inspectingId === item.id;
                const clientName = extractClientGroup(item);
                const host = extractDestinationHost(item.destination_url);

                return (
                  <li
                    key={item.id}
                    className={`p-3.5 transition-colors ${
                      isInspecting ? 'bg-blue-50/70' : isChecked ? 'bg-slate-50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <label className="min-h-[44px] min-w-[44px] -ml-2 -mt-2 flex items-center justify-center shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRowSelection(item.id)}
                          aria-label={`Select QR ${item.code}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                        />
                      </label>

                      <div className="flex-1 min-w-0 space-y-2">
                        <button
                          type="button"
                          onClick={() => setInspectingId(item.id)}
                          className="w-full text-left space-y-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono font-semibold text-sm text-slate-900">
                                {item.code}
                              </span>
                              {item.batch_name && (
                                <span className="text-xs text-slate-500 truncate">
                                  {item.batch_name}
                                </span>
                              )}
                            </div>
                            <StatusText status={item.status} />
                          </div>

                          <p className="text-sm font-medium text-slate-900 truncate">
                            {item.label ?? 'Untitled card'}
                          </p>
                          {(item.owner_client_name || (clientName && clientName !== item.label)) && (
                            <p className="text-xs text-slate-500 truncate">
                              {item.owner_client_name
                                ? `Portal: ${item.owner_client_name}`
                                : clientName}
                            </p>
                          )}

                          {item.destination_url ? (
                            <p className="font-mono text-xs text-slate-600 truncate">
                              {host ?? truncateUrl(item.destination_url, 38)}
                            </p>
                          ) : (
                            <p className="text-xs text-slate-400">Not assigned yet</p>
                          )}
                        </button>

                        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div className="text-xs text-slate-500 font-mono tabular-nums min-w-0 truncate">
                            <span className="font-semibold text-slate-900">
                              {item.scan_count.toLocaleString()}
                            </span>{' '}
                            {item.scan_count === 1 ? 'scan' : 'scans'}
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>{formatDateTime(item.last_scan_at)}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => void handleCopyRedirect(e, item)}
                              aria-label={`Copy redirect URL for ${item.code}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              {copiedId === item.id ? (
                                <Check className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectingId(item.id)}
                              className="px-3 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                            >
                              Inspect
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={togglePageSelection}
                        aria-label="Select all QR codes on this page"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('code_asc', 'created_desc')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                      >
                        QR ID
                        {renderSortIcon('code_asc')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('client_asc', 'created_desc')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                      >
                        Card Name &amp; Owner
                        {renderSortIcon('client_asc')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('destination_asc', 'created_desc')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                      >
                        Destination
                        {renderSortIcon('destination_asc')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('scans_desc', 'scans_asc')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap ml-auto"
                      >
                        Scans
                        {renderSortIcon('scans_asc', 'scans_desc')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('last_scan_desc', 'created_desc')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                      >
                        Last Scan
                        {renderSortIcon('created_asc', 'last_scan_desc')}
                      </button>
                    </th>
                    <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {pageItems.map((item) => {
                    const isChecked = selectedIds.has(item.id);
                    const isInspecting = inspectingId === item.id;
                    const clientName = extractClientGroup(item);
                    const host = extractDestinationHost(item.destination_url);

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setInspectingId(item.id)}
                        className={`transition-colors cursor-pointer ${
                          isInspecting
                            ? 'bg-blue-50/70'
                            : isChecked
                              ? 'bg-slate-50'
                              : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td
                          className="py-3 pl-4 pr-2 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(item.id)}
                            aria-label={`Select QR ${item.code}`}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                          />
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900 text-xs">
                            {item.code}
                          </div>
                          {item.batch_name && (
                            <div
                              className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[160px]"
                              title={item.batch_id ? `${item.batch_name} (${item.batch_id})` : item.batch_name}
                            >
                              {item.batch_name}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 max-w-[230px]">
                          <div className="text-slate-900 font-medium truncate text-sm" title={item.label ?? ''}>
                            {item.label ?? 'Untitled card'}
                          </div>
                          {(item.owner_client_name || clientName) && (
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {item.owner_client_name
                                ? `Portal: ${item.owner_client_name}`
                                : clientName}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 max-w-[250px]">
                          {item.destination_url ? (
                            <div>
                              <div
                                className="font-mono text-xs text-slate-700 truncate"
                                title={item.destination_url}
                              >
                                {truncateUrl(item.destination_url, 38)}
                              </div>
                              {host && (
                                <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                                  {host}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not assigned yet</span>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusText status={item.status} />
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {item.scan_count.toLocaleString()}
                        </td>

                        <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap font-mono tabular-nums">
                          {formatDateTime(item.last_scan_at)}
                        </td>

                        <td
                          className="py-3 pl-2 pr-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => void handleCopyRedirect(e, item)}
                              title="Copy permanent redirect link"
                              aria-label={`Copy redirect URL for ${item.code}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              {copiedId === item.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectingId(item.id)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Inspect
                            </button>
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

        {/* Pagination Footer */}
        {filteredLinks.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50/40">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-3 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Slide-Over / Bottom-Sheet QR Inspector Drawer */}
      <QrInspectorDrawer
        qrId={inspectingId}
        onClose={() => setInspectingId(null)}
        onUpdated={handleSingleUpdated}
      />

      {/* Batch Assign Customer / Destination Modal */}
      {batchModal === 'assign' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign customer or destination to selected QR codes"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleBatchAssignSubmit}
            className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-xl"
            noValidate
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Assign Customer or Link ({selectedCount} selected)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update a shared customer label and/or destination URL across every selected card.
                  Leave either field blank to keep its current value.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="batch-customer-label" className="block text-xs font-medium text-slate-700 mb-1">
                Card name (optional)
              </label>
              <input
                id="batch-customer-label"
                type="text"
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
                placeholder="e.g. Sharma Dental"
                maxLength={100}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="batch-dest-url" className="block text-xs font-medium text-slate-700 mb-1">
                Destination URL — HTTPS only (optional)
              </label>
              <input
                id="batch-dest-url"
                type="url"
                value={batchDestUrl}
                onChange={(e) => setBatchDestUrl(e.target.value)}
                placeholder="https://g.page/r/sharma-dental/review"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Unassigned cards automatically become Active once a destination link is assigned.
              </p>
            </div>

            {batchError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                {batchError}
              </p>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={batchSubmitting}
                className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {batchSubmitting ? 'Applying…' : `Apply to ${selectedCount} QR Codes`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch Disable (Archive) Confirmation Modal */}
      {batchModal === 'disable' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm disabling selected QR codes"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">
              Disable {selectedCount} selected {selectedCount === 1 ? 'QR code' : 'QR codes'}?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Scanning these cards will stop redirecting immediately and show an inactive notice.
              Physical QR records are never permanently deleted — their codes and scan analytics
              stay safely archived so you can re-enable them anytime.
            </p>

            {batchError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                {batchError}
              </p>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runBatchAction('disable')}
                disabled={batchSubmitting}
                className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {batchSubmitting ? 'Disabling…' : `Disable ${selectedCount} QR Codes`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Template Download Modal */}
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

      {/* Batch Assign to Client Account Modal */}
      {batchModal === 'assign_client' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign selected QR codes to a client portal"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Assign to Client Portal ({selectedCount} selected)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Transfer these QR cards to a client account so the buyer can manage their destinations from their own dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {clientAccounts.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs text-slate-600 space-y-2">
                <p>No client accounts exist yet.</p>
                <Link
                  to="/admin/clients"
                  className="inline-flex items-center gap-1.5 text-blue-700 font-medium hover:underline"
                >
                  Create a client account in Clients &rarr;
                </Link>
              </div>
            ) : (
              <div>
                <label htmlFor="batch-client-select" className="block text-xs font-medium text-slate-700 mb-1">
                  Target client account
                </label>
                <select
                  id="batch-client-select"
                  value={batchClientId}
                  onChange={(e) => setBatchClientId(e.target.value)}
                  className="w-full px-3 min-h-[42px] sm:min-h-[38px] text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  {clientAccounts.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.email})
                    </option>
                  ))}
                  <option value="__unowned__">Unassign — Reclaim to Admin inventory</option>
                </select>
              </div>
            )}

            {batchError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                {batchError}
              </p>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              {clientAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void runBatchAction('assign_client', {
                      clientId: batchClientId === '__unowned__' ? null : Number(batchClientId),
                    })
                  }
                  disabled={batchSubmitting}
                  className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {batchSubmitting ? 'Updating…' : `Apply to ${selectedCount} QR Codes`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
