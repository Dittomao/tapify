import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink } from 'lucide-react';
import {
  buildRedirectUrl,
  validateDestinationUrl,
  validateProfileInput,
  type ProfileInput,
  type ProfileSummary,
  type QrStatus,
} from '@tapify/core';
import { api, type QrDetailWithOrigin } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { QrPreviewCard } from '../components/QrPreviewCard';
import { ProfileEditor, emptyProfileInput } from '../components/ProfileEditor';
import { RedirectRoute } from '../components/RedirectRoute';
import { ScanChart } from '../components/ScanChart';
import { StatusText } from '../components/StatusText';
import { Button, buttonClass } from '../components/ui/Button';
import { CodeConfirmInput } from '../components/ui/CodeConfirmInput';
import { PageHeader } from '../components/ui/PageHeader';
import { RollingStat } from '../components/ui/RollingStat';
import { useToast } from '../components/ui/ToastStack';

interface QrDetailPageProps {
  qrId: number;
}

function profileInputFromSummary(profile: ProfileSummary | null | undefined): ProfileInput {
  if (!profile) return emptyProfileInput();
  return {
    displayName: profile.display_name,
    headline: profile.headline ?? '',
    bio: profile.bio ?? '',
    avatarDataUrl: null,
    links: profile.links.map((link) => ({
      kind: link.kind,
      label: link.label ?? '',
      url: link.url,
    })),
  };
}

const STATUS_CONFIRMATION: Record<
  QrStatus,
  { question: string; confirmLabel: string; busyLabel: string; variant: 'primary' | 'danger' }
> = {
  disabled: {
    question: 'Disable this card? Scans will show the inactive page until you re-enable it.',
    confirmLabel: 'Disable card',
    busyLabel: 'Disabling…',
    variant: 'danger',
  },
  active: {
    question: 'Re-enable this card? Scans will start forwarding to its destination again.',
    confirmLabel: 'Re-enable card',
    busyLabel: 'Re-enabling…',
    variant: 'primary',
  },
  unassigned: {
    question:
      'Reset this card? Its destination is cleared and the next scan opens first-scan setup.',
    confirmLabel: 'Reset card',
    busyLabel: 'Resetting…',
    variant: 'danger',
  },
};

