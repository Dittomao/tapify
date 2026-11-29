import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { validateDestinationUrl, type QrStatus } from '@tapify/core';
import { api, type QrDetailWithOrigin } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Link } from '../lib/router';
import { QrPreviewCard } from '../components/QrPreviewCard';
import { ScanChart } from '../components/ScanChart';
import { StatusText } from '../components/StatusText';

interface QrDetailPageProps {
  qrId: number;
}

export function QrDetailPage({ qrId }: QrDetailPageProps) {
  const [detail, setDetail] = useState<QrDetailWithOrigin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [serial, setSerial] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const hydrate = useCallback((res: QrDetailWithOrigin) => {
    setDetail(res);
    setLabel(res.qr.label ?? '');
    setSerial(res.qr.serial ?? '');
    setDestinationUrl(res.qr.destination_url ?? '');
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getQrDetail(qrId);
      hydrate(res);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load QR details.');
    } finally {
      setLoading(false);
    }
  }, [qrId, hydrate]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
      setFeedback({ type: 'error', message: urlCheck.error ?? 'Invalid destination URL.' });
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateQr(qrId, {
        label,
        serial,
        destinationUrl,
      });
      hydrate(updated);
      setFeedback({
        type: 'success',
        message: 'Mapping saved. The next scan of this QR uses the updated destination immediately.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (target: QrStatus) => {
    setFeedback(null);
    setStatusBusy(true);
    try {
      const updated = await api.updateQrStatus(qrId, target);
      hydrate(updated);
      setConfirmReset(false);
      const labels: Record<QrStatus, string> = {
        active: 'QR code is now Active and redirecting visitors.',
        disabled: 'QR code is now Disabled. Visitors see a neutral inactive page.',
        unassigned: 'QR code reset to Unassigned. Next scan opens first-scan activation.',
      };
      setFeedback({ type: 'success', message: labels[target] });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setStatusBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center max-w-lg mx-auto">
        <h1 className="text-lg font-semibold text-slate-900">QR Code Unavailable</h1>
        <p className="text-sm text-slate-600 mt-1.5">{loadError ?? 'Record not found.'}</p>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 mt-5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Overview
        </Link>
      </div>
    );
  }

  const { qr, analytics, changes, publicBaseUrl } = detail;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
            <span className="font-mono font-semibold text-slate-900 text-sm">{qr.code}</span>
            {qr.serial && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{qr.serial}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <StatusText status={qr.status} />
            <span aria-hidden="true">·</span>
            <span>Created {formatDateTime(qr.created_at)}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight break-words">
            {qr.label ?? `QR Card ${qr.code}`}
          </h1>
        </div>

        <Link
          to="/admin/manage"
          className="self-start inline-flex items-center gap-1.5 px-3 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All QR Codes
        </Link>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`text-sm rounded-md px-4 py-3 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left column: Destination editor, lifecycle controls, analytics, audit history */}
        <div className="lg:col-span-7 space-y-5 sm:space-y-6">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-6 space-y-4"
            noValidate
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Destination &amp; Metadata</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Changes take effect on the very next scan via 302 no-store redirect.
              </p>
            </div>

            <div>
              <label
                htmlFor="detail-destination"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Destination URL (one link per QR)
              </label>
              <input
                id="detail-destination"
                type="url"
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
              {urlCheck && !urlCheck.valid && (
                <p className="text-xs text-red-600 mt-1" role="alert">
                  {urlCheck.error}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="detail-label"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Label
                </label>
                <input
                  id="detail-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Business or placement name"
                  maxLength={120}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="detail-serial"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Serial number
                </label>
                <input
                  id="detail-serial"
                  type="text"
                  value={serial}
                  onChange={(e) => setSerial(e.target.value)}
                  placeholder="TPF-0001"
                  maxLength={40}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving
                  ? 'Saving…'
                  : qr.status === 'unassigned' && destinationUrl.trim()
                    ? 'Save & Activate'
                    : 'Save Changes'}
              </button>
              {qr.status === 'unassigned' && (
                <Link
                  to={`/activate/${qr.code}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Open First-Scan Page
                </Link>
              )}
            </div>
          </form>

          {/* Status Governance (Disable / Re-enable / Reset — Never Delete) */}
          <section
            aria-label="Card status controls"
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-6"
          >
            <h2 className="text-sm font-semibold text-slate-900">Card Status</h2>
            <p className="text-xs text-slate-500 mt-1">
              Printed cards exist in the physical world, so QR records are never deleted. Disable a
              card to pause forwarding or reset it back to unassigned.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {qr.status === 'active' && (
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange('disabled')}
                  className="px-3.5 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-red-700 bg-white border border-red-300 rounded-md hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Disable QR
                </button>
              )}

              {qr.status === 'disabled' && (
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange('active')}
                  className="px-3.5 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Re-enable QR
                </button>
              )}

              {qr.status !== 'unassigned' && !confirmReset && (
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => setConfirmReset(true)}
                  className="px-3.5 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Reset to Unassigned
                </button>
              )}

              {confirmReset && (
                <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-200 rounded-md p-3 sm:px-3 sm:py-2">
                  <span className="text-xs text-amber-900 w-full sm:w-auto">
                    Clear destination and return to first-scan setup?
                  </span>
                  <button
                    type="button"
                    disabled={statusBusy}
                    onClick={() => handleStatusChange('unassigned')}
                    className="px-3 min-h-[38px] sm:min-h-[30px] text-xs font-medium text-white bg-amber-700 rounded hover:bg-amber-800 cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 min-h-[38px] sm:min-h-[30px] text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {qr.status === 'unassigned' && (
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => handleStatusChange('disabled')}
                  className="px-3.5 min-h-[42px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Mark Disabled
                </button>
              )}
            </div>
          </section>

          {/* Per-QR Analytics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs text-slate-500">Total Scans</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.total.toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs text-slate-500">Today</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.today.toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs text-slate-500">Last 7 Days</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.last7Days.toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs text-slate-500">Last Scan</p>
              <p className="text-xs font-medium tabular-nums text-slate-800 mt-2">
                {formatDateTime(qr.last_scan_at)}
              </p>
            </div>
          </div>

          <ScanChart
            data={analytics.daily}
            title="Daily Scans for This Card"
            subtitle="One daily aggregate row per QR code (last 14 days)"
          />

          {/* Audit Trail */}
          <section
            aria-label="Destination change history"
            className="bg-white border border-slate-200 rounded-lg"
          >
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Destination Change History</h2>
            </div>

            {changes.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No destination changes recorded yet for this card.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {changes.map((ch) => (
                  <li key={ch.id} className="p-4 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                      <span>{ch.changed_by ?? 'admin'}</span>
                      <span className="font-mono tabular-nums">
                        {formatDateTime(ch.changed_at)}
                      </span>
                    </div>
                    <p className="font-mono text-slate-800 break-all">
                      <span className="text-slate-400">{ch.old_url ?? 'Unassigned'}</span>
                      <span className="mx-2 text-slate-400">→</span>
                      <span>{ch.new_url ?? 'Cleared (Unassigned)'}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right column: Printable QR preview & download */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <QrPreviewCard
            qrId={qr.id}
            code={qr.code}
            serial={qr.serial}
            baseUrl={publicBaseUrl}
            showDownloads={true}
          />
        </div>
      </div>
    </div>
  );
}
