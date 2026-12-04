import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import type { UserRole } from '@tapify/core';
import { api, setAuthToken, type AuthSessionResponse } from '../lib/api';
import { RouterProvider, useRouter } from '../lib/router';
import { AppShell, type AppShellBreadcrumb } from '../components/AppShell';
import { ExpandButton } from '../components/ui/ExpandButton';
import { LoginPage } from './LoginPage';
import { OverviewPage } from './OverviewPage';
import { ManageQrsPage } from './ManageQrsPage';
import { ClientsPage } from './ClientsPage';
import { ClientPortalPage } from './ClientPortalPage';
import { NewQrPage } from './NewQrPage';
import { BulkQrPage } from './BulkQrPage';
import { QrDetailPage } from './QrDetailPage';
import { ActivatePage } from './ActivatePage';
import { NfcGuidePage } from './NfcGuidePage';
import { PublicStatusPage } from './PublicStatusPage';

function safeDecodeRouteSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

function TapifyRoutes() {
  const { pathname, search, navigate } = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setConfigured(status.configured);
      setAuthenticated(status.authenticated);
      setRole(status.role);
      setAdminEmail(status.adminEmail);
      setClientName(status.clientName);
    } catch {
      setAuthenticated(false);
      setRole(null);
      setClientName(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  useEffect(() => {
    if (!authReady || !authenticated) return;
    if (role === 'client') {
      if (
        pathname === '/login' ||
        pathname === '/portal/login' ||
        pathname === '/' ||
        pathname.startsWith('/admin')
      ) {
        navigate('/portal', { replace: true });
      }
    } else if (
      pathname === '/login' ||
      pathname === '/portal/login' ||
      pathname === '/portal'
    ) {
      navigate('/admin', { replace: true });
    }
  }, [authReady, authenticated, role, pathname, navigate]);

  const handleAuthenticated = useCallback(
    (session: AuthSessionResponse) => {
      setAuthToken(session.token);
      setConfigured(true);
      setAuthenticated(true);
      setRole(session.role);
      setAdminEmail(session.adminEmail);
      setClientName(session.clientName);

      if (session.role === 'client') {
        navigate('/portal', { replace: true });
        return;
      }

      const params = new URLSearchParams(search);
      /* A signed-out visit to a protected admin URL renders the login form
         in place, so the requested path is still in the address bar. Use it
         when the page did not carry an explicit ?next= deep link. */
      const requestedAdminPath =
        pathname === '/admin' || pathname.startsWith('/admin/')
          ? `${pathname}${search}`
          : null;
      const next = params.get('next') ?? requestedAdminPath;
      const safeNext =
        next &&
        next.startsWith('/') &&
        !next.startsWith('//') &&
        !next.startsWith('/\\') &&
        !next.startsWith('/portal')
          ? next
          : '/admin';
      navigate(safeNext, { replace: true });
    },
    [navigate, pathname, search]
  );

  const handleLogout = useCallback(async () => {
    const wasClient = role === 'client';
    try {
      await api.logout();
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setAuthenticated(false);
    setRole(null);
    setAdminEmail(null);
    setClientName(null);
    navigate(wasClient ? '/portal/login' : '/login', { replace: true });
  }, [navigate, role]);

  // Public scan fallback route (/q/:code) when disabled or unknown
  const publicScanMatch = pathname.match(/^\/q\/([^/]+)\/?$/);
  if (publicScanMatch?.[1]) {
    return <PublicStatusPage code={safeDecodeRouteSegment(publicScanMatch[1])} />;
  }

  // Public NFC setup guide. This is documentation only; no tag API is involved.
  if (/^\/guides\/nfc\/?$/.test(pathname)) {
    return <NfcGuidePage />;
  }

  // First-scan activation route (/activate/:code)
  const activateMatch = pathname.match(/^\/activate\/([^/]+)\/?$/);
  if (activateMatch?.[1]) {
    if (!authReady) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
          Loading…
        </div>
      );
    }
    return (
      <ActivatePage
        code={safeDecodeRouteSegment(activateMatch[1])}
        authenticated={authenticated && role === 'admin'}
        adminEmail={role === 'admin' ? adminEmail : null}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
        Loading Tapify…
      </div>
    );
  }

  // Admin sign-in / first-run setup and the separate client portal sign-in
  const isClientLogin = pathname === '/portal/login';
  if (pathname === '/login' || isClientLogin) {
    if (authenticated) {
      return null;
    }
    const params = new URLSearchParams(search);
    const next = params.get('next');
    const notice =
      !isClientLogin && next?.startsWith('/activate/')
        ? `Sign in to complete first-scan activation for ${next.replace('/activate/', '')}.`
        : null;
    return (
      <LoginPage
        key={isClientLogin ? 'client' : 'admin'}
        configured={configured}
        mode={isClientLogin ? 'client' : 'admin'}
        onAuthenticated={handleAuthenticated}
        notice={notice}
      />
    );
  }

  // All other routes require authentication
  if (!authenticated) {
    const clientLogin = pathname === '/portal' || pathname.startsWith('/portal/');
    const nextQuery =
      !clientLogin && pathname.startsWith('/admin') && pathname !== '/admin'
        ? `?next=${encodeURIComponent(pathname + search)}`
        : '';
    return (
      <LoginPage
        key={clientLogin ? 'client' : 'admin'}
        configured={configured}
        mode={clientLogin ? 'client' : 'admin'}
        onAuthenticated={handleAuthenticated}
        notice={nextQuery ? 'Sign in to your admin workspace to continue.' : null}
      />
    );
  }

  // Scoped Client Portal (strictly isolated from admin routes)
  if (role === 'client') {
    return (
      <ClientPortalPage
        clientName={clientName}
        clientEmail={adminEmail}
        onLogout={handleLogout}
      />
    );
  }

  const newQrButton = (
    <ExpandButton
      label="New QR"
      icon={Plus}
      tone="accent"
      expandWidth={132}
      size={38}
      to="/admin/qr/new"
      ariaLabel="New QR code"
    />
  );

  // One persistent AppShell for every admin route. Keeping the shell at the
  // same tree position preserves its state and lets the page content change
  // inside it, which is what makes the route transition a content crossfade.
  let shellBreadcrumbs: AppShellBreadcrumb[] = [{ label: 'Overview' }];
  let shellPrimaryAction: ReactNode = newQrButton;
  let shellPage: ReactNode = <OverviewPage />;

  const detailMatch = pathname.match(/^\/admin\/qr\/(\d+)\/?$/);

  if (pathname === '/admin/manage') {
    shellBreadcrumbs = [
      { label: 'Overview', to: '/admin' },
      { label: 'Cards' },
    ];
    shellPage = <ManageQrsPage />;
  } else if (pathname === '/admin/clients') {
    shellBreadcrumbs = [
      { label: 'Overview', to: '/admin' },
      { label: 'Clients' },
    ];
    shellPage = <ClientsPage />;
  } else if (pathname === '/admin/qr/new') {
    shellBreadcrumbs = [
      { label: 'Overview', to: '/admin' },
      { label: 'New QR code' },
    ];
    shellPrimaryAction = null;
    shellPage = <NewQrPage />;
  } else if (pathname === '/admin/qr/bulk') {
    shellBreadcrumbs = [
      { label: 'Overview', to: '/admin' },
      { label: 'Bulk generate' },
    ];
    shellPage = <BulkQrPage />;
  } else if (detailMatch?.[1]) {
    const id = Number(detailMatch[1]);
    shellBreadcrumbs = [
      { label: 'Cards', to: '/admin/manage' },
      { label: `QR #${id}` },
    ];
    shellPage = <QrDetailPage qrId={id} />;
  }

  return (
    <AppShell
      breadcrumbs={shellBreadcrumbs}
      primaryAction={shellPrimaryAction}
      adminEmail={adminEmail}
      onLogout={handleLogout}
    >
      {shellPage}
    </AppShell>
  );
}

export function App() {
  return (
    <RouterProvider>
      <TapifyRoutes />
    </RouterProvider>
  );
}
