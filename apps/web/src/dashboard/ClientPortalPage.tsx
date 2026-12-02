import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Inbox,
  LogOut,
  Menu,
  Plus,
  QrCode,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  extractDestinationHost,
  type QrLink,
  type QrRequestRecord,
  type QrStatus,
} from '@tapify/core';
import { api, type ClientOverviewResponse } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { cn } from '../lib/cn';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { Badge, type BadgeTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { CardMixBar } from '../components/ui/CardMixBar';
import { PageHeader } from '../components/ui/PageHeader';
import { RollingStat } from '../components/ui/RollingStat';
import { useToast } from '../components/ui/ToastStack';
import { StatusText } from '../components/StatusText';
import { ScanChart } from '../components/ScanChart';
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { RollingCounter } from '../components/RollingCounter';

interface ClientPortalPageProps {
  clientName: string | null;
  clientEmail: string | null;
  onLogout: () => Promise<void>;
}

type PortalSection = 'qrs' | 'requests';
type StatusFilter = 'all' | QrStatus;

const NAV_ITEMS = [
  {
    id: 'qrs' as const,
    label: 'My cards',
    shortLabel: 'My cards',
    icon: QrCode,
  },
  {
    id: 'requests' as const,
    label: 'Request cards',
    shortLabel: 'Requests',
    icon: Inbox,
  },
];

const REQUEST_STATUS_META: Record<
  QrRequestRecord['status'],
  { label: string; tone: BadgeTone }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'positive' },
  rejected: { label: 'Declined', tone: 'neutral' },
};

