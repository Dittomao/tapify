import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { UserRole } from '@tapify/core';
import { api, setAuthToken, type AuthSessionResponse } from '../lib/api';
import { RouterProvider, useRouter } from '../lib/router';
import { AppShell } from '../components/AppShell';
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
import { PublicStatusPage } from './PublicStatusPage';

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
      const next = params.get('next');
      const safeNext =
        next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/portal')
          ? next
          : '/admin';
      navigate(safeNext, { replace: true });
    },
    [navigate, search]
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
    return <PublicStatusPage code={decodeURIComponent(publicScanMatch[1])} />;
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
        code={decodeURIComponent(activateMatch[1])}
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

  // /admin/manage
  if (pathname === '/admin/manage') {
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Overview', to: '/admin' },
          { label: 'Cards' },
        ]}
        primaryAction={newQrButton}
        adminEmail={adminEmail}
        onLogout={handleLogout}
      >
        <ManageQrsPage />
      </AppShell>
    );
  }

  // /admin/clients
  if (pathname === '/admin/clients') {
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Overview', to: '/admin' },
          { label: 'Clients' },
        ]}
        primaryAction={newQrButton}
        adminEmail={adminEmail}
        onLogout={handleLogout}
      >
        <ClientsPage />
      </AppShell>
    );
  }

  // /admin/qr/new
  if (pathname === '/admin/qr/new') {
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Overview', to: '/admin' },
          { label: 'New QR code' },
        ]}
        adminEmail={adminEmail}
        onLogout={handleLogout}
      >
        <NewQrPage />
      </AppShell>
    );
  }

  // /admin/qr/bulk
  if (pathname === '/admin/qr/bulk') {
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Overview', to: '/admin' },
          { label: 'Bulk generate' },
        ]}
        primaryAction={newQrButton}
        adminEmail={adminEmail}
        onLogout={handleLogout}
      >
        <BulkQrPage />
      </AppShell>
    );
  }

  // /admin/qr/:id
  const detailMatch = pathname.match(/^\/admin\/qr\/(\d+)\/?$/);
  if (detailMatch?.[1]) {
    const id = Number(detailMatch[1]);
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Cards', to: '/admin/manage' },
          { label: `QR #${id}` },
        ]}
        primaryAction={newQrButton}
        adminEmail={adminEmail}
        onLogout={handleLogout}
      >
        <QrDetailPage qrId={id} />
      </AppShell>
    );
  }

  // Default: / or /admin
  return (
    <AppShell
      breadcrumbs={[{ label: 'Overview' }]}
      primaryAction={newQrButton}
      adminEmail={adminEmail}
      onLogout={handleLogout}
    >
      <OverviewPage />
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
