import React, { useState } from 'react';
import { QrCode } from 'lucide-react';
import { api, type AuthSessionResponse } from '../lib/api';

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
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="w-9 h-9 rounded-md bg-slate-900 text-white flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </span>
          <div>
            <span
              className="text-lg font-bold tracking-tight text-slate-900 block leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tapify
            </span>
            <span className="text-xs text-slate-500">QR Redirect Bridge</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-7">
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            {configured ? 'Sign in to Tapify' : 'Set up admin account'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            {configured
              ? 'Sign in with your administrator or client portal credentials to manage QR redirect destinations and analytics.'
              : 'Create the main admin login for this Tapify workspace. Once claimed, this setup screen locks automatically.'}
          </p>

          {notice && (
            <p className="mt-4 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-md px-3 py-2.5">
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium text-slate-700 mb-1.5">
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
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                {configured ? 'Password' : 'Create password (min. 8 characters)'}
              </label>
              <input
                id="admin-password"
                name="password"
                type="password"
                autoComplete={configured ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={configured ? 'Enter password' : 'At least 8 characters'}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            {!configured && (
              <div>
                <label
                  htmlFor="admin-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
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
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            )}

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 min-h-[44px] py-2.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? configured
                  ? 'Signing in…'
                  : 'Setting up account…'
                : configured
                  ? 'Sign in'
                  : 'Claim admin account'}
            </button>
          </form>
        </div>

        <p className="text-xs text-slate-500 mt-5 text-center leading-relaxed">
          Every printed QR encodes a permanent <code className="font-mono text-slate-700">/q/code</code>{' '}
          route with 302 no-store forwarding.
        </p>
      </div>
    </div>
  );
}
