import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Download,
  ExternalLink,
  Inbox,
  LoaderCircle,
  Plus,
  QrCode,
  SearchX,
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
import { AppShell, type AppShellNavGroup } from '../components/AppShell';
import { Badge, type BadgeTone } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';
import { CardMixBar } from '../components/ui/CardMixBar';
import { PageHeader } from '../components/ui/PageHeader';
import { RollingStat } from '../components/ui/RollingStat';
import { Checkbox } from '../components/ui/Checkbox';
import { Search } from '../components/ui/Search';
import {
  SegmentedControl,
  type SegmentedControlOption,
} from '../components/ui/SegmentedControl';
import { StatusText } from '../components/StatusText';
import { ScanChart } from '../components/ScanChart';
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { RollingCounter } from '../components/RollingCounter';
import './ClientPortalPage.css';

interface ClientPortalPageProps {
  clientName: string | null;
  clientEmail: string | null;
  onLogout: () => Promise<void>;
}

type PortalSection = 'qrs' | 'requests';
type StatusFilter = 'all' | QrStatus;

const REQUEST_STATUS_META: Record<
  QrRequestRecord['status'],
  { label: string; tone: BadgeTone }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'positive' },
  rejected: { label: 'Declined', tone: 'neutral' },
};

function countLabel(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

function destinationText(item: QrLink): string {
  if (item.destination_type === 'profile') return `/p/${item.code}`;
  if (!item.destination_url) return 'No destination set';
  return extractDestinationHost(item.destination_url) ?? truncateUrl(item.destination_url, 36);
}

function destinationTitle(item: QrLink): string {
  if (item.destination_type === 'profile') return `/p/${item.code}`;
  return item.destination_url ?? 'No destination set';
}

function tableDestination(item: QrLink): string {
  if (item.destination_type === 'profile') return `/p/${item.code}`;
  return item.destination_url ? truncateUrl(item.destination_url, 52) : 'No destination set';
}

function lastScanText(item: QrLink): string {
  return item.last_scan_at ? formatDateTime(item.last_scan_at) : 'No scans yet';
}

function QuietEmpty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="cp-empty">
      <span className="cp-empty-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="cp-empty-copy">
        <p className="cp-empty-title">{title}</p>
        <p className="cp-empty-text">{children}</p>
        {action ? <div className="cp-empty-action">{action}</div> : null}
      </div>
    </div>
  );
}

