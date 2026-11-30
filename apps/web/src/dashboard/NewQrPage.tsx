import React, { useMemo, useState } from 'react';
import { generateCode, validateDestinationUrl } from '@tapify/core';
import { api } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { QrPreviewCard } from '../components/QrPreviewCard';

export function NewQrPage() {
  const { navigate } = useRouter();
  const [label, setLabel] = useState('');
  const [serial, setSerial] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sample preview code so the admin sees what the permanent /q/<code> QR will look like
  const previewCode = useMemo(() => generateCode(6), []);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
      setError(urlCheck.error ?? 'Invalid destination URL.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createQr({
        label: label.trim() || undefined,
        serial: serial.trim() || undefined,
        destinationUrl: destinationUrl.trim() || undefined,
      });
      navigate(`/admin/qr/${res.qr.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create QR code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">Create QR Code</h1>
        <p className="text-sm text-slate-600 mt-1">
          Generate a single permanent redirect code. Leave the destination empty to manufacture it
          unassigned for first-scan activation.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 sm:p-6 space-y-5"
          noValidate
        >
          <div>
            <label htmlFor="new-qr-label" className="block text-xs font-medium text-slate-700 mb-1.5">
              Card label
            </label>
            <input
              id="new-qr-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Sharma Dental — Front Desk"
              maxLength={120}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              Internal name shown in your dashboard and CSV manifests.
            </p>
          </div>

          <div>
            <label htmlFor="new-qr-serial" className="block text-xs font-medium text-slate-700 mb-1.5">
              Serial number (optional)
            </label>
            <input
              id="new-qr-serial"
              type="text"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="e.g. TPF-0008"
              maxLength={40}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              Human-friendly identifier printed next to the QR for customer support.
            </p>
          </div>

          <div>
            <label
              htmlFor="new-qr-destination"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Initial destination URL (optional)
            </label>
            <input
              id="new-qr-destination"
              type="url"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://g.page/r/your-business/review"
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {urlCheck && !urlCheck.valid ? (
              <p className="text-xs text-red-600 mt-1" role="alert">
                {urlCheck.error}
              </p>
            ) : (
              <p className="text-xs text-slate-500 mt-1">
                HTTPS only. Leave blank to create as <strong className="font-medium text-slate-700">Unassigned</strong>{' '}
                (cards are manufactured inactive by default).
              </p>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-4 min-h-[44px] sm:min-h-[40px] text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting
                ? 'Creating…'
                : destinationUrl.trim()
                  ? 'Create & Activate QR'
                  : 'Create Unassigned QR'}
            </button>
            <Link
              to="/admin"
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 min-h-[44px] sm:min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </Link>
          </div>
        </form>

        <div className="lg:col-span-5">
          <QrPreviewCard
            code={previewCode}
            serial={serial.trim() || 'TPF-XXXX'}
            baseUrl={window.location.origin}
            showDownloads={false}
          />
          <p className="text-xs text-slate-500 mt-2.5 px-1">
            Preview uses a sample code. Your chosen card template stays selected on save so you can
            download the manufacturer-ready PNG card right away.
          </p>
        </div>
      </div>
    </div>
  );
}
