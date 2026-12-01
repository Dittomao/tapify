import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { validateDestinationUrl } from '@tapify/core';
import { api, type PublicQrResponse } from '../lib/api';
import { Link } from '../lib/router';
import { PublicShell } from '../components/PublicShell';
import { RedirectRoute } from '../components/RedirectRoute';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';

const ACTION_CLASS = 'min-h-[44px] w-full sm:min-h-10';
const TITLE_CLASS = 'mt-6 text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink';

interface ActivatePageProps {
  code: string;
  authenticated: boolean;
  adminEmail: string | null;
}

export function ActivatePage({ code, authenticated }: ActivatePageProps) {
  const [info, setInfo] = useState<PublicQrResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [destinationUrl, setDestinationUrl] = useState('');
  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activatedResult, setActivatedResult] = useState<{
    id: number;
    code: string;
    destinationUrl: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPublicQr(code);
      setInfo(res);
    } catch {
      setInfo({ code: code.toUpperCase(), serial: null, status: 'not_found' });
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    setActivatedResult(null);
    setDestinationUrl('');
    setLabel('');
    setError(null);
    void loadStatus();
  }, [loadStatus]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const destinationInvalid = Boolean(destinationUrl.trim() && urlCheck && !urlCheck.valid);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateDestinationUrl(destinationUrl);
    if (!check.valid) {
      setError(check.error ?? 'Enter a valid https:// destination URL.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.activateQr(code, destinationUrl, label.trim() || undefined);
      setActivatedResult({
        id: res.qr.id,
        code: res.qr.code,
        destinationUrl: res.qr.destination_url ?? destinationUrl,
      });
      setInfo((prev) => (prev ? { ...prev, status: 'active' } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicShell className="max-w-lg">
      <div className="panel p-5 sm:p-7">
        {loading ? (
          <div role="status">
            <h1 className="sr-only">Loading card</h1>
            <span className="sr-only">Loading card status…</span>
            <div className="space-y-5">
              <div className="skeleton h-5 w-36" />
              <div className="skeleton h-9 w-full" />
              <div className="space-y-2">
                <div className="skeleton h-7 w-56" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-4/5" />
              </div>
              <div className="space-y-2">
                <div className="skeleton h-3.5 w-20" />
                <div className="skeleton h-11 w-full" />
                <div className="skeleton h-3.5 w-64" />
              </div>
              <div className="space-y-2">
                <div className="skeleton h-3.5 w-28" />
                <div className="skeleton h-11 w-full" />
              </div>
              <div className="skeleton h-11 w-full" />
            </div>
          </div>
        ) : activatedResult ? (
          <div>
            <Badge tone="positive" dot>
              Activated
            </Badge>
            <RedirectRoute
              className="mt-4"
              code={activatedResult.code}
              destination={activatedResult.destinationUrl}
              status="active"
            />
            <h1 className={TITLE_CLASS}>Card activated</h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              Every scan of{' '}
              <span className="mono-id text-ink">/q/{activatedResult.code}</span> now opens this
              destination.
            </p>
            <div className="mt-3 rounded-control border border-line bg-raised px-3.5 py-3">
              <p className="text-[11px] font-medium text-muted">Destination</p>
              <p className="mt-1 font-mono text-[13px] leading-5 break-all text-ink">
                {activatedResult.destinationUrl}
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={`/q/${encodeURIComponent(activatedResult.code)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({ variant: 'primary', size: 'lg', className: ACTION_CLASS })}
              >
                Test redirect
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
            <p className="mt-4 border-t border-line pt-3 text-[12px] leading-5 text-faint">
              Later edits happen only in the dashboard.
            </p>
          </div>
        ) : !info || info.status === 'not_found' ? (
          <div>
            <Badge tone="neutral" dot>
              Code not found
            </Badge>
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-control border border-line bg-raised px-3 py-2">
              <span className="text-[11px] font-medium text-muted">Scanned route</span>
              <span className="mono-id text-[12px] text-ink">/q/{code.toUpperCase()}</span>
            </div>
            <h1 className={TITLE_CLASS}>Card not found</h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              No card matches this code. Check the printed label or contact the card issuer.
            </p>
            {authenticated && (
              <div className="mt-6">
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
              </div>
            )}
          </div>
        ) : info.status === 'active' ? (
          <div>
            <Badge tone="positive" dot>
              This card is already active
            </Badge>
            <RedirectRoute
              className="mt-4"
              code={info.code}
              destination="Set"
              status="active"
            />
            <h1 className={TITLE_CLASS}>No setup needed</h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              Every scan already redirects. To change where this card sends people, use the
              dashboard.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={`/q/${encodeURIComponent(info.code)}`}
                className={buttonClass({ variant: 'primary', size: 'lg', className: ACTION_CLASS })}
              >
                Continue to destination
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
          </div>
        ) : info.status === 'disabled' ? (
          <div>
            <Badge tone="neutral" dot>
              Card disabled
            </Badge>
            <RedirectRoute
              className="mt-4"
              code={info.code}
              destination="Paused"
              status="disabled"
            />
            <h1 className={TITLE_CLASS}>This card is disabled</h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              The administrator disabled this card, so scans do not redirect. Contact the card
              issuer if this is unexpected.
            </p>
            {authenticated && (
              <div className="mt-6">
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
              </div>
            )}
          </div>
        ) : (
          // Unassigned card: direct first-scan destination setup (no login required)
          <form onSubmit={handleActivate} className="space-y-5" noValidate>
            <div>
              <Badge tone="warning" dot>
                Card not configured
              </Badge>
              <RedirectRoute
                className="mt-4"
                code={info.code}
                destination="Not set"
                status="unassigned"
              />
              <h1 className={TITLE_CLASS}>Set the destination</h1>
              <p className="mt-2 text-sm leading-6 text-muted">
                This is the first scan. Set where{' '}
                <span className="mono-id text-ink">/q/{info.code}</span> should send people.
              </p>
            </div>

            <div>
              <label htmlFor="activate-destination" className="label">
                Destination URL
              </label>
              <input
                id="activate-destination"
                type="url"
                required
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://g.page/r/your-business/review"
                aria-invalid={destinationInvalid ? true : undefined}
                aria-describedby={
                  destinationInvalid
                    ? 'activate-destination-hint activate-destination-error'
                    : 'activate-destination-hint'
                }
                className="input min-h-[44px] font-mono sm:min-h-10"
              />
              <p id="activate-destination-hint" className="hint">
                HTTPS only. You can change this later from the dashboard.
              </p>
              {destinationInvalid && (
                <p
                  id="activate-destination-error"
                  className="mt-1.5 text-[12px] leading-5 text-negative-ink"
                  role="alert"
                >
                  {urlCheck?.error ?? 'Enter a valid https:// destination URL.'}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="activate-label" className="label">
                Card name (optional)
              </label>
              <input
                id="activate-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Reception desk"
                maxLength={120}
                className="input min-h-[44px] sm:min-h-10"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-[13px] leading-5 text-negative-ink"
              >
                <span className="font-medium">Card not activated.</span> {error}
              </p>
            )}

            <div className="flex flex-col gap-2.5">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className={ACTION_CLASS}
              >
                {submitting ? 'Activating…' : 'Activate card'}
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
          </form>
        )}
      </div>
    </PublicShell>
  );
}