export function ClientPortalPage({
  clientName,
  clientEmail,
  onLogout,
}: ClientPortalPageProps) {
  const [section, setSection] = useState<PortalSection>('qrs');
  const [sectionSwitched, setSectionSwitched] = useState(false);

  const [overview, setOverview] = useState<ClientOverviewResponse | null>(null);
  const [links, setLinks] = useState<QrLink[]>([]);
  const [requests, setRequests] = useState<QrRequestRecord[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, selection and inspector
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Request more cards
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
      setError(err instanceof Error ? err.message : 'Could not load your cards right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  /* Admin reviews happen outside this tab. Refresh the request history
     when its section opens or the window regains focus; no polling. */
  const refreshRequests = useCallback(async () => {
    try {
      const res = await api.listClientRequests();
      setRequests(res.requests);
    } catch {
      // Keep the last good history; a focus refresh is silent.
    }
  }, []);

  useEffect(() => {
    const onFocus = () => void refreshRequests();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshRequests]);

  useEffect(() => {
    if (section !== 'requests') return;
    void refreshRequests();
  }, [section, refreshRequests]);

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

  const sortedRequests = useMemo(
    () =>
      [...requests].sort((a, b) => {
        const aTime = new Date(a.created_at).getTime();
        const bTime = new Date(b.created_at).getTime();
        if (Number.isNaN(aTime) || Number.isNaN(bTime)) return b.id - a.id;
        return bTime - aTime;
      }),
    [requests]
  );

  const pendingReqCount = useMemo(
    () => requests.filter((request) => request.status === 'pending').length,
    [requests]
  );

  const selectedLinks = useMemo(
    () => links.filter((item) => selectedIds.has(item.id)),
    [links, selectedIds]
  );

  const allFilteredSelected =
    filteredLinks.length > 0 && filteredLinks.every((item) => selectedIds.has(item.id));

  const displayName = overview?.client?.name ?? clientName;
  const currentSectionLabel = section === 'qrs' ? 'My cards' : 'Request cards';
  const loadingValue = loading;
  const linksUnavailable = !loading && Boolean(error) && links.length === 0 && !overview;
  const scansUnavailable = !loading && overview === null;
  const requestsUnavailable = !loading && Boolean(error) && requests.length === 0;

  const toggleRowSelection = (id: number) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (allFilteredSelected) {
        for (const item of filteredLinks) next.delete(item.id);
      } else {
        for (const item of filteredLinks) next.add(item.id);
      }
      return next;
    });
  };

  const handleCopyRedirect = async (event: MouseEvent, item: QrLink) => {
    event.stopPropagation();
    const url = buildRedirectUrl(publicBaseUrl, item.code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 1600);
    } catch {
      // Clipboard is blocked in some restricted frames.
    }
  };

  const handleQrUpdated = (updated: QrLink) => {
    setLinks((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
    void api.getClientOverview().then(setOverview).catch(() => {});
  };

  const handleSubmitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
        `Your admin will review the request for ${countLabel(
          parsed,
          'card',
          'cards'
        )}. It stays in the history below until they approve or decline it.`
      );
      setReqNote('');
      await loadPortalData();
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Could not submit the request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const goToSection = (next: PortalSection) => {
    if (next === section) return;
    setSectionSwitched(true);
    setSection(next);
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
  };

  const retryLoad = () => {
    setLoading(true);
    void loadPortalData();
  };

  const navGroups: AppShellNavGroup[] = [
    {
      label: 'Workspace',
      items: [
        {
          label: 'My cards',
          shortLabel: 'My cards',
          icon: QrCode,
          active: section === 'qrs',
          onSelect: () => goToSection('qrs'),
        },
        {
          label: 'Request cards',
          shortLabel: 'Requests',
          icon: Inbox,
          active: section === 'requests',
          onSelect: () => goToSection('requests'),
        },
      ],
    },
  ];

  const statusTabs: Array<SegmentedControlOption<StatusFilter>> = [
    { label: 'All', value: 'all', count: loadingValue ? undefined : statusCounts.all },
    { label: 'Active', value: 'active', count: loadingValue ? undefined : statusCounts.active },
    {
      label: 'Unassigned',
      value: 'unassigned',
      count: loadingValue ? undefined : statusCounts.unassigned,
    },
    {
      label: 'Disabled',
      value: 'disabled',
      count: loadingValue ? undefined : statusCounts.disabled,
    },
  ];

  const cardsSummary = loadingValue
    ? 'Loading your cards and scans…'
    : linksUnavailable
      ? 'Your card and scan totals are unavailable right now.'
      : statusCounts.all === 0
        ? 'No cards are assigned to your account yet.'
        : `${countLabel(statusCounts.all, 'assigned card', 'assigned cards')}, ${statusCounts.active.toLocaleString()} active, ${(
            overview?.scans.today ?? 0
          ).toLocaleString()} scans today.`;

  const requestSummary = `Ask for more printed cards${
    displayName ? ` for ${displayName}` : ''
  }. Your admin reviews each request before cards are assigned.`;

  const cardsCaption = loadingValue
    ? 'Loading your cards…'
    : linksUnavailable
      ? 'Your cards could not be loaded.'
      : `${filteredLinks.length.toLocaleString()} of ${links.length.toLocaleString()} shown`;

  const requestCaption = loadingValue
    ? 'Loading…'
    : requestsUnavailable
      ? 'Unavailable'
      : `${requests.length.toLocaleString()} ${
          requests.length === 1 ? 'request' : 'requests'
        }${pendingReqCount > 0 ? ` · ${pendingReqCount} pending` : ''}`;

  const copiedItem = copiedId === null ? null : links.find((item) => item.id === copiedId);

  const renderCardsSection = () => (
    <section
      aria-labelledby="portal-cards-title"
      aria-busy={loadingValue}
      className="cp-group ui-group"
    >
      <div className="cp-group-head">
        <div className="cp-group-heading">
          <h2 id="portal-cards-title" className="cp-group-title">
            Cards
          </h2>
          <p className="cp-group-sub">Every printed code assigned to you and where it points.</p>
        </div>
        <div className="cp-group-meta">
          <span className="cp-showing tabular-nums">{cardsCaption}</span>
        </div>
      </div>

      <div className="cp-cards-tools">
        <SegmentedControl
          options={statusTabs}
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter cards by status"
          size="sm"
          className="cp-status-filter"
        />
        <Search
          className="cp-card-search"
          value={search}
          onChange={setSearch}
          label="Search your cards"
          placeholder="Search code, name, destination…"
        />
      </div>

      {selectedLinks.length > 0 && (
        <div className="cp-selection" role="region" aria-label="Selected card actions">
          <span className="cp-selection-count tabular-nums">
            <strong>{selectedLinks.length}</strong> selected
          </span>
          <div className="cp-selection-actions">
            {filteredLinks.length > selectedLinks.length && (
              <button
                type="button"
                className="cp-text-button"
                onClick={() => setSelectedIds(new Set(filteredLinks.map((item) => item.id)))}
              >
                Select all {filteredLinks.length}
              </button>
            )}
            <button
              type="button"
              className="cp-text-button"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDownloadModalOpen(true)}
            >
              <Download size={15} strokeWidth={1.8} aria-hidden="true" />
              Download cards
            </Button>
          </div>
        </div>
      )}

      {loadingValue ? (
        <div className="cp-card-skeletons" aria-busy="true">
          <span className="sr-only">Loading your cards</span>
          <span className="skeleton cp-skeleton-selectall" aria-hidden="true" />
          {[0, 1, 2, 3, 4].map((row) => (
            <span key={row} className="skeleton cp-skeleton-row" aria-hidden="true" />
          ))}
        </div>
      ) : linksUnavailable ? (
        <QuietEmpty
          icon={<CircleAlert size={22} strokeWidth={1.8} />}
          title="Cards could not be loaded"
          action={
            <Button variant="secondary" size="sm" onClick={retryLoad}>
              Try again
            </Button>
          }
        >
          Check the error above, then try again.
        </QuietEmpty>
      ) : filteredLinks.length === 0 ? (
        <QuietEmpty
          icon={links.length === 0 ? <QrCode size={22} strokeWidth={1.8} /> : <SearchX size={22} strokeWidth={1.8} />}
          title={links.length === 0 ? 'No cards assigned yet' : 'No cards match these filters'}
          action={
            links.length === 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goToSection('requests')}
              >
                <Send size={15} strokeWidth={1.8} aria-hidden="true" />
                Request cards
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            )
          }
        >
          {links.length === 0
            ? 'Request cards to get printed codes for your business.'
            : 'Try a different search or status, or reset both to see every card.'}
        </QuietEmpty>
      ) : (
        <>
          <div className="cp-selectall">
            <Checkbox
              checked={allFilteredSelected}
              onChange={toggleAllFiltered}
              className="cp-selectall-check"
            >
              Select all ({filteredLinks.length})
            </Checkbox>
            <span className="cp-selectall-hint">Select to download</span>
          </div>

          <ul className="cp-card-list" aria-label="Assigned cards">
            {filteredLinks.map((item) => {
              const isSelected = selectedIds.has(item.id);
              return (
                <li
                  key={item.id}
                  className="cp-card-row"
                  data-selected={isSelected ? 'true' : undefined}
                >
                  <Checkbox
                    checked={isSelected}
                    onChange={() => toggleRowSelection(item.id)}
                    ariaLabel={`Select card ${item.code}`}
                    className="cp-row-check"
                  />

                  <button
                    type="button"
                    className="cp-card-main"
                    onClick={() => setInspectingId(item.id)}
                    aria-label={`Inspect card ${item.code}, ${item.status}`}
                  >
                    <span className="cp-card-top">
                      <span className="cp-code">{item.code}</span>
                      <span className="cp-card-label">{item.label ?? 'Untitled card'}</span>
                      <span className="cp-card-status">
                        <StatusText status={item.status} />
                      </span>
                    </span>
                    <span className="cp-card-meta">
                      <span className="cp-destination" title={destinationTitle(item)}>
                        {destinationText(item)}
                      </span>
                      <span className="cp-scans tabular-nums">
                        {item.scan_count.toLocaleString()}{' '}
                        {item.scan_count === 1 ? 'scan' : 'scans'}
                      </span>
                      <ChevronRight
                        className="cp-chevron"
                        size={16}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="cp-table-wrap">
            <table className="cp-table">
              <caption className="sr-only">Assigned cards</caption>
              <thead>
                <tr>
                  <th scope="col" className="cp-col-check">
                    <Checkbox
                      checked={allFilteredSelected}
                      onChange={toggleAllFiltered}
                      ariaLabel="Select all cards in this view"
                    />
                  </th>
                  <th scope="col">Card</th>
                  <th scope="col" className="cp-col-status">
                    Status
                  </th>
                  <th scope="col" className="cp-col-scans">
                    Scans
                  </th>
                  <th scope="col" className="cp-col-lastscan">
                    Last scan
                  </th>
                  <th scope="col" className="cp-col-actions">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredLinks.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  const copied = copiedId === item.id;
                  return (
                    <tr
                      key={item.id}
                      data-selected={isSelected ? 'true' : undefined}
                      onClick={() => setInspectingId(item.id)}
                    >
                      <td className="cp-col-check" onClick={(event) => event.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onChange={() => toggleRowSelection(item.id)}
                          ariaLabel={`Select card ${item.code}`}
                        />
                      </td>
                      <td>
                        <div className="cp-table-identity">
                          <span className="cp-code">{item.code}</span>
                          <span className="cp-card-label">{item.label ?? 'Untitled card'}</span>
                        </div>
                        <span className="cp-table-destination" title={destinationTitle(item)}>
                          {tableDestination(item)}
                        </span>
                      </td>
                      <td className="cp-col-status">
                        <StatusText status={item.status} />
                      </td>
                      <td className="cp-col-scans cp-table-scans">
                        {item.scan_count.toLocaleString()}
                      </td>
                      <td className="cp-col-lastscan cp-table-date">{lastScanText(item)}</td>
                      <td
                        className="cp-col-actions cp-table-actions"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="cp-actions">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="cp-table-icon-button"
                            aria-label={`Copy redirect URL for ${item.code}`}
                            title="Copy redirect URL"
                            onClick={(event) => void handleCopyRedirect(event, item)}
                          >
                            {copied ? (
                              <Check size={15} strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
                            )}
                          </Button>
                          <a
                            href={`/q/${encodeURIComponent(item.code)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Test redirect for ${item.code}`}
                            title="Test redirect"
                            className={buttonClass({
                              variant: 'ghost',
                              size: 'icon',
                              className: 'cp-table-icon-button',
                            })}
                          >
                            <ExternalLink size={15} strokeWidth={1.8} aria-hidden="true" />
                          </a>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="cp-inspect-button"
                            onClick={() => setInspectingId(item.id)}
                            aria-label={`Inspect card ${item.code}`}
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
  );

  const renderRequestsSection = () => (
    <>
      <section className="cp-group ui-group" aria-labelledby="portal-request-title">
        <div className="cp-group-head">
          <div className="cp-group-heading">
            <h2 id="portal-request-title" className="cp-group-title">
              New request
            </h2>
            <p className="cp-group-sub">Submitted requests appear in the history below.</p>
          </div>
        </div>

        <form className="cp-request-form" onSubmit={handleSubmitRequest} noValidate>
          <div className="cp-form-grid">
            <div className="cp-form-field">
              <p className="cp-label" id="portal-count-label">
                Cards requested
              </p>
              <RollingCounter
                value={Number.isInteger(Number(reqCount)) ? Number(reqCount) : 10}
                onChange={(next) => setReqCount(String(next))}
                start={10}
                min={1}
                max={500}
                label="Cards requested"
                corner={10}
              />
              <p className="cp-hint">Between 1 and 500.</p>
            </div>

            <div className="cp-form-field">
              <label htmlFor="portal-request-note" className="cp-label">
                Note <span className="cp-label-optional">(optional)</span>
              </label>
              <textarea
                id="portal-request-note"
                rows={3}
                value={reqNote}
                onChange={(event) => setReqNote(event.target.value)}
                placeholder="e.g. Opening a second location next week — need 10 review cards."
                maxLength={300}
                className="cp-textarea"
                aria-describedby="portal-note-hint"
              />
              <p className="cp-hint" id="portal-note-hint">
                Timing, delivery details, or anything your admin should know.
              </p>
            </div>
          </div>

          {reqError && (
            <p className="cp-form-error" role="alert">
              {reqError}
            </p>
          )}

          {reqSuccess && (
            <div key={reqSuccess} className="cp-request-success" role="status">
              <span className="cp-success-icon" aria-hidden="true">
                <Check size={15} strokeWidth={2.2} />
              </span>
              <div className="cp-success-copy">
                <p className="cp-success-title">Request sent</p>
                <p className="cp-success-text">{reqSuccess}</p>
              </div>
            </div>
          )}

          <div className="cp-form-actions">
            <p className="cp-form-note">Requests stay pending until an admin reviews them.</p>
            <Button
              type="submit"
              variant="primary"
              disabled={submittingReq}
              aria-busy={submittingReq || undefined}
              className="cp-submit"
            >
              {submittingReq ? (
                <LoaderCircle className="cp-spin" size={16} aria-hidden="true" />
              ) : (
                <Send size={16} strokeWidth={1.8} aria-hidden="true" />
              )}
              {submittingReq ? 'Sending…' : 'Send request'}
            </Button>
          </div>
        </form>
      </section>

      <section
        className="cp-group ui-group"
        aria-labelledby="portal-history-title"
        aria-busy={loadingValue}
      >
        <div className="cp-group-head">
          <div className="cp-group-heading">
            <h2 id="portal-history-title" className="cp-group-title">
              Request history
            </h2>
            <p className="cp-group-sub">Newest first.</p>
          </div>
          <div className="cp-group-meta">
            <span className="cp-showing tabular-nums">{requestCaption}</span>
          </div>
        </div>

        {loadingValue ? (
          <div className="cp-request-skeletons" aria-busy="true">
            <span className="sr-only">Loading request history</span>
            {[0, 1, 2].map((row) => (
              <span key={row} className="skeleton cp-request-skeleton" aria-hidden="true" />
            ))}
          </div>
        ) : requestsUnavailable ? (
          <QuietEmpty
            icon={<CircleAlert size={22} strokeWidth={1.8} />}
            title="Request history could not be loaded"
            action={
              <Button variant="secondary" size="sm" onClick={retryLoad}>
                Try again
              </Button>
            }
          >
            Check the error above, then try again.
          </QuietEmpty>
        ) : sortedRequests.length === 0 ? (
          <QuietEmpty icon={<Inbox size={22} strokeWidth={1.8} />} title="No requests yet">
            Requests you send will appear here with their status and dates.
          </QuietEmpty>
        ) : (
          <ul className="cp-request-list" aria-label="Your request history">
            {sortedRequests.map((request) => {
              const meta = REQUEST_STATUS_META[request.status];
              return (
                <li key={request.id} className="cp-request-row">
                  <div className="cp-request-main">
                    <p className="cp-request-title tabular-nums">
                      {countLabel(request.requested_count, 'card', 'cards')} requested
                    </p>
                    <p className="cp-request-dates tabular-nums">
                      <span>
                        Submitted{' '}
                        <time dateTime={request.created_at}>
                          {formatDateTime(request.created_at)}
                        </time>
                      </span>
                      {request.reviewed_at && (
                        <span>
                          Reviewed{' '}
                          <time dateTime={request.reviewed_at}>
                            {formatDateTime(request.reviewed_at)}
                          </time>
                        </span>
                      )}
                    </p>
                    {request.client_note && (
                      <p className="cp-request-note">
                        <span className="cp-request-note-label">Your note:</span>{' '}
                        {request.client_note}
                      </p>
                    )}
                    {request.admin_note && (
                      <p className="cp-request-admin">
                        <span className="cp-request-note-label">Admin response:</span>{' '}
                        {request.admin_note}
                      </p>
                    )}
                  </div>
                  <div className="cp-request-side">
                    <Badge tone={meta.tone} dot>
                      {meta.label}
                    </Badge>
                    {request.status === 'approved' && (
                      <span className="cp-request-granted tabular-nums">
                        {(request.approved_count ?? request.requested_count).toLocaleString()}{' '}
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
  );

  return (
    <AppShell
      role="client"
      brandHref="/portal"
      accountEmail={clientEmail}
      onLogout={onLogout}
      navGroups={navGroups}
      breadcrumbs={[{ label: 'Portal' }, { label: currentSectionLabel }]}
      primaryAction={
        section === 'qrs' ? (
          <Button
            variant="primary"
            size="sm"
            className="cp-toolbar-action"
            onClick={() => goToSection('requests')}
          >
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span className="cp-toolbar-action-long">Request cards</span>
            <span className="cp-toolbar-action-short">Request</span>
          </Button>
        ) : undefined
      }
    >
      <div className="cp-root">
        <PageHeader
          title={
            <span
              key={section}
              className="cp-title-swap"
              data-animate={sectionSwitched ? 'true' : undefined}
            >
              {currentSectionLabel}
            </span>
          }
          description={
            <span
              key={section}
              className="cp-desc-swap"
              data-animate={sectionSwitched ? 'true' : undefined}
            >
              {section === 'qrs' ? cardsSummary : requestSummary}
            </span>
          }
        />

        {error && (
          <div className="cp-banner cp-banner-negative" role="alert">
            <CircleAlert
              className="cp-banner-icon"
              size={17}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="cp-banner-copy">
              <p>{error}</p>
              <p className="cp-banner-hint">Refresh the page to try again.</p>
            </div>
            <Button variant="secondary" size="sm" className="cp-banner-action" onClick={retryLoad}>
              Try again
            </Button>
          </div>
        )}

        {downloadNotice && (
          <div className="cp-banner cp-banner-positive" role="status">
            <Check className="cp-banner-icon" size={17} strokeWidth={2} aria-hidden="true" />
            <p className="cp-banner-text">{downloadNotice}</p>
            <button
              type="button"
              className="cp-banner-dismiss"
              onClick={() => setDownloadNotice(null)}
              aria-label="Dismiss notice"
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}

        <section aria-label="Card summary" aria-busy={loadingValue} className="cp-kpis ui-group">
          <div className="cp-kpi">
            <p className="cp-kpi-label">Assigned cards</p>
            <p className="cp-kpi-value">
              {loadingValue ? (
                <span className="skeleton cp-kpi-skeleton" aria-hidden="true" />
              ) : linksUnavailable ? (
                <span className="cp-kpi-na">—</span>
              ) : (
                <RollingStat
                  value={statusCounts.all}
                  animateOnMount
                  ariaLabel="Assigned cards"
                />
              )}
            </p>
            <p className="cp-kpi-note">
              {loadingValue ? (
                <span className="skeleton cp-kpi-note-skeleton" aria-hidden="true" />
              ) : linksUnavailable ? (
                'Unavailable'
              ) : (
                `${statusCounts.disabled.toLocaleString()} disabled`
              )}
            </p>
            {loadingValue ? (
              <span className="cp-kpi-mix-skeleton" aria-hidden="true">
                <span className="skeleton" />
              </span>
            ) : !linksUnavailable && statusCounts.all > 0 ? (
              <CardMixBar
                className="cp-kpi-mix"
                counts={{
                  active: statusCounts.active,
                  unassigned: statusCounts.unassigned,
                  disabled: statusCounts.disabled,
                }}
                total={statusCounts.all}
              />
            ) : null}
          </div>

          <div className="cp-kpi">
            <p className="cp-kpi-label">Active</p>
            <p className="cp-kpi-value">
              {loadingValue ? (
                <span className="skeleton cp-kpi-skeleton" aria-hidden="true" />
              ) : linksUnavailable ? (
                <span className="cp-kpi-na">—</span>
              ) : (
                <RollingStat
                  value={statusCounts.active}
                  animateOnMount
                  ariaLabel="Active cards"
                />
              )}
            </p>
            <p className="cp-kpi-note">
              {loadingValue ? (
                <span className="skeleton cp-kpi-note-skeleton" aria-hidden="true" />
              ) : linksUnavailable ? (
                'Unavailable'
              ) : (
                `${statusCounts.unassigned.toLocaleString()} unassigned`
              )}
            </p>
          </div>

          <div className="cp-kpi">
            <p className="cp-kpi-label">Scans today</p>
            <p className="cp-kpi-value">
              {loadingValue ? (
                <span className="skeleton cp-kpi-skeleton" aria-hidden="true" />
              ) : scansUnavailable ? (
                <span className="cp-kpi-na">—</span>
              ) : (
                <RollingStat
                  value={overview?.scans.today ?? 0}
                  animateOnMount
                  ariaLabel="Scans today"
                />
              )}
            </p>
            <p className="cp-kpi-note">
              {loadingValue ? (
                <span className="skeleton cp-kpi-note-skeleton" aria-hidden="true" />
              ) : scansUnavailable ? (
                'Unavailable'
              ) : (
                `${(overview?.scans.total ?? 0).toLocaleString()} all time`
              )}
            </p>
          </div>

          <div className="cp-kpi">
            <p className="cp-kpi-label">30-day scans</p>
            <p className="cp-kpi-value">
              {loadingValue ? (
                <span className="skeleton cp-kpi-skeleton" aria-hidden="true" />
              ) : scansUnavailable ? (
                <span className="cp-kpi-na">—</span>
              ) : (
                <RollingStat
                  value={overview?.scans.last30Days ?? 0}
                  animateOnMount
                  ariaLabel="30-day scans"
                />
              )}
            </p>
            <p className="cp-kpi-note">
              {loadingValue ? (
                <span className="skeleton cp-kpi-note-skeleton" aria-hidden="true" />
              ) : scansUnavailable ? (
                'Unavailable'
              ) : (
                `${(overview?.scans.last7Days ?? 0).toLocaleString()} in the last 7 days`
              )}
            </p>
          </div>
        </section>

        <div className="cp-chart-slot" hidden={section !== 'qrs'}>
          {loadingValue ? (
            <div className="cp-chart-skeleton ui-group" aria-busy="true">
              <span className="sr-only">Loading scan activity</span>
              <div className="cp-chart-skeleton-head">
                <div className="cp-chart-skeleton-heading">
                  <span className="skeleton cp-chart-skeleton-title" aria-hidden="true" />
                  <span className="skeleton cp-chart-skeleton-sub" aria-hidden="true" />
                </div>
                <span className="skeleton cp-chart-skeleton-summary" aria-hidden="true" />
              </div>
              <div className="cp-chart-skeleton-body">
                <span className="skeleton cp-chart-skeleton-plot" aria-hidden="true" />
              </div>
            </div>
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
        </div>

        <div
          key={section}
          className="cp-section"
          data-animate={sectionSwitched ? 'true' : undefined}
        >
          {section === 'qrs' ? renderCardsSection() : renderRequestsSection()}
        </div>

        <span className="sr-only" role="status" aria-live="polite">
          {currentSectionLabel} section
        </span>

        <span className="sr-only" role="status" aria-live="polite">
          {copiedItem ? `Copied redirect URL for ${copiedItem.code}` : ''}
        </span>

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
          onSuccess={(message) => {
            setDownloadNotice(message);
            setSelectedIds(new Set());
          }}
        />
      </div>
    </AppShell>
  );
}