export function ClientPortalPage({
  clientName,
  clientEmail,
  onLogout,
}: ClientPortalPageProps) {
  const { toast } = useToast();
  const [section, setSection] = useState<PortalSection>('qrs');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<ClientOverviewResponse | null>(null);
  const [links, setLinks] = useState<QrLink[]>([]);
  const [requests, setRequests] = useState<QrRequestRecord[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, selection & inspector
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Request more cards form
  const [reqCount, setReqCount] = useState('10');
  const [reqNote, setReqNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  const loadPortalData = useCallback(async () => {
    setError(null);
    try {
      const [ovRes, qrRes, reqRes] = await Promise.all([
        api.getClientOverview(),
        api.listClientQrs(),
        api.listClientRequests(),
      ]);
      setOverview(ovRes);
      setLinks(qrRes.items);
      setRequests(reqRes.requests);
      setPublicBaseUrl(qrRes.publicBaseUrl || ovRes.publicBaseUrl || window.location.origin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your QR portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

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

  const filteredLinks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return links.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!term) return true;
      return (
        item.code.toLowerCase().includes(term) ||
        (item.batch_name ?? '').toLowerCase().includes(term) ||
        (item.batch_id ?? '').toLowerCase().includes(term) ||
        (item.serial ?? '').toLowerCase().includes(term) ||
        (item.label ?? '').toLowerCase().includes(term) ||
        (item.destination_url ?? '').toLowerCase().includes(term) ||
        (item.destination_type === 'profile' &&
          `profile page /p/${item.code}`.toLowerCase().includes(term))
      );
    });
  }, [links, search, statusFilter]);

  const pendingReqCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const selectedLinks = useMemo(
    () => links.filter((item) => selectedIds.has(item.id)),
    [links, selectedIds]
  );

  const allFilteredSelected =
    filteredLinks.length > 0 && filteredLinks.every((item) => selectedIds.has(item.id));

  const toggleRowSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const item of filteredLinks) next.delete(item.id);
      } else {
        for (const item of filteredLinks) next.add(item.id);
      }
      return next;
    });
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

  const handleQrUpdated = (updated: QrLink) => {
    setLinks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    void api.getClientOverview().then(setOverview).catch(() => {});
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError(null);
    setReqSuccess(null);

    const parsed = Math.floor(Number(reqCount));
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
      setReqError('Enter a quantity between 1 and 500.');
      return;
    }

    setSubmittingReq(true);
    try {
      await api.createClientRequest({
        requestedCount: parsed,
        note: reqNote.trim() || undefined,
      });
      setReqSuccess(
        `Request for ${parsed} ${parsed === 1 ? 'card' : 'cards'} submitted. Your admin will review it.`
      );
      toast({
        title: 'Request sent',
        description: `Your admin will review the request for ${parsed} ${
          parsed === 1 ? 'card' : 'cards'
        }.`,
        tone: 'success',
      });
      setReqNote('');
      await loadPortalData();
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const displayName = overview?.client?.name ?? clientName ?? 'Client Portal';
  const currentSectionLabel = section === 'qrs' ? 'My cards' : 'Request cards';

  const goToSection = (next: PortalSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
  };

  const statusTabs: Array<{ key: StatusFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'unassigned', label: 'Unassigned' },
    { key: 'disabled', label: 'Disabled' },
  ];

  const cardSummary = loading
    ? 'Loading your cards and scans…'
    : error && !overview
      ? 'Your card and scan totals are unavailable right now.'
      : `Your portal has ${statusCounts.all.toLocaleString()} assigned ${
          statusCounts.all === 1 ? 'card' : 'cards'
        }, ${statusCounts.active.toLocaleString()} active, and ${(
          overview?.scans.last30Days ?? 0
        ).toLocaleString()} scans in the last 30 days.`;

  const renderSidebar = (mobile: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <div className="inline-flex min-w-0 items-center gap-2.5 text-ink">
          <BrandMark className="h-7 w-7 shrink-0 text-ink" />
          <span className="truncate font-display text-[16px]">Tapify</span>
        </div>
        {mobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="btn btn-ghost btn-icon -mr-1.5 min-h-[44px] min-w-[44px]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="shrink-0 px-4 pb-4">
        <p className="text-[11px] text-faint">Portal for</p>
        <p className="mt-0.5 truncate text-[13px] font-medium text-ink" title={displayName}>
          {displayName}
        </p>
      </div>

      <nav aria-label="Client portal" className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'nav-item min-h-[44px] w-full justify-between text-left lg:min-h-9',
                  active && 'nav-item-active'
                )}
              >
                <span className="inline-flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'requests' && pendingReqCount > 0 && (
                  <>
                    <span aria-hidden="true">
                      <Badge tone="warning">{pendingReqCount}</Badge>
                    </span>
                    <span className="sr-only">
                      {pendingReqCount} pending {pendingReqCount === 1 ? 'request' : 'requests'}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 border-t border-line px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
        <p
          className="truncate px-1 text-[12px] text-muted"
          title={clientEmail ?? 'Client session'}
        >
          {clientEmail ?? 'Client session'}
        </p>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            void onLogout();
          }}
          className="btn btn-ghost btn-sm mt-1 min-h-[44px] w-full justify-start px-1 text-muted hover:text-ink lg:min-h-9"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-control bg-surface px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[228px] flex-col bg-canvas lg:flex">
        {renderSidebar(false)}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/35"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Client portal menu"
            className="relative z-10 flex h-full w-[288px] max-w-[86vw] flex-col border-r border-line bg-canvas"
          >
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      <div className="flex min-h-[100dvh] flex-col lg:pl-[228px]">
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-3 bg-canvas px-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="btn btn-ghost btn-icon -ml-1.5 min-h-[44px] min-w-[44px] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <span className="text-muted">Portal</span>
              <span className="select-none text-faint" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-ink">{currentSectionLabel}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeToggle className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9" />
          </div>
        </header>

        <main id="main-content" className="flex-1 lg:pr-2 lg:pb-2">
          <div className="sheet min-h-[calc(100dvh-3rem)] rounded-none px-4 py-5 sm:px-6 sm:py-6 lg:min-h-[calc(100dvh-3.5rem)] lg:rounded-sheet lg:px-6 lg:py-6">
            <div className="mx-auto w-full max-w-[1240px] space-y-6 pb-24 lg:pb-0">
              <PageHeader
                title={section === 'qrs' ? 'My cards' : 'Request cards'}
                description={
                  section === 'qrs'
                    ? cardSummary
                    : 'Ask for more printed cards. Your admin reviews each request.'
                }
                actions={
                  section === 'qrs' ? (
                    <Button
                      variant="secondary"
                      onClick={() => goToSection('requests')}
                      className="min-h-[44px] w-full justify-center sm:min-h-9 sm:w-auto"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Request more cards
                    </Button>
                  ) : undefined
                }
              />

              {downloadNotice && (
                <div
                  role="status"
                  className="flex items-start justify-between gap-3 rounded-card border border-positive/30 bg-positive-soft px-4 py-3 text-[13px] text-positive-ink"
                >
                  <p className="min-w-0">{downloadNotice}</p>
                  <button
                    type="button"
                    onClick={() => setDownloadNotice(null)}
                    aria-label="Dismiss notice"
                    className="-mr-2 -mt-1 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-control text-positive-ink transition-colors hover:bg-positive/10 sm:min-h-9 sm:min-w-9"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-card border border-negative/30 bg-negative-soft px-4 py-3 text-[13px] text-negative-ink"
                >
                  <p>{error}</p>
                  <p className="mt-1 text-[12px]">Refresh the page to try again.</p>
                </div>
              )}

              {section === 'qrs' ? (
                <>
                  {(!error || overview) && (
                    <>
                      <section
                        aria-label="Card summary"
                        aria-busy={loading}
                        className="kpi-strip"
                      >
                    <div className="kpi-cell">
                      <p className="kpi-label">Assigned cards</p>
                      {loading ? (
                        <>
                          <span className="skeleton mt-2 block h-8 w-14" aria-hidden="true" />
                          <span className="skeleton mt-2 block h-3 w-24" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <p className="kpi-value">
                            <RollingStat value={statusCounts.all} animateOnMount ariaLabel="Assigned cards" />
                          </p>
                          <p className="kpi-note">
                            {statusCounts.disabled.toLocaleString()} disabled
                          </p>
                          <CardMixBar
                            className="mt-2"
                            counts={{
                              active: statusCounts.active,
                              unassigned: statusCounts.unassigned,
                              disabled: statusCounts.disabled,
                            }}
                            total={statusCounts.all}
                          />
                        </>
                      )}
                    </div>

                    <div className="kpi-cell">
                      <p className="kpi-label">Active</p>
                      {loading ? (
                        <>
                          <span className="skeleton mt-2 block h-8 w-14" aria-hidden="true" />
                          <span className="skeleton mt-2 block h-3 w-24" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <p className="kpi-value">
                            <RollingStat value={statusCounts.active} animateOnMount ariaLabel="Active cards" />
                          </p>
                          <p className="kpi-note">
                            {statusCounts.unassigned.toLocaleString()} unassigned
                          </p>
                        </>
                      )}
                    </div>

                    <div className="kpi-cell">
                      <p className="kpi-label">Scans today</p>
                      {loading ? (
                        <>
                          <span className="skeleton mt-2 block h-8 w-14" aria-hidden="true" />
                          <span className="skeleton mt-2 block h-3 w-24" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <p className="kpi-value">
                            <RollingStat value={overview?.scans.today ?? 0} animateOnMount ariaLabel="Scans today" />
                          </p>
                          <p className="kpi-note">
                            {(overview?.scans.total ?? 0).toLocaleString()} all time
                          </p>
                        </>
                      )}
                    </div>

                    <div className="kpi-cell">
                      <p className="kpi-label">30-day scans</p>
                      {loading ? (
                        <>
                          <span className="skeleton mt-2 block h-8 w-14" aria-hidden="true" />
                          <span className="skeleton mt-2 block h-3 w-24" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <p className="kpi-value">
                            <RollingStat value={overview?.scans.last30Days ?? 0} animateOnMount ariaLabel="30-day scans" />
                          </p>
                          <p className="kpi-note">
                            {(overview?.scans.last7Days ?? 0).toLocaleString()} in the last 7 days
                          </p>
                        </>
                      )}
                    </div>
                  </section>

                  {loading ? (
                    <section className="panel" aria-hidden="true">
                      <div className="panel-header items-center">
                        <div className="skeleton h-4 w-36" />
                        <div className="skeleton h-3 w-28" />
                      </div>
                      <div className="panel-body">
                        <div className="skeleton h-[11.5rem] w-full" />
                      </div>
                    </section>
                  ) : (
                    <ScanChart
                      data={overview?.daily ?? []}
                      title="Scans, last 14 days"
                      subtitle={
                        overview
                          ? `${overview.scans.today.toLocaleString()} today · ${overview.scans.last7Days.toLocaleString()} in the last 7 days`
                          : undefined
                      }
                    />
                  )}
                    </>
                  )}

                  <section
                    aria-labelledby="cards-panel-title"
                    aria-busy={loading}
                    className="panel"
                  >
                    <div className="panel-header items-start sm:items-center">
                      <div className="min-w-0">
                        <h2 id="cards-panel-title" className="panel-title">
                          Cards
                        </h2>
                        <p className="panel-desc">
                          {loading
                            ? 'Loading assigned cards…'
                            : error && links.length === 0
                              ? 'Assigned cards could not be loaded.'
                              : `Showing ${filteredLinks.length.toLocaleString()} of ${links.length.toLocaleString()} assigned ${
                                  links.length === 1 ? 'card' : 'cards'
                                }.`}
                        </p>
                      </div>

                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <div
                          role="tablist"
                          aria-label="Filter cards by status"
                          className="segmented no-scrollbar w-full overflow-x-auto sm:w-auto"
                        >
                          {statusTabs.map((tab) => (
                            <button
                              key={tab.key}
                              type="button"
                              role="tab"
                              aria-selected={statusFilter === tab.key}
                              onClick={() => setStatusFilter(tab.key)}
                              className="min-h-[44px] flex-1 whitespace-nowrap px-2 text-[12px] sm:min-h-7 sm:flex-none sm:px-2.5"
                            >
                              {tab.label}
                              {!loading && (
                                <span className="ml-1 hidden text-[11px] text-faint tabular-nums sm:inline">
                                  {statusCounts[tab.key]}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>

                        <div className="relative w-full sm:w-64">
                          <label htmlFor="portal-card-search" className="sr-only">
                            Search your cards
                          </label>
                          <Search
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
                            aria-hidden="true"
                          />
                          <input
                            id="portal-card-search"
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search code, name, destination…"
                            className="input min-h-[44px] pl-9 sm:min-h-10"
                          />
                        </div>
                      </div>
                    </div>

                    {selectedLinks.length > 0 && (
                      <div
                        role="region"
                        aria-label="Selected card actions"
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-raised px-4 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                          <span className="font-medium text-ink tabular-nums">
                            {selectedLinks.length} selected
                          </span>
                          {filteredLinks.length > selectedLinks.length && (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedIds(new Set(filteredLinks.map((item) => item.id)))
                              }
                              className="min-h-[44px] py-1 font-medium text-ink underline underline-offset-2 transition-colors hover:text-muted sm:min-h-0"
                            >
                              Select all {filteredLinks.length}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedIds(new Set())}
                            aria-label="Clear selection"
                            className="min-h-[44px] py-1 text-muted transition-colors hover:text-ink sm:min-h-0"
                          >
                            Clear
                          </button>
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setDownloadModalOpen(true)}
                          className="min-h-[44px] w-full justify-center sm:min-h-8 sm:w-auto"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download selected
                        </Button>
                      </div>
                    )}

                    {loading ? (
                      <div className="space-y-3 p-4 sm:p-5" aria-hidden="true">
                        {[0, 1, 2, 3].map((row) => (
                          <div key={row} className="skeleton h-12 w-full" />
                        ))}
                      </div>
                    ) : error && links.length === 0 ? (
                      <div className="p-4 sm:p-5">
                        <div className="empty-state">
                          <p className="text-sm font-medium text-ink">
                            Cards could not be loaded
                          </p>
                          <p className="max-w-[46ch] text-[13px] text-muted">
                            Refresh the page to try again.
                          </p>
                        </div>
                      </div>
                    ) : filteredLinks.length === 0 ? (
                      <div className="p-4 sm:p-5">
                        <div className="empty-state">
                          <p className="text-sm font-medium text-ink">
                            {links.length === 0
                              ? 'No cards assigned yet'
                              : 'No cards match these filters.'}
                          </p>
                          <p className="max-w-[46ch] text-[13px] text-muted">
                            {links.length === 0
                              ? 'Request cards to get printed codes for your business.'
                              : 'Try a different search or status, or reset both to see every card.'}
                          </p>
                          {links.length === 0 ? (
                            <Button
                              variant="secondary"
                              onClick={() => goToSection('requests')}
                              className="mt-2 min-h-[44px] sm:min-h-9"
                            >
                              <Send className="h-4 w-4" aria-hidden="true" />
                              Request cards
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              onClick={resetFilters}
                              className="mt-2 min-h-[44px] sm:min-h-9"
                            >
                              Reset filters
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-1.5 lg:hidden">
                          <span className="text-[12px] text-muted tabular-nums">
                            {filteredLinks.length.toLocaleString()} shown
                          </span>
                          <label className="inline-flex min-h-[44px] cursor-pointer select-none items-center gap-2 text-[12px] font-medium text-ink">
                            <input
                              type="checkbox"
                              checked={allFilteredSelected}
                              onChange={toggleAllFiltered}
                              aria-label="Select all cards in this view"
                              className="h-4 w-4 shrink-0 rounded-[3px] accent-[var(--accent)]"
                            />
                            Select all
                          </label>
                        </div>

                        <ul className="divide-y divide-line lg:hidden" aria-label="Assigned cards">
                          {filteredLinks.map((item) => {
                            const host = extractDestinationHost(item.destination_url);
                            const isChecked = selectedIds.has(item.id);
                            return (
                              <li
                                key={item.id}
                                className={cn('p-4', isChecked && 'bg-raised')}
                              >
                                <div className="flex items-start gap-3">
                                  <label className="-ml-2 -mt-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleRowSelection(item.id)}
                                      aria-label={`Select card ${item.code}`}
                                      className="h-4 w-4 rounded-[3px] accent-[var(--accent)]"
                                    />
                                  </label>

                                  <button
                                    type="button"
                                    onClick={() => setInspectingId(item.id)}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <span className="flex items-start justify-between gap-3">
                                      <span className="mono-id truncate font-semibold text-ink">
                                        {item.code}
                                      </span>
                                      <span className="shrink-0">
                                        <StatusText status={item.status} />
                                      </span>
                                    </span>
                                    <span className="mt-1 block truncate text-[13px] font-medium text-ink">
                                      {item.label ?? 'Untitled card'}
                                    </span>
                                    <span className="mt-0.5 block truncate font-mono text-[11px] text-muted">
                                      {item.destination_type === 'profile'
                                        ? `/p/${item.code}`
                                        : item.destination_url
                                          ? host ?? truncateUrl(item.destination_url, 42)
                                          : 'No destination set'}
                                    </span>
                                  </button>

                                  <div className="shrink-0 text-right">
                                    <p className="text-[13px] font-medium text-ink tabular-nums">
                                      {item.scan_count.toLocaleString()}
                                    </p>
                                    <p className="text-[11px] text-faint">scans</p>
                                  </div>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                                  <span className="min-w-0 truncate text-[11px] text-muted tabular-nums">
                                    Last scan {formatDateTime(item.last_scan_at)}
                                  </span>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => void handleCopyRedirect(e, item)}
                                      aria-label={`Copy redirect URL for ${item.code}`}
                                      title="Copy redirect URL"
                                      className="btn btn-ghost btn-icon min-h-[44px] min-w-[44px]"
                                    >
                                      {copiedId === item.id ? (
                                        <Check className="h-4 w-4 text-positive" aria-hidden="true" />
                                      ) : (
                                        <Copy className="h-4 w-4" aria-hidden="true" />
                                      )}
                                    </button>
                                    <a
                                      href={`/q/${encodeURIComponent(item.code)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Test redirect for ${item.code}`}
                                      title="Test redirect"
                                      className="btn btn-ghost btn-icon min-h-[44px] min-w-[44px]"
                                    >
                                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                    </a>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => setInspectingId(item.id)}
                                      aria-label={`Inspect card ${item.code}`}
                                      className="min-h-[44px]"
                                    >
                                      Inspect
                                    </Button>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="table-wrap hidden lg:block">
                          <table className="data-table" aria-label="Assigned cards">
                            <thead>
                              <tr>
                                <th scope="col" className="w-10">
                                  <input
                                    type="checkbox"
                                    checked={allFilteredSelected}
                                    onChange={toggleAllFiltered}
                                    aria-label="Select all cards in this view"
                                    className="h-4 w-4 rounded-[3px] accent-[var(--accent)]"
                                  />
                                </th>
                                <th scope="col">Card</th>
                                <th scope="col" className="hidden xl:table-cell">
                                  Destination
                                </th>
                                <th scope="col">Status</th>
                                <th scope="col" className="num">
                                  Scans
                                </th>
                                <th scope="col">Last scan</th>
                                <th scope="col" className="text-right">
                                  Actions
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredLinks.map((item) => {
                                const isChecked = selectedIds.has(item.id);
                                return (
                                  <tr
                                    key={item.id}
                                    onClick={() => setInspectingId(item.id)}
                                    className={cn(
                                      'cursor-pointer',
                                      isChecked && 'bg-raised'
                                    )}
                                  >
                                    <td onClick={(e) => e.stopPropagation()}>
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleRowSelection(item.id)}
                                        aria-label={`Select card ${item.code}`}
                                        className="h-4 w-4 rounded-[3px] accent-[var(--accent)]"
                                      />
                                    </td>
                                    <td className="min-w-[8.5rem] max-w-[18rem]">
                                      <p className="mono-id truncate font-semibold text-ink">
                                        {item.code}
                                      </p>
                                      <p
                                        className="mt-0.5 truncate text-[12px] font-medium text-muted"
                                        title={item.label ?? 'Untitled card'}
                                      >
                                        {item.label ?? 'Untitled card'}
                                      </p>
                                      <p
                                        className="mt-0.5 truncate font-mono text-[11px] text-faint xl:hidden"
                                        title={
                                          item.destination_type === 'profile'
                                            ? `/p/${item.code}`
                                            : (item.destination_url ?? 'No destination set')
                                        }
                                      >
                                        {item.destination_type === 'profile'
                                          ? `/p/${item.code}`
                                          : item.destination_url
                                            ? truncateUrl(item.destination_url, 40)
                                            : 'No destination set'}
                                      </p>
                                    </td>
                                    <td className="hidden max-w-[14rem] xl:table-cell">
                                      {item.destination_type === 'profile' ? (
                                        <span className="block truncate font-mono text-[11px] text-muted">
                                          /p/{item.code}
                                        </span>
                                      ) : item.destination_url ? (
                                        <span
                                          className="block truncate font-mono text-[11px] text-muted"
                                          title={item.destination_url}
                                        >
                                          {truncateUrl(item.destination_url, 46)}
                                        </span>
                                      ) : (
                                        <span className="text-[12px] text-faint">
                                          No destination set
                                        </span>
                                      )}
                                    </td>
                                    <td className="whitespace-nowrap">
                                      <StatusText status={item.status} />
                                    </td>
                                    <td className="num font-medium text-ink">
                                      {item.scan_count.toLocaleString()}
                                    </td>
                                    <td className="whitespace-nowrap text-[12px] text-muted tabular-nums">
                                      {formatDateTime(item.last_scan_at)}
                                    </td>
                                    <td
                                      className="whitespace-nowrap text-right"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={(e) => void handleCopyRedirect(e, item)}
                                          aria-label={`Copy redirect URL for ${item.code}`}
                                          title="Copy redirect URL"
                                          className="btn btn-ghost btn-icon btn-sm"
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
                                        <a
                                          href={`/q/${encodeURIComponent(item.code)}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          aria-label={`Test redirect for ${item.code}`}
                                          title="Test redirect"
                                          className="btn btn-ghost btn-icon btn-sm"
                                        >
                                          <ExternalLink
                                            className="h-4 w-4"
                                            aria-hidden="true"
                                          />
                                        </a>
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          onClick={() => setInspectingId(item.id)}
                                          aria-label={`Inspect card ${item.code}`}
                                          className="min-h-8"
                                        >
                                          Inspect
                                        </Button>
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
                  </section>
                </>
              ) : (
                <>
                  <section className="panel" aria-labelledby="request-form-title">
                    <div className="panel-header">
                      <div>
                        <h2 id="request-form-title" className="panel-title">
                          New request
                        </h2>
                        <p className="panel-desc">
                          Submitted requests appear in the history below.
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={handleSubmitRequest}
                      className="panel-body space-y-4"
                      noValidate
                    >
                      <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
                        <div>
                          <p className="label">Cards requested</p>
                          <RollingCounter
                            value={Number.isInteger(Number(reqCount)) ? Number(reqCount) : 10}
                            onChange={(next) => setReqCount(String(next))}
                            start={10}
                            min={1}
                            max={500}
                            label="Cards requested"
                            corner={10}
                          />
                          <p className="hint">Between 1 and 500.</p>
                        </div>

                        <div>
                          <label htmlFor="portal-req-note" className="label">
                            Note{' '}
                            <span className="font-normal text-muted">(optional)</span>
                          </label>
                          <textarea
                            id="portal-req-note"
                            rows={3}
                            value={reqNote}
                            onChange={(e) => setReqNote(e.target.value)}
                            placeholder="e.g. Opening a second location next week — need 10 review cards."
                            maxLength={300}
                            className="textarea"
                          />
                          <p className="hint">
                            Timing, delivery details, or anything your admin should know.
                          </p>
                        </div>
                      </div>

                      {reqError && (
                        <p
                          role="alert"
                          className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[13px] text-negative-ink"
                        >
                          {reqError}
                        </p>
                      )}

                      {reqSuccess && (
                        <p
                          role="status"
                          className="rounded-control border border-positive/30 bg-positive-soft px-3 py-2 text-[13px] text-positive-ink"
                        >
                          {reqSuccess}
                        </p>
                      )}

                      <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[12px] text-muted">
                          Requests stay pending until an admin reviews them.
                        </p>
                        <Button
                          type="submit"
                          variant="primary"
                          disabled={submittingReq}
                          className="min-h-[44px] w-full justify-center sm:min-h-9 sm:w-auto"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          {submittingReq ? 'Sending…' : 'Send request'}
                        </Button>
                      </div>
                    </form>
                  </section>

                  <section
                    aria-labelledby="request-history-title"
                    aria-busy={loading}
                    className="panel"
                  >
                    <div className="panel-header items-center">
                      <div>
                        <h2 id="request-history-title" className="panel-title">
                          Request history
                        </h2>
                        <p className="panel-desc">Newest first.</p>
                      </div>
                      <p className="shrink-0 text-[12px] text-muted">
                        {loading ? (
                          'Loading…'
                        ) : error && requests.length === 0 ? (
                          'Unavailable'
                        ) : (
                          <>
                            <span className="font-medium text-ink tabular-nums">
                              {requests.length.toLocaleString()}
                            </span>{' '}
                            {requests.length === 1 ? 'request' : 'requests'}
                          </>
                        )}
                      </p>
                    </div>

                    {loading ? (
                      <div className="space-y-3 p-4 sm:p-5" aria-hidden="true">
                        {[0, 1, 2].map((row) => (
                          <div key={row} className="skeleton h-16 w-full" />
                        ))}
                      </div>
                    ) : error && requests.length === 0 ? (
                      <div className="p-4 sm:p-5">
                        <div className="empty-state">
                          <p className="text-sm font-medium text-ink">
                            Request history could not be loaded
                          </p>
                          <p className="max-w-[46ch] text-[13px] text-muted">
                            Refresh the page to try again.
                          </p>
                        </div>
                      </div>
                    ) : requests.length === 0 ? (
                      <div className="p-4 sm:p-5">
                        <div className="empty-state">
                          <p className="text-sm font-medium text-ink">No requests yet</p>
                          <p className="max-w-[46ch] text-[13px] text-muted">
                            Requests you send will appear here with their status and dates.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <ul className="divide-y divide-line" aria-label="Your request history">
                        {requests.map((req) => {
                          const meta = REQUEST_STATUS_META[req.status];
                          return (
                            <li
                              key={req.id}
                              className="flex items-start justify-between gap-3 px-4 py-4 sm:px-5"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-[13px] font-medium text-ink tabular-nums">
                                  {req.requested_count.toLocaleString()}{' '}
                                  {req.requested_count === 1 ? 'card' : 'cards'} requested
                                </p>
                                <p className="text-[11px] text-muted tabular-nums">
                                  Submitted {formatDateTime(req.created_at)}
                                  {req.reviewed_at
                                    ? ` · Reviewed ${formatDateTime(req.reviewed_at)}`
                                    : ''}
                                </p>
                                {req.client_note && (
                                  <p className="text-[13px] text-muted">
                                    <span className="text-faint">Your note:</span> {req.client_note}
                                  </p>
                                )}
                                {req.admin_note && (
                                  <p className="mt-2 rounded-control border border-line bg-raised px-3 py-2 text-[13px] text-ink">
                                    <span className="font-medium">Admin response:</span>{' '}
                                    {req.admin_note}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <Badge tone={meta.tone} dot>
                                  {meta.label}
                                </Badge>
                                {req.status === 'approved' && (
                                  <span className="text-[11px] text-muted tabular-nums">
                                    {(
                                      req.approved_count ?? req.requested_count
                                    ).toLocaleString()}{' '}
                                    granted
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </main>

        <nav
          aria-label="Portal sections"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <div className="grid h-14 grid-cols-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                    active ? 'text-accent' : 'text-muted hover:text-ink'
                  )}
                >
                  <span className="relative">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    {item.id === 'requests' && pendingReqCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning-soft px-1 text-[11px] font-medium leading-none text-warning-ink tabular-nums"
                      >
                        {pendingReqCount}
                      </span>
                    )}
                  </span>
                  <span className="leading-none">{item.shortLabel}</span>
                  {item.id === 'requests' && pendingReqCount > 0 && (
                    <span className="sr-only">
                      {pendingReqCount} pending {pendingReqCount === 1 ? 'request' : 'requests'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <QrInspectorDrawer
        qrId={inspectingId}
        mode="client"
        onClose={() => setInspectingId(null)}
        onUpdated={handleQrUpdated}
      />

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
