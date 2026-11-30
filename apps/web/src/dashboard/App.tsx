import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { UserRole } from '@tapify/core';
import { api, setAuthToken, type AuthSessionResponse } from '../lib/api';
import { Link, RouterProvider, useRouter } from '../lib/router';
import { AppShell } from '../components/AppShell';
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
      if (pathname === '/login' || pathname === '/' || pathname.startsWith('/admin')) {
        navigate('/portal', { replace: true });
      }
    } else if (pathname === '/login' || pathname === '/portal') {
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
        next && next.startsWith('/') && !next.startsWith('//') && next !== '/portal'
          ? next
          : '/admin';
      navigate(safeNext, { replace: true });
    },
    [navigate, search]
  );

  const handleLogout = useCallback(async () => {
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
    navigate('/login', { replace: true });
  }, [navigate]);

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
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading Tapify…
      </div>
    );
  }

  // Login / first-run admin setup
  if (pathname === '/login') {
    if (authenticated) {
      return null;
    }
    const params = new URLSearchParams(search);
    const next = params.get('next');
    const notice = next?.startsWith('/activate/')
      ? `Sign in to complete first-scan activation for ${next.replace('/activate/', '')}.`
      : null;
    return (
      <LoginPage
        configured={configured}
        onAuthenticated={handleAuthenticated}
        notice={notice}
      />
    );
  }

  // All other routes require authentication
  if (!authenticated) {
    const nextQuery =
      pathname !== '/' && pathname !== '/admin' && pathname !== '/portal'
        ? `?next=${encodeURIComponent(pathname + search)}`
        : '';
    return (
      <LoginPage
        configured={configured}
        onAuthenticated={handleAuthenticated}
        notice={
          nextQuery
            ? 'Sign in to continue to your Tapify dashboard.'
            : null
        }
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
    <Link
      to="/admin/qr/new"
      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
    >
      <Plus className="w-3.5 h-3.5" />
      <span className="sm:hidden">New</span>
      <span className="hidden sm:inline">New QR Code</span>
    </Link>
  );

  // /admin/manage
  if (pathname === '/admin/manage') {
    return (
      <AppShell
        breadcrumbs={[
          { label: 'Overview', to: '/admin' },
          { label: 'Manage QRs' },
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
          { label: 'New QR Code' },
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
          { label: 'Bulk Generate' },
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
          { label: 'Manage QRs', to: '/admin/manage' },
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
