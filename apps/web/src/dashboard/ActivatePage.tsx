import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  Loader2,
  Nfc,
  QrCode,
  User,
  type LucideIcon,
} from 'lucide-react';
import { validateDestinationUrl, validateProfileInput, type ProfileInput } from '@tapify/core';
import { api, type PublicQrResponse } from '../lib/api';
import { Link } from '../lib/router';
import { PublicShell } from '../components/PublicShell';
import { RedirectRoute } from '../components/RedirectRoute';
import { NfcGuideLink } from '../components/NfcGuideLink';
import { ProfileEditor, emptyProfileInput } from '../components/ProfileEditor';
import { Badge, type BadgeTone } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';
import { LabelInput } from '../components/ui/LabelInput';
import { useToast } from '../components/ui/ToastStack';
import './ActivatePage.css';

interface ActivatePageProps {
  code: string;
  authenticated: boolean;
  adminEmail: string | null;
}

type SetupMode = 'redirect' | 'profile';

const SETUP_ORDER: SetupMode[] = ['redirect', 'profile'];

const SETUP_CHOICES: Array<{
  id: SetupMode;
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    id: 'redirect',
    title: 'Redirect to a link',
    description: 'One destination URL. Every scan opens it directly.',
    icon: Link2,
  },
  {
    id: 'profile',
    title: 'Create a profile page',
    description: 'A hosted page with your links, socials and contact details.',
    icon: User,
  },
];

const ACTION_CLASS = 'act-action';

function ActivateHead({
  kicker,
  tone,
  label,
}: {
  kicker: string;
  tone: BadgeTone;
  label: string;
}) {
  return (
    <header className="act-head">
      <span className="act-kicker">{kicker}</span>
      <Badge tone={tone} dot>
        {label}
      </Badge>
    </header>
  );
}

