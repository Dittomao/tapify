import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, QrCode } from 'lucide-react';
import { validateDestinationUrl } from '@tapify/core';
import { api, type PublicQrResponse } from '../lib/api';
import { Link } from '../lib/router';

interface ActivatePageProps {
  code: string;
  authenticated: boolean;
  adminEmail: string | null;
}

export function ActivatePage({ code, authenticated, adminEmail }: ActivatePageProps) {
  const [info, setInfo] = useState<PublicQrResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [destinationUrl, setDestinationUrl] = useState('');
  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activatedResult, setActivatedResult] = useState<{
    id: number;
    code: string;
    destinationUrl: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPublicQr(code);
      setInfo(res);
    } catch {
      setInfo({ code: code.toUpperCase(), serial: null, status: 'not_found' });
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    setActivatedResult(null);
    setDestinationUrl('');
    setLabel('');
    setError(null);
    void loadStatus();
  }, [loadStatus]);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateDestinationUrl(destinationUrl);
    if (!check.valid) {
      setError(check.error ?? 'Enter a valid https:// destination URL.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.activateQr(code, destinationUrl, label.trim() || undefined);
      setActivatedResult({
        id: res.qr.id,
        code: res.qr.code,
        destinationUrl: res.qr.destination_url ?? destinationUrl,
      });
      setInfo((prev) => (prev ? { ...prev, status: 'active' } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span
              className="text-base font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tapify
            </span>
          </div>
          {authenticated && (
            <Link to="/admin" className="py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
              Back to Dashboard
            </Link>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-7">
          {loading ? (
            <div className="space-y-3 py-4">
              <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          ) : activatedResult ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <h1 className="text-lg font-semibold text-slate-900">QR Code Activated</h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Card <code className="font-mono font-semibold text-slate-900">{activatedResult.code}</code>{' '}
                now forwards every scan to{' '}
                <code className="font-mono text-xs text-slate-800 break-all">
                  {activatedResult.destinationUrl}
                </code>
                . Future edits happen only in the admin dashboard.
              </p>

              <div className="pt-2 flex flex-col gap-2.5">
                <a
                  href={`/q/${encodeURIComponent(activatedResult.code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] py-2.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  Test Redirect (/q/{activatedResult.code})
                </a>
                <Link
                  to={`/admin/qr/${activatedResult.id}`}
                  className="w-full inline-flex items-center justify-center px-4 min-h-[44px] py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Manage in Admin Dashboard
                </Link>
              </div>
            </div>
          ) : !info || info.status === 'not_found' ? (
            <div className="space-y-3">
              <h1 className="text-lg font-semibold text-slate-900">QR code not found</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                No card matches code{' '}
                <code className="font-mono text-slate-800">{code.toUpperCase()}</code>. Check the
                printed label or contact the card issuer.
              </p>
            </div>
          ) : info.status === 'active' ? (
            // Decision 0005: After activation, /activate/:code NEVER shows an edit form.
            <div className="space-y-4">
              <h1 className="text-lg font-semibold text-slate-900">This QR code is already active</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Card <code className="font-mono font-semibold text-slate-900">{info.code}</code> has
                already been configured. To update its destination, use the admin dashboard.
              </p>
              <div className="flex flex-col gap-2.5 pt-1">
                <a
                  href={`/q/${encodeURIComponent(info.code)}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] py-2.5 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                >
                  Continue to Destination
                </a>
                {authenticated && (
                  <Link
                    to="/admin"
                    className="w-full inline-flex items-center justify-center px-4 min-h-[44px] py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    Edit in Admin Dashboard
                  </Link>
                )}
              </div>
            </div>
          ) : info.status === 'disabled' ? (
            <div className="space-y-3">
              <h1 className="text-lg font-semibold text-slate-900">This QR code is inactive</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Card <code className="font-mono text-slate-800">{info.code}</code> has been disabled
                by its administrator.
              </p>
            </div>
          ) : !authenticated ? (
            // Unassigned + unauthenticated: neutral "not active yet" page + Admin login link
            <div className="space-y-4">
              <p className="text-xs font-mono text-slate-500">
                Code {info.code}
                {info.serial ? ` · ${info.serial}` : ''}
              </p>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                This card is not active yet
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                This physical QR card has not been linked to a destination. If you are the card
                administrator, sign in to complete first-scan activation.
              </p>
              <div className="pt-2">
                <Link
                  to={`/login?next=${encodeURIComponent(`/activate/${info.code}`)}`}
                  className="w-full inline-flex items-center justify-center px-4 min-h-[44px] py-2.5 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                >
                  Admin login to activate
                </Link>
              </div>
            </div>
          ) : (
            // Unassigned + authenticated admin: first-scan destination setup form
            <form onSubmit={handleActivate} className="space-y-4" noValidate>
              <div>
                <p className="text-xs font-mono text-slate-500">
                  First-scan setup · {info.code}
                  {info.serial ? ` · ${info.serial}` : ''}
                </p>
                <h1 className="text-xl font-semibold text-slate-900 tracking-tight mt-1">
                  Activate QR Code
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Signed in as {adminEmail}. After activation, this route redirects immediately and
                  future edits happen only in <code className="font-mono">/admin</code>.
                </p>
              </div>

              <div>
                <label
                  htmlFor="activate-destination"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Destination URL (https://)
                </label>
                <input
                  id="activate-destination"
                  type="url"
                  required
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  placeholder="https://g.page/r/business/review"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
                {urlCheck && !urlCheck.valid && (
                  <p className="text-xs text-red-600 mt-1" role="alert">
                    {urlCheck.error}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="activate-label"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Card label (optional)
                </label>
                <input
                  id="activate-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Reception Desk Stand"
                  maxLength={120}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              {error && (
                <p
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 min-h-[44px] py-2.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Activating…' : 'Activate QR code'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
