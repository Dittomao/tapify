import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  buildRedirectUrl,
  validateDestinationUrl,
  validateProfileInput,
  type ProfileInput,
  type ProfileSummary,
  type QrStatus,
} from '@tapify/core';
import { api, type QrDetailWithOrigin } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { DeleteQrDialog } from '../components/DeleteQrDialog';
import { NfcGuideLink } from '../components/NfcGuideLink';
import { ProfileEditor, emptyProfileInput } from '../components/ProfileEditor';
import { QrPreviewCard } from '../components/QrPreviewCard';
import { RedirectRoute } from '../components/RedirectRoute';
import { ScanChart } from '../components/ScanChart';
import { StatusText } from '../components/StatusText';
import { Button, buttonClass } from '../components/ui/Button';
import { LabelInput } from '../components/ui/LabelInput';
import { PageHeader } from '../components/ui/PageHeader';
import { RollingStat } from '../components/ui/RollingStat';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useToast } from '../components/ui/ToastStack';
import './QrDetailPage.css';

interface QrDetailPageProps {
  qrId: number;
}

type DestinationMode = 'redirect' | 'profile';

const DESTINATION_OPTIONS = [
  { label: 'Redirect', value: 'redirect' as const },
  { label: 'Profile page', value: 'profile' as const },
];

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
  const [mode, setMode] = useState<DestinationMode>('redirect');
  const [profile, setProfile] = useState<ProfileInput>(() => emptyProfileInput());

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [animateMode, setAnimateMode] = useState(false);
  const [animateStatus, setAnimateStatus] = useState(false);

  const [statusBusy, setStatusBusy] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<QrStatus | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [freshChangeIds, setFreshChangeIds] = useState<Set<number>>(() => new Set());

  const confirmRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const seenChangeIdsRef = useRef<Set<number> | null>(null);

  const clearSavedNotice = useCallback(() => {
    setSavedNotice(false);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
  }, []);

  const clearStatusNotice = useCallback(() => {
    setStatusNotice(null);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
  }, []);

  const hydrate = useCallback(
    (res: QrDetailWithOrigin) => {
      setDetail(res);
      setLabel(res.qr.label ?? '');
      setDestinationUrl(res.qr.destination_url ?? '');
      setMode(res.qr.destination_type === 'profile' ? 'profile' : 'redirect');
      setProfile(
        res.profile
          ? profileInputFromSummary(res.profile)
          : emptyProfileInput(res.qr.label ?? '')
      );

      const seen = seenChangeIdsRef.current;
      if (seen) {
        const fresh = res.changes
          .filter((change) => !seen.has(change.id))
          .map((change) => change.id);
        setFreshChangeIds(new Set(fresh));
      }
      seenChangeIdsRef.current = new Set(res.changes.map((change) => change.id));
    },
    []
  );

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    seenChangeIdsRef.current = null;
    setFreshChangeIds(new Set());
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

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    },
    []
  );

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const markEdited = useCallback(() => {
    clearSavedNotice();
    setSaveError(null);
  }, [clearSavedNotice]);

  const handleModeChange = (next: DestinationMode) => {
    if (next === mode) return;
    setAnimateMode(true);
    setMode(next);
    clearSavedNotice();
    setSaveError(null);
    setPendingStatus(null);
    setStatusError(null);
  };

  const showSaved = useCallback(() => {
    setSavedNotice(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      savedTimerRef.current = null;
    }, 2800);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    clearSavedNotice();

    if (mode === 'redirect') {
      if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
        setSaveError(urlCheck.error ?? 'Invalid destination URL.');
        return;
      }
    } else {
      const validation = validateProfileInput({
        ...profile,
        displayName: profile.displayName.trim() || label.trim(),
      });
      if (!validation.valid) {
        setSaveError(validation.errors[0] ?? 'Check the profile page.');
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
      showSaved();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (target: QrStatus) => {
    if (statusBusy) return;
    setStatusError(null);
    clearStatusNotice();
    setStatusBusy(true);
    try {
      const updated = await api.updateQrStatus(qrId, target);
      hydrate(updated);
      setAnimateStatus(true);
      setPendingStatus(null);
      const labels: Record<QrStatus, string> = {
        active:
          updated.qr.destination_type === 'profile'
            ? 'Re-enabled. Scans now open the profile page.'
            : 'Re-enabled. Scans now forward to the destination.',
        disabled: 'Disabled. Scans show the inactive page until you re-enable the card.',
        unassigned: 'Reset. The next scan opens first-scan setup.',
      };
      setStatusNotice(labels[target]);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = window.setTimeout(() => {
        setStatusNotice(null);
        statusTimerRef.current = null;
      }, 4200);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleDeleted = () => {
    if (!detail) return;
    setDeleteOpen(false);
    toast({
      title: 'Card deleted',
      description: `${detail.qr.code} and its profile were permanently removed.`,
      tone: 'success',
    });
    navigate('/admin/manage', { replace: true });
  };

  const handleCopyRedirect = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard fallback unavailable in restricted frames
    }
  };

  if (loading) {
    return (
      <div className="qrd-root" aria-busy="true" aria-label="Loading card details">
        <div className="qrd-skeleton-head">
          <div className="skeleton qrd-skeleton-title" />
          <div className="skeleton qrd-skeleton-meta" />
          <div className="qrd-skeleton-actions">
            <div className="skeleton qrd-skeleton-action" />
            <div className="skeleton qrd-skeleton-action" />
            <div className="skeleton qrd-skeleton-action qrd-skeleton-action--short" />
          </div>
        </div>
        <div className="skeleton qrd-skeleton-route" />
        <div className="qrd-layout">
          <div className="qrd-main">
            <div className="ui-group qrd-skeleton-panel">
              <div className="qrd-skeleton-panel-head">
                <div className="skeleton qrd-skeleton-line qrd-skeleton-line--title" />
                <div className="skeleton qrd-skeleton-line qrd-skeleton-line--sub" />
                <div className="skeleton qrd-skeleton-seg" />
              </div>
              <div className="qrd-skeleton-panel-body">
                <div className="skeleton qrd-skeleton-field" />
                <div className="skeleton qrd-skeleton-field" />
              </div>
            </div>
            <div className="ui-group qrd-skeleton-panel qrd-skeleton-panel--short" />
            <div className="ui-group qrd-skeleton-panel qrd-skeleton-panel--kpi" />
            <div className="ui-group qrd-skeleton-panel qrd-skeleton-panel--chart" />
          </div>
          <div className="qrd-aside">
            <div className="ui-group qrd-skeleton-panel qrd-skeleton-panel--preview" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="qrd-root qrd-root--message">
        <section className="ui-group qrd-message" aria-labelledby="qrd-unavailable-title">
          <div className="qrd-message-icon" aria-hidden="true">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <h1 id="qrd-unavailable-title" className="qrd-message-title">
            Card unavailable
          </h1>
          <p className="qrd-message-copy" role="alert">
            {loadError ?? 'Record not found.'}
          </p>
          <Link
            to="/admin/manage"
            className={buttonClass({
              variant: 'secondary',
              size: 'md',
            })}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to cards
          </Link>
        </section>
      </div>
    );
  }

  const { qr, analytics, changes, publicBaseUrl } = detail;
  const redirectUrl = buildRedirectUrl(publicBaseUrl, qr.code);
  const profilePageUrl = `${publicBaseUrl.replace(/\/+$/, '')}/p/${encodeURIComponent(qr.code)}`;
  const liveDestination = qr.destination_type === 'profile' ? profilePageUrl : redirectUrl;
  const shareUrl = liveDestination;
  const cardTitle = qr.label?.trim() || qr.code;
  const contextName = qr.owner_client_name?.trim() || qr.batch_name?.trim() || null;

  const statusCopy =
    qr.status === 'active'
      ? qr.destination_type === 'profile'
        ? 'Scans open the hosted profile page.'
        : 'Scans forward to the destination in the editor.'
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
    <div className="qrd-root">
      <div className="qrd-top">
        <PageHeader
          className="qrd-page-header"
          title={cardTitle}
          description={
            <>
              Card <span className="mono-id text-ink">{qr.code}</span>
              {contextName ? <> · {contextName}</> : null} · created{' '}
              {formatDateTime(qr.created_at)}
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => void handleCopyRedirect(shareUrl)}
              >
                {copied ? (
                  <Check className="h-4 w-4 text-positive" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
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
                className={buttonClass({ variant: 'secondary' })}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {qr.destination_type === 'profile' ? 'Test scan' : 'Test redirect'}
              </a>
              <Link to="/admin/manage" className={buttonClass({ variant: 'ghost' })}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to cards
              </Link>
            </>
          }
        />

        <RedirectRoute
          code={qr.code}
          destination={qr.destination_type === 'profile' ? `/p/${qr.code}` : qr.destination_url}
          status={qr.status}
          className="qrd-route"
        />
        <span className="sr-only" role="status">
          {copied ? 'Destination copied to clipboard.' : ''}
        </span>
      </div>

      <div className="qrd-layout">
        <div className="qrd-main">
          <form className="qrd-form" onSubmit={handleSave} noValidate>
            <section className="ui-group qrd-dest" aria-labelledby="qrd-dest-title">
              <div className="qrd-group-head">
                <div className="qrd-group-heading">
                  <h2 id="qrd-dest-title" className="qrd-group-title">
                    {mode === 'profile' ? 'Profile page' : 'Destination'}
                  </h2>
                  <p className="qrd-group-sub">{destinationDescription}</p>
                </div>
                <SegmentedControl
                  options={DESTINATION_OPTIONS}
                  value={mode}
                  onChange={handleModeChange}
                  ariaLabel="Destination type"
                  fullWidth
                  className="qrd-dest-seg"
                />
              </div>

              <div className="qrd-group-body">
                <LabelInput
                  variant="ios"
                  id="detail-label"
                  label="Card name"
                  type="text"
                  value={label}
                  onChange={(value) => {
                    setLabel(value);
                    markEdited();
                  }}
                  maxLength={120}
                  hint="Optional. Shown as the page title and in the card list."
                />

                {mode === 'redirect' ? (
                  <div
                    key="redirect"
                    className={`qrd-mode-body${animateMode ? ' qrd-mode-body--animated' : ''}`}
                  >
                    <LabelInput
                      variant="ios"
                      id="detail-destination"
                      label="Destination URL"
                      type="url"
                      value={destinationUrl}
                      onChange={(value) => {
                        setDestinationUrl(value);
                        markEdited();
                      }}
                      invalid={Boolean(urlCheck && !urlCheck.valid)}
                      error={
                        urlCheck && !urlCheck.valid
                          ? (urlCheck.error ?? 'Enter a valid HTTPS address.')
                          : undefined
                      }
                      hint="HTTPS only. The next scan uses this address immediately."
                      placeholder="https://example.com"
                    />
                  </div>
                ) : (
                  <p
                    key="profile"
                    className={`qrd-mode-body qrd-profile-note${
                      animateMode ? ' qrd-mode-body--animated' : ''
                    }`}
                  >
                    Edit the hosted page below. A display name and at least one link are needed
                    before it can open.
                  </p>
                )}
              </div>
            </section>

            {mode === 'profile' ? (
              <div
                key="profile-editor"
                className={`qrd-mode-body qrd-profile-body${
                  animateMode ? ' qrd-mode-body--animated' : ''
                }`}
              >
                <ProfileEditor
                  key={qr.id}
                  value={profile}
                  onChange={(next) => {
                    setProfile(next);
                    markEdited();
                  }}
                  disabled={saving}
                  avatarPreviewUrl={
                    detail.profile?.has_avatar && qr.status !== 'unassigned'
                      ? `/p/${encodeURIComponent(qr.code)}/avatar?v=${encodeURIComponent(
                          detail.profile.avatar_updated_at ?? detail.profile.updated_at
                        )}`
                      : null
                  }
                />
              </div>
            ) : null}

            <section className="ui-group qrd-savebar" aria-label="Save destination">
              {saveError ? (
                <p className="qrd-form-error" role="alert">
                  {saveError}
                </p>
              ) : null}
              <div className="qrd-savebar-inner">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={saving}
                  className="qrd-save-button"
                >
                  {saving ? (
                    <LoaderCircle className="qrd-spinner" aria-hidden="true" />
                  ) : null}
                  {saving ? 'Saving…' : saveLabel}
                </Button>
                <p
                  className="qrd-save-notice"
                  role="status"
                  data-visible={savedNotice ? 'true' : undefined}
                  aria-live="polite"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Saved
                    </>
                  ) : null}
                </p>
              </div>
            </section>
          </form>

          <section className="ui-group qrd-status" aria-labelledby="qrd-status-title">
            <div className="qrd-status-row">
              <div className="qrd-status-text">
                <div className="qrd-status-line">
                  <h2 id="qrd-status-title" className="qrd-status-title">
                    Card status
                  </h2>
                  <span
                    key={qr.status}
                    className={`qrd-status-pill${
                      animateStatus ? ' qrd-status-pill--animated' : ''
                    }`}
                  >
                    <StatusText status={qr.status} />
                  </span>
                </div>
                <p className="qrd-status-copy">{statusCopy}</p>
                {statusNotice ? (
                  <p className="qrd-status-notice" role="status">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {statusNotice}
                  </p>
                ) : null}
                {statusError ? (
                  <p className="qrd-status-error" role="alert">
                    {statusError}
                  </p>
                ) : null}
              </div>

              {!confirmation ? (
                <div className="qrd-status-actions">
                  {qr.status === 'active' ? (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={statusBusy}
                      onClick={() => {
                        clearStatusNotice();
                        setStatusError(null);
                        setPendingStatus('disabled');
                      }}
                    >
                      Disable card
                    </Button>
                  ) : null}
                  {qr.status === 'disabled' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={statusBusy}
                      onClick={() => {
                        clearStatusNotice();
                        setStatusError(null);
                        setPendingStatus('active');
                      }}
                    >
                      Re-enable card
                    </Button>
                  ) : null}
                  {qr.status !== 'unassigned' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={statusBusy}
                      onClick={() => {
                        clearStatusNotice();
                        setStatusError(null);
                        setPendingStatus('unassigned');
                      }}
                    >
                      Reset to unassigned
                    </Button>
                  ) : null}
                  {qr.status === 'unassigned' ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={statusBusy}
                        onClick={() => {
                          clearStatusNotice();
                          setStatusError(null);
                          setPendingStatus('disabled');
                        }}
                      >
                        Mark disabled
                      </Button>
                      <Link
                        to={`/activate/${qr.code}`}
                        className={buttonClass({ variant: 'ghost', size: 'sm' })}
                      >
                        Open first-scan page
                      </Link>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            {confirmation ? (
              <div
                role="group"
                aria-label="Confirm card status change"
                className="qrd-confirm"
              >
                <p id="qrd-status-confirm-question" className="qrd-confirm-question">
                  {confirmation.question}
                </p>
                <div className="qrd-confirm-actions">
                  <Button
                    ref={confirmRef}
                    variant={confirmation.variant}
                    size="sm"
                    disabled={statusBusy}
                    aria-describedby="qrd-status-confirm-question"
                    onClick={() => {
                      if (pendingStatus) void handleStatusChange(pendingStatus);
                    }}
                  >
                    {statusBusy ? confirmation.busyLabel : confirmation.confirmLabel}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={statusBusy}
                    onClick={() => setPendingStatus(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <section className="ui-group qrd-kpi" aria-label="Scan totals for this card">
            <div className="qrd-kpi-cell">
              <p className="qrd-kpi-label">Today</p>
              <p className="qrd-kpi-value">
                <RollingStat value={analytics.today} animateOnMount ariaLabel="Scans today" />
              </p>
            </div>
            <div className="qrd-kpi-cell">
              <p className="qrd-kpi-label">Last 7 days</p>
              <p className="qrd-kpi-value">
                <RollingStat
                  value={analytics.last7Days}
                  animateOnMount
                  ariaLabel="Scans in the last 7 days"
                />
              </p>
            </div>
            <div className="qrd-kpi-cell">
              <p className="qrd-kpi-label">Last 30 days</p>
              <p className="qrd-kpi-value">
                <RollingStat
                  value={analytics.last30Days}
                  animateOnMount
                  ariaLabel="Scans in the last 30 days"
                />
              </p>
            </div>
            <div className="qrd-kpi-cell">
              <p className="qrd-kpi-label">Lifetime</p>
              <p className="qrd-kpi-value">
                <RollingStat
                  value={analytics.total}
                  animateOnMount
                  ariaLabel="Lifetime scans"
                />
              </p>
              <p className="qrd-kpi-note">
                {qr.last_scan_at ? `Last scan ${formatDateTime(qr.last_scan_at)}` : 'No scans yet'}
              </p>
            </div>
          </section>

          <ScanChart
            data={analytics.daily}
            title="Scan activity"
            subtitle="Daily scans for this card."
          />

          <section className="ui-group qrd-history" aria-labelledby="qrd-history-title">
            <div className="qrd-group-head qrd-history-head">
              <div className="qrd-group-heading">
                <h2 id="qrd-history-title" className="qrd-group-title">
                  Change history
                </h2>
                <p className="qrd-group-sub">Destination edits on this card, newest first.</p>
              </div>
              {changes.length > 0 ? (
                <span className="qrd-history-count">
                  {changes.length} {changes.length === 1 ? 'entry' : 'entries'}
                </span>
              ) : null}
            </div>

            {changes.length === 0 ? (
              <p className="qrd-history-empty">
                No destination changes yet. When you save a new destination, the old and new URLs
                appear here.
              </p>
            ) : (
              <ul className="qrd-history-list">
                {changes.map((change) => (
                  <li
                    key={change.id}
                    className="qrd-history-row"
                    data-fresh={freshChangeIds.has(change.id) ? 'true' : undefined}
                  >
                    <p className="qrd-history-route">
                      <span className="qrd-history-url qrd-history-url--old">
                        {change.old_url ?? 'Unassigned'}
                      </span>
                      <ArrowRight
                        className="qrd-history-arrow"
                        aria-hidden="true"
                        strokeWidth={1.8}
                      />
                      <span className="sr-only">changed to </span>
                      <span className="qrd-history-url qrd-history-url--new">
                        {change.new_url ?? 'Cleared (unassigned)'}
                      </span>
                    </p>
                    <p className="qrd-history-meta">
                      <span className="tabular-nums">{formatDateTime(change.changed_at)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>by {change.changed_by ?? 'admin'}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="qrd-aside" aria-label="Print preview">
          <div className="qrd-preview">
            <div className="qrd-nfc">
              <p className="qrd-nfc-text">
                NFC tags are programmed separately with the free NFC Tools app.
              </p>
              <NfcGuideLink newTab>NFC setup guide</NfcGuideLink>
            </div>
            <QrPreviewCard
              qrId={qr.id}
              code={qr.code}
              serial={null}
              baseUrl={publicBaseUrl}
              showDownloads={true}
            />
          </div>
        </aside>
      </div>

      <section className="ui-group qrd-danger" aria-labelledby="qrd-danger-title">
        <div className="qrd-danger-head">
          <span className="qrd-danger-icon" aria-hidden="true">
            <Trash2 className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <div>
            <h2 id="qrd-danger-title" className="qrd-group-title">
              Delete card
            </h2>
            <p className="qrd-group-sub">
              Permanently remove this card and its profile. This cannot be undone.
            </p>
          </div>
        </div>
        <div className="qrd-danger-body">
          <p className="qrd-danger-copy">
            Deleting removes the QR record, hosted profile, links and analytics. Any printed copy
            of <span className="mono-id text-ink">{qr.code}</span> will stop working. The deletion
            is recorded in the audit log; disabling the card is safer if it may still be in use.
          </p>
          <div className="qrd-danger-actions">
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              Delete card permanently
            </Button>
          </div>
        </div>
      </section>

      <DeleteQrDialog
        qr={deleteOpen ? qr : null}
        onClose={() => setDeleteOpen(false)}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