export function QrDetailPage({ qrId }: QrDetailPageProps) {
  const { navigate } = useRouter();
  const { toast } = useToast();
  const [detail, setDetail] = useState<QrDetailWithOrigin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [mode, setMode] = useState<'redirect' | 'profile'>('redirect');
  const [profile, setProfile] = useState<ProfileInput>(() => emptyProfileInput());

  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<QrStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const confirmRef = useRef<HTMLButtonElement>(null);

  const hydrate = useCallback((res: QrDetailWithOrigin) => {
    setDetail(res);
    setLabel(res.qr.label ?? '');
    setDestinationUrl(res.qr.destination_url ?? '');
    setMode(res.qr.destination_type === 'profile' ? 'profile' : 'redirect');
    setDeleteConfirm('');
    setDeleteError(null);
    setProfile(
      res.profile
        ? profileInputFromSummary(res.profile)
        : emptyProfileInput(res.qr.label ?? '')
    );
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

  useEffect(() => {
    if (pendingStatus) confirmRef.current?.focus();
  }, [pendingStatus]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (mode === 'redirect') {
      if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
        setFeedback({ type: 'error', message: urlCheck.error ?? 'Invalid destination URL.' });
        return;
      }
    } else {
      const validation = validateProfileInput({
        ...profile,
        displayName: profile.displayName.trim() || label.trim(),
      });
      if (!validation.valid) {
        setFeedback({ type: 'error', message: validation.errors[0] ?? 'Check the profile page.' });
        return;
      }
    }

    setSaving(true);
    try {
      const updated =
        mode === 'profile'
          ? await api.saveQrProfile(
              qrId,
              {
                ...profile,
                displayName: profile.displayName.trim() || label.trim(),
              },
              label
            )
          : await api.updateQr(qrId, {
              label,
              destinationUrl,
              destinationType: 'redirect',
            });
      hydrate(updated);
      const successMessage =
        updated.qr.status === 'disabled'
          ? 'Saved. This card is disabled, so scans stay paused until you re-enable it.'
          : updated.qr.status === 'unassigned'
            ? 'Saved. This card is still unassigned; scans open first-scan setup.'
            : mode === 'profile'
              ? 'Profile page saved. The next scan opens the updated page immediately.'
              : 'Mapping saved. The next scan of this QR uses the updated destination immediately.';
      toast({ title: 'Card saved', description: successMessage, tone: 'success' });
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
    if (statusBusy) return;
    setFeedback(null);
    setStatusBusy(true);
    try {
      const updated = await api.updateQrStatus(qrId, target);
      hydrate(updated);
      setPendingStatus(null);
      const labels: Record<QrStatus, string> = {
        active:
          updated.qr.destination_type === 'profile'
            ? 'QR code is now Active and opening its profile page.'
            : 'QR code is now Active and redirecting visitors.',
        disabled: 'QR code is now Disabled. Visitors see a neutral inactive page.',
        unassigned: 'QR code reset to Unassigned. Next scan opens first-scan activation.',
      };
      toast({ title: 'Status updated', description: labels[target], tone: 'success' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setStatusBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!detail || deleteConfirm.trim().toUpperCase() !== detail.qr.code) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteQr(qrId);
      toast({
        title: 'Card deleted',
        description: `${detail.qr.code} and its profile were permanently removed.`,
        tone: 'success',
      });
      navigate('/admin/manage', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this card.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyRedirect = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback unavailable in restricted frames
    }
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading card details">
        <div className="space-y-3">
          <div className="skeleton h-7 w-64 max-w-full" />
          <div className="skeleton h-5 w-80 max-w-full" />
          <div className="flex flex-wrap gap-2 pt-1">
            <div className="skeleton h-11 w-40 sm:h-9" />
            <div className="skeleton h-11 w-32 sm:h-9" />
            <div className="skeleton h-11 w-28 sm:h-9" />
          </div>
        </div>
        <div className="skeleton h-10 w-full" />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="panel overflow-hidden">
              <div className="panel-header">
                <div className="space-y-2">
                  <div className="skeleton h-4 w-32" />
                  <div className="skeleton h-3 w-64 max-w-full" />
                </div>
              </div>
              <div className="panel-body space-y-5">
                <div className="space-y-2">
                  <div className="skeleton h-3.5 w-24" />
                  <div className="skeleton h-11 w-full sm:h-10" />
                  <div className="skeleton h-3 w-52 max-w-full" />
                </div>
                <div className="space-y-2">
                  <div className="skeleton h-3.5 w-28" />
                  <div className="skeleton h-11 w-full sm:h-10" />
                  <div className="skeleton h-3 w-64 max-w-full" />
                </div>
                <div className="border-t border-line pt-5">
                  <div className="skeleton h-11 w-36 sm:h-10" />
                </div>
              </div>
              <div className="border-t border-line bg-raised px-5 py-4">
                <div className="skeleton h-4 w-20" />
                <div className="skeleton mt-2 h-3 w-56 max-w-full" />
              </div>
            </div>
            <div className="skeleton h-28 w-full rounded-card" />
            <div className="skeleton h-64 w-full rounded-card" />
          </div>
          <div className="space-y-6 lg:col-span-5">
            <div className="panel overflow-hidden">
              <div className="panel-header">
                <div className="skeleton h-4 w-32" />
              </div>
              <div className="panel-body space-y-4">
                <div className="skeleton h-10 w-full" />
                <div className="skeleton mx-auto aspect-square w-full max-w-[280px]" />
                <div className="skeleton h-12 w-full" />
                <div className="skeleton h-10 w-full" />
                <div className="skeleton h-11 w-full" />
              </div>
            </div>
            <div className="panel overflow-hidden">
              <div className="panel-header">
                <div className="skeleton h-4 w-28" />
              </div>
              <div className="space-y-4 p-5">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-3/4" />
                <div className="skeleton h-4 w-5/6" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="panel mx-auto max-w-xl overflow-hidden">
        <div className="panel-body py-10 text-center">
          <h1 className="text-[1.375rem] font-semibold leading-[1.2] tracking-[-0.02em] text-ink sm:text-[1.5rem]">
            Card unavailable
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-muted" role="alert">
            {loadError ?? 'Record not found.'}
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              to="/admin/manage"
              className={buttonClass({
                variant: 'secondary',
                size: 'sm',
                className: 'min-h-11 sm:min-h-9',
              })}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to cards
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { qr, analytics, changes, publicBaseUrl } = detail;
  const redirectUrl = buildRedirectUrl(publicBaseUrl, qr.code);
  const profilePageUrl = `${publicBaseUrl.replace(/\/+$/, '')}/p/${encodeURIComponent(qr.code)}`;
  const shareUrl = qr.destination_type === 'profile' ? profilePageUrl : redirectUrl;
  const cardTitle = qr.label?.trim() || qr.code;
  const contextName = qr.owner_client_name?.trim() || qr.batch_name?.trim() || null;

  const statusCopy =
    qr.status === 'active'
      ? qr.destination_type === 'profile'
        ? 'Scans open the hosted profile page.'
        : 'Scans forward to the destination above.'
      : qr.status === 'disabled'
        ? 'Scans show the inactive page. The printed address still resolves.'
        : 'No destination yet. The first scan opens first-scan setup.';

  const destinationDescription =
    mode === 'profile'
      ? 'A hosted page with your display name, links and socials. The printed code never changes.'
      : qr.status === 'unassigned'
        ? 'This card has no destination yet. Save an HTTPS address to activate it.'
        : 'Every scan follows this URL. The printed code keeps its address.';

  const saveLabel =
    mode === 'profile'
      ? 'Save profile page'
      : qr.status === 'unassigned' && destinationUrl.trim()
        ? 'Save & activate'
        : 'Save changes';

  const confirmation = pendingStatus ? STATUS_CONFIRMATION[pendingStatus] : null;

  return (
    <div className="space-y-6">
      <div>
        <PageHeader
          title={cardTitle}
          description={
            <>
              Card <span className="mono-id text-[13px] text-ink">{qr.code}</span>
              {contextName ? (
                <>
                  {' · '}
                  {contextName}
                </>
              ) : null}
              {' · '}created {formatDateTime(qr.created_at)}
              {' · '}
              {mode === 'profile' ? 'Profile page' : 'Redirect'}
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyRedirect(shareUrl)}
                className="min-h-11 sm:min-h-9"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-positive" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied
                  ? 'Copied'
                  : qr.destination_type === 'profile'
                    ? 'Copy profile link'
                    : 'Copy redirect URL'}
              </Button>
              <a
                href={`/q/${encodeURIComponent(qr.code)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({
                  variant: 'secondary',
                  size: 'sm',
                  className: 'min-h-11 sm:min-h-9',
                })}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {qr.destination_type === 'profile' ? 'Test scan' : 'Test redirect'}
              </a>
              <Link
                to="/admin/manage"
                className={buttonClass({
                  variant: 'ghost',
                  size: 'sm',
                  className: 'min-h-11 sm:min-h-9',
                })}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to cards
              </Link>
            </>
          }
        />

        <RedirectRoute
          code={qr.code}
          destination={mode === 'profile' ? `/p/${qr.code}` : qr.destination_url}
          status={qr.status}
          className="mt-4"
        />
        <span className="sr-only" role="status">
          {copied ? 'Redirect URL copied to clipboard.' : ''}
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'rounded-card border px-4 py-3 text-[13px] leading-6',
            feedback.type === 'success'
              ? 'border-line bg-positive-soft text-positive-ink'
              : 'border-negative/30 bg-negative-soft text-negative-ink'
          )}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="panel overflow-hidden" aria-labelledby="destination-panel-title">
            <div className="panel-header">
              <div>
                <h2 id="destination-panel-title" className="panel-title">
                  {mode === 'profile' ? 'Profile page' : 'Destination'}
                </h2>
                <p className="panel-desc">{destinationDescription}</p>
              </div>
            </div>

            <form onSubmit={handleSave} noValidate>
              <div className="panel-body space-y-5">
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Destination type">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'redirect'}
                    onClick={() => setMode('redirect')}
                    className={`rounded-card border p-3 text-left transition-colors ${
                      mode === 'redirect'
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <span className="block text-[13px] font-semibold text-ink">Redirect to a link</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted">
                      One destination URL.
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'profile'}
                    onClick={() => setMode('profile')}
                    className={`rounded-card border p-3 text-left transition-colors ${
                      mode === 'profile'
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <span className="block text-[13px] font-semibold text-ink">Profile page</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted">
                      Multiple links on a hosted page.
                    </span>
                  </button>
                </div>

                <div>
                  <label htmlFor="detail-label" className="label">
                    Card name
                  </label>
                  <input
                    id="detail-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Business or placement name"
                    maxLength={120}
                    aria-describedby="detail-label-hint"
                    className="input h-11 sm:h-10"
                  />
                  <p id="detail-label-hint" className="hint">
                    Optional. Shown as the page title and in the card list.
                  </p>
                </div>

                {mode === 'redirect' ? (
                  <div>
                    <label htmlFor="detail-destination" className="label">
                      Destination URL
                    </label>
                    <input
                      id="detail-destination"
                      type="url"
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                      placeholder="https://g.page/r/your-business/review"
                      aria-invalid={urlCheck && !urlCheck.valid ? true : undefined}
                      aria-describedby={
                        urlCheck && !urlCheck.valid
                          ? 'detail-destination-error'
                          : 'detail-destination-hint'
                      }
                      className="input h-11 font-mono sm:h-10"
                    />
                    {urlCheck && !urlCheck.valid ? (
                      <p
                        id="detail-destination-error"
                        className="hint text-negative-ink"
                        role="alert"
                      >
                        {urlCheck.error}
                      </p>
                    ) : (
                      <p id="detail-destination-hint" className="hint">
                        HTTPS only. The next scan uses this address immediately.
                      </p>
                    )}
                  </div>
                ) : (
                  <ProfileEditor
                    key={qr.id}
                    value={profile}
                    onChange={setProfile}
                    disabled={saving}
                    avatarPreviewUrl={
                      detail.profile?.has_avatar && qr.status !== 'unassigned'
                        ? `/p/${encodeURIComponent(qr.code)}/avatar?v=${encodeURIComponent(
                            detail.profile.avatar_updated_at ?? detail.profile.updated_at
                          )}`
                        : null
                    }
                  />
                )}

                <div className="flex flex-col gap-2.5 border-t border-line pt-5 sm:flex-row sm:items-center">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={saving}
                    className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                  >
                    {saving ? 'Saving…' : saveLabel}
                  </Button>
                  {qr.status === 'unassigned' && (
                    <Link
                      to={`/activate/${qr.code}`}
                      className={buttonClass({
                        variant: 'secondary',
                        size: 'lg',
                        className: 'min-h-11 w-full sm:min-h-10 sm:w-auto',
                      })}
                    >
                      Open first-scan page
                    </Link>
                  )}
                </div>
              </div>
            </form>

            <section
              aria-label="Card status controls"
              className="border-t border-line bg-raised px-5 py-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <StatusText status={qr.status} />
                  <p className="mt-1.5 text-[12px] leading-5 text-muted">{statusCopy}</p>
                </div>

                {!confirmation && (
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    {qr.status === 'active' && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={statusBusy}
                        onClick={() => setPendingStatus('disabled')}
                        className="min-h-11 sm:min-h-8"
                      >
                        Disable card
                      </Button>
                    )}
                    {qr.status === 'disabled' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={statusBusy}
                        onClick={() => setPendingStatus('active')}
                        className="min-h-11 sm:min-h-8"
                      >
                        Re-enable card
                      </Button>
                    )}
                    {qr.status !== 'unassigned' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={statusBusy}
                        onClick={() => setPendingStatus('unassigned')}
                        className="min-h-11 sm:min-h-8"
                      >
                        Reset to unassigned
                      </Button>
                    )}
                    {qr.status === 'unassigned' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={statusBusy}
                        onClick={() => setPendingStatus('disabled')}
                        className="min-h-11 sm:min-h-8"
                      >
                        Mark disabled
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {confirmation && (
                <div
                  role="group"
                  aria-label="Confirm card status change"
                  className="mt-3 rounded-control border border-line-strong bg-surface p-3"
                >
                  <p id="status-confirm-question" className="text-[12px] leading-5 text-ink">
                    {confirmation.question}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button
                      ref={confirmRef}
                      variant={confirmation.variant}
                      size="sm"
                      disabled={statusBusy}
                      aria-describedby="status-confirm-question"
                      onClick={() => {
                        if (pendingStatus) void handleStatusChange(pendingStatus);
                      }}
                      className="min-h-11 sm:min-h-8"
                    >
                      {statusBusy ? confirmation.busyLabel : confirmation.confirmLabel}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={statusBusy}
                      onClick={() => setPendingStatus(null)}
                      className="min-h-11 sm:min-h-8"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </section>

          <section className="kpi-strip" aria-label="Scan totals for this card">
            <div className="kpi-cell">
              <p className="kpi-label">Today</p>
              <p className="kpi-value">
                <RollingStat value={analytics.today} animateOnMount ariaLabel="Scans today" />
              </p>
            </div>
            <div className="kpi-cell">
              <p className="kpi-label">Last 7 days</p>
              <p className="kpi-value">
                <RollingStat value={analytics.last7Days} animateOnMount ariaLabel="Scans in the last 7 days" />
              </p>
            </div>
            <div className="kpi-cell">
              <p className="kpi-label">Last 30 days</p>
              <p className="kpi-value">
                <RollingStat value={analytics.last30Days} animateOnMount ariaLabel="Scans in the last 30 days" />
              </p>
            </div>
            <div className="kpi-cell">
              <p className="kpi-label">Lifetime</p>
              <p className="kpi-value">
                <RollingStat value={analytics.total} animateOnMount ariaLabel="Lifetime scans" />
              </p>
              <p className="kpi-note">
                {qr.last_scan_at ? `Last scan ${formatDateTime(qr.last_scan_at)}` : 'No scans yet'}
              </p>
            </div>
          </section>

          <ScanChart
            data={analytics.daily}
            title="Scan activity"
            subtitle="Daily scans for this card."
          />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <QrPreviewCard
            qrId={qr.id}
            code={qr.code}
            serial={null}
            baseUrl={publicBaseUrl}
            showDownloads={true}
          />

          <section className="panel overflow-hidden" aria-labelledby="change-history-title">
            <div className="panel-header">
              <div>
                <h2 id="change-history-title" className="panel-title">
                  Change history
                </h2>
                <p className="panel-desc">Destination edits on this card, newest first.</p>
              </div>
              {changes.length > 0 && (
                <span className="text-[12px] text-muted tabular-nums">
                  {changes.length} {changes.length === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>

            {changes.length === 0 ? (
              <p className="px-5 py-6 text-[13px] leading-6 text-muted">
                No destination changes yet. When you save a new destination, the old and new URLs
                appear here.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {changes.map((change) => (
                  <li key={change.id} className="px-5 py-4">
                    <p className="break-all font-mono text-[12px] leading-5">
                      <span className="text-faint">{change.old_url ?? 'Unassigned'}</span>
                      <span className="mx-1.5 text-faint" aria-hidden="true">
                        →
                      </span>
                      <span className="sr-only">changed to </span>
                      <span className="text-ink">{change.new_url ?? 'Cleared (unassigned)'}</span>
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-5 text-muted">
                      <span className="tabular-nums">{formatDateTime(change.changed_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="break-words">by {change.changed_by ?? 'admin'}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section
        className="panel overflow-hidden border-negative/30"
        aria-labelledby="danger-zone-title"
      >
        <div className="panel-header border-negative/20 bg-negative-soft/40">
          <div>
            <h2 id="danger-zone-title" className="panel-title text-negative-ink">
              Delete card
            </h2>
            <p className="panel-desc">
              Permanently remove this card and its profile. This cannot be undone.
            </p>
          </div>
        </div>
        <div className="panel-body space-y-4">
          <p id="delete-confirm-help" className="max-w-[65ch] text-[13px] leading-6 text-muted">
            Deleting removes the QR record, hosted profile, links and analytics. Any printed copy of{' '}
            <span className="mono-id text-ink">{qr.code}</span> will stop working. The deletion is
            recorded in the audit log; disabling the card is safer if it may still be in use.
          </p>
          <div className="max-w-sm">
            <CodeConfirmInput
              id="delete-confirm"
              label={`Type ${qr.code} to confirm`}
              value={deleteConfirm}
              onChange={(value) => {
                setDeleteConfirm(value);
                if (deleteError) setDeleteError(null);
              }}
              length={qr.code.length}
              describedBy="delete-confirm-help"
              invalid={Boolean(deleteError)}
              disabled={deleting}
            />
          </div>
          {deleteError && (
            <p
              role="alert"
              className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-[13px] leading-5 text-negative-ink"
            >
              {deleteError}
            </p>
          )}
          <Button
            variant="danger"
            size="sm"
            disabled={deleting || deleteConfirm.trim().toUpperCase() !== qr.code}
            onClick={() => void handleDelete()}
            className="min-h-11 sm:min-h-9"
          >
            {deleting ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </div>
      </section>
    </div>
  );
}
