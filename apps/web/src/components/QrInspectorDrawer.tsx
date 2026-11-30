import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Power,
  Printer,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  extractClientGroup,
  validateDestinationUrl,
  type QrLink,
} from '@tapify/core';
import { generateQrSvg } from '@tapify/qr';
import { api, type QrDetailWithOrigin } from '../lib/api';
import { formatDateTime, truncateUrl } from '../lib/format';
import { Link } from '../lib/router';
import {
  getCardTemplateById,
  getSavedTemplateId,
  setSavedTemplateId,
  type CardTemplateId,
} from '../lib/cardTemplates';
import {
  downloadSingleCardTemplate,
  renderCardTemplateDataUrl,
} from '../lib/cardRenderer';
import { CardTemplatePicker } from './CardTemplatePicker';
import { StatusText } from './StatusText';
import { ScanChart } from './ScanChart';

interface QrInspectorDrawerProps {
  qrId: number | null;
  onClose: () => void;
  onUpdated: (updated: QrLink) => void;
  mode?: 'admin' | 'client';
}

export function QrInspectorDrawer({
  qrId,
  onClose,
  onUpdated,
  mode = 'admin',
}: QrInspectorDrawerProps) {
  const [detail, setDetail] = useState<QrDetailWithOrigin | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [serial, setSerial] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [confirmDisable, setConfirmDisable] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copied, setCopied] = useState(false);
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [includeStamp, setIncludeStamp] = useState(true);
  const [downloadingSvg, setDownloadingSvg] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [previewUri, setPreviewUri] = useState('');

  useEffect(() => {
    if (qrId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrId, onClose]);

  useEffect(() => {
    if (qrId === null) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setSaveMessage(null);
    setSaveError(null);
    setConfirmDisable(false);

    const loader = mode === 'client' ? api.getClientQrDetail(qrId) : api.getQrDetail(qrId);
    loader
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        setLabel(res.qr.label ?? '');
        setSerial(res.qr.serial ?? '');
        setDestinationUrl(res.qr.destination_url ?? '');
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load QR details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [qrId, mode]);

  const redirectUrl = useMemo(() => {
    if (!detail) return '';
    return buildRedirectUrl(detail.publicBaseUrl || window.location.origin, detail.qr.code);
  }, [detail]);

  const selectedTemplate = getCardTemplateById(templateId);

  const handleTemplateChange = (next: CardTemplateId) => {
    setTemplateId(next);
    setSavedTemplateId(next);
  };

  useEffect(() => {
    if (!detail || !redirectUrl) {
      setPreviewUri('');
      return;
    }
    let active = true;
    if (selectedTemplate) {
      const stampText = includeStamp
        ? detail.qr.serial
          ? `${detail.qr.serial} · ${detail.qr.code}`
          : detail.qr.code
        : null;
      renderCardTemplateDataUrl({
        redirectUrl,
        template: selectedTemplate,
        errorCorrectionLevel: 'Q',
        stampText,
        targetWidth: 560,
      })
        .then((url) => {
          if (active) setPreviewUri(url);
        })
        .catch(() => {
          if (active) setPreviewUri('');
        });
    } else {
      generateQrSvg(redirectUrl, {
        errorCorrectionLevel: 'Q',
        margin: 4,
        captionCode: includeStamp ? detail.qr.code : undefined,
        captionSerial: includeStamp ? detail.qr.serial : undefined,
      })
        .then((svg) => {
          if (active) setPreviewUri(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
        })
        .catch(() => {
          if (active) setPreviewUri('');
        });
    }
    return () => {
      active = false;
    };
  }, [detail, redirectUrl, selectedTemplate, includeStamp]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  if (qrId === null) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaveError(null);
    setSaveMessage(null);

    if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
      setSaveError(urlCheck.error ?? 'Destination URL must start with https://');
      return;
    }

    setSaving(true);
    try {
      const updated =
        mode === 'client'
          ? await api.updateClientQr(detail.qr.id, {
              label: label.trim(),
              destinationUrl: destinationUrl.trim(),
            })
          : await api.updateQr(detail.qr.id, {
              label: label.trim(),
              serial: serial.trim(),
              destinationUrl: destinationUrl.trim(),
            });
      setDetail(updated);
      setLabel(updated.qr.label ?? '');
      setSerial(updated.qr.serial ?? '');
      setDestinationUrl(updated.qr.destination_url ?? '');
      setSaveMessage('Changes saved live.');
      onUpdated(updated.qr);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (target: 'active' | 'disabled') => {
    if (!detail) return;
    setTogglingStatus(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const updated =
        mode === 'client'
          ? await api.updateClientQrStatus(detail.qr.id, target)
          : await api.updateQrStatus(detail.qr.id, target);
      setDetail(updated);
      setConfirmDisable(false);
      setSaveMessage(target === 'disabled' ? 'QR card disabled.' : 'QR card re-enabled.');
      onUpdated(updated.qr);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleCopy = async () => {
    if (!redirectUrl) return;
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  const handleDownloadCard = async () => {
    if (!detail || !selectedTemplate) return;
    setDownloadingCard(true);
    setSaveError(null);
    try {
      await downloadSingleCardTemplate({
        code: detail.qr.code,
        serial: detail.qr.serial,
        baseUrl: detail.publicBaseUrl || window.location.origin,
        template: selectedTemplate,
        errorCorrectionLevel: 'Q',
        includeStamp,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Print card export failed.');
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleDownloadSvg = async () => {
    if (!detail) return;
    setDownloadingSvg(true);
    try {
      const baseName = `${detail.qr.serial ? `${detail.qr.serial}_` : ''}${detail.qr.code}`.replace(
        /[^A-Za-z0-9._-]/g,
        '-'
      );
      if (mode === 'client') {
        await api.downloadClientSvg(detail.qr.id, `${baseName}.svg`, 'Q', includeStamp);
      } else {
        await api.downloadSvg(detail.qr.id, `${baseName}.svg`, 'Q', includeStamp);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'SVG download failed.');
    } finally {
      setDownloadingSvg(false);
    }
  };

  const clientName = detail ? extractClientGroup(detail.qr) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={detail ? `Inspect QR ${detail.qr.code}` : 'Inspect QR Code'}
    >
      <div
        className="fixed inset-0 bg-slate-900/35 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full sm:max-w-xl bg-white border-t sm:border-t-0 sm:border-l border-slate-200 h-[92dvh] sm:h-full rounded-t-2xl sm:rounded-none flex flex-col shadow-xl">
        {/* Mobile grab-handle affordance */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Drawer Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            {detail ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-mono font-bold text-slate-900 tracking-tight">
                    {detail.qr.code}
                  </h2>
                  {detail.qr.serial && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-mono text-slate-600">{detail.qr.serial}</span>
                    </>
                  )}
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <StatusText status={detail.qr.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1 truncate">
                  {clientName ? `${clientName} · ` : ''}
                  Created {formatDateTime(detail.qr.created_at)}
                </p>
              </>
            ) : (
              <h2 className="text-base font-semibold text-slate-900">Loading QR details…</h2>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] -mr-2 -mt-1 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-6">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-slate-100 rounded-md animate-pulse" />
                ))}
              </div>
              <div className="h-44 bg-slate-100 rounded-md animate-pulse" />
              <div className="h-52 bg-slate-100 rounded-md animate-pulse" />
            </div>
          ) : loadError || !detail ? (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
              {loadError ?? 'QR code not found.'}
            </div>
          ) : (
            <>
              {/* Quick Redirect Strip */}
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 sm:py-2">
                <code className="text-xs font-mono text-slate-800 truncate flex-1 min-w-0" title={redirectUrl}>
                  {redirectUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <span className="text-slate-300" aria-hidden="true">|</span>
                <a
                  href={`/q/${encodeURIComponent(detail.qr.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Test
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Per-QR Analytics Summary */}
              <section aria-label="QR analytics" className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-[11px] text-slate-500">Today</p>
                    <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                      {detail.analytics.today.toLocaleString()}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-[11px] text-slate-500">7 Days</p>
                    <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                      {detail.analytics.last7Days.toLocaleString()}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-[11px] text-slate-500">30 Days</p>
                    <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                      {detail.analytics.last30Days.toLocaleString()}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <p className="text-[11px] text-slate-500">Lifetime</p>
                    <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                      {detail.analytics.total.toLocaleString()}
                    </p>
                  </div>
                </div>

                <ScanChart
                  data={detail.analytics.daily}
                  title="14-Day Scans"
                  subtitle={`Last scan: ${formatDateTime(detail.qr.last_scan_at)}`}
                />
              </section>

              {/* Inline Quick Edit */}
              <form onSubmit={handleSave} className="pt-5 border-t border-slate-200 space-y-4" noValidate>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Edit Card &amp; Destination</h3>
                  {mode === 'admin' && (
                    <Link
                      to={`/admin/qr/${detail.qr.id}`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 py-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Full detail page
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                <div>
                  <label htmlFor="inspector-label" className="block text-xs font-medium text-slate-700 mb-1">
                    {mode === 'client' ? 'Card label' : 'Customer / Card label'}
                  </label>
                  <input
                    id="inspector-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g. Front Desk Stand"
                    maxLength={120}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {mode === 'admin' && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Tip: Use &ldquo;Customer Name — Location&rdquo; to automatically group cards by customer.
                    </p>
                  )}
                </div>

                {mode === 'admin' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="inspector-serial" className="block text-xs font-medium text-slate-700 mb-1">
                        Serial number
                      </label>
                      <input
                        id="inspector-serial"
                        type="text"
                        value={serial}
                        onChange={(e) => setSerial(e.target.value)}
                        placeholder="e.g. TPF-0005"
                        maxLength={40}
                        className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={handleDownloadSvg}
                        disabled={downloadingSvg}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {downloadingSvg ? 'Exporting…' : 'Download SVG'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs">
                    <span className="text-slate-500">Serial number</span>
                    <span className="font-mono font-medium text-slate-800">
                      {detail.qr.serial ?? `#${detail.qr.id}`}
                    </span>
                  </div>
                )}

                <div>
                  <label htmlFor="inspector-destination" className="block text-xs font-medium text-slate-700 mb-1">
                    Destination URL (HTTPS)
                  </label>
                  <input
                    id="inspector-destination"
                    type="url"
                    value={destinationUrl}
                    onChange={(e) => setDestinationUrl(e.target.value)}
                    placeholder="https://g.page/r/your-business/review"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {urlCheck && !urlCheck.valid && (
                    <p className="text-xs text-red-600 mt-1" role="alert">
                      {urlCheck.error}
                    </p>
                  )}
                </div>

                {saveError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                    {saveError}
                  </p>
                )}

                {saveMessage && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2" role="status">
                    {saveMessage}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[38px] text-sm sm:text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>

                  {detail.qr.status === 'disabled' ? (
                    <button
                      type="button"
                      onClick={() => void handleToggleStatus('active')}
                      disabled={togglingStatus || !detail.qr.destination_url}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      {togglingStatus ? 'Updating…' : 'Re-enable Card'}
                    </button>
                  ) : !confirmDisable ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDisable(true)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      Disable Card
                    </button>
                  ) : (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus('disabled')}
                        disabled={togglingStatus}
                        className="flex-1 sm:flex-none px-3 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {togglingStatus ? 'Disabling…' : 'Confirm disable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDisable(false)}
                        className="px-3 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </form>

              {/* Print-Ready Card Template Preview & Export */}
              <section aria-label="Print card template" className="pt-5 border-t border-slate-200 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Print-Ready Card</h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {selectedTemplate ? selectedTemplate.shortName : 'Plain QR'}
                  </span>
                </div>

                <CardTemplatePicker
                  value={templateId}
                  onChange={handleTemplateChange}
                  compact
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                  <div className="sm:col-span-6 flex flex-col items-center bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {previewUri ? (
                      <img
                        src={previewUri}
                        alt={`Print card for ${detail.qr.code}`}
                        referrerPolicy="no-referrer"
                        className="w-full max-w-[220px] h-auto bg-white rounded-sm border border-slate-200/80"
                      />
                    ) : (
                      <div className="w-full max-w-[220px] aspect-square bg-slate-100 rounded-sm" />
                    )}
                  </div>

                  <div className="sm:col-span-6 space-y-2.5">
                    {selectedTemplate && (
                      <button
                        type="button"
                        onClick={handleDownloadCard}
                        disabled={downloadingCard}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {downloadingCard ? 'Rendering…' : 'Download Print Card'}
                      </button>
                    )}

                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none py-1">
                      <input
                        type="checkbox"
                        checked={includeStamp}
                        onChange={(e) => setIncludeStamp(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 w-4 h-4 shrink-0"
                      />
                      {selectedTemplate ? 'Stamp serial & code on card' : 'Print code caption'}
                    </label>

                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      disabled={downloadingSvg}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingSvg ? 'Exporting…' : 'Download QR SVG'}
                    </button>

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <h4 className="text-xs font-semibold text-slate-900">Recent Changes</h4>
                      {detail.changes.length === 0 ? (
                        <p className="text-xs text-slate-500">No destination changes recorded yet.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100 text-xs">
                          {detail.changes.slice(0, 3).map((ch) => (
                            <li key={ch.id} className="py-1.5 first:pt-0">
                              <p className="font-mono text-slate-800 truncate" title={ch.new_url ?? 'Cleared'}>
                                {ch.new_url ? truncateUrl(ch.new_url, 28) : 'Destination cleared'}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {formatDateTime(ch.changed_at)} · {ch.changed_by ?? 'admin'}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
