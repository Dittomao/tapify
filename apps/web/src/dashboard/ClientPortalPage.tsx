import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Inbox,
  LogOut,
  Menu,
  QrCode,
  Search,
  Send,
  TableProperties,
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
import { StatusText } from '../components/StatusText';
import { ScanChart } from '../components/ScanChart';
import { QrInspectorDrawer } from '../components/QrInspectorDrawer';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';

interface ClientPortalPageProps {
  clientName: string | null;
  clientEmail: string | null;
  onLogout: () => Promise<void>;
}

export function ClientPortalPage({
  clientName,
  clientEmail,
  onLogout,
}: ClientPortalPageProps) {
  const [section, setSection] = useState<'qrs' | 'requests'>('qrs');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<ClientOverviewResponse | null>(null);
  const [links, setLinks] = useState<QrLink[]>([]);
  const [requests, setRequests] = useState<QrRequestRecord[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, selection & inspector
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QrStatus | 'all'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Request more QRs form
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
        (item.destination_url ?? '').toLowerCase().includes(term)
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
        `Request for ${parsed} QR ${parsed === 1 ? 'code' : 'codes'} submitted. Your administrator will review and assign your batch.`
      );
      setReqNote('');
      await loadPortalData();
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const displayName = overview?.client?.name ?? clientName ?? 'Client Portal';

  const navItems = [
    {
      id: 'qrs' as const,
      label: 'My QR Codes',
      shortLabel: 'My QRs',
      icon: TableProperties,
    },
    {
      id: 'requests' as const,
      label: 'Request More QRs',
      shortLabel: 'Request QRs',
      icon: Inbox,
    },
  ];

  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <div className="inline-flex items-center gap-2.5 text-slate-900 min-w-0">
          <span className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <span
              className="text-base font-bold tracking-tight block leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tapify
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5 truncate">Client Portal</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close menu"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Client portal navigation" className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 min-h-[44px] lg:min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'requests' && pendingReqCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-amber-300' : 'text-amber-700'
                  }`}
                >
                  {pendingReqCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <p className="text-xs font-medium text-slate-900 truncate" title={displayName}>
          {displayName}
        </p>
        <p className="text-[11px] font-mono text-slate-500 truncate mb-2.5" title={clientEmail ?? ''}>
          {clientEmail ?? ''}
        </p>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            void onLogout();
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-3 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        {renderSidebar()}
      </aside>

      {/* Mobile menu drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[84vw] bg-white border-r border-slate-200 h-full z-50 shadow-xl">
            {renderSidebar()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <header className="sticky top-0 z-20 h-12 lg:h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-md cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline truncate">{displayName}</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {section === 'qrs' ? 'My QR Codes' : 'Request More QRs'}
              </span>
            </div>
          </div>

          {section === 'qrs' && (
            <button
              type="button"
              onClick={() => setSection('requests')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Request More QRs</span>
            </button>
          )}
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-5 pb-24 lg:py-8 space-y-5">
          {downloadNotice && (
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900"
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
            <div role="alert" className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {section === 'qrs' ? (
            <>
              {/* Welcome & KPI Strip */}
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
                  {displayName}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Click any assigned QR card to update its destination link, check live scan analytics, or download its print card.
                </p>
              </div>

              <section aria-label="Account summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Assigned Cards</p>
                  <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
                    {statusCounts.all.toLocaleString()}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Active</p>
                  <p className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1">
                    {statusCounts.active.toLocaleString()}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Ready to Map</p>
                  <p className="text-2xl font-semibold text-amber-700 font-mono tabular-nums mt-1">
                    {statusCounts.unassigned.toLocaleString()}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Total Scans</p>
                  <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
                    {(overview?.scans.total ?? 0).toLocaleString()}
                  </p>
                </div>
              </section>

              {overview && overview.daily.length > 0 && (
                <ScanChart
                  data={overview.daily}
                  title="Your 14-Day Scan Activity"
                  subtitle={`${overview.scans.today.toLocaleString()} scans today · ${overview.scans.last7Days.toLocaleString()} in last 7 days`}
                />
              )}

              {/* Search & Filter Toolbar */}
              <section className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search your QR codes by QR ID, name, batch, or link…"
                    aria-label="Search your QR codes"
                    className="w-full pl-9 pr-3 min-h-[42px] sm:min-h-[38px] text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter your QR codes by status"
                  className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto"
                >
                  {(['all', 'active', 'unassigned', 'disabled'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === tab}
                      onClick={() => setStatusFilter(tab)}
                      className={`flex-1 md:flex-none px-2.5 min-h-[36px] sm:min-h-[30px] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        statusFilter === tab
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab === 'all'
                        ? 'All'
                        : tab === 'active'
                          ? 'Active'
                          : tab === 'unassigned'
                            ? 'Unassigned'
                            : 'Disabled'}{' '}
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        {statusCounts[tab]}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Contextual Selection Bar for Template Downloads */}
              {selectedLinks.length > 0 && (
                <div
                  role="region"
                  aria-label="Selected QR actions"
                  className="bg-slate-900 text-white rounded-lg p-3.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-semibold font-mono tabular-nums">
                      {selectedLinks.length} selected
                    </span>
                    {filteredLinks.length > selectedLinks.length && (
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set(filteredLinks.map((i) => i.id)))}
                        className="text-blue-300 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
                      >
                        Select all {filteredLinks.length}
                      </button>
                    )}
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
                    className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[38px] sm:min-h-[34px] text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Cards
                  </button>
                </div>
              )}

              {/* Assigned QRs Table / Mobile Cards */}
              <section aria-label="Your assigned QR codes" className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-3 min-w-0">
                    {filteredLinks.length > 0 && (
                      <label className="md:hidden inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleAllFiltered}
                          aria-label="Select all assigned QR codes"
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                        />
                        Select all
                      </label>
                    )}
                    <span className="font-mono tabular-nums truncate">
                      Showing {filteredLinks.length} of {links.length} assigned{' '}
                      {links.length === 1 ? 'card' : 'cards'}
                    </span>
                  </div>
                  <span className="hidden sm:inline shrink-0">Select to download or click to edit</span>
                  <span className="sm:hidden shrink-0">Tap to edit</span>
                </div>

                {loading ? (
                  <div className="p-5 space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-14 bg-slate-100 rounded-md animate-pulse" />
                    ))}
                  </div>
                ) : filteredLinks.length === 0 ? (
                  <div className="p-8 sm:p-12 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      {links.length === 0
                        ? 'No QR cards assigned to your account yet'
                        : 'No QR cards match your filter'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      {links.length === 0
                        ? 'Submit a QR request to ask your administrator for a batch of cards.'
                        : 'Try clearing your search or switching status filters.'}
                    </p>
                    {links.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setSection('requests')}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Request QR Codes
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Mobile cards */}
                    <ul className="md:hidden divide-y divide-slate-200">
                      {filteredLinks.map((item) => {
                        const host = extractDestinationHost(item.destination_url);
                        const isChecked = selectedIds.has(item.id);
                        return (
                          <li
                            key={item.id}
                            className={`p-3.5 transition-colors ${isChecked ? 'bg-slate-50' : 'bg-white'}`}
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
                                  className="w-full text-left space-y-1 cursor-pointer"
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
                                  <p className="text-xs font-mono text-slate-600 truncate">
                                    {item.destination_url
                                      ? host ?? truncateUrl(item.destination_url, 40)
                                      : 'Tap Edit to set destination link'}
                                  </p>
                                </button>
                                <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono tabular-nums text-slate-500">
                                    {item.scan_count.toLocaleString()} scans
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => void handleCopyRedirect(e, item)}
                                      aria-label={`Copy redirect URL for ${item.code}`}
                                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-600 bg-white border border-slate-200 rounded-md cursor-pointer"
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
                                      className="px-3 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <th className="py-2.5 pl-4 pr-2 w-10">
                              <input
                                type="checkbox"
                                checked={allFilteredSelected}
                                onChange={toggleAllFiltered}
                                aria-label="Select all assigned QR codes"
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                              />
                            </th>
                            <th className="py-2.5 px-3">QR ID</th>
                            <th className="py-2.5 px-3">Card Name</th>
                            <th className="py-2.5 px-3">Destination URL</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Scans</th>
                            <th className="py-2.5 px-3">Last Scan</th>
                            <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredLinks.map((item) => {
                            const isChecked = selectedIds.has(item.id);
                            return (
                              <tr
                                key={item.id}
                                onClick={() => setInspectingId(item.id)}
                                className={`transition-colors cursor-pointer ${
                                  isChecked ? 'bg-slate-50' : 'hover:bg-slate-50/80'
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
                                  <div className="font-mono font-semibold text-xs text-slate-900">
                                    {item.code}
                                  </div>
                                  {item.batch_name && (
                                    <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[160px]" title={item.batch_name}>
                                      {item.batch_name}
                                    </div>
                                  )}
                                </td>
                              <td className="py-3 px-3 max-w-[200px] truncate font-medium text-slate-900">
                                {item.label ?? 'Untitled card'}
                              </td>
                              <td className="py-3 px-3 max-w-[260px]">
                                {item.destination_url ? (
                                  <span
                                    className="font-mono text-xs text-slate-700 truncate block"
                                    title={item.destination_url}
                                  >
                                    {truncateUrl(item.destination_url, 42)}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400">Not mapped yet</span>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <StatusText status={item.status} />
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                                {item.scan_count.toLocaleString()}
                              </td>
                              <td className="py-3 px-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                {formatDateTime(item.last_scan_at)}
                              </td>
                              <td
                                className="py-3 pl-3 pr-4 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => void handleCopyRedirect(e, item)}
                                    title="Copy redirect URL"
                                    aria-label={`Copy redirect URL for ${item.code}`}
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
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
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                                  >
                                    Edit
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
              </section>
            </>
          ) : (
            /* REQUEST MORE QR CODES VIEW */
            <>
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
                  Request More QR Codes
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Need additional physical cards or QR slots? Send a request and your administrator will approve and allocate them directly into your portal.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <form
                  onSubmit={handleSubmitRequest}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                  noValidate
                >
                  <h2 className="text-sm font-semibold text-slate-900">New Allocation Request</h2>

                  <div>
                    <label htmlFor="portal-req-count" className="block text-xs font-medium text-slate-700 mb-1">
                      How many QR codes do you need?
                    </label>
                    <input
                      id="portal-req-count"
                      type="number"
                      min={1}
                      max={500}
                      required
                      value={reqCount}
                      onChange={(e) => setReqCount(e.target.value)}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="portal-req-note" className="block text-xs font-medium text-slate-700 mb-1">
                      Note for administrator (optional)
                    </label>
                    <textarea
                      id="portal-req-note"
                      rows={3}
                      value={reqNote}
                      onChange={(e) => setReqNote(e.target.value)}
                      placeholder="e.g. Opening a second location next week — need 10 Google review cards."
                      maxLength={300}
                      className="w-full px-3 py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>

                  {reqError && (
                    <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                      {reqError}
                    </p>
                  )}

                  {reqSuccess && (
                    <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                      {reqSuccess}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingReq}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submittingReq ? 'Submitting…' : 'Submit QR Request'}
                  </button>
                </form>

                <section
                  aria-label="Your request history"
                  className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">Your Requests</h2>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {requests.length} total
                    </span>
                  </div>

                  {requests.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      You have not submitted any QR code requests yet.
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-200">
                      {requests.map((req) => (
                        <li key={req.id} className="p-4 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              Requested{' '}
                              <span className="font-mono font-semibold tabular-nums">
                                {req.requested_count}
                              </span>{' '}
                              QR {req.requested_count === 1 ? 'code' : 'codes'}
                            </span>
                            {req.status === 'pending' ? (
                              <span className="text-xs font-medium text-amber-700">Pending</span>
                            ) : req.status === 'approved' ? (
                              <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
                                Approved · {req.approved_count ?? req.requested_count} granted
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-slate-500">Declined</span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono tabular-nums text-slate-400">
                            Submitted {formatDateTime(req.created_at)}
                            {req.reviewed_at ? ` · Reviewed ${formatDateTime(req.reviewed_at)}` : ''}
                          </p>
                          {req.client_note && (
                            <p className="text-xs text-slate-600">Your note: {req.client_note}</p>
                          )}
                          {req.admin_note && (
                            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded px-2.5 py-1.5">
                              Admin response: {req.admin_note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </main>

        {/* Mobile bottom nav */}
        <nav
          aria-label="Client mobile navigation"
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-2 h-14">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                    active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'stroke-[2.25]' : ''}`} />
                  <span className="leading-none">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Scoped Client QR Inspector Drawer */}
      <QrInspectorDrawer
        qrId={inspectingId}
        mode="client"
        onClose={() => setInspectingId(null)}
        onUpdated={handleQrUpdated}
      />

      {/* Template Download Modal for Selected Cards */}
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
