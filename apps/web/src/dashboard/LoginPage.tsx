import React, { useState } from 'react';
import { ShieldCheck, Store } from 'lucide-react';
import { api, type AuthSessionResponse } from '../lib/api';
import { Link } from '../lib/router';
import { PublicShell } from '../components/PublicShell';
import { Button, buttonClass } from '../components/ui/Button';
import { LabelInput } from '../components/ui/LabelInput';

export type LoginMode = 'admin' | 'client';

interface LoginPageProps {
  configured: boolean;
  mode?: LoginMode;
  onAuthenticated: (session: AuthSessionResponse) => void;
  notice?: string | null;
}

export function LoginPage({
  configured,
  mode = 'admin',
  onAuthenticated,
  notice,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }

    if (!configured) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = configured
        ? await api.login(trimmedEmail, password, mode)
        : await api.setupAdmin(trimmedEmail, password);
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'client' && !configured) {
    return (
      <PublicShell className="max-w-lg">
        <div className="panel overflow-hidden">
          <div className="px-6 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-9">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-1 text-[11px] font-medium text-muted">
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Client portal
            </p>
            <h1 className="mt-4 text-[1.75rem] leading-[1.1] text-ink">Portal not open yet</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              The workspace admin needs to finish first-time setup before client logins can be
              used. Client accounts are created from the admin’s Clients page.
            </p>
            <Link
              to="/login"
              className={buttonClass({
                variant: 'primary',
                size: 'lg',
                className: 'mt-6 min-h-11 w-full sm:min-h-10',
              })}
            >
              Set up the workspace
            </Link>
          </div>
          <p className="border-t border-line bg-raised px-6 py-3.5 text-[12px] leading-relaxed text-muted sm:px-8">
            Already set up? Ask your admin for a portal login.
          </p>
        </div>
      </PublicShell>
    );
  }

  const isSetup = !configured;
  const isAdmin = mode === 'admin';
  const title = isSetup ? 'Set up admin account' : isAdmin ? 'Admin sign in' : 'Client sign in';
  const description = isSetup
    ? 'Create the workspace’s first admin account — setup closes once it exists.'
    : isAdmin
      ? 'Manage cards, destinations, and client accounts. Admin and client sign-ins are separate.'
      : 'See the cards assigned to your business, track scans, and request more. Only your admin can edit destinations.';

  return (
    <PublicShell className="max-w-5xl self-start lg:self-center">
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-12 xl:gap-16">
        <aside className="mx-auto flex w-full min-w-0 max-w-md flex-col lg:col-span-5 lg:mx-0 lg:max-w-none">
          <p className="font-display text-[1.25rem] leading-[1.3] text-ink sm:text-[1.375rem] lg:text-[1.5rem] lg:leading-[1.25]">
            <span className="block">One printed code.</span>
            <span className="block">One destination you can change.</span>
          </p>

          <div className="mt-5 rounded-control border border-line bg-raised px-4 py-3 lg:mt-8">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-muted">
              <span>Card</span>
              <span className="mono-id font-medium text-ink">K8R4N2</span>
              <span className="text-faint" aria-hidden="true">
                →
              </span>
              <span className="sr-only">redirects to</span>
              <span className="mono-id font-medium text-accent">/q/K8R4N2</span>
              <span className="text-faint" aria-hidden="true">
                →
              </span>
              <span className="sr-only">redirects to</span>
              <span className="mono-id text-muted">destination</span>
            </div>
          </div>

          <ul className="mt-10 hidden border-t border-line text-[12px] leading-relaxed text-muted lg:block">
            {isAdmin ? (
              <>
                <li className="border-b border-line py-2.5 font-mono text-[12px] tracking-[-0.01em]">
                  302 · no-store
                </li>
                <li className="border-b border-line py-2.5">Cards are inactive until assigned</li>
                <li className="py-2.5">The printed code never changes.</li>
              </>
            ) : (
              <>
                <li className="border-b border-line py-2.5">Read-only portal access</li>
                <li className="border-b border-line py-2.5">Only cards assigned to your business</li>
                <li className="py-2.5">Request more cards whenever you need them.</li>
              </>
            )}
          </ul>
        </aside>

        <div className="mx-auto w-full min-w-0 max-w-md lg:col-span-7 lg:mx-0 lg:max-w-none">
          <div className="panel overflow-hidden">
            {configured && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-raised px-4 py-2.5 sm:px-6">
                <span className="text-[11px] font-medium text-faint">Sign in as</span>
                <nav aria-label="Sign-in type" className="segmented">
                  <Link to="/login" aria-current={isAdmin ? 'page' : undefined}>
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Admin
                  </Link>
                  <Link to="/portal/login" aria-current={!isAdmin ? 'page' : undefined}>
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Client portal
                  </Link>
                </nav>
              </div>
            )}

            <div className="px-6 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-9">
              <p className="text-[11px] font-medium text-faint">
                {isAdmin ? 'Admin workspace' : 'Client portal'}
              </p>
              <h1 className="mt-1 text-[1.75rem] leading-[1.1] text-ink">{title}</h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{description}</p>

              {notice && (
                <p className="mt-5 rounded-control border border-accent/20 bg-accent-soft px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  {notice}
                </p>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                <LabelInput
                  id={isAdmin ? 'admin-email' : 'client-login-email'}
                  label={isAdmin ? 'Admin email' : 'Portal email'}
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={setEmail}
                />

                <div>
                  <LabelInput
                    id={isAdmin ? 'admin-password' : 'client-login-password'}
                    label={isSetup ? 'Create password' : 'Password'}
                    type="password"
                    name="password"
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={setPassword}
                    describedBy={isSetup ? 'admin-password-hint' : undefined}
                  />
                  {isSetup && (
                    <p id="admin-password-hint" className="hint">
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                {isSetup && (
                  <LabelInput
                    id="admin-confirm-password"
                    label="Confirm password"
                    type="password"
                    name="confirmPassword"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                  />
                )}

                {error && (
                  <p
                    role="alert"
                    className="rounded-control border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] leading-5 text-negative-ink"
                  >
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="min-h-11 w-full sm:min-h-10"
                  disabled={submitting}
                >
                  {submitting
                    ? isSetup
                      ? 'Setting up account…'
                      : isAdmin
                        ? 'Signing in…'
                        : 'Opening portal…'
                    : isSetup
                      ? 'Claim admin account'
                      : isAdmin
                        ? 'Sign in to workspace'
                        : 'Sign in to client portal'}
                </Button>
              </form>
            </div>

            <div className="border-t border-line bg-raised px-6 py-3.5 text-[12px] leading-relaxed text-muted sm:px-8">
              {isSetup ? (
                'The first account becomes the workspace admin. Client logins are created later from the Clients page.'
              ) : isAdmin ? (
                <>
                  Client with a portal account?{' '}
                  <Link
                    to="/portal/login"
                    className="font-medium text-ink underline underline-offset-2 hover:text-muted"
                  >
                    Sign in to the client portal
                  </Link>
                  .
                </>
              ) : (
                <>
                  Your login is created by your Tapify admin. Need access? Contact them.
                  <span className="mt-1 block">
                    Workspace admin?{' '}
                    <Link
                      to="/login"
                      className="font-medium text-ink underline underline-offset-2 hover:text-muted"
                    >
                      Admin sign in
                    </Link>
                    .
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
