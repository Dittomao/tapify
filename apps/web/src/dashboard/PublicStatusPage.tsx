import { useEffect, useState } from 'react';
import { PublicShell } from '../components/PublicShell';
import { buttonClass } from '../components/ui/Button';
import { api, type PublicQrResponse } from '../lib/api';
import { Link } from '../lib/router';

interface PublicStatusPageProps {
  code: string;
}

type PublicStatus = 'not_found' | 'disabled' | 'active';
type StatusTone = 'text-faint' | 'text-warning' | 'text-positive';

const STATUS_COPY: Record<
  PublicStatus,
  { label: string; tone: StatusTone; title: string; sentence: string }
> = {
  not_found: {
    label: 'Not found',
    tone: 'text-faint',
    title: 'This code is not on a Tapify card.',
    sentence: 'Check the code printed on the card and scan again.',
  },
  disabled: {
    label: 'Disabled',
    tone: 'text-warning',
    title: 'This card has been disabled.',
    sentence: 'The business that issued this card can re-enable it from their Tapify dashboard.',
  },
  active: {
    label: 'Active',
    tone: 'text-positive',
    title: 'This card is active.',
    sentence: 'Scans open the destination set in the Tapify dashboard.',
  },
};

export function PublicStatusPage({ code }: PublicStatusPageProps) {
  const [info, setInfo] = useState<PublicQrResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPublicQr(code)
      .then((res) => setInfo(res))
      .catch(() => setInfo({ code: code.toUpperCase(), serial: null, status: 'not_found' }))
      .finally(() => setLoading(false));
  }, [code]);

  const status: PublicStatus | null = loading
    ? null
    : info?.status === 'disabled'
      ? 'disabled'
      : info?.status === 'active'
        ? 'active'
        : 'not_found';

  const copy = status ? STATUS_COPY[status] : null;
  const displayCode = (info?.code ?? code).toUpperCase();

  return (
    <PublicShell className="max-w-lg">
      <section
        className="panel overflow-hidden"
        aria-labelledby="public-status-title"
        aria-busy={loading}
        aria-live="polite"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-3.5 sm:px-8">
          <span className="text-[12px] font-medium text-muted">Card status</span>
          {copy ? (
            <span
              className={`inline-flex min-h-6 items-center gap-1.5 rounded-control border border-line bg-raised px-2 text-[11px] font-medium ${copy.tone}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {copy.label}
            </span>
          ) : (
            <span className="skeleton h-6 w-20 rounded-control" aria-hidden="true" />
          )}
        </div>

        <div className="px-6 pt-6 sm:px-8 sm:pt-7">
          <h1
            id="public-status-title"
            className={
              copy
                ? 'text-[1.5rem] font-semibold leading-[1.2] tracking-[-0.025em] text-ink'
                : 'sr-only'
            }
          >
            {copy ? copy.title : 'Card status'}
          </h1>

          {copy ? (
            <>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{copy.sentence}</p>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-line py-4">
                <span className="text-[12px] font-medium text-muted">Card code</span>
                <span className="mono-id text-[15px] font-medium tracking-[0.01em]">
                  <span className="text-faint">/q/</span>
                  <span className="text-accent">{displayCode}</span>
                </span>
              </div>
            </>
          ) : (
            <>
              <p className="sr-only">Checking this card…</p>

              <div aria-hidden="true">
                <div className="mt-2 space-y-2.5">
                  <div className="skeleton h-7 w-4/5" />
                  <div className="skeleton h-4 w-full" />
                  <div className="skeleton h-4 w-2/3" />
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-line py-4">
                  <div className="skeleton h-3.5 w-16" />
                  <div className="skeleton h-5 w-28" />
                </div>
              </div>
            </>
          )}
        </div>

        <div
          className={`border-t border-line px-6 py-3.5 sm:px-8 ${
            loading ? 'bg-surface' : 'bg-raised'
          }`}
        >
          {loading ? (
            <div className="skeleton h-11 w-full rounded-control" aria-hidden="true" />
          ) : status === 'not_found' ? (
            <Link
              to="/"
              className={buttonClass({
                variant: 'secondary',
                size: 'lg',
                className: 'min-h-11 w-full',
              })}
            >
              Go to Tapify home
            </Link>
          ) : status === 'active' ? (
            <a
              href={`/q/${encodeURIComponent(displayCode)}`}
              className={buttonClass({
                variant: 'primary',
                size: 'lg',
                className: 'min-h-11 w-full',
              })}
            >
              Test the redirect
            </a>
          ) : (
            <p className="flex min-h-11 items-center text-[12px] leading-relaxed text-muted">
              Scans do not redirect while the card is disabled.
            </p>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
