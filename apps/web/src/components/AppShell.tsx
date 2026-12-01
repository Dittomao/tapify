import React, { useState } from 'react';
import {
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  QrCode,
  TableProperties,
  Users,
  X,
} from 'lucide-react';
import { Link, useRouter } from '../lib/router';
import { cn } from '../lib/cn';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface AppShellProps {
  breadcrumbs: BreadcrumbItem[];
  primaryAction?: React.ReactNode;
  adminEmail: string | null;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}

function NavIcon({ icon: Icon }: { icon: React.ComponentType<{ className?: string }> }) {
  return <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function AppShell({
  breadcrumbs,
  primaryAction,
  adminEmail,
  onLogout,
  children,
}: AppShellProps) {
  const { pathname } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isManageRoute =
    pathname === '/admin/manage' || /^\/admin\/qr\/\d+\/?$/.test(pathname);

  const navItems = [
    {
      label: 'Overview',
      shortLabel: 'Overview',
      to: '/admin',
      icon: LayoutGrid,
      active: pathname === '/admin' || pathname === '/',
    },
    {
      label: 'Cards',
      shortLabel: 'Cards',
      to: '/admin/manage',
      icon: TableProperties,
      active: isManageRoute,
    },
    {
      label: 'Clients',
      shortLabel: 'Clients',
      to: '/admin/clients',
      icon: Users,
      active: pathname === '/admin/clients',
    },
    {
      label: 'New QR',
      shortLabel: 'New',
      to: '/admin/qr/new',
      icon: Plus,
      active: pathname === '/admin/qr/new',
    },
    {
      label: 'Bulk generate',
      shortLabel: 'Bulk',
      to: '/admin/qr/bulk',
      icon: Layers,
      active: pathname === '/admin/qr/bulk',
    },
  ];

  const primaryNav = navItems.slice(0, 3);
  const createNav = navItems.slice(3);

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <Link
          to="/admin"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex min-w-0 items-center gap-2.5 text-ink"
          aria-label="Tapify overview"
        >
          <BrandMark className="h-7 w-7 text-ink" />
          <span className="truncate text-[15px] font-semibold tracking-[-0.02em]">Tapify</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="btn btn-ghost btn-icon -mr-1.5 lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 pb-4 pt-1">
        <p className="px-2 pb-1.5 pt-2 text-[11px] font-medium text-faint">Workspace</p>
        <div className="space-y-0.5">
          {primaryNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={item.active ? 'page' : undefined}
              className={cn('nav-item', item.active && 'nav-item-active')}
            >
              <NavIcon icon={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>

        <p className="px-2 pb-1.5 pt-5 text-[11px] font-medium text-faint">Create</p>
        <div className="space-y-0.5">
          {createNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={item.active ? 'page' : undefined}
              className={cn('nav-item', item.active && 'nav-item-active')}
            >
              <NavIcon icon={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>

      <div className="shrink-0 space-y-3 px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="rounded-card border border-line bg-surface px-3 py-2.5">
          <div className="flex items-center gap-2">
            <QrCode className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <p className="text-[11px] font-medium text-muted">Redirect policy</p>
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-ink">302 · no-store</p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted">
            The printed code never changes.
          </p>
        </div>

        <div className="border-t border-line pt-3">
          <p className="truncate px-1 text-[12px] text-muted" title={adminEmail ?? 'Admin'}>
            {adminEmail ?? 'Admin session'}
          </p>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              void onLogout();
            }}
            className="btn btn-ghost btn-sm mt-1 w-full justify-start px-1 text-muted hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-control bg-surface px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[228px] flex-col bg-canvas lg:flex">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/35"
          />
          <aside className="relative z-10 flex h-full w-[288px] max-w-[86vw] flex-col border-r border-line bg-canvas">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-h-[100dvh] flex-col lg:pl-[228px]">
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-3 bg-canvas px-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="btn btn-ghost btn-icon -ml-1.5 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              {breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${index}`}>
                    {index > 0 && (
                      <span className="select-none text-faint" aria-hidden="true">
                        /
                      </span>
                    )}
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="max-w-[10rem] truncate text-muted transition-colors hover:text-ink"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="max-w-[14rem] truncate font-medium text-ink">
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {primaryAction}
            <ThemeToggle className="h-10 w-10" />
          </div>
        </header>

        <main id="main-content" className="flex-1 lg:pr-2 lg:pb-2">
          <div className="sheet min-h-[calc(100dvh-3rem)] rounded-none px-4 py-5 sm:px-6 sm:py-6 lg:min-h-[calc(100dvh-3.5rem)] lg:rounded-sheet lg:px-7 lg:py-7">
            <div className="mx-auto w-full max-w-[1240px] pb-20 lg:pb-0">{children}</div>
          </div>
        </main>

        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <div className="grid h-14 grid-cols-5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
                    item.active ? 'text-accent' : 'text-muted hover:text-ink'
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
