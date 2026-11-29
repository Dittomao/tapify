import React, { useState } from 'react';
import { Archive, Download } from 'lucide-react';
import { buildRedirectUrl, isTemporaryTestOrigin, type QrLink } from '@tapify/core';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { StatusText } from '../components/StatusText';

export function BulkQrPage() {
  const [count, setCount] = useState('10');
  const [serialPrefix, setSerialPrefix] = useState('TPF');
  const [startSequence, setStartSequence] = useState('10');
  const [labelPrefix, setLabelPrefix] = useState('Print Batch');
  const [ecLevel, setEcLevel] = useState<'Q' | 'H'>('Q');
  const [includeCaption, setIncludeCaption] = useState(true);
  const [includePng, setIncludePng] = useState(true);

  const [creating, setCreating] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdItems, setCreatedItems] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);
  const isTestOrigin = isTemporaryTestOrigin(publicBaseUrl);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 100) {
      setError('Enter a whole number between 1 and 100.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.createBulkQrs({
        count: parsedCount,
        serialPrefix: serialPrefix.trim() || undefined,
        startSequence: startSequence ? Number(startSequence) : 1,
        labelPrefix: labelPrefix.trim() || undefined,
      });
      setCreatedItems(res.items);
      setPublicBaseUrl(res.publicBaseUrl || window.location.origin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk generation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadZip = async () => {
    if (createdItems.length === 0) return;
    setDownloadingZip(true);
    setError(null);
    try {
      await api.downloadBulkZip({
        ids: createdItems.map((i) => i.id),
        errorCorrectionLevel: ecLevel,
        includeCaption,
        includePng,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP download failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (createdItems.length === 0) return;
    setDownloadingCsv(true);
    setError(null);
    try {
      await api.downloadCsv(createdItems.map((i) => i.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV download failed.');
    } finally {
      setDownloadingCsv(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
          Bulk QR Generation
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manufacture a batch of unassigned QR codes, then export a ZIP of print-ready SVGs, PNGs,
          and a CSV manifest. Activate each card on first scan or later from the dashboard.
        </p>
      </div>

      {isTestOrigin && (
        <div
          role="note"
          className="bg-amber-50/70 border border-amber-200 rounded-lg px-4 py-3.5 text-sm text-amber-950"
        >
          <p className="font-medium text-amber-900">
            Testing address active — great for phone scans, hold off on mass printing
          </p>
          <p className="text-xs text-amber-900/85 mt-1 leading-relaxed">
            QR codes generated here encode{' '}
            <code className="font-mono text-[11px] bg-white/80 border border-amber-200/80 rounded px-1.5 py-0.5 text-amber-950 break-all">
              {publicBaseUrl}/q/CODE
            </code>
            . Connect your permanent short domain before ordering physical printed cards so your
            printed QR links stay active long-term.
          </p>
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-lg p-4 sm:p-6 space-y-5"
        noValidate
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="bulk-count" className="block text-xs font-medium text-slate-700 mb-1.5">
              Quantity (1–100)
            </label>
            <input
              id="bulk-count"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="bulk-serial" className="block text-xs font-medium text-slate-700 mb-1.5">
              Serial prefix (optional)
            </label>
            <input
              id="bulk-serial"
              type="text"
              value={serialPrefix}
              onChange={(e) => setSerialPrefix(e.target.value)}
              placeholder="TPF"
              maxLength={16}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="bulk-start" className="block text-xs font-medium text-slate-700 mb-1.5">
              Starting number
            </label>
            <input
              id="bulk-start"
              type="number"
              inputMode="numeric"
              min={1}
              value={startSequence}
              onChange={(e) => setStartSequence(e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="bulk-label" className="block text-xs font-medium text-slate-700 mb-1.5">
              Batch label prefix
            </label>
            <input
              id="bulk-label"
              type="text"
              value={labelPrefix}
              onChange={(e) => setLabelPrefix(e.target.value)}
              placeholder="Print Batch"
              maxLength={60}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="QR error correction">
              <button
                type="button"
                onClick={() => setEcLevel('Q')}
                className={`px-2.5 min-h-[36px] sm:min-h-[30px] py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  ecLevel === 'Q'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ECC Q (25%)
              </button>
              <button
                type="button"
                onClick={() => setEcLevel('H')}
                className={`px-2.5 min-h-[36px] sm:min-h-[30px] py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  ecLevel === 'H'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ECC H (30%)
              </button>
            </div>

            <label className="inline-flex items-center gap-2 min-h-[36px] text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCaption}
                onChange={(e) => setIncludeCaption(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Caption SVGs with code &amp; serial
            </label>

            <label className="inline-flex items-center gap-2 min-h-[36px] text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePng}
                onChange={(e) => setIncludePng(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Include 1024px PNGs in ZIP
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full lg:w-auto px-4 min-h-[44px] sm:min-h-[40px] text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {creating ? 'Generating batch…' : `Generate ${count || '0'} Unassigned QRs`}
          </button>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
            {error}
          </p>
        )}
      </form>

      {createdItems.length > 0 && (
        <section
          aria-label="Generated batch results"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Generated {createdItems.length} Unassigned QR Codes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ready to download for physical card printing.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={downloadingZip}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                {downloadingZip ? 'Packaging ZIP…' : 'Download ZIP (SVGs + PNGs + CSV)'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={downloadingCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingCsv ? 'Exporting…' : 'Download CSV'}
              </button>
            </div>
          </div>

          {/* Mobile Result Cards */}
          <ul className="md:hidden divide-y divide-slate-200">
            {createdItems.map((item) => (
              <li key={item.id} className="p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-semibold text-sm text-slate-900">
                      {item.code}
                    </span>
                    {item.serial && (
                      <span className="font-mono text-xs text-slate-500 truncate">
                        {item.serial}
                      </span>
                    )}
                  </div>
                  <StatusText status={item.status} />
                </div>
                <p className="text-sm text-slate-700 truncate">{item.label ?? '—'}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <code className="font-mono text-xs text-slate-500 truncate min-w-0">
                    {buildRedirectUrl(publicBaseUrl, item.code)}
                  </code>
                  <Link
                    to={`/admin/qr/${item.id}`}
                    className="inline-flex items-center px-3 min-h-[36px] text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md whitespace-nowrap shrink-0"
                  >
                    Inspect
                  </Link>
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-4 pr-3">Code</th>
                  <th className="py-2.5 px-3">Serial</th>
                  <th className="py-2.5 px-3">Label</th>
                  <th className="py-2.5 px-3">Encoded Redirect URL</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {createdItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pl-4 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {item.code}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {item.serial ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{item.label ?? '—'}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600">
                      {buildRedirectUrl(publicBaseUrl, item.code)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusText status={item.status} />
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                      <Link
                        to={`/admin/qr/${item.id}`}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
