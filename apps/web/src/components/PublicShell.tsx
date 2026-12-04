import React, { useEffect, useState } from 'react';
import { Link, useRouteAnnouncement } from '../lib/router';
import { cn } from '../lib/cn';
import { BrandMark } from './BrandMark';
import { NfcGuideLink } from './NfcGuideLink';
import { ThemeToggle } from './ThemeToggle';

function DefaultPublicShell({
  children,
  className,
  showGuideLink,
}: {
  children: React.ReactNode;
  className?: string;
  showGuideLink: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const routeAnnouncement = useRouteAnnouncement();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div data-ui="ios26" className="ui-public">
      <div
        id="route-announcer"
        role="status"
        aria-live="polite"
        className="ui-sr-only"
      >
        {routeAnnouncement}
      </div>

      <header
        className="ui-public-bar ui-glass ui-scroll-edge"
        data-scrolled={scrolled ? 'true' : 'false'}
      >
        <Link to="/" className="ui-brand" aria-label="Tapify home">
          <BrandMark className="h-7 w-7 text-ink" />
          <span className="ui-wordmark">Tapify</span>
        </Link>
        <ThemeToggle className="h-11 w-11 lg:h-9 lg:w-9" />
      </header>

      <main className="ui-public-main">
        <div className={cn('ui-public-content', className)}>{children}</div>
      </main>

      <footer className="ui-public-footer">
        <span>302 · no-store — the printed code never changes.</span>
        {showGuideLink ? (
          <>
            <span className="nfc-guide-footer-sep" aria-hidden="true">
              ·
            </span>
            <NfcGuideLink newTab>NFC setup guide</NfcGuideLink>
          </>
        ) : null}
      </footer>
    </div>
  );
}

export function PublicShell({
  children,
  className,
  variant = 'default',
  showGuideLink = true,
}: {
  children: React.ReactNode;
  className?: string;
  /** `auth` drops the public header/footer so a page can own its full-bleed frame. */
  variant?: 'default' | 'auth';
  /** Set false on the guide itself so the footer does not link to its own page. */
  showGuideLink?: boolean;
}) {
  if (variant === 'auth') {
    return <div className={cn('min-h-[100dvh] bg-canvas text-ink', className)}>{children}</div>;
  }

  return (
    <DefaultPublicShell className={className} showGuideLink={showGuideLink}>
      {children}
    </DefaultPublicShell>
  );
}
