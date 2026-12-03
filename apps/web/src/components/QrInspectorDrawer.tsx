import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Power,
  Printer,
  Trash2,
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
import { LabelInput } from './ui/LabelInput';
import { Switch } from './ui/Switch';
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
import { RedirectRoute } from './RedirectRoute';
import { Button } from './ui/Button';
import { ExpandButton } from './ui/ExpandButton';
import { Generate } from './Generate';

interface QrInspectorDrawerProps {
  qrId: number | null;
  onClose: () => void;
  onUpdated: (updated: QrLink) => void;
  /** Admin-only permanent delete; the parent owns the typed-code dialog. */
  onRequestDelete?: (qr: QrLink) => void;
  mode?: 'admin' | 'client';
}

export function QrInspectorDrawer({
  qrId,
  onClose,
  onUpdated,
  onRequestDelete,
  mode = 'admin',
}: QrInspectorDrawerProps) {
  const [detail, setDetail] = useState<QrDetailWithOrigin | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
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

  const shareUrl = useMemo(() => {
    if (!detail) return '';
    if (detail.qr.destination_type !== 'profile') return redirectUrl;
    const base = (detail.publicBaseUrl || window.location.origin).replace(/\/+$/, '');
    return `${base}/p/${encodeURIComponent(detail.qr.code)}`;
  }, [detail, redirectUrl]);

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
      const stampText = includeStamp ? detail.qr.code : null;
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
          : detail.qr.destination_type === 'profile'
            ? await api.updateQr(detail.qr.id, { label: label.trim() })
            : await api.updateQr(detail.qr.id, {
                label: label.trim(),
                destinationUrl: destinationUrl.trim(),
              });
      setDetail(updated);
      setLabel(updated.qr.label ?? '');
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
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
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
        serial: null,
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
      const baseName = detail.qr.code.replace(/[^A-Za-z0-9._-]/g, '-');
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
      className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label={detail ? `Inspect QR ${detail.qr.code}` : 'Inspect QR code'}
    >
      <div className="fixed inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />

      <aside className="relative z-10 flex h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-surface sm:h-full sm:max-w-xl sm:rounded-none sm:border-y-0 sm:border-r-0">
        <div className="flex shrink-0 justify-center pb-0.5 pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-line-strong" />
        </div>

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            {detail ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-lg font-semibold tracking-tight text-ink">
                    {detail.qr.code}
                  </h2>
                  <StatusText status={detail.qr.status} />
                  {detail.qr.batch_name && (
                    <span className="text-[12px] text-muted">
                      {detail.qr.batch_name}
                      {detail.qr.batch_id ? (
                        <span className="ml-1 font-mono text-[11px] text-faint">
                          ({detail.qr.batch_id})
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate text-[12px] text-muted">
                  {detail.qr.owner_client_name
                    ? `Client: ${detail.qr.owner_client_name} Â· `
                    : clientName
                      ? `${clientName} Â· `
                      : ''}
                  Created {formatDateTime(detail.qr.created_at)}
                </p>
              </>
            ) : (
              <h2 className="text-base font-semibold text-ink">Loading QR detailsâ€¦</h2>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="btn btn-ghost btn-icon -mr-2 -mt-1 shrink-0"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-20" />
                ))}
              </div>
              <div className="skeleton h-44" />
              <div className="skeleton h-52" />
            </div>
          ) : loadError || !detail ? (
            <div className="rounded-card border border-negative/30 bg-negative-soft p-4 text-sm text-negative-ink">
              {loadError ?? 'QR code not found.'}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <RedirectRoute
                  code={detail.qr.code}
                  destination={
                    detail.qr.destination_type === 'profile'
                      ? 'Profile page'
                      : detail.qr.destination_url
                  }
                  status={detail.qr.status}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="btn btn-secondary btn-sm"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-positive" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copied
                      ? 'Copied'
                      : detail.qr.destination_type === 'profile'
                        ? 'Copy profile link'
                        : 'Copy redirect URL'}
                  </button>
                  <a
                    href={`/q/${encodeURIComponent(detail.qr.code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm text-accent hover:text-accent-ink"
                  >
                    {detail.qr.destination_type === 'profile' ? 'Test scan' : 'Test redirect'}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  {mode === 'admin' && onRequestDelete && (
                    <ExpandButton
                      label="Delete card"
                      icon={Trash2}
                      tone="danger"
                      size={38}
                      expandWidth={124}
                      onClick={() => onRequestDelete(detail.qr)}
                      ariaLabel={`Delete QR ${detail.qr.code}`}
                      className="ml-auto"
                    />
                  )}
                </div>
              </div>

              <section aria-label="QR analytics" className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    { label: 'Today', value: detail.analytics.today },
                    { label: 'Last 7 days', value: detail.analytics.last7Days },
                    { label: 'Last 30 days', value: detail.analytics.last30Days },
                    { label: 'Lifetime', value: detail.analytics.total },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-card border border-line px-3 py-2.5">
                      <p className="text-[11px] text-muted">{stat.label}</p>
                      <p className="mt-0.5 text-lg font-medium text-ink tabular-nums">
                        {stat.value.toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>

                <ScanChart
                  data={detail.analytics.daily}
                  title="Scans, last 14 days"
                  subtitle={`Last scan: ${formatDateTime(detail.qr.last_scan_at)}`}
                />
              </section>

              {mode === 'admin' ? (
              <form onSubmit={handleSave} className="space-y-4 border-t border-line pt-5" noValidate>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Destination</h3>
                  {mode === 'admin' && (
                    <Link
                      to={`/admin/qr/${detail.qr.id}`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 py-1 text-xs font-medium text-accent hover:underline"
                    >
                      Full detail page
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>

                <div>
                  <LabelInput
                    id="inspector-label"
                    label="Card name (optional)"
                    type="text"
                    value={label}
                    onChange={setLabel}
                    maxLength={120}
                  />
                </div>

                {detail.qr.destination_type === 'profile' ? (
                  <div className="rounded-control border border-line bg-raised px-3 py-2.5">
                    <p className="text-[12px] font-medium text-ink">Hosted profile page</p>
                    <p className="mt-0.5 text-[12px] leading-5 text-muted">
                      This card opens <span className="mono-id text-[11px]">/p/{detail.qr.code}</span>.
                      Open the full detail page to edit the profile and its links.
                    </p>
                  </div>
                ) : (
                  <div>
                    <LabelInput
                      id="inspector-destination"
                      label="Destination URL"
                      type="url"
                      value={destinationUrl}
                      onChange={setDestinationUrl}
                    />
                    <p className="hint">HTTPS only. The printed QR never changes.</p>
                    {urlCheck && !urlCheck.valid && (
                      <p className="mt-1 text-[12px] text-negative" role="alert">
                        {urlCheck.error}
                      </p>
                    )}
                  </div>
                )}

                {saveError && (
                  <p
                    className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] text-negative-ink"
                    role="alert"
                  >
                    {saveError}
                  </p>
                )}

                {saveMessage && (
                  <p
                    className="rounded-control border border-positive/30 bg-positive-soft px-3 py-2 text-[12px] text-positive-ink"
                    role="status"
                  >
                    {saveMessage}
                  </p>
                )}

                <div className="flex flex-col justify-between gap-2.5 pt-1 sm:flex-row sm:items-center">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={saving}
                    className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                  >
                    {saving ? 'Savingâ€¦' : 'Save changes'}
                  </Button>

                  {detail.qr.status === 'disabled' ? (
                    <Button
                      variant="secondary"
                      onClick={() => void handleToggleStatus('active')}
                      disabled={
                        togglingStatus ||
                        (detail.qr.destination_type === 'profile'
                          ? !detail.profile?.links.length
                          : !detail.qr.destination_url)
                      }
                      className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {togglingStatus ? 'Updatingâ€¦' : 'Re-enable card'}
                    </Button>
                  ) : !confirmDisable ? (
                    <Button
                      variant="danger"
                      onClick={() => setConfirmDisable(true)}
                      className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      Disable card
                    </Button>
                  ) : (
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="danger"
                        onClick={() => void handleToggleStatus('disabled')}
                        disabled={togglingStatus}
                        className="min-h-[44px] flex-1 sm:min-h-9 sm:flex-none"
                      >
                        {togglingStatus ? 'Disablingâ€¦' : 'Confirm disable'}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setConfirmDisable(false)}
                        className="min-h-[44px] sm:min-h-9"
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              </form>
              ) : (
                <p className="rounded-control border border-line bg-raised px-3 py-2.5 text-[12px] leading-5 text-muted">
                  Only the administrator can edit this card after activation.
                </p>
              )}

              <section aria-label="Print card template" className="space-y-3.5 border-t border-line pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Print-ready card</h3>
                  <span className="font-mono text-[11px] text-muted">
                    {selectedTemplate ? selectedTemplate.shortName : 'Plain QR'}
                  </span>
                </div>

                <CardTemplatePicker value={templateId} onChange={handleTemplateChange} compact />

                <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-12">
                  <div className="flex flex-col items-center rounded-card border border-line bg-raised p-3 sm:col-span-6">
                    {previewUri ? (
                      <Generate
                        src={previewUri}
                        alt={`Print card for ${detail.qr.code}`}
                        variant="qr"
                        initialMade
                        auto
                        pace={2}
                        ripple={30}
                        corner={8}
                        actionLabel="Preview again"
                        className="w-full max-w-[220px]"
                      />
                    ) : (
                      <div className="skeleton aspect-square w-full max-w-[220px]" />
                    )}
                  </div>

                  <div className="space-y-2.5 sm:col-span-6">
                    {selectedTemplate && (
                      <Button
                        variant="primary"
                        onClick={handleDownloadCard}
                        disabled={downloadingCard}
                        className="min-h-[44px] w-full sm:min-h-9"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        {downloadingCard ? 'Renderingâ€¦' : 'Download print card'}
                      </Button>
                    )}

                    <Switch
                      checked={includeStamp}
                      onChange={setIncludeStamp}
                      className="py-1"
                    >
                      {selectedTemplate ? 'Stamp QR ID on card' : 'Print QR ID caption'}
                    </Switch>

                    <Button
                      variant="secondary"
                      onClick={handleDownloadSvg}
                      disabled={downloadingSvg}
                      className="min-h-[44px] w-full sm:min-h-9"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingSvg ? 'Exportingâ€¦' : 'Download QR SVG'}
                    </Button>

                    <div className="space-y-2 border-t border-line pt-3">
                      <h4 className="text-xs font-semibold text-ink">Recent changes</h4>
                      {detail.changes.length === 0 ? (
                        <p className="text-[12px] text-muted">No destination changes recorded yet.</p>
                      ) : (
                        <ul className="divide-y divide-line text-[12px]">
                          {detail.changes.slice(0, 3).map((ch) => (
                            <li key={ch.id} className="py-1.5 first:pt-0">
                              <p
                                className="truncate font-mono text-ink"
                                title={ch.new_url ?? 'Cleared'}
                              >
                                {ch.new_url ? truncateUrl(ch.new_url, 28) : 'Destination cleared'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted">
                                {formatDateTime(ch.changed_at)} Â· {ch.changed_by ?? 'admin'}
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

