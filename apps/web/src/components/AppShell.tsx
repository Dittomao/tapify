import React, { useEffect, useRef, useState } from 'react';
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
import { Link, useRouteAnnouncement, useRouter } from '../lib/router';
import { cn } from '../lib/cn';
import { BrandMark } from './BrandMark';
import { NfcGuideLink } from './NfcGuideLink';
import { ThemeToggle } from './ThemeToggle';

export interface AppShellBreadcrumb {
  label: string;
  to?: string;
}

export interface AppShellNavItem {
  label: string;
  shortLabel?: string;
  /** Destination. Omit for a section control that only calls `onSelect`. */
  to?: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Force the selected state; otherwise `match` or the current path decides. */
  active?: boolean;
  /** Custom active test for routes that do not map 1:1 to `to`. */
  match?: (pathname: string) => boolean;
  /** Runs before navigation; useful for portal sections held in local state. */
  onSelect?: () => void;
}

export interface AppShellNavGroup {
  label?: string;
  items: AppShellNavItem[];
}

export interface AppShellProps {
  breadcrumbs: AppShellBreadcrumb[];
  primaryAction?: React.ReactNode;
  /** Legacy account prop. `accountEmail` takes precedence when both are given. */
  adminEmail?: string | null;
  accountEmail?: string | null;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
  /** Replaces the admin navigation. Pass client portal groups from the same shell. */
  navGroups?: AppShellNavGroup[];
  /** Defaults to /admin, or /portal when role is `client`. */
  brandHref?: string;
  /** Switches navigation labels and the brand destination for the client portal. */
  role?: 'admin' | 'client';
  /** Accessible name for the primary navigation. */
  navLabel?: string;
  /** Replace the redirect-policy card; pass null to remove it. */
  policyCard?: React.ReactNode;
}

function NavIcon({ icon: Icon }: { icon: AppShellNavItem['icon'] }) {
  return <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
}

function defaultAdminNav(pathname: string): AppShellNavGroup[] {
  const isManageRoute =
    pathname === '/admin/manage' || /^\/admin\/qr\/\d+\/?$/.test(pathname);

  return [
    {
      label: 'Workspace',
      items: [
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
      ],
    },
    {
      label: 'Create',
      items: [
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
      ],
    },
  ];
}

function itemIsActive(item: AppShellNavItem, pathname: string): boolean {
  if (typeof item.active === 'boolean') return item.active;
  if (item.match) return item.match(pathname);
  if (!item.to) return false;
  if (item.to === '/') return pathname === '/';
  const base = item.to.split('?')[0];
  return pathname === base || pathname.startsWith(`${base}/`);
}

