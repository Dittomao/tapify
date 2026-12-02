import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Plus,
  Search,
} from 'lucide-react';
import { buildRedirectUrl, type QrLink, type QrStatus } from '@tapify/core';
import { api, type OverviewWithOrigin } from '../lib/api';
import { formatDateTime, formatShortDay, truncateUrl } from '../lib/format';
import { Link } from '../lib/router';
import { cn } from '../lib/cn';
import { ScanChart } from '../components/ScanChart';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { CardMixBar } from '../components/ui/CardMixBar';
import { PageHeader } from '../components/ui/PageHeader';
import { Button, buttonClass } from '../components/ui/Button';
import { RollingStat } from '../components/ui/RollingStat';
import { useToast } from '../components/ui/ToastStack';

type StatusFilter = 'all' | QrStatus;

function countLabel(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

export function OverviewPage() {
  const { toast } = useToast();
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
      const url =
        item.destination_type === 'profile'
          ? `${publicBaseUrl.replace(/\/+$/, '')}/p/${encodeURIComponent(item.code)}`
          : buildRedirectUrl(publicBaseUrl, item.code);
      await navigator.clipboard.writeText(url);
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
      toast({
        title: 'CSV exported',
        description: 'The card list is in your downloads.',
        tone: 'success',
      });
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
      toast({
        title: 'Backup downloaded',
        description: 'The JSON backup includes cards, profiles and deletion records.',
        tone: 'success',
      });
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

  const handleFilterKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = filterTabs.findIndex((tab) => tab.key === statusFilter);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % filterTabs.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + filterTabs.length) % filterTabs.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = filterTabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = filterTabs[nextIndex];
    if (!nextTab) return;
    setStatusFilter(nextTab.key);
    document.getElementById(`cards-filter-${nextTab.key}`)?.focus();
  };

  const totalCards = overview?.counts.total ?? 0;
  const activeCards = overview?.counts.active ?? 0;
  const unassignedCards = overview?.counts.unassigned ?? 0;
  const disabledCards = overview?.counts.disabled ?? 0;
  const scansToday = overview?.scans.today ?? 0;
  const scansLast7Days = overview?.scans.last7Days ?? 0;
  const scansLast30Days = overview?.scans.last30Days ?? 0;
  const scansLifetime = overview?.scans.total ?? 0;
  const daily = overview?.daily ?? [];
  const recentChanges = overview?.recentChanges.slice(0, 5) ?? [];
  const attentionItems = items.filter((item) => item.status === 'unassigned').slice(0, 3);
  const topCards = [...items]
    .filter((item) => item.scan_count > 0)
    .sort((a, b) => b.scan_count - a.scan_count)
    .slice(0, 5);
  const filtersActive = Boolean(searchQuery) || statusFilter !== 'all';
  const cardsUnavailable = Boolean(error && !overview);
  const railUnavailable = Boolean(error && !overview);
  const attentionHint =
    statusFilter !== 'unassigned'
      ? searchQuery
        ? 'Clear the search and switch to Unassigned to see them.'
        : 'Switch to Unassigned to see them.'
      : 'Clear the search to see them.';

  const firstDaily = daily[0];
  const lastDaily = daily[daily.length - 1];
  const chartSubtitle =
    firstDaily && lastDaily
      ? `Last 14 days · ${formatShortDay(firstDaily.day)} – ${formatShortDay(
          lastDaily.day
        )} · daily redirects across every card`
      : 'Last 14 days · daily redirects across every card';

  const headerParts = [
    countLabel(activeCards, 'active card', 'active cards'),
    ...(unassignedCards > 0
      ? [`${unassignedCards.toLocaleString()} waiting for a destination`]
      : []),
    `${countLabel(scansToday, 'scan', 'scans')} today`,
  ];
  const headerDescription = overview
    ? totalCards === 0
      ? 'No cards yet · 0 scans today.'
      : `${headerParts.join(' · ')}.`
    : loading
      ? 'Loading card and scan activity…'
      : 'Card and scan activity for this workspace.';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={headerDescription}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleExportBackup}
              disabled={exportingBackup}
              className="min-h-[44px] sm:min-h-9"
            >
              <Database className="h-4 w-4 text-muted" aria-hidden="true" />
              {exportingBackup ? 'Exporting…' : 'Backup JSON'}
            </Button>
            <Button
              variant="secondary"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="min-h-[44px] sm:min-h-9"
            >
              <Download className="h-4 w-4 text-muted" aria-hidden="true" />
              {exportingCsv ? 'Exporting…' : 'Export CSV'}
            </Button>
            <Link
              to="/admin/qr/bulk"
              className={buttonClass({
                variant: 'ghost',
                className: 'min-h-[44px] sm:min-h-9',
              })}
            >
              Bulk generate
            </Link>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-card border border-negative/30 bg-negative-soft px-4 py-3 text-[13px] leading-5 text-negative-ink"
        >
          {error}
        </div>
      )}

      <section aria-label="Key metrics" aria-busy={loading} className="kpi-strip">
        <div className="kpi-cell">
          <p className="kpi-label">Total cards</p>
          <p className="kpi-value">
            {overview ? (
              <RollingStat value={totalCards} animateOnMount ariaLabel="Total cards" />
            ) : loading ? (
              <>
                <span className="skeleton inline-block h-6 w-16 align-middle" aria-hidden="true" />
                <span className="sr-only">Loading total cards</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="kpi-note tabular-nums">
            {overview
              ? `${activeCards.toLocaleString()} active · ${unassignedCards.toLocaleString()} unassigned · ${disabledCards.toLocaleString()} disabled`
              : '—'}
          </p>
          {overview && (
            <CardMixBar
              className="mt-2.5"
              counts={{
                active: activeCards,
                unassigned: unassignedCards,
                disabled: disabledCards,
              }}
              total={totalCards}
            />
          )}
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Scans today</p>
          <p className="kpi-value">
            {overview ? (
              <RollingStat value={scansToday} animateOnMount ariaLabel="Scans today" />
            ) : loading ? (
              <>
                <span className="skeleton inline-block h-6 w-12 align-middle" aria-hidden="true" />
                <span className="sr-only">Loading scans today</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="kpi-note tabular-nums">{overview ? 'Since midnight UTC' : '—'}</p>
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Last 7 days</p>
          <p className="kpi-value">
            {overview ? (
              <RollingStat value={scansLast7Days} animateOnMount ariaLabel="Scans in the last 7 days" />
            ) : loading ? (
              <>
                <span className="skeleton inline-block h-6 w-12 align-middle" aria-hidden="true" />
                <span className="sr-only">Loading scans for the last 7 days</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="kpi-note tabular-nums">
            {overview ? `${scansLast30Days.toLocaleString()} in the last 30 days` : '—'}
          </p>
        </div>

        <div className="kpi-cell">
          <p className="kpi-label">Lifetime scans</p>
          <p className="kpi-value">
            {overview ? (
              <RollingStat value={scansLifetime} animateOnMount ariaLabel="Lifetime scans" />
            ) : loading ? (
              <>
                <span className="skeleton inline-block h-6 w-16 align-middle" aria-hidden="true" />
                <span className="sr-only">Loading lifetime scans</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="kpi-note tabular-nums">{overview ? 'All scans since the first card' : '—'}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {loading ? (
            <section
              aria-labelledby="scan-chart-loading-title"
              aria-busy="true"
              className="panel"
            >
              <div className="panel-header items-baseline">
                <div className="min-w-0">
                  <h2 id="scan-chart-loading-title" className="panel-title">
                    Scan activity
                  </h2>
                  <p className="panel-desc">Daily redirects across every card</p>
                </div>
                <div className="skeleton h-3 w-28" aria-hidden="true" />
              </div>
              <div className="panel-body pt-4">
                <div className="skeleton h-[11.5rem] w-full" aria-hidden="true" />
              </div>
            </section>
          ) : overview ? (
            <ScanChart data={daily} title="Scan activity" subtitle={chartSubtitle} />
          ) : (
            <section aria-labelledby="scan-chart-unavailable-title" className="panel">
              <div className="panel-header items-baseline">
                <div className="min-w-0">
                  <h2 id="scan-chart-unavailable-title" className="panel-title">
                    Scan activity
                  </h2>
                  <p className="panel-desc">Daily redirects across every card</p>
                </div>
              </div>
              <div className="panel-body">
                <p className="text-[13px] leading-6 text-muted">
                  Scan activity is unavailable. Refresh the page to try again.
                </p>
              </div>
            </section>
          )}

          <section aria-labelledby="cards-panel-title" className="panel overflow-hidden">
            <div className="panel-header items-center">
              <div className="min-w-0">
                <h2 id="cards-panel-title" className="panel-title">
                  Cards
                </h2>
                <p className="panel-desc">Every printed code and where it points now.</p>
              </div>
              <Link
                to="/admin/manage"
                className="inline-flex min-h-[44px] shrink-0 items-center text-[12px] font-medium text-muted underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink hover:decoration-ink sm:min-h-0"
              >
                View all
              </Link>
            </div>

            <div className="space-y-2.5 border-b border-line px-4 py-3">
              <div
                className="segmented max-w-full overflow-x-auto no-scrollbar"
                role="tablist"
                aria-label="Filter QR codes by status"
              >
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key}
                    id={`cards-filter-${tab.key}`}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab.key}
                    aria-controls="cards-results"
                    tabIndex={statusFilter === tab.key ? 0 : -1}
                    onClick={() => setStatusFilter(tab.key)}
                    onKeyDown={handleFilterKeyDown}
                    className="min-h-[44px] shrink-0 px-2 sm:min-h-7"
                  >
                    {tab.label}
                    {tab.count !== undefined && (
                      <span className="font-mono text-[11px] tabular-nums text-faint">
                        {tab.count.toLocaleString()}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="relative w-full">
                <label htmlFor="qr-search" className="sr-only">
                  Search by QR ID, card name, batch, or destination
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
                  aria-hidden="true"
                />
                <input
                  id="qr-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search QR ID, card name, batch…"
                  className="input min-h-[44px] pl-9 sm:min-h-10"
                />
              </div>
            </div>

            <div id="cards-results" role="tabpanel" aria-labelledby={`cards-filter-${statusFilter}`}>
              {selectedLinks.length > 0 && (
                <div
                  role="region"
                  aria-label="Selected QR actions"
                  className="flex flex-wrap items-center justify-between gap-2.5 bg-ink px-4 py-2.5 text-canvas"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[12px] font-medium tabular-nums">
                      {selectedLinks.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="inline-flex min-h-[44px] items-center text-[12px] font-medium text-canvas/70 underline decoration-canvas/30 underline-offset-2 transition-colors hover:text-canvas hover:decoration-canvas sm:min-h-0"
                    >
                      Clear
                    </button>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDownloadModalOpen(true)}
                    className="min-h-[44px] sm:min-h-8"
                  >
                    <Download className="h-4 w-4 text-muted" aria-hidden="true" />
                    Download cards
                  </Button>
                </div>
              )}

              {loading ? (
                <div className="space-y-2 p-4" aria-busy="true">
                  <span className="sr-only">Loading cards</span>
                  {[0, 1, 2, 3].map((row) => (
                    <div key={row} className="skeleton h-14 w-full" aria-hidden="true" />
                  ))}
                </div>
              ) : cardsUnavailable ? (
                <div className="p-4">
                  <div className="empty-state">
                    <p className="text-[13px] font-medium text-ink">Cards could not be loaded</p>
                    <p className="max-w-[42ch] text-[13px] text-muted">
                      The error above explains what failed. Refresh the page to try again.
                    </p>
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="p-4">
                  <div className="empty-state">
                    <p className="text-[13px] font-medium text-ink">
                      {filtersActive
                        ? 'No matching cards'
                        : totalCards === 0
                          ? 'No cards yet'
                          : 'No cards to show'}
                    </p>
                    <p className="max-w-[42ch] text-[13px] text-muted">
                      {filtersActive
                        ? 'Try clearing the search or switching status filters.'
                        : 'Create a QR to generate a permanent redirect address.'}
                    </p>
                    <div className="mt-1">
                      {filtersActive ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('all');
                          }}
                          className="min-h-[44px] sm:min-h-8"
                        >
                          Reset filters
                        </Button>
                      ) : (
                        <Link
                          to="/admin/qr/new"
                          className={buttonClass({
                            variant: 'secondary',
                            size: 'sm',
                            className: 'min-h-[44px] sm:min-h-8',
                          })}
                        >
                          <Plus className="h-4 w-4 text-muted" aria-hidden="true" />
                          New QR
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-1.5 lg:hidden">
                    <label className="inline-flex min-h-[44px] cursor-pointer select-none items-center gap-2 text-[12px] font-medium text-muted">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                        aria-label="Select all QR codes"
                        className="h-4 w-4 shrink-0 cursor-pointer rounded-[3px] border-line-strong accent-[var(--primary)]"
                      />
                      Select all ({items.length})
                    </label>
                    <span className="text-[11px] text-faint">Select to download</span>
                  </div>

                  <ul className="divide-y divide-line lg:hidden">
                    {items.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      return (
                        <li
                          key={item.id}
                          className={cn(
                            'px-4 py-3 transition-colors',
                            isSelected && 'bg-accent-soft/50'
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <label className="-m-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleRowSelection(item.id)}
                                aria-label={`Select QR ${item.code}`}
                                className="h-4 w-4 cursor-pointer rounded-[3px] border-line-strong accent-[var(--primary)]"
                              />
                            </label>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="flex min-w-0 items-baseline gap-2">
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="mono-id shrink-0 font-medium text-ink underline-offset-2 hover:underline"
                                  >
                                    {item.code}
                                  </Link>
                                  {item.batch_name && (
                                    <span
                                      className="truncate text-[11px] text-faint"
                                      title={item.batch_name}
                                    >
                                      {item.batch_name}
                                    </span>
                                  )}
                                </div>
                                <span className="shrink-0 text-[12px] tabular-nums text-muted">
                                  <span className="font-medium text-ink">
                                    {item.scan_count.toLocaleString()}
                                  </span>{' '}
                                  {item.scan_count === 1 ? 'scan' : 'scans'}
                                </span>
                              </div>

                              <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
                                <div className="flex min-w-0 items-baseline gap-1.5">
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="truncate text-[13px] font-medium text-ink underline-offset-2 hover:underline"
                                    title={item.label ?? 'Untitled card'}
                                  >
                                    {item.label ?? 'Untitled'}
                                  </Link>
                                  <span className="text-faint" aria-hidden="true">
                                    ·
                                  </span>
                                  <span
                                    className="min-w-0 truncate font-mono text-[11px] text-muted"
                                    title={
                                      item.destination_type === 'profile'
                                        ? `/p/${item.code}`
                                        : (item.destination_url ?? undefined)
                                    }
                                  >
                                    {item.destination_type === 'profile'
                                      ? `/p/${item.code}`
                                      : item.destination_url
                                        ? truncateUrl(item.destination_url, 42)
                                        : 'Not assigned yet'}
                                  </span>
                                </div>
                                <StatusText status={item.status} />
                              </div>

                              <div className="mt-1 flex items-center justify-between gap-2">
                                <span className="min-w-0 truncate text-[11px] tabular-nums text-faint">
                                  Last scan {formatDateTime(item.last_scan_at)}
                                </span>
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item)}
                                    aria-label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                                  >
                                    {copiedId === item.id ? (
                                      <Check
                                        className="h-4 w-4 text-positive"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-4 w-4" aria-hidden="true" />
                                    )}
                                  </button>
                                  {item.status === 'unassigned' ? (
                                    <Link
                                      to={`/activate/${item.code}`}
                                      className="inline-flex min-h-[44px] items-center px-1 text-[12px] font-medium text-ink underline decoration-line-strong underline-offset-2 transition-colors hover:decoration-ink"
                                    >
                                      Activate
                                    </Link>
                                  ) : (
                                    <a
                                      href={`/q/${encodeURIComponent(item.code)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`${item.destination_type === 'profile' ? 'Test scan' : 'Test redirect'} for ${item.code}`}
                                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                                    >
                                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                    </a>
                                  )}
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="inline-flex min-h-[44px] items-center px-1 text-[12px] font-medium text-muted transition-colors hover:text-ink"
                                  >
                                    Manage
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="table-wrap hidden lg:block">
                    <table className="data-table w-full table-fixed">
                      <thead>
                        <tr>
                          <th className="w-[6%] pl-4 pr-1">
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleAllVisible}
                              aria-label="Select all QR codes"
                              className="h-4 w-4 cursor-pointer rounded-[3px] border-line-strong accent-[var(--primary)]"
                            />
                          </th>
                          <th className="w-[37%] px-2">Card</th>
                          <th className="w-[17%] px-2">Status</th>
                          <th className="w-[16%] px-2 text-right">Scans</th>
                          <th className="w-[24%] py-2 pl-2 pr-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => {
                          const isSelected = selectedIds.has(item.id);
                          return (
                            <tr
                              key={item.id}
                              className={cn(isSelected && 'bg-accent-soft/50')}
                            >
                              <td className="pl-4 pr-1">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleRowSelection(item.id)}
                                  aria-label={`Select QR ${item.code}`}
                                  className="h-4 w-4 cursor-pointer rounded-[3px] border-line-strong accent-[var(--primary)]"
                                />
                              </td>
                              <td className="px-2 py-2.5">
                                <div className="flex min-w-0 items-baseline gap-2">
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="mono-id shrink-0 font-medium text-ink underline-offset-2 hover:underline"
                                  >
                                    {item.code}
                                  </Link>
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className={cn(
                                      'min-w-0 truncate text-[13px] underline-offset-2 hover:underline',
                                      item.label
                                        ? 'font-medium text-ink'
                                        : 'font-normal text-faint'
                                    )}
                                    title={item.label ?? 'Untitled card'}
                                  >
                                    {item.label ?? 'Untitled'}
                                  </Link>
                                  {item.batch_name && (
                                    <>
                                      <span className="text-faint" aria-hidden="true">
                                        ·
                                      </span>
                                      <span
                                        className="min-w-0 truncate text-[11px] text-faint"
                                        title={item.batch_name}
                                      >
                                        {item.batch_name}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="mt-0.5 flex min-w-0">
                                  {item.destination_type === 'profile' ? (
                                    <span className="block truncate font-mono text-[11px] text-muted">
                                      /p/{item.code}
                                    </span>
                                  ) : item.destination_url ? (
                                    <span
                                      className="block truncate font-mono text-[11px] text-muted"
                                      title={item.destination_url}
                                    >
                                      {truncateUrl(item.destination_url, 42)}
                                    </span>
                                  ) : (
                                    <span className="block truncate text-[11px] text-faint">
                                      Not assigned yet
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-2 py-2.5">
                                <StatusText status={item.status} />
                              </td>
                              <td className="num px-2 py-2.5">
                                <span className="block text-[13px]">
                                  {item.scan_count.toLocaleString()}
                                </span>
                                <span
                                  className="mt-0.5 block text-[11px] font-normal text-faint"
                                  title={`Last scan: ${formatDateTime(item.last_scan_at)}`}
                                >
                                  <span className="sr-only">Last scan </span>
                                  {formatDateTime(item.last_scan_at)}
                                </span>
                              </td>
                              <td className="py-2.5 pl-2 pr-4">
                                <div className="flex items-center justify-end gap-0.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item)}
                                    aria-label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                                    title={item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                                  >
                                    {copiedId === item.id ? (
                                      <Check
                                        className="h-4 w-4 text-positive"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-4 w-4" aria-hidden="true" />
                                    )}
                                  </button>
                                  {item.status === 'unassigned' ? (
                                    <Link
                                      to={`/activate/${item.code}`}
                                      className="inline-flex h-7 items-center px-0.5 text-[12px] font-medium text-ink underline decoration-line-strong underline-offset-2 transition-colors hover:decoration-ink"
                                    >
                                      Activate
                                    </Link>
                                  ) : (
                                    <a
                                      href={`/q/${encodeURIComponent(item.code)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`${item.destination_type === 'profile' ? 'Test scan' : 'Test redirect'} for ${item.code}`}
                                      title={item.destination_type === 'profile' ? 'Test /q/ scan' : 'Test /q/ redirect'}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
                                    >
                                      <ExternalLink
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  )}
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="inline-flex h-7 items-center px-0.5 text-[12px] font-medium text-muted transition-colors hover:text-ink"
                                  >
                                    Manage
                                  </Link>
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
          </section>
        </div>

        <aside className="min-w-0 space-y-6" aria-label="Activity details">
          <section aria-labelledby="attention-title" className="panel overflow-hidden">
            <div className="panel-header">
              <div className="min-w-0">
                <h2 id="attention-title" className="panel-title">
                  Needs attention
                </h2>
                {overview && unassignedCards > 0 && attentionItems.length > 0 && (
                  <p className="panel-desc">
                    {countLabel(unassignedCards, 'card is', 'cards are')} waiting for a
                    destination.
                  </p>
                )}
              </div>
            </div>

            {loading ? (
              <div className="space-y-2 p-4" aria-busy="true">
                <span className="sr-only">Loading unassigned cards</span>
                {[0, 1, 2].map((row) => (
                  <div key={row} className="skeleton h-[52px] w-full" aria-hidden="true" />
                ))}
              </div>
            ) : attentionItems.length === 0 ? (
              <p className="px-4 py-4 text-[13px] leading-6 text-muted">
                {railUnavailable
                  ? 'Unassigned cards could not be loaded. Refresh the page to try again.'
                  : unassignedCards === 0
                    ? totalCards === 0
                      ? 'No cards yet.'
                      : 'Every card has a destination.'
                    : `${countLabel(
                        unassignedCards,
                        'card is',
                        'cards are'
                      )} waiting for a destination. ${attentionHint}`}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {attentionItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-1">
                    <Link
                      to={`/admin/qr/${item.id}`}
                      className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center underline-offset-2 hover:underline"
                    >
                      <span className="mono-id font-medium text-ink">{item.code}</span>
                      <span
                        className="mt-0.5 truncate text-[12px] text-muted"
                        title={item.label ?? 'Untitled card'}
                      >
                        {item.label ?? 'Untitled card'}
                      </span>
                    </Link>
                    <Link
                      to={`/activate/${item.code}`}
                      className="inline-flex min-h-[44px] shrink-0 items-center px-1 text-[12px] font-medium text-ink underline decoration-line-strong underline-offset-2 transition-colors hover:decoration-ink sm:min-h-7"
                    >
                      Activate
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="recent-changes-title" className="panel overflow-hidden">
            <div className="panel-header">
              <div className="min-w-0">
                <h2 id="recent-changes-title" className="panel-title">
                  Recent changes
                </h2>
              </div>
            </div>

            {loading ? (
              <div className="space-y-2 p-4" aria-busy="true">
                <span className="sr-only">Loading recent changes</span>
                {[0, 1].map((row) => (
                  <div key={row} className="skeleton h-[58px] w-full" aria-hidden="true" />
                ))}
              </div>
            ) : recentChanges.length === 0 ? (
              <p className="px-4 py-4 text-[13px] leading-6 text-muted">
                {railUnavailable
                  ? 'Destination changes could not be loaded. Refresh the page to try again.'
                  : 'No destination changes yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {recentChanges.map((change) => (
                  <li key={change.id}>
                    <Link
                      to={`/admin/qr/${change.qr_id}`}
                      className="block px-4 py-3 transition-colors hover:bg-raised"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="mono-id font-medium text-ink">{change.code}</span>
                        <time
                          dateTime={change.changed_at}
                          className="shrink-0 text-[11px] tabular-nums text-faint"
                        >
                          {formatDateTime(change.changed_at)}
                        </time>
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 block truncate font-mono text-[11px]',
                          change.new_url ? 'text-muted' : 'text-faint'
                        )}
                        title={change.new_url ?? undefined}
                      >
                        {change.new_url ? truncateUrl(change.new_url, 36) : 'Destination cleared'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="top-cards-title" className="panel overflow-hidden">
            <div className="panel-header">
              <div className="min-w-0">
                <h2 id="top-cards-title" className="panel-title">
                  Top cards
                </h2>
                <p className="panel-desc">Most scans {filtersActive ? 'in this view' : 'across the workspace'}.</p>
              </div>
            </div>

            {loading ? (
              <div className="space-y-2 p-4" aria-busy="true">
                <span className="sr-only">Loading top cards</span>
                {[0, 1, 2].map((row) => (
                  <div key={row} className="skeleton h-10 w-full" aria-hidden="true" />
                ))}
              </div>
            ) : topCards.length === 0 ? (
              <p className="px-4 py-4 text-[13px] leading-6 text-muted">
                No scans recorded yet. Top cards appear here once a card is scanned.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {topCards.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/admin/qr/${item.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-raised"
                    >
                      <span className="min-w-0">
                        <span className="mono-id font-medium text-ink">{item.code}</span>
                        <span className="mt-0.5 block truncate text-[12px] text-muted" title={item.label ?? 'Untitled card'}>
                          {item.label ?? 'Untitled card'}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-muted">
                        <span className="font-medium text-ink">{item.scan_count.toLocaleString()}</span>{' '}
                        scans
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <TemplateDownloadModal
        open={downloadModalOpen}
        links={selectedLinks}
        baseUrl={publicBaseUrl}
        onClose={() => setDownloadModalOpen(false)}
        onSuccess={(msg) => {
          toast({ title: 'Download ready', description: msg, tone: 'success' });
          setSelectedIds(new Set());
        }}
      />
    </div>
  );
}
