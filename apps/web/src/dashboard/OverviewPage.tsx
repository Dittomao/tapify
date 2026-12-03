import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  Copy,
  Database,
  Download,
  LoaderCircle,
  Plus,
  QrCode,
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
import { Checkbox } from '../components/ui/Checkbox';
import { Search } from '../components/ui/Search';
import {
  SegmentedControl,
  type SegmentedControlOption,
} from '../components/ui/SegmentedControl';
import { useToast } from '../components/ui/ToastStack';
import './OverviewPage.css';

type StatusFilter = 'all' | QrStatus;

const CARD_ROWS = 5;

function countLabel(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

function destinationText(item: QrLink, maxLength = 44): string {
  if (item.destination_type === 'profile') return `/p/${item.code}`;
  return item.destination_url ? truncateUrl(item.destination_url, maxLength) : 'Not assigned yet';
}

function destinationTitle(item: QrLink): string {
  if (item.destination_type === 'profile') return `/p/${item.code}`;
  return item.destination_url ?? 'Not assigned yet';
}

/**
 * Recent changes read as relative time for the last week and as an absolute
 * date after that. The full timestamp stays available in the title attribute.
 */
function formatRecentWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function CopyButton({
  copied,
  label,
  onClick,
}: {
  copied: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="ov-copy"
      data-copied={copied ? 'true' : undefined}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <span className="ov-copy-icons" aria-hidden="true">
        <Copy className="ov-copy-icon ov-copy-icon--copy" size={14} strokeWidth={1.8} />
        <Check className="ov-copy-icon ov-copy-icon--check" size={14} strokeWidth={2} />
      </span>
    </button>
  );
}

function QuietEmpty({
  icon,
  title,
  children,
  action,
  large = false,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  large?: boolean;
}) {
  return (
    <div className={cn('ov-empty', large && 'ov-empty--large')}>
      <span className="ov-empty-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="ov-empty-copy">
        <p className="ov-empty-title">{title}</p>
        <p className="ov-empty-text">{children}</p>
        {action ? <div className="ov-empty-action">{action}</div> : null}
      </div>
    </div>
  );
}

export function OverviewPage() {
  const { toast } = useToast();
  const [overview, setOverview] = useState<OverviewWithOrigin | null>(null);
  const [items, setItems] = useState<QrLink[]>([]);
  const [attentionItems, setAttentionItems] = useState<QrLink[]>([]);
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
  const [revealRows, setRevealRows] = useState(false);

  const firstDataRef = useRef(false);
  const revealTimerRef = useRef<number | null>(null);

  const loadData = useCallback(async (q: string, status: StatusFilter) => {
    try {
      const [overviewRes, listRes] = await Promise.all([
        api.getOverview(),
        api.listQrs({ q, status }),
      ]);
      setOverview(overviewRes);
      setItems(listRes.items);
      setPublicBaseUrl(listRes.publicBaseUrl || window.location.origin);

      const unassigned = listRes.items.filter((item) => item.status === 'unassigned');
      if ((!q && status === 'all') || status === 'unassigned') {
        setAttentionItems(unassigned.slice(0, 3));
      } else {
        // Keep the rail honest while the Cards section is filtered or searched.
        setAttentionItems((previous) => (previous.length === 0 ? unassigned.slice(0, 3) : previous));
      }

      setError(null);

      if (!firstDataRef.current) {
        firstDataRef.current = true;
        setRevealRows(true);
        revealTimerRef.current = window.setTimeout(() => {
          setRevealRows(false);
          revealTimerRef.current = null;
        }, 640);
      }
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

  useEffect(
    () => () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    },
    []
  );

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

  const displayedItems = useMemo(() => items.slice(0, CARD_ROWS), [items]);

  const allVisibleSelected =
    displayedItems.length > 0 && displayedItems.every((item) => selectedIds.has(item.id));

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
        for (const item of displayedItems) next.delete(item.id);
      } else {
        for (const item of displayedItems) next.add(item.id);
      }
      return next;
    });
  };

  const filterTabs: Array<SegmentedControlOption<StatusFilter>> = [
    { label: 'All', value: 'all', count: overview?.counts.total },
    { label: 'Active', value: 'active', count: overview?.counts.active },
    { label: 'Unassigned', value: 'unassigned', count: overview?.counts.unassigned },
    { label: 'Disabled', value: 'disabled', count: overview?.counts.disabled },
  ];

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
  const topCards = useMemo(
    () =>
      [...items]
        .filter((item) => item.scan_count > 0)
        .sort((a, b) => b.scan_count - a.scan_count)
        .slice(0, 5),
    [items]
  );
  const topMax = topCards[0]?.scan_count ?? 0;
  const filtersActive = Boolean(searchQuery) || statusFilter !== 'all';
  const cardsUnavailable = Boolean(error && !overview);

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
      ? 'No cards yet. 0 scans today.'
      : `${headerParts.join(', ')}.`
    : loading
      ? 'Loading card and scan activity…'
      : 'Card and scan activity for this workspace.';

  const attentionDescription =
    overview && unassignedCards > 0
      ? `${countLabel(unassignedCards, 'card is', 'cards are')} waiting for a destination.`
      : null;

  return (
    <div className="ov-root">
      <PageHeader
        title="Overview"
        description={headerDescription}
        className="ov-page-header"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleExportBackup}
              disabled={exportingBackup}
              aria-busy={exportingBackup}
            >
              {exportingBackup ? (
                <LoaderCircle className="ov-spin ov-btn-icon" size={16} aria-hidden="true" />
              ) : (
                <Database className="ov-btn-icon" size={16} aria-hidden="true" />
              )}
              Backup JSON
            </Button>
            <Button
              variant="secondary"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              aria-busy={exportingCsv}
            >
              {exportingCsv ? (
                <LoaderCircle className="ov-spin ov-btn-icon" size={16} aria-hidden="true" />
              ) : (
                <Download className="ov-btn-icon" size={16} aria-hidden="true" />
              )}
              Export CSV
            </Button>
            <Link
              to="/admin/qr/bulk"
              className={buttonClass({ variant: 'ghost', className: 'ov-bulk-link' })}
            >
              Bulk generate
            </Link>
          </>
        }
      />

      {error && (
        <div role="alert" className="ov-alert">
          {error}
        </div>
      )}

      <section aria-label="Key metrics" aria-busy={loading} className="ov-kpi ui-group">
        <div className="ov-kpi-cell ov-kpi-cell--total">
          <p className="ov-kpi-label">Total cards</p>
          <p className="ov-kpi-value">
            {overview ? (
              <RollingStat value={totalCards} animateOnMount ariaLabel="Total cards" />
            ) : loading ? (
              <>
                <span className="skeleton ov-kpi-skeleton" aria-hidden="true" />
                <span className="sr-only">Loading total cards</span>
              </>
            ) : (
              <span className="ov-kpi-unavailable">—</span>
            )}
          </p>
          <p className="ov-kpi-note tabular-nums">
            {overview
              ? `${activeCards.toLocaleString()} active · ${unassignedCards.toLocaleString()} unassigned · ${disabledCards.toLocaleString()} disabled`
              : loading
                ? 'Loading card mix…'
                : '—'}
          </p>
          {overview ? (
            <CardMixBar
              className="ov-kpi-mix"
              counts={{
                active: activeCards,
                unassigned: unassignedCards,
                disabled: disabledCards,
              }}
              total={totalCards}
            />
          ) : loading ? (
            <span className="skeleton ov-kpi-mix-skeleton" aria-hidden="true" />
          ) : null}
        </div>

        <div className="ov-kpi-cell">
          <p className="ov-kpi-label">Scans today</p>
          <p className="ov-kpi-value">
            {overview ? (
              <RollingStat value={scansToday} animateOnMount ariaLabel="Scans today" />
            ) : loading ? (
              <>
                <span className="skeleton ov-kpi-skeleton" aria-hidden="true" />
                <span className="sr-only">Loading scans today</span>
              </>
            ) : (
              <span className="ov-kpi-unavailable">—</span>
            )}
          </p>
          <p className="ov-kpi-note tabular-nums">{overview ? 'Since midnight UTC' : '—'}</p>
        </div>

        <div className="ov-kpi-cell">
          <p className="ov-kpi-label">Last 7 days</p>
          <p className="ov-kpi-value">
            {overview ? (
              <RollingStat
                value={scansLast7Days}
                animateOnMount
                ariaLabel="Scans in the last 7 days"
              />
            ) : loading ? (
              <>
                <span className="skeleton ov-kpi-skeleton" aria-hidden="true" />
                <span className="sr-only">Loading scans for the last 7 days</span>
              </>
            ) : (
              <span className="ov-kpi-unavailable">—</span>
            )}
          </p>
          <p className="ov-kpi-note tabular-nums">
            {overview ? `${scansLast30Days.toLocaleString()} in the last 30 days` : '—'}
          </p>
        </div>

        <div className="ov-kpi-cell">
          <p className="ov-kpi-label">Lifetime scans</p>
          <p className="ov-kpi-value">
            {overview ? (
              <RollingStat value={scansLifetime} animateOnMount ariaLabel="Lifetime scans" />
            ) : loading ? (
              <>
                <span className="skeleton ov-kpi-skeleton" aria-hidden="true" />
                <span className="sr-only">Loading lifetime scans</span>
              </>
            ) : (
              <span className="ov-kpi-unavailable">—</span>
            )}
          </p>
          <p className="ov-kpi-note tabular-nums">
            {overview ? 'All scans since the first card' : '—'}
          </p>
        </div>
      </section>

      <div className="ov-layout">
        <div className="ov-main">
          {!loading && !overview && cardsUnavailable ? (
            <section aria-labelledby="scan-chart-unavailable-title" className="ov-group">
              <div className="ov-group-head">
                <div>
                  <h2 id="scan-chart-unavailable-title" className="ov-group-title">
                    Scan activity
                  </h2>
                  <p className="ov-group-sub">Daily redirects across every card</p>
                </div>
              </div>
              <p className="ov-group-note">
                Scan activity is unavailable. Refresh the page to try again.
              </p>
            </section>
          ) : (
            <div
              className="ov-chart-slot"
              data-loading={loading ? 'true' : 'false'}
              aria-busy={loading}
            >
              <ScanChart
                data={overview ? daily : []}
                title="Scan activity"
                subtitle={overview ? chartSubtitle : 'Daily redirects across every card'}
              />
              {loading ? (
                <div className="ov-chart-skeleton ui-group" aria-hidden="true">
                  <div className="ov-chart-skeleton-head">
                    <div>
                      <span className="skeleton ov-chart-skeleton-title" />
                      <span className="skeleton ov-chart-skeleton-sub" />
                    </div>
                    <span className="skeleton ov-chart-skeleton-summary" />
                  </div>
                  <div className="ov-chart-skeleton-body">
                    <span className="skeleton ov-chart-skeleton-plot" />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          <section aria-labelledby="cards-panel-title" className="ov-group">
            <div className="ov-group-head">
              <div className="ov-group-heading">
                <h2 id="cards-panel-title" className="ov-group-title">
                  Cards
                </h2>
                <p className="ov-group-sub">Every printed code and where it points now.</p>
              </div>
              <div className="ov-group-meta">
                {items.length > 0 ? (
                  <span className="ov-showing tabular-nums">
                    Showing {Math.min(items.length, CARD_ROWS)} of {items.length.toLocaleString()}
                  </span>
                ) : null}
                <Link to="/admin/manage" className="ov-link">
                  View all
                </Link>
              </div>
            </div>

            <div className="ov-cards-tools">
              <SegmentedControl
                options={filterTabs}
                value={statusFilter}
                onChange={setStatusFilter}
                ariaLabel="Filter cards by status"
                size="sm"
                className="ov-status-filter"
              />
              <Search
                className="ov-card-search"
                value={searchQuery}
                onChange={setSearchQuery}
                label="Search by QR ID, card name, batch, or destination"
                placeholder="Search QR ID, card name, batch…"
                compact
              />
            </div>

            <div
              id="cards-results"
              className="ov-cards-results"
              role="region"
              aria-label="Cards"
              aria-busy={loading || undefined}
            >
              {selectedLinks.length > 0 && (
                <div className="ov-selection" role="region" aria-label="Selected card actions">
                  <span className="ov-selection-count tabular-nums">
                    <strong>{selectedLinks.length}</strong> selected
                  </span>
                  <div className="ov-selection-actions">
                    <button
                      type="button"
                      className="ov-text-button"
                      onClick={() => setSelectedIds(new Set())}
                    >
                      Clear
                    </button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setDownloadModalOpen(true)}
                    >
                      <Download className="ov-btn-icon" size={16} aria-hidden="true" />
                      Download cards
                    </Button>
                  </div>
                </div>
              )}

              {loading ? (
                <div className="ov-card-skeletons" aria-busy="true">
                  <span className="sr-only">Loading cards</span>
                  <span className="skeleton ov-card-skeleton-selectall" aria-hidden="true" />
                  {[0, 1, 2, 3, 4].map((row) => (
                    <span key={row} className="skeleton ov-card-skeleton" aria-hidden="true" />
                  ))}
                </div>
              ) : cardsUnavailable ? (
                <QuietEmpty
                  large
                  icon={<QrCode size={20} strokeWidth={1.8} />}
                  title="Cards could not be loaded"
                >
                  The error above explains what failed. Refresh the page to try again.
                </QuietEmpty>
              ) : items.length === 0 ? (
                <QuietEmpty
                  large
                  icon={<QrCode size={20} strokeWidth={1.8} />}
                  title={
                    filtersActive
                      ? 'No matching cards'
                      : totalCards === 0
                        ? 'No cards yet'
                        : 'No cards to show'
                  }
                  action={
                    filtersActive ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('all');
                        }}
                      >
                        Reset filters
                      </Button>
                    ) : (
                      <Link
                        to="/admin/qr/new"
                        className={buttonClass({ variant: 'secondary', size: 'sm' })}
                      >
                        <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
                        New QR
                      </Link>
                    )
                  }
                >
                  {filtersActive
                    ? 'Try clearing the search or switching status filters.'
                    : 'Create a QR to generate a permanent redirect address.'}
                </QuietEmpty>
              ) : (
                <>
                  <div className="ov-selectall">
                    <Checkbox
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      className="ov-selectall-check"
                    >
                      Select all ({displayedItems.length})
                    </Checkbox>
                    <span className="ov-selectall-hint">Select to download</span>
                  </div>

                  <ul className="ov-card-list">
                    {displayedItems.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      const copied = copiedId === item.id;
                      return (
                        <li
                          key={item.id}
                          className="ov-card-row"
                          data-selected={isSelected ? 'true' : undefined}
                        >
                          <Checkbox
                            checked={isSelected}
                            onChange={() => toggleRowSelection(item.id)}
                            ariaLabel={`Select QR ${item.code}`}
                            className="ov-row-check"
                          />

                          <div className="ov-card-main">
                            <div className="ov-card-top">
                              <span className="ov-code-wrap">
                                <Link
                                  to={`/admin/qr/${item.id}`}
                                  className="ov-code"
                                  aria-label={`Open card ${item.code}`}
                                >
                                  {item.code}
                                </Link>
                                <CopyButton
                                  copied={copied}
                                  label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                                  onClick={() => void handleCopy(item)}
                                />
                              </span>
                              <Link
                                to={`/admin/qr/${item.id}`}
                                className="ov-card-name"
                                title={item.label ?? 'Untitled card'}
                              >
                                {item.label ?? 'Untitled'}
                              </Link>
                              <span className="ov-scans tabular-nums">
                                {item.scan_count.toLocaleString()}{' '}
                                {item.scan_count === 1 ? 'scan' : 'scans'}
                              </span>
                            </div>

                            <div className="ov-card-meta">
                              <StatusText status={item.status} />
                              <span
                                className="ov-destination"
                                title={destinationTitle(item)}
                              >
                                {destinationText(item)}
                              </span>
                            </div>
                          </div>

                          {item.status === 'unassigned' ? (
                            <Link to={`/activate/${item.code}`} className="ov-row-activate">
                              Activate
                            </Link>
                          ) : (
                            <Link
                              to={`/admin/qr/${item.id}`}
                              className="ov-chevron"
                              aria-label={`Open card ${item.code}`}
                            >
                              <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <div className="ov-table-wrap">
                    <table className="ov-table">
                      <caption className="sr-only">Cards</caption>
                      <thead>
                        <tr>
                          <th scope="col" className="ov-col-check">
                            <Checkbox
                              checked={allVisibleSelected}
                              onChange={toggleAllVisible}
                              ariaLabel="Select all QR codes"
                            />
                          </th>
                          <th scope="col">Card</th>
                          <th scope="col" className="ov-col-status">
                            Status
                          </th>
                          <th scope="col" className="ov-col-scans">
                            Scans
                          </th>
                          <th scope="col" className="ov-col-action">
                            <span className="sr-only">Action</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedItems.map((item) => {
                          const isSelected = selectedIds.has(item.id);
                          const copied = copiedId === item.id;
                          return (
                            <tr key={item.id} data-selected={isSelected ? 'true' : undefined}>
                              <td className="ov-col-check">
                                <Checkbox
                                  checked={isSelected}
                                  onChange={() => toggleRowSelection(item.id)}
                                  ariaLabel={`Select QR ${item.code}`}
                                />
                              </td>
                              <td>
                                <div className="ov-table-identity">
                                  <span className="ov-code-wrap">
                                    <Link
                                      to={`/admin/qr/${item.id}`}
                                      className="ov-code"
                                      aria-label={`Open card ${item.code}`}
                                    >
                                      {item.code}
                                    </Link>
                                    <CopyButton
                                      copied={copied}
                                      label={`${item.destination_type === 'profile' ? 'Copy profile link' : 'Copy redirect URL'} for ${item.code}`}
                                      onClick={() => void handleCopy(item)}
                                    />
                                  </span>
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className={cn(
                                      'ov-card-name',
                                      !item.label && 'ov-card-name--untitled'
                                    )}
                                    title={item.label ?? 'Untitled card'}
                                  >
                                    {item.label ?? 'Untitled'}
                                  </Link>
                                  {item.batch_name ? (
                                    <span className="ov-batch" title={item.batch_name}>
                                      {item.batch_name}
                                    </span>
                                  ) : null}
                                </div>
                                <span
                                  className="ov-table-destination"
                                  title={destinationTitle(item)}
                                >
                                  {destinationText(item, 52)}
                                </span>
                              </td>
                              <td className="ov-col-status">
                                <StatusText status={item.status} />
                              </td>
                              <td className="ov-col-scans ov-table-scans">
                                <span className="ov-scan-count">
                                  {item.scan_count.toLocaleString()}
                                </span>
                                <span
                                  className="ov-last-scan"
                                  title={`Last scan: ${formatDateTime(item.last_scan_at)}`}
                                >
                                  <span className="sr-only">Last scan </span>
                                  {formatDateTime(item.last_scan_at)}
                                </span>
                              </td>
                              <td className="ov-col-action">
                                {item.status === 'unassigned' ? (
                                  <Link
                                    to={`/activate/${item.code}`}
                                    className="ov-row-activate"
                                  >
                                    Activate
                                  </Link>
                                ) : (
                                  <Link
                                    to={`/admin/qr/${item.id}`}
                                    className="ov-chevron"
                                    aria-label={`Open card ${item.code}`}
                                  >
                                    <ChevronRight
                                      size={18}
                                      strokeWidth={1.8}
                                      aria-hidden="true"
                                    />
                                  </Link>
                                )}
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

        <aside className="ov-rail" aria-label="Workspace details">
          <section aria-labelledby="attention-title" className="ov-group">
            <div className="ov-group-head">
              <div>
                <h2 id="attention-title" className="ov-group-title">
                  Needs attention
                </h2>
                {attentionDescription ? (
                  <p className="ov-group-sub">{attentionDescription}</p>
                ) : null}
              </div>
            </div>

            {loading ? (
              <div className="ov-rail-skeletons" aria-busy="true">
                <span className="sr-only">Loading unassigned cards</span>
                {[0, 1, 2].map((row) => (
                  <span key={row} className="skeleton ov-rail-skeleton" aria-hidden="true" />
                ))}
              </div>
            ) : attentionItems.length > 0 ? (
              <ul className="ov-list ov-reveal" data-reveal={revealRows ? 'true' : 'false'}>
                {attentionItems.map((item) => (
                  <li key={item.id} className="ov-attention-row">
                    <Link to={`/admin/qr/${item.id}`} className="ov-rail-identity">
                      <span className="ov-code">{item.code}</span>
                      <span className="ov-rail-name" title={item.label ?? 'Untitled card'}>
                        {item.label ?? 'Untitled card'}
                      </span>
                    </Link>
                    <Link to={`/activate/${item.code}`} className="ov-row-activate">
                      Activate
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <QuietEmpty
                icon={
                  unassignedCards > 0 && totalCards > 0 ? (
                    <QrCode size={18} strokeWidth={1.8} />
                  ) : (
                    <CircleCheck size={18} strokeWidth={1.8} />
                  )
                }
                title={
                  !overview && error
                    ? 'Unassigned cards unavailable'
                    : totalCards === 0
                      ? 'No cards yet'
                      : unassignedCards === 0
                        ? 'Every card has a destination'
                        : `${countLabel(unassignedCards, 'card is', 'cards are')} waiting`
                }
                action={
                  !overview && error ? undefined : totalCards === 0 ? (
                    <Link to="/admin/qr/new" className="ov-inline-link">
                      New QR
                    </Link>
                  ) : unassignedCards > 0 ? (
                    <Link to="/admin/manage" className="ov-inline-link">
                      View cards
                    </Link>
                  ) : undefined
                }
              >
                {!overview && error
                  ? 'Refresh the page to try again.'
                  : totalCards === 0
                    ? 'Create a QR to generate a permanent redirect address.'
                    : unassignedCards === 0
                      ? 'All printed codes point somewhere.'
                      : 'Open Cards to see them.'}
              </QuietEmpty>
            )}
          </section>

          <section aria-labelledby="recent-changes-title" className="ov-group">
            <div className="ov-group-head">
              <div>
                <h2 id="recent-changes-title" className="ov-group-title">
                  Recent changes
                </h2>
              </div>
            </div>

            {loading ? (
              <div className="ov-rail-skeletons" aria-busy="true">
                <span className="sr-only">Loading recent changes</span>
                {[0, 1, 2, 3, 4].map((row) => (
                  <span key={row} className="skeleton ov-rail-skeleton" aria-hidden="true" />
                ))}
              </div>
            ) : recentChanges.length === 0 ? (
              <QuietEmpty
                icon={<Clock size={18} strokeWidth={1.8} />}
                title="No destination changes yet"
              >
                {!overview && error
                  ? 'Refresh the page to try again.'
                  : 'A card’s destination history appears here after its first edit.'}
              </QuietEmpty>
            ) : (
              <ul className="ov-list ov-reveal" data-reveal={revealRows ? 'true' : 'false'}>
                {recentChanges.map((change) => (
                  <li key={change.id} className="ov-change-row">
                    <Link to={`/admin/qr/${change.qr_id}`} className="ov-change-link">
                      <span className="ov-change-top">
                        <span className="ov-change-identity">
                          <span className="ov-change-name" title={change.label ?? change.code}>
                            {change.label ?? change.code}
                          </span>
                          {change.label ? (
                            <span className="ov-change-code">{change.code}</span>
                          ) : null}
                        </span>
                        <time
                          dateTime={change.changed_at}
                          className="ov-change-time tabular-nums"
                          title={formatDateTime(change.changed_at)}
                        >
                          {formatRecentWhen(change.changed_at)}
                        </time>
                      </span>
                      <span
                        className={cn(
                          'ov-change-destination',
                          !change.new_url && 'ov-change-destination--cleared'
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

          <section aria-labelledby="top-cards-title" className="ov-group">
            <div className="ov-group-head">
              <div>
                <h2 id="top-cards-title" className="ov-group-title">
                  Top cards
                </h2>
                <p className="ov-group-sub">
                  Most scans {filtersActive ? 'in this view' : 'across the workspace'}.
                </p>
              </div>
            </div>

            {loading ? (
              <div className="ov-rail-skeletons" aria-busy="true">
                <span className="sr-only">Loading top cards</span>
                {[0, 1, 2, 3, 4].map((row) => (
                  <span key={row} className="skeleton ov-rail-skeleton" aria-hidden="true" />
                ))}
              </div>
            ) : topCards.length === 0 ? (
              <QuietEmpty
                icon={<ChartNoAxesColumn size={18} strokeWidth={1.8} />}
                title="No scans recorded yet"
              >
                Top cards appear here once a card is scanned.
              </QuietEmpty>
            ) : (
              <ol className="ov-top-list">
                {topCards.map((item, index) => {
                  const percentage =
                    topMax > 0 ? Math.max(3, Math.round((item.scan_count / topMax) * 100)) : 0;
                  return (
                    <li key={item.id} className="ov-top-row">
                      <Link
                        to={`/admin/qr/${item.id}`}
                        className="ov-top-link"
                        aria-label={`${item.label ?? item.code}, ${item.scan_count.toLocaleString()} ${
                          item.scan_count === 1 ? 'scan' : 'scans'
                        }`}
                      >
                        <span className="ov-rank tabular-nums" aria-hidden="true">
                          {index + 1}
                        </span>
                        <span className="ov-top-body">
                          <span className="ov-top-line">
                            <span className="ov-top-identity">
                              <span
                                className="ov-top-name"
                                title={item.label ?? 'Untitled card'}
                              >
                                {item.label ?? 'Untitled card'}
                              </span>
                              <span className="ov-top-code">{item.code}</span>
                            </span>
                            <span className="ov-top-count tabular-nums">
                              {item.scan_count.toLocaleString()}
                            </span>
                          </span>
                          <span className="ov-top-track" aria-hidden="true">
                            <span
                              className="ov-top-fill"
                              style={{ width: `${percentage}%` }}
                            />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </aside>
      </div>

      <span className="sr-only" aria-live="polite">
        {copiedId ? 'Copied to clipboard' : ''}
      </span>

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
