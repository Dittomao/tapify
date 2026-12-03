import React from 'react';
import { Link } from '../lib/router';
import { cn } from '../lib/cn';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

export function PublicShell({
  children,
  className,
  variant = 'default',
}: {
  children: React.ReactNode;
  className?: string;
  /** `auth` drops the public header/footer so a page can own its full-bleed frame. */
  variant?: 'default' | 'auth';
}) {
  if (variant === 'auth') {
    return <div className={cn('min-h-[100dvh] bg-canvas text-ink', className)}>{children}</div>;
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2.5" aria-label="Tapify home">
          <BrandMark className="h-7 w-7 text-ink" />
          <span className="font-display text-[16px]">Tapify</span>
        </Link>
        <ThemeToggle className="h-11 w-11" />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className={cn('w-full', className)}>{children}</div>
      </main>

      <footer className="px-5 pb-6 text-center text-[11px] text-muted">
        302 · no-store — the printed code never changes.
      </footer>
    </div>
  );
}