export function ActivatePage({ code, authenticated }: ActivatePageProps) {
  const { toast } = useToast();
  const [info, setInfo] = useState<PublicQrResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<SetupMode>('redirect');
  const [modeInteracted, setModeInteracted] = useState(false);
  const [destinationUrl, setDestinationUrl] = useState('');
  const [label, setLabel] = useState('');
  const [profile, setProfile] = useState<ProfileInput>(() => emptyProfileInput());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedProfileLink, setCopiedProfileLink] = useState(false);
  const [activatedResult, setActivatedResult] = useState<{
    id: number;
    code: string;
    destinationType: 'redirect' | 'profile';
    destinationUrl: string | null;
    profileUrl?: string;
  } | null>(null);

  const successTitleRef = useRef<HTMLHeadingElement | null>(null);
  const choiceRefs = useRef<Record<SetupMode, HTMLButtonElement | null>>({
    redirect: null,
    profile: null,
  });

  useEffect(() => {
    if (!activatedResult) return;
    toast({
      title: 'Card activated',
      description: `${activatedResult.code} now points to its destination.`,
      tone: 'success',
    });
  }, [activatedResult, toast]);

  // An activated card must never expose the setup surface again. The API
  // already rejects writes, and the UI leaves the old activation URL entirely.
  useEffect(() => {
    if (activatedResult) return;
    if (info?.status === 'active' || info?.status === 'disabled') {
      window.location.replace(`/q/${encodeURIComponent(info.code)}`);
    }
  }, [activatedResult, info]);

  // Bring the success state into view and move focus to its heading. The
  // profile editor can leave the reader deep in a long form.
  useEffect(() => {
    if (!activatedResult) return;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const frame = window.requestAnimationFrame(() => {
      successTitleRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activatedResult]);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPublicQr(code);
      setInfo(res);
    } catch {
      setInfo({ code: code.toUpperCase(), status: 'not_found' });
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    setActivatedResult(null);
    setCopiedProfileLink(false);
    setDestinationUrl('');
    setLabel('');
    setProfile(emptyProfileInput());
    setError(null);
    setMode('redirect');
    setModeInteracted(false);
    void loadStatus();
  }, [loadStatus]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const destinationInvalid = Boolean(destinationUrl.trim() && urlCheck && !urlCheck.valid);

  const chooseMode = useCallback(
    (next: SetupMode, focus = false) => {
      if (submitting) return;
      if (next !== mode) setModeInteracted(true);
      setMode(next);
      setError(null);
      if (focus) choiceRefs.current[next]?.focus();
    },
    [mode, submitting]
  );

  const handleChoiceKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    if (
      key !== 'ArrowRight' &&
      key !== 'ArrowDown' &&
      key !== 'ArrowLeft' &&
      key !== 'ArrowUp' &&
      key !== 'Home' &&
      key !== 'End'
    ) {
      return;
    }

    event.preventDefault();
    const currentIndex = SETUP_ORDER.indexOf(mode);
    let nextIndex: number;

    if (key === 'Home') {
      nextIndex = 0;
    } else if (key === 'End') {
      nextIndex = SETUP_ORDER.length - 1;
    } else {
      const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
      nextIndex = (currentIndex + step + SETUP_ORDER.length) % SETUP_ORDER.length;
    }

    const next = SETUP_ORDER[nextIndex];
    if (next) chooseMode(next, true);
  };

  const handleCopyProfileLink = async () => {
    if (!activatedResult?.profileUrl) return;
    try {
      await navigator.clipboard.writeText(activatedResult.profileUrl);
      setCopiedProfileLink(true);
      window.setTimeout(() => setCopiedProfileLink(false), 1800);
    } catch {
      // Clipboard fallback unavailable in restricted frames
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'redirect') {
      const check = validateDestinationUrl(destinationUrl);
      if (!check.valid) {
        // A typed URL already shows its own field error. Keep the banner for
        // the empty case and for activation failures so the same sentence is
        // not printed twice, and put focus on the field that needs a fix.
        if (!destinationUrl.trim()) {
          setError(check.error ?? 'Enter a valid https:// destination URL.');
        }
        document.getElementById('activate-destination')?.focus();
        return;
      }
    } else {
      const candidate: ProfileInput = {
        ...profile,
        displayName: profile.displayName.trim() || label.trim(),
      };
      const validation = validateProfileInput(candidate);
      if (!validation.valid) {
        setError(validation.errors[0] ?? 'Check the profile page details.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'profile') {
        const candidate: ProfileInput = {
          ...profile,
          displayName: profile.displayName.trim() || label.trim(),
        };
        const res = await api.activateProfile(code, candidate, label.trim() || undefined);
        setActivatedResult({
          id: res.qr.id,
          code: res.qr.code,
          destinationType: 'profile',
          destinationUrl: null,
          profileUrl: res.profileUrl,
        });
      } else {
        const res = await api.activateQr(code, destinationUrl, label.trim() || undefined);
        setActivatedResult({
          id: res.qr.id,
          code: res.qr.code,
          destinationType: 'redirect',
          destinationUrl: res.qr.destination_url ?? destinationUrl,
        });
      }
      setInfo((prev) => (prev ? { ...prev, status: 'active' } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayCode = (info?.code ?? code).toUpperCase();

  if (loading) {
    return (
      <PublicShell className="act-shell">
        <div className="act-card act-card--loading" role="status" aria-busy="true">
          <h1 className="sr-only">Loading card</h1>
          <span className="sr-only">Loading card status…</span>
          <div className="act-loading-head" aria-hidden="true">
            <span className="skeleton act-sk-kicker" />
            <span className="skeleton act-sk-chip" />
          </div>
          <div className="act-body" aria-hidden="true">
            <span className="skeleton act-sk-route" />
            <span className="skeleton act-sk-title" />
            <span className="skeleton act-sk-title act-sk-title-short" />
            <div className="act-sk-copy">
              <span className="skeleton act-sk-line" />
              <span className="skeleton act-sk-line act-sk-line-short" />
            </div>
            <span className="skeleton act-sk-label" />
            <span className="skeleton act-sk-field" />
          </div>
          <div className="act-foot" aria-hidden="true">
            <span className="skeleton act-sk-action" />
          </div>
        </div>
      </PublicShell>
    );
  }

  if (activatedResult) {
    const isProfile = activatedResult.destinationType === 'profile';
    const profileHref =
      activatedResult.profileUrl ?? `/p/${encodeURIComponent(activatedResult.code)}`;

    return (
      <PublicShell className="act-shell">
        <div className="act-card act-card--success">
          <ActivateHead kicker="First scan" tone="positive" label="Active" />
          <div className="act-body">
            <div className="act-route-trace">
              <RedirectRoute
                code={activatedResult.code}
                destination={
                  isProfile ? `/p/${activatedResult.code}` : activatedResult.destinationUrl
                }
                status="active"
              />
            </div>

            <div className="act-success-heading">
              <span className="act-success-mark" aria-hidden="true">
                <Check strokeWidth={2.4} />
              </span>
              <h1
                ref={successTitleRef}
                tabIndex={-1}
                className="act-title act-title--success"
              >
                {isProfile ? 'Profile page activated' : 'Card activated'}
              </h1>
            </div>

            <p className="act-lede">
              Every scan of <span className="act-code-inline">/q/{activatedResult.code}</span> now
              opens {isProfile ? 'your profile page.' : 'the destination above.'}
            </p>

            {isProfile && (
              <div className="act-profile-link">
                <div className="act-profile-copy">
                  <span className="act-profile-label">Profile page</span>
                  <a
                    href={profileHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="act-profile-url"
                    title={profileHref}
                  >
                    {profileHref}
                  </a>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyProfileLink()}
                  aria-label={copiedProfileLink ? 'Profile link copied' : 'Copy profile link'}
                  className="act-profile-copy-button"
                >
                  {copiedProfileLink ? (
                    <Check className="act-copy-icon" aria-hidden="true" />
                  ) : (
                    <Copy className="act-copy-icon" aria-hidden="true" />
                  )}
                  {copiedProfileLink ? 'Copied' : 'Copy'}
                </Button>
              </div>
            )}
          </div>

          <footer className="act-foot">
            <div className="act-actions">
              <a
                href={
                  isProfile
                    ? `/p/${encodeURIComponent(activatedResult.code)}`
                    : `/q/${encodeURIComponent(activatedResult.code)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({
                  variant: 'primary',
                  size: 'lg',
                  className: ACTION_CLASS,
                })}
              >
                {isProfile ? 'Open profile page' : 'Test redirect'}
              </a>
              {authenticated && (
                <Link
                  to={`/admin/qr/${activatedResult.id}`}
                  className={buttonClass({
                    variant: 'secondary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Manage in dashboard
                </Link>
              )}
            </div>
            <p className="act-note">Later edits happen only in the dashboard.</p>
          </footer>
        </div>
      </PublicShell>
    );
  }

  if (!info || info.status === 'not_found') {
    return (
      <PublicShell className="act-shell">
        <div className="act-card">
          <ActivateHead kicker="Card status" tone="neutral" label="Not found" />
          <div className="act-body">
            <div className="act-code-row">
              <QrCode className="act-code-icon" aria-hidden="true" />
              <span className="act-code-label">Scanned code</span>
              <span className="act-code-value">/q/{displayCode}</span>
            </div>
            <h1 className="act-title">Card not found</h1>
            <p className="act-lede">
              No card matches this code. Check the printed label or contact the card issuer.
            </p>
          </div>
          <footer className="act-foot">
            <div className="act-actions">
              {authenticated ? (
                <Link
                  to="/admin"
                  className={buttonClass({
                    variant: 'primary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Back to dashboard
                </Link>
              ) : (
                <Link
                  to="/"
                  className={buttonClass({
                    variant: 'primary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Go to Tapify home
                </Link>
              )}
            </div>
          </footer>
        </div>
      </PublicShell>
    );
  }

  if (info.status === 'active') {
    const isProfile = info.destinationType === 'profile';

    return (
      <PublicShell className="act-shell">
        <div className="act-card">
          <ActivateHead kicker="Card status" tone="positive" label="Active" />
          <div className="act-body">
            <RedirectRoute
              code={info.code}
              destination={isProfile ? `/p/${info.code}` : 'Active'}
              status="active"
            />
            <h1 className="act-title">No setup needed</h1>
            <p className="act-lede">
              {isProfile
                ? 'Every scan already opens this profile page. To change it, use the dashboard.'
                : 'Every scan already redirects. To change where this card sends people, use the dashboard.'}
            </p>
          </div>
          <footer className="act-foot">
            <div className="act-actions">
              <a
                href={
                  isProfile
                    ? `/p/${encodeURIComponent(info.code)}`
                    : `/q/${encodeURIComponent(info.code)}`
                }
                className={buttonClass({
                  variant: 'primary',
                  size: 'lg',
                  className: ACTION_CLASS,
                })}
              >
                {isProfile ? 'Open profile page' : 'Continue to destination'}
              </a>
              {authenticated && (
                <Link
                  to="/admin"
                  className={buttonClass({
                    variant: 'secondary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Edit in dashboard
                </Link>
              )}
            </div>
          </footer>
        </div>
      </PublicShell>
    );
  }

  if (info.status === 'disabled') {
    return (
      <PublicShell className="act-shell">
        <div className="act-card">
          <ActivateHead kicker="Card status" tone="warning" label="Disabled" />
          <div className="act-body">
            <RedirectRoute
              code={info.code}
              destination="Paused"
              status="disabled"
            />
            <h1 className="act-title">This card is disabled</h1>
            <p className="act-lede">
              The administrator disabled this card, so scans do not open its destination. Contact
              the card issuer if this is unexpected.
            </p>
          </div>
          <footer className="act-foot">
            <div className="act-actions">
              {authenticated ? (
                <Link
                  to="/admin"
                  className={buttonClass({
                    variant: 'primary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Back to dashboard
                </Link>
              ) : (
                <Link
                  to="/"
                  className={buttonClass({
                    variant: 'primary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Go to Tapify home
                </Link>
              )}
            </div>
          </footer>
        </div>
      </PublicShell>
    );
  }

  // Unassigned card: first-scan setup is open; choose one destination type.
  return (
    <PublicShell className="act-shell">
      <div className="act-card">
        <ActivateHead kicker="First scan" tone="warning" label="Not configured" />
        <form onSubmit={handleActivate} noValidate aria-busy={submitting}>
          <div className="act-body">
            <RedirectRoute
              code={info.code}
              destination="Not set"
              status="unassigned"
            />

            <h1 className="act-title">Set up this card</h1>
            <p className="act-lede">
              This is the first scan. Choose where{' '}
              <span className="act-code-inline">/q/{info.code}</span> should send people.
            </p>

            <div
              className="act-choice-group"
              role="radiogroup"
              aria-label="Destination type"
              onKeyDown={handleChoiceKeyDown}
            >
              {SETUP_CHOICES.map((choice) => {
                const selected = mode === choice.id;
                const Icon = choice.icon;
                return (
                  <button
                    key={choice.id}
                    ref={(node) => {
                      choiceRefs.current[choice.id] = node;
                    }}
                    id={`activate-choice-${choice.id}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    disabled={submitting}
                    data-selected={selected ? 'true' : undefined}
                    onClick={() => chooseMode(choice.id)}
                    className="act-choice"
                  >
                    <span className="act-choice-icon" aria-hidden="true">
                      <Icon />
                    </span>
                    <span className="act-choice-copy">
                      <span className="act-choice-title">{choice.title}</span>
                      <span className="act-choice-desc">{choice.description}</span>
                    </span>
                    <span className="act-choice-radio" aria-hidden="true">
                      <Check />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="act-fields">
              <LabelInput
                id="activate-label"
                variant="ios"
                label="Card name (optional)"
                type="text"
                value={label}
                onChange={setLabel}
                maxLength={120}
                disabled={submitting}
                hint="A name helps you find this card in the dashboard."
              />

              <div
                key={mode}
                className={`act-form-swap${modeInteracted ? ' act-form-swap--animate' : ''}`}
              >
                {mode === 'redirect' ? (
                  <LabelInput
                    id="activate-destination"
                    variant="ios"
                    label="Destination URL"
                    type="url"
                    inputMode="url"
                    required
                    value={destinationUrl}
                    onChange={setDestinationUrl}
                    invalid={destinationInvalid}
                    disabled={submitting}
                    placeholder="https://example.com"
                    autoComplete="url"
                    hint="HTTPS only. You can change this later from the dashboard."
                    error={
                      destinationInvalid
                        ? (urlCheck?.error ?? 'Enter a valid https:// destination URL.')
                        : undefined
                    }
                  />
                ) : (
                  <ProfileEditor
                    key={info.code}
                    value={profile}
                    onChange={setProfile}
                    disabled={submitting}
                  />
                )}
              </div>
            </div>

            {error && (
              <p key={error} role="alert" className="act-error">
                <AlertCircle className="act-error-icon" aria-hidden="true" />
                <span>
                  <strong>Card not activated.</strong> {error}
                </span>
              </p>
            )}
          </div>

          <footer className="act-foot">
            <div className="act-actions">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className={ACTION_CLASS}
              >
                {submitting && <Loader2 className="act-spinner" aria-hidden="true" />}
                {submitting
                  ? 'Activating…'
                  : mode === 'profile'
                    ? 'Activate profile page'
                    : 'Activate card'}
              </Button>
              {authenticated && (
                <Link
                  to="/admin"
                  className={buttonClass({
                    variant: 'secondary',
                    size: 'lg',
                    className: ACTION_CLASS,
                  })}
                >
                  Back to dashboard
                </Link>
              )}
            </div>
          </footer>
        </form>

        <div className="act-nfc-help">
          <span className="act-nfc-icon" aria-hidden="true">
            <Nfc size={18} strokeWidth={1.8} />
          </span>
          <div className="act-nfc-copy">
            <p className="act-nfc-title">Have an NFC card?</p>
            <p className="act-nfc-text">Set up the tap separately with the free NFC Tools app.</p>
          </div>
          <NfcGuideLink newTab>Open guide</NfcGuideLink>
        </div>
      </div>
    </PublicShell>
  );
}
