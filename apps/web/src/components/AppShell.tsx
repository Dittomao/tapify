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
    { label: 'Overview', shortLabel: 'Overview', to: '/admin', icon: LayoutGrid, active: pathname === '/admin' || pathname === '/' },
    { label: 'Manage QRs', shortLabel: 'Manage', to: '/admin/manage', icon: TableProperties, active: isManageRoute },
    { label: 'Clients', shortLabel: 'Clients', to: '/admin/clients', icon: Users, active: pathname === '/admin/clients' },
    { label: 'New QR Code', shortLabel: 'New QR', to: '/admin/qr/new', icon: Plus, active: pathname === '/admin/qr/new' },
    { label: 'Bulk Generate', shortLabel: 'Bulk', to: '/admin/qr/bulk', icon: Layers, active: pathname === '/admin/qr/bulk' },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <Link
          to="/admin"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex items-center gap-2.5 text-slate-900 font-semibold tracking-tight whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <span className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </span>
          <span className="text-base font-bold">Tapify</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-2.5 px-3 min-h-[44px] lg:min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                item.active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <p className="text-xs text-slate-500 truncate mb-2.5" title={adminEmail ?? 'Admin'}>
          {adminEmail ?? 'Admin session'}
        </p>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            void onLogout();
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-3 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        {renderSidebarContent()}
      </aside>

      {/* Mobile slide-over drawer (Account & full navigation) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[84vw] bg-white border-r border-slate-200 h-full z-50 shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <header className="sticky top-0 z-20 h-12 lg:h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-md cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-sm min-w-0">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && (
                      <span className="text-slate-300 select-none shrink-0" aria-hidden="true">
                        /
                      </span>
                    )}
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap truncate max-w-[110px] sm:max-w-none"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">{primaryAction}</div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-5 pb-24 lg:py-8">
          {children}
        </main>

        {/* Mobile bottom thumb-zone navigation (keeps total sticky height <= 104px, well under 15%) */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-14">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    item.active
                      ? 'text-blue-700'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${item.active ? 'stroke-[2.25]' : ''}`} />
                  <span className="leading-none">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
