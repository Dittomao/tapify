import React, { useEffect, useState } from 'react';
import { Archive, Download, Printer } from 'lucide-react';
import { buildRedirectUrl, isTemporaryTestOrigin, type QrLink } from '@tapify/core';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import {
  getCardTemplateById,
  getSavedTemplateId,
  setSavedTemplateId,
  type CardTemplateId,
} from '../lib/cardTemplates';
import {
  downloadBulkCardTemplateZip,
  downloadSingleCardTemplate,
  renderCardTemplateDataUrl,
} from '../lib/cardRenderer';
import { CardTemplatePicker } from '../components/CardTemplatePicker';
import { StatusText } from '../components/StatusText';

export function BulkQrPage() {
  const [count, setCount] = useState('10');
  const [serialPrefix, setSerialPrefix] = useState('TPF');
  const [startSequence, setStartSequence] = useState('10');
  const [labelPrefix, setLabelPrefix] = useState('Print Batch');
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [ecLevel, setEcLevel] = useState<'Q' | 'H'>('Q');
  const [includeCaption, setIncludeCaption] = useState(false);
  const [includePng, setIncludePng] = useState(true);

  const [sampleCardUri, setSampleCardUri] = useState('');
  const [creating, setCreating] = useState(false);
  const [downloadingCardsZip, setDownloadingCardsZip] = useState(false);
  const [cardZipProgress, setCardZipProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [downloadingSingleId, setDownloadingSingleId] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdItems, setCreatedItems] = useState<QrLink[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);

  const isTestOrigin = isTemporaryTestOrigin(publicBaseUrl);
  const selectedTemplate = getCardTemplateById(templateId);

  const handleTemplateChange = (next: CardTemplateId) => {
    setTemplateId(next);
    setSavedTemplateId(next);
  };

  useEffect(() => {
    if (!selectedTemplate) {
      setSampleCardUri('');
      return;
    }
    let active = true;
    const sampleSerial = serialPrefix.trim()
      ? `${serialPrefix.trim()}-${String(Number(startSequence) || 1).padStart(4, '0')}`
      : null;
    const sampleRedirect = buildRedirectUrl(publicBaseUrl, 'SAMPLE');

    renderCardTemplateDataUrl({
      redirectUrl: sampleRedirect,
      template: selectedTemplate,
      errorCorrectionLevel: ecLevel,
      stampText: includeCaption ? (sampleSerial ? `${sampleSerial} · SAMPLE` : 'SAMPLE') : null,
      targetWidth: 460,
    })
      .then((url) => {
        if (active) setSampleCardUri(url);
      })
      .catch(() => {
        if (active) setSampleCardUri('');
      });

    return () => {
      active = false;
    };
  }, [selectedTemplate, publicBaseUrl, ecLevel, includeCaption, serialPrefix, startSequence]);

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

  const handleDownloadCardsZip = async () => {
    if (createdItems.length === 0 || !selectedTemplate) return;
    setDownloadingCardsZip(true);
    setCardZipProgress({ done: 0, total: createdItems.length });
    setError(null);
    try {
      await downloadBulkCardTemplateZip({
        links: createdItems,
        baseUrl: publicBaseUrl,
        template: selectedTemplate,
        errorCorrectionLevel: ecLevel,
        includeStamp: includeCaption,
        includeRawSvg: true,
        onProgress: (done, total) => setCardZipProgress({ done, total }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Print cards ZIP export failed.');
    } finally {
      setDownloadingCardsZip(false);
      setCardZipProgress(null);
    }
  };

  const handleDownloadSingleCard = async (item: QrLink) => {
    if (!selectedTemplate) return;
    setDownloadingSingleId(item.id);
    setError(null);
    try {
      await downloadSingleCardTemplate({
        code: item.code,
        serial: item.serial,
        baseUrl: publicBaseUrl,
        template: selectedTemplate,
        errorCorrectionLevel: ecLevel,
        includeStamp: includeCaption,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Card download failed.');
    } finally {
      setDownloadingSingleId(null);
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
        includeCaption: true,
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
          Manufacture a batch of unassigned QR codes pre-applied onto your physical card template,
          ready to send straight to your printer as a ZIP along with a CSV manifest.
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

        {/* Physical Card Template Selector + Live Miniature Preview */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className={selectedTemplate ? 'lg:col-span-8 space-y-2' : 'lg:col-span-12 space-y-2'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">Physical card template</p>
              <span className="text-xs text-slate-500">
                {selectedTemplate
                  ? `Each QR is pre-applied onto ${selectedTemplate.name}`
                  : 'Export raw QR SVGs & PNGs without a card background'}
              </span>
            </div>
            <CardTemplatePicker value={templateId} onChange={handleTemplateChange} />
          </div>

          {selectedTemplate && (
            <div className="lg:col-span-4 flex items-center gap-3.5 bg-slate-50 border border-slate-200 rounded-md p-3">
              <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-sm overflow-hidden bg-white border border-slate-200">
                {sampleCardUri ? (
                  <img
                    src={sampleCardUri}
                    alt={`Sample ${selectedTemplate.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100 animate-pulse" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {selectedTemplate.name}
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Print resolution:{' '}
                  <span className="font-mono text-slate-700">
                    {selectedTemplate.naturalWidth}×{selectedTemplate.naturalHeight}px
                  </span>
                  . Each file in the ZIP gets its own unique QR code automatically.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
            <div
              className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md"
              role="group"
              aria-label="QR error correction"
            >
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
              {selectedTemplate ? 'Stamp serial & code on card' : 'Caption SVGs with code & serial'}
            </label>

            {!selectedTemplate && (
              <label className="inline-flex items-center gap-2 min-h-[36px] text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePng}
                  onChange={(e) => setIncludePng(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                Include 1024px PNGs in ZIP
              </label>
            )}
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
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Generated {createdItems.length} Unassigned QR Codes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedTemplate
                  ? `Ready to download as ${selectedTemplate.name} print files (${selectedTemplate.naturalWidth}×${selectedTemplate.naturalHeight}px PNGs).`
                  : 'Ready to download for physical card printing.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              {selectedTemplate && (
                <button
                  type="button"
                  onClick={handleDownloadCardsZip}
                  disabled={downloadingCardsZip}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {downloadingCardsZip && cardZipProgress
                    ? `Rendering ${cardZipProgress.done}/${cardZipProgress.total}…`
                    : `Download Print Cards ZIP (${createdItems.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={downloadingZip}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium rounded-md disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer ${
                  selectedTemplate
                    ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                    : 'text-white bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                {downloadingZip ? 'Packaging ZIP…' : 'QR-Only ZIP'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={downloadingCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingCsv ? 'Exporting…' : 'CSV'}
              </button>
            </div>
          </div>

          {/* Mobile Result Cards */}
          <ul className="md:hidden divide-y divide-slate-200">
            {createdItems.map((item) => (
              <li key={item.id} className="p-3.5 space-y-2">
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
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedTemplate && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadSingleCard(item)}
                        disabled={downloadingSingleId === item.id}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {downloadingSingleId === item.id ? '…' : 'Card'}
                      </button>
                    )}
                    <Link
                      to={`/admin/qr/${item.id}`}
                      className="inline-flex items-center px-3 min-h-[36px] text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md whitespace-nowrap shrink-0"
                    >
                      Inspect
                    </Link>
                  </div>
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
                  <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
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
                      <div className="inline-flex items-center gap-3">
                        {selectedTemplate && (
                          <button
                            type="button"
                            onClick={() => void handleDownloadSingleCard(item)}
                            disabled={downloadingSingleId === item.id}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingSingleId === item.id ? 'Rendering…' : 'Card PNG'}
                          </button>
                        )}
                        <Link
                          to={`/admin/qr/${item.id}`}
                          className="text-xs font-medium text-blue-700 hover:underline"
                        >
                          Inspect
                        </Link>
                      </div>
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
