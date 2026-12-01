import React, { useState } from 'react';
import { api, type AuthSessionResponse } from '../lib/api';
import { PublicShell } from '../components/PublicShell';
import { Button } from '../components/ui/Button';

interface LoginPageProps {
  configured: boolean;
  onAuthenticated: (session: AuthSessionResponse) => void;
  notice?: string | null;
}

export function LoginPage({ configured, onAuthenticated, notice }: LoginPageProps) {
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
        ? await api.login(trimmedEmail, password)
        : await api.setupAdmin(trimmedEmail, password);
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicShell className="max-w-5xl self-start lg:self-center">
      <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12 xl:gap-16">
        <aside className="mx-auto flex w-full max-w-md flex-col lg:col-span-5 lg:mx-0 lg:max-w-none">
          <p className="text-[1.25rem] font-medium leading-[1.3] tracking-[-0.03em] text-ink sm:text-[1.375rem] lg:text-[1.5rem] lg:leading-[1.25]">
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
            <li className="border-b border-line py-2.5 font-mono text-[12px] tracking-[-0.01em]">
              302 · no-store
            </li>
            <li className="border-b border-line py-2.5">Cards are inactive until assigned</li>
            <li className="py-2.5">The printed code never changes.</li>
          </ul>
        </aside>

        <div className="mx-auto w-full max-w-md lg:col-span-7 lg:mx-0 lg:max-w-none">
          <div className="panel overflow-hidden">
            <div className="px-6 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-9">
              <h1 className="text-[1.5rem] font-semibold leading-[1.2] tracking-[-0.025em] text-ink">
                {configured ? 'Sign in' : 'Set up admin account'}
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                {configured
                  ? 'Sign in to manage card destinations and review scans.'
                  : 'Create the workspace’s first admin account — setup closes once it exists.'}
              </p>

              {notice && (
                <p className="mt-5 rounded-control border border-accent/20 bg-accent-soft px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  {notice}
                </p>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                <div>
                  <label htmlFor="admin-email" className="label">
                    {configured ? 'Email address' : 'Admin email'}
                  </label>
                  <input
                    id="admin-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="input min-h-11 sm:min-h-10"
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className="label">
                    {configured ? 'Password' : 'Create password'}
                  </label>
                  <input
                    id="admin-password"
                    name="password"
                    type="password"
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={configured ? 'Enter password' : 'Choose a password'}
                    aria-describedby={!configured ? 'admin-password-hint' : undefined}
                    className="input min-h-11 sm:min-h-10"
                  />
                  {!configured && (
                    <p id="admin-password-hint" className="hint">
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                {!configured && (
                  <div>
                    <label htmlFor="admin-confirm-password" className="label">
                      Confirm password
                    </label>
                    <input
                      id="admin-confirm-password"
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="input min-h-11 sm:min-h-10"
                    />
                  </div>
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
                    ? configured
                      ? 'Signing in…'
                      : 'Setting up account…'
                    : configured
                      ? 'Sign in'
                      : 'Claim admin account'}
                </Button>
              </form>
            </div>

            <p className="border-t border-line bg-raised px-6 py-3.5 text-[12px] leading-relaxed text-muted sm:px-8">
              {configured
                ? 'Only the dashboard can change a card destination.'
                : 'The first account becomes the workspace admin.'}
            </p>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
