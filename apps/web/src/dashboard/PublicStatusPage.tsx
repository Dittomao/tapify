import { useEffect, useState } from 'react';
import { PublicShell } from '../components/PublicShell';
import { buttonClass } from '../components/ui/Button';
import { api, type PublicQrResponse } from '../lib/api';
import { Link } from '../lib/router';
import './PublicStatusPage.css';

interface PublicStatusPageProps {
  code: string;
}

type PublicStatus = 'not_found' | 'disabled' | 'active';
type StatusTone = 'neutral' | 'warning' | 'positive';

const STATUS_COPY: Record<
  PublicStatus,
  { label: string; tone: StatusTone; title: string; sentence: string }
> = {
  not_found: {
    label: 'Not found',
    tone: 'neutral',
    title: 'This code is not on a Tapify card.',
    sentence: 'Check the code printed on the card and scan again.',
  },
  disabled: {
    label: 'Disabled',
    tone: 'warning',
    title: 'This card has been disabled.',
    sentence: 'The business that issued this card can re-enable it from their Tapify dashboard.',
  },
  active: {
    label: 'Active',
    tone: 'positive',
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
    <PublicShell className="ps-shell max-w-[500px]">
      <section
        className="ps-card"
        aria-labelledby="public-status-title"
        aria-busy={loading}
        aria-live="polite"
      >
        <header className="ps-head">
          <span className="ps-kicker">Card status</span>
          {copy ? (
            <span key={status} className={`ps-chip ps-chip--${copy.tone}`}>
              <span className="ps-chip-dot" aria-hidden="true" />
              {copy.label}
            </span>
          ) : (
            <span className="skeleton ps-sk-chip" aria-hidden="true" />
          )}
        </header>

        <div className="ps-body">
          <h1 id="public-status-title" className={copy ? 'ps-title' : 'sr-only'}>
            {copy ? copy.title : 'Card status'}
          </h1>

          {copy ? (
            <div key={status} className="ps-content">
              <p className="ps-sentence">{copy.sentence}</p>

              <div className="ps-route">
                <span className="ps-route-label">Card code</span>
                <span className="ps-route-code">
                  <span className="ps-route-prefix">/q/</span>
                  {displayCode}
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="ps-loading" aria-hidden="true">
                <div className="skeleton ps-sk-title" />
                <div className="skeleton ps-sk-title ps-sk-title-short" />

                <div className="ps-sk-copy">
                  <div className="skeleton ps-sk-line" />
                  <div className="skeleton ps-sk-line ps-sk-line-short" />
                </div>

                <div className="ps-route ps-route--loading">
                  <div className="skeleton ps-sk-label" />
                  <div className="skeleton ps-sk-code" />
                </div>
              </div>
              <p className="sr-only">Checking this card…</p>
            </>
          )}
        </div>

        <footer className={`ps-foot${loading ? ' ps-foot--loading' : ''}`}>
          {loading ? (
            <div className="skeleton ps-sk-action" aria-hidden="true" />
          ) : status === 'not_found' ? (
            <Link
              to="/"
              className={buttonClass({
                variant: 'secondary',
                size: 'lg',
                className: 'ps-action',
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
                className: 'ps-action',
              })}
            >
              Test the redirect
            </a>
          ) : (
            <p className="ps-note">Scans do not redirect while the card is disabled.</p>
          )}
        </footer>
      </section>
    </PublicShell>
  );
}