function NavTarget({
  item,
  active,
  onNavigate,
  className,
  focusKey,
  children,
}: {
  item: AppShellNavItem;
  active: boolean;
  onNavigate: () => void;
  className: string;
  focusKey?: string;
  children: React.ReactNode;
}) {
  const ariaCurrent = active ? ('page' as const) : undefined;
  const activate = () => {
    item.onSelect?.();
    onNavigate();
  };

  if (item.to) {
    return (
      <Link
        to={item.to}
        onClick={activate}
        aria-current={ariaCurrent}
        data-focus-key={focusKey}
        className={className}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={activate}
      aria-current={ariaCurrent}
      data-focus-key={focusKey}
      className={className}
    >
      {children}
    </button>
  );
}

export function AppShell({
  breadcrumbs,
  primaryAction,
  adminEmail,
  accountEmail,
  onLogout,
  children,
  navGroups,
  brandHref,
  role = 'admin',
  navLabel,
  policyCard,
}: AppShellProps) {
  const { pathname } = useRouter();
  const routeAnnouncement = useRouteAnnouncement();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const groups = navGroups ?? defaultAdminNav(pathname);
  const flatItems = groups.flatMap((group) => group.items);
  const mobileItems = flatItems.slice(0, 5);
  const email = accountEmail ?? adminEmail ?? null;
  const resolvedBrandHref = brandHref ?? (role === 'client' ? '/portal' : '/admin');
  const resolvedNavLabel =
    navLabel ?? (role === 'client' ? 'Client navigation' : 'Main navigation');
  const brandLabel = role === 'client' ? 'Tapify client portal' : 'Tapify overview';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (media.matches) setMobileMenuOpen(false);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        sheetRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [mobileMenuOpen]);

  const closeMenu = () => setMobileMenuOpen(false);

  const brand = (
    <Link
      to={resolvedBrandHref}
      onClick={closeMenu}
      className="ui-brand"
      data-focus-key={`brand:${resolvedBrandHref}`}
      aria-label={brandLabel}
    >
      <BrandMark className="h-7 w-7 text-ink" />
      <span className="ui-wordmark">Tapify</span>
    </Link>
  );

  const navigation = (onNavigate: () => void) => (
    <nav aria-label={resolvedNavLabel} className="ui-sidebar-nav">
      {groups.map((group, groupIndex) => (
        <div
          key={`${group.label ?? 'group'}-${groupIndex}`}
          className="ui-nav-group"
        >
          {group.label && <p className="ui-nav-group-label">{group.label}</p>}
          <div className="ui-nav-list">
            {group.items.map((item, itemIndex) => {
              const active = itemIsActive(item, pathname);
              return (
                <NavTarget
                  key={`${item.to ?? item.label}-${itemIndex}`}
                  item={item}
                  active={active}
                  onNavigate={onNavigate}
                  focusKey={`nav:${item.to ?? item.label}`}
                  className="ui-nav-item"
                >
                  <NavIcon icon={item.icon} />
                  <span className="truncate">{item.label}</span>
                </NavTarget>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="ui-sidebar-foot">
      {policyCard !== undefined ? (
        policyCard
      ) : (
        <div className="ui-policy">
          <div className="ui-policy-head">
            <QrCode aria-hidden="true" />
            <p>Redirect policy</p>
          </div>
          <p className="ui-policy-code">302 · no-store</p>
          <p className="ui-policy-note">The printed code never changes.</p>
        </div>
      )}

      <NfcGuideLink className="ui-nfc-guide-link" newTab />

      <div className="ui-account">
        <p
          className="ui-account-email"
          title={email ?? (role === 'client' ? 'Client session' : 'Admin session')}
        >
          {email ?? (role === 'client' ? 'Client session' : 'Admin session')}
        </p>
        <button
          type="button"
          onClick={() => {
            closeMenu();
            void onLogout();
          }}
          className="ui-signout"
        >
          <LogOut aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div data-ui="ios26" data-role={role} className="ui-app">
      <a href="#main-content" className="ui-skip-link">
        Skip to content
      </a>

      <div
        id="route-announcer"
        role="status"
        aria-live="polite"
        className="ui-sr-only"
      >
        {routeAnnouncement}
      </div>

      <aside className="ui-sidebar ui-glass" data-vt-sidebar>
        <div className="ui-sidebar-head">{brand}</div>
        {navigation(() => undefined)}
        {footer}
      </aside>

      {mobileMenuOpen && (
        <div className="ui-mobile-nav">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMenu}
            className="ui-scrim"
          />
          <div
            id="app-navigation-sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="ui-mobile-sheet ui-glass-strong"
          >
            <div className="ui-grabber" aria-hidden="true" />
            <div className="ui-sheet-head">
              {brand}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMenu}
                aria-label="Close navigation menu"
                className="ui-sheet-close"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            {navigation(closeMenu)}
            {footer}
          </div>
        </div>
      )}

      <div className="ui-main">
        <header
          className="ui-toolbar ui-glass ui-scroll-edge"
          data-vt-topbar
          data-scrolled={scrolled ? 'true' : 'false'}
        >
          <div className="ui-toolbar-inner">
            <div className="ui-toolbar-lead">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="app-navigation-sheet"
                className="ui-menu-button"
              >
                <Menu aria-hidden="true" />
              </button>
              <nav aria-label="Breadcrumb" className="ui-breadcrumb">
                {breadcrumbs.map((crumb, index) => {
                  const isLast = index === breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={`${crumb.label}-${index}`}>
                      {index > 0 && (
                        <span className="ui-breadcrumb-sep" aria-hidden="true">
                          /
                        </span>
                      )}
                      {crumb.to && !isLast ? (
                        <Link
                          to={crumb.to}
                          className="ui-breadcrumb-link"
                          data-focus-key={`crumb:${index}:${crumb.to}`}
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            'truncate',
                            isLast ? 'ui-breadcrumb-current' : 'ui-breadcrumb-link'
                          )}
                          aria-current={isLast ? 'page' : undefined}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>
            </div>

            <div className="ui-toolbar-actions">
              {primaryAction}
              <ThemeToggle className="h-11 w-11 lg:h-9 lg:w-9" />
            </div>
          </div>
        </header>

        <main id="main-content" className="ui-content" data-vt-content>
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="ui-mobile-tabs ui-glass"
        data-vt-tabbar
      >
        <div
          className="grid h-full"
          style={{
            gridTemplateColumns: `repeat(${Math.max(mobileItems.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {mobileItems.map((item, index) => {
            const active = itemIsActive(item, pathname);
            const Icon = item.icon;
            return (
              <NavTarget
                key={`${item.to ?? item.label}-${index}`}
                item={item}
                active={active}
                onNavigate={() => undefined}
                focusKey={`tab:${item.to ?? item.label}`}
                className="ui-tab-item"
              >
                <span className="ui-tab-icon">
                  <Icon aria-hidden="true" />
                </span>
                <span className="truncate">{item.shortLabel ?? item.label}</span>
              </NavTarget>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
