import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Layers,
  Power,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  collectCatalogFacets,
  extractClientGroup,
  extractDestinationHost,
  filterAndSortQrs,
  validateDestinationUrl,
  type QrLink,
  type QrSortKey,
  type QrStatus,
} from '@tapify/core';
import { api } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { Link } from '../lib/router';
import { StatusText } from '../components/StatusText';
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';

const PAGE_SIZE = 25;

const SORT_OPTIONS: Array<{ value: QrSortKey; label: string }> = [
  { value: 'created_desc', label: 'Newest first' },
  { value: 'scans_desc', label: 'Most scanned' },
  { value: 'last_scan_desc', label: 'Recently scanned' },
  { value: 'client_asc', label: 'Customer / Label (A–Z)' },
  { value: 'destination_asc', label: 'Destination link (A–Z)' },
  { value: 'serial_asc', label: 'Serial number (A–Z)' },
  { value: 'scans_asc', label: 'Least scanned' },
  { value: 'created_asc', label: 'Oldest first' },
];

export function ManageQrsPage() {
  const [links, setLinks] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search, multi-parameter filters, and sort state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QrStatus | 'all'>('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [sortBy, setSortBy] = useState<QrSortKey>('created_desc');
  const [page, setPage] = useState(1);

  // Selection, inspector drawer, and batch modal state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [batchModal, setBatchModal] = useState<'assign' | 'disable' | null>(null);
  const [batchLabel, setBatchLabel] = useState('');
  const [batchAppendSerial, setBatchAppendSerial] = useState(true);
  const [batchDestUrl, setBatchDestUrl] = useState('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const loadLinks = useCallback(async () => {
    setError(null);
    try {
      const res = await api.listQrs();
      setLinks(res.items);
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

  const filteredLinks = useMemo(
    () =>
      filterAndSortQrs(links, {
        q: search,
        status: statusFilter,
        client: clientFilter,
        domain: domainFilter,
        batch: batchFilter,
        sortBy,
      }),
    [links, search, statusFilter, clientFilter, domainFilter, batchFilter, sortBy]
  );

  // Reset pagination whenever filter criteria change
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, clientFilter, domainFilter, batchFilter, sortBy]);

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
    domainFilter !== 'all' ||
    batchFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setClientFilter('all');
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
    action: 'disable' | 'enable' | 'assign',
    payload?: { destinationUrl?: string; label?: string; appendSerialToLabel?: boolean }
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
      appendSerialToLabel: batchAppendSerial,
    });
  };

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

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Manage QR Codes
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {statusCounts.all.toLocaleString()} total · {statusCounts.active.toLocaleString()} active ·{' '}
            {statusCounts.unassigned.toLocaleString()} unassigned ·{' '}
            {statusCounts.disabled.toLocaleString()} disabled
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              void handleExportCsv(
                hasActiveFilters ? filteredLinks.map((item) => item.id) : undefined
              )
            }
            disabled={exportingCsv || filteredLinks.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv
              ? 'Exporting…'
              : hasActiveFilters
                ? `Export ${filteredLinks.length} Filtered CSV`
                : 'Export All CSV'}
          </button>
          <Link
            to="/admin/qr/bulk"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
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
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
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
        className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5"
      >
        {/* Row 1: Universal Search + Sort */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code, serial, customer name, destination link, domain, or ID…"
              aria-label="Search QR codes by any parameter"
              className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="qr-sort-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="qr-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as QrSortKey)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Status Segments + Customer / Domain / Batch Facet Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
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
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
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

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by customer"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer max-w-[190px]"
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
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer max-w-[180px]"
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
                aria-label="Filter by serial batch"
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
              >
                <option value="all">All batches</option>
                {facets.batches.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.value} ({b.count})
                  </option>
                ))}
              </select>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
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
          className="bg-slate-900 text-white rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold font-mono tabular-nums">
              {selectedCount} selected
            </span>
            {filteredLinks.length > selectedCount && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="text-blue-300 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Select all {filteredLinks.length} matching
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              className="text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBatchError(null);
                setBatchModal('assign');
              }}
              disabled={batchSubmitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" />
              Assign Customer / Link
            </button>
            <button
              type="button"
              onClick={() => void runBatchAction('enable')}
              disabled={batchSubmitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              Disable Selected
            </button>
            <button
              type="button"
              onClick={() => void handleExportCsv(Array.from(selectedIds))}
              disabled={exportingCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded-md hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>
      )}

      {/* Main QR Catalog Table */}
      <section
        aria-label="QR code catalog"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/50 text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            Showing {filteredLinks.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filteredLinks.length)} of {filteredLinks.length}
          </span>
          <span>Click any row to inspect analytics &amp; edit</span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 bg-slate-100 rounded-md animate-pulse" />
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <div className="p-12 text-center">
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
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Clear all filters
                </button>
              ) : (
                <Link
                  to="/admin/qr/new"
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                >
                  Create your first QR
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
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
                      onClick={() => handleSortHeader('serial_asc', 'created_desc')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Code / Serial
                      {renderSortIcon('serial_asc')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => handleSortHeader('client_asc', 'created_desc')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                    >
                      Customer / Label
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
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {item.serial ?? `#${item.id}`}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[230px]">
                        <div className="text-slate-900 font-medium truncate text-sm" title={item.label ?? ''}>
                          {item.label ?? 'Untitled card'}
                        </div>
                        {clientName && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {clientName}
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Slide-Over QR Inspector Drawer */}
      <QrInspectorDrawer
        qrId={inspectingId}
        onClose={() => setInspectingId(null)}
        onUpdated={handleSingleUpdated}
      />

      {/* Batch Assign Customer / Destination Modal */}
      {batchModal === 'assign' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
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
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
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
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="batch-customer-label" className="block text-xs font-medium text-slate-700 mb-1">
                Customer / Card label (optional)
              </label>
              <input
                id="batch-customer-label"
                type="text"
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
                placeholder="e.g. Sharma Dental"
                maxLength={100}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
              <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={batchAppendSerial}
                  onChange={(e) => setBatchAppendSerial(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                Append each card&apos;s serial number (e.g. &ldquo;Sharma Dental — TPF-0006&rdquo;)
              </label>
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
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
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

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={batchSubmitting}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm disabling selected QR codes"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => !batchSubmitting && setBatchModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl">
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

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchModal(null)}
                disabled={batchSubmitting}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runBatchAction('disable')}
                disabled={batchSubmitting}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {batchSubmitting ? 'Disabling…' : `Disable ${selectedCount} QR Codes`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
