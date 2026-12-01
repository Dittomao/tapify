import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Database, Download, ExternalLink, Plus, Search, X } from 'lucide-react';
import { buildRedirectUrl, type QrLink, type QrStatus } from '@tapify/core';
import { api, type OverviewWithOrigin } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { Link } from '../lib/router';
import { ScanChart } from '../components/ScanChart';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';

type StatusFilter = 'all' | QrStatus;

export function OverviewPage() {
  const [overview, setOverview] = useState<OverviewWithOrigin | null>(null);
  const [items, setItems] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>(window.location.origin);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const loadData = useCallback(async (q: string, status: StatusFilter) => {
    try {
      const [overviewRes, listRes] = await Promise.all([
        api.getOverview(),
        api.listQrs({ q, status }),
      ]);
      setOverview(overviewRes);
      setItems(listRes.items);
      setPublicBaseUrl(listRes.publicBaseUrl || window.location.origin);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData(searchQuery, statusFilter);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadData, searchQuery, statusFilter]);

  const handleCopy = async (item: QrLink) => {
    try {
      await navigator.clipboard.writeText(buildRedirectUrl(publicBaseUrl, item.code));
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1600);
    } catch {
      // ignore restricted clipboard
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await api.downloadCsv();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    try {
      await api.downloadBackupJson();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setExportingBackup(false);
    }
  };

  const selectedLinks = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds]
  );

  const allVisibleSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.id));

  const toggleRowSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of items) next.delete(item.id);
      } else {
        for (const item of items) next.add(item.id);
      }
      return next;
    });
  };

  const filterTabs: Array<{ key: StatusFilter; label: string; count?: number }> = [
    { key: 'all', label: 'All', count: overview?.counts.total },
    { key: 'active', label: 'Active', count: overview?.counts.active },
    { key: 'unassigned', label: 'Unassigned', count: overview?.counts.unassigned },
    { key: 'disabled', label: 'Disabled', count: overview?.counts.disabled },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Page title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            QR Redirect Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Each physical QR encodes a permanent <code className="font-mono text-slate-800">/q/code</code>{' '}
            bridge that forwards via 302 no-store.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={exportingBackup}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            {exportingBackup ? 'Exporting…' : 'Backup JSON'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv ? 'Exporting…' : 'Export CSV'}
          </button>
          <Link
            to="/admin/qr/bulk"
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Bulk Generate
          </Link>
        </div>
      </div>

      {downloadNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <span>{downloadNotice}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-md px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Total QR Cards</p>
          <p className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {loading ? '—' : (overview?.counts.total ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 tabular-nums">
            {overview?.counts.active ?? 0} active · {overview?.counts.unassigned ?? 0} unassigned
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Scans Today</p>
          <p className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {loading ? '—' : (overview?.scans.today ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 tabular-nums">
            Live 302 redirect count
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Last 7 Days</p>
          <p className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {loading ? '—' : (overview?.scans.last7Days ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 tabular-nums">
            {overview?.scans.last30Days ?? 0} in last 30 days
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Lifetime Scans</p>
          <p className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {loading ? '—' : (overview?.scans.total ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 tabular-nums">
            {overview?.counts.disabled ?? 0}{' '}
            {(overview?.counts.disabled ?? 0) === 1 ? 'disabled card' : 'disabled cards'} retained
          </p>
        </div>
      </section>

      {/* Daily Scan Chart */}
      <ScanChart
        data={overview?.daily ?? []}
        title="Daily Scan Volume"
        subtitle="Aggregated daily redirects across all active QR codes (last 14 days)"
      />

      {/* QR Code Registry */}
      <section aria-label="QR code registry" className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto no-scrollbar w-full md:w-auto"
            role="tablist"
            aria-label="Filter QR codes by status"
          >
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`flex-1 md:flex-none px-3 min-h-[36px] sm:min-h-[30px] py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className="ml-1.5 font-mono tabular-nums text-slate-400">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <label htmlFor="qr-search" className="sr-only">
              Search by QR ID, card name, batch, or destination
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="qr-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search QR ID, card name, batch…"
              className="w-full pl-9 pr-3 min-h-[44px] sm:min-h-[36px] py-1.5 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        {/* Contextual Selection Bar */}
        {selectedLinks.length > 0 && (
          <div
            role="region"
            aria-label="Selected QR actions"
            className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2.5 text-xs"
          >
            <div className="flex items-center gap-3">
              <span className="font-semibold font-mono tabular-nums">
                {selectedLinks.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] sm:min-h-[32px] text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Cards
            </button>
          </div>
        )}

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 md:h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 sm:p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No matching QR codes</p>
            <p className="text-xs text-slate-500 mt-1">
              {searchQuery || statusFilter !== 'all'
                ? 'Try clearing your search or switching status filters.'
                : 'Create your first QR code to generate a permanent redirect address.'}
            </p>
            <div className="mt-4">
              {searchQuery || statusFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }}
                  className="px-4 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Reset filters
                </button>
              ) : (
                <Link
                  to="/admin/qr/new"
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create QR Code
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Select All Header */}
            <div className="md:hidden px-3.5 py-2 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  aria-label="Select all QR codes"
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                />
                Select all ({items.length})
              </label>
              <span>Tap checkbox to download</span>
            </div>

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-slate-200">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`p-3.5 space-y-2 transition-colors ${
                    selectedIds.has(item.id) ? 'bg-slate-50' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleRowSelection(item.id)}
                        aria-label={`Select QR ${item.code}`}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer shrink-0"
                      />
                      <Link
                        to={`/admin/qr/${item.id}`}
                        className="flex items-center gap-1.5 min-w-0"
                      >
                        <span className="font-mono font-semibold text-sm text-slate-900">
                          {item.code}
                        </span>
                        {item.batch_name && (
                          <span className="text-xs text-slate-500 truncate">
                            {item.batch_name}
                          </span>
                        )}
                      </Link>
                    </div>
                    <StatusText status={item.status} />
                  </div>

                  <Link to={`/admin/qr/${item.id}`} className="block space-y-0.5">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item.label ?? <span className="text-slate-400 font-normal">Untitled</span>}
                    </p>
                    {item.destination_url ? (
                      <p className="font-mono text-xs text-slate-600 truncate">
                        {truncateUrl(item.destination_url, 42)}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">Not assigned yet</p>
                    )}
                  </Link>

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
                        onClick={() => handleCopy(item)}
                        aria-label={`Copy redirect URL for ${item.code}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      {item.status === 'unassigned' ? (
                        <Link
                          to={`/activate/${item.code}`}
                          className="inline-flex items-center px-3 min-h-[38px] text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap"
                        >
                          Activate
                        </Link>
                      ) : (
                        <a
                          href={`/q/${encodeURIComponent(item.code)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Test redirect for ${item.code}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <Link
                        to={`/admin/qr/${item.id}`}
                        className="inline-flex items-center px-3 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        Manage
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                        aria-label="Select all QR codes"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">QR ID</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Card Name</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Destination</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Scans</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Last Scan</th>
                    <th className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        selectedIds.has(item.id) ? 'bg-slate-50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 align-middle">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(item.id)}
                          onChange={() => toggleRowSelection(item.id)}
                          aria-label={`Select QR ${item.code}`}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Link
                          to={`/admin/qr/${item.id}`}
                          className="font-mono font-semibold text-slate-900 hover:text-blue-700"
                        >
                          {item.code}
                        </Link>
                        {item.batch_name && (
                          <span className="block text-[11px] text-slate-500 truncate max-w-[160px]" title={item.batch_name}>
                            {item.batch_name}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        <Link
                          to={`/admin/qr/${item.id}`}
                          className="text-slate-800 hover:text-blue-700 font-medium block truncate"
                          title={item.label ?? 'Untitled card'}
                        >
                          {item.label ?? <span className="text-slate-400 font-normal">Untitled</span>}
                        </Link>
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        {item.destination_url ? (
                          <span
                            className="font-mono text-xs text-slate-600 block truncate"
                            title={item.destination_url}
                          >
                            {truncateUrl(item.destination_url, 42)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Not assigned yet</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusText status={item.status} />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {item.scan_count.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(item.last_scan_at)}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(item)}
                            aria-label={`Copy redirect URL for ${item.code}`}
                            title="Copy redirect URL"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {item.status === 'unassigned' ? (
                            <Link
                              to={`/activate/${item.code}`}
                              className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 transition-colors"
                            >
                              Activate
                            </Link>
                          ) : (
                            <a
                              href={`/q/${encodeURIComponent(item.code)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Test redirect for ${item.code}`}
                              title="Test /q/ redirect"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <Link
                            to={`/admin/qr/${item.id}`}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 hover:text-slate-900 transition-colors"
                          >
                            Manage
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <TemplateDownloadModal
        open={downloadModalOpen}
        links={selectedLinks}
        baseUrl={publicBaseUrl}
        onClose={() => setDownloadModalOpen(false)}
        onSuccess={(msg) => {
          setDownloadNotice(msg);
          setSelectedIds(new Set());
        }}
      />
    </div>
  );
}
