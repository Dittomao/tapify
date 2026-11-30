import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Printer } from 'lucide-react';
import { buildRedirectUrl } from '@tapify/core';
import { generateQrSvg, type QrErrorCorrection } from '@tapify/qr';
import { api } from '../lib/api';
import {
  getCardTemplateById,
  getSavedTemplateId,
  setSavedTemplateId,
  type CardTemplateId,
} from '../lib/cardTemplates';
import {
  downloadSingleCardTemplate,
  renderCardTemplateDataUrl,
} from '../lib/cardRenderer';
import { CardTemplatePicker } from './CardTemplatePicker';

interface QrPreviewCardProps {
  qrId?: number;
  code: string;
  serial?: string | null;
  baseUrl: string;
  showDownloads?: boolean;
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function QrPreviewCard({
  qrId,
  code,
  serial,
  baseUrl,
  showDownloads = true,
}: QrPreviewCardProps) {
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [ecLevel, setEcLevel] = useState<QrErrorCorrection>('Q');
  const [includeCaption, setIncludeCaption] = useState(true);
  const [previewUri, setPreviewUri] = useState<string>('');
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState<'card' | 'svg' | 'png' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const redirectUrl = buildRedirectUrl(baseUrl, code);
  const safeBaseName = `${serial ? `${serial}_` : ''}${code}`.replace(/[^A-Za-z0-9._-]/g, '-');
  const selectedTemplate = getCardTemplateById(templateId);

  const handleTemplateChange = (next: CardTemplateId) => {
    setTemplateId(next);
    setSavedTemplateId(next);
  };

  useEffect(() => {
    let active = true;
    setRenderingPreview(true);

    if (selectedTemplate) {
      const stampText = includeCaption
        ? serial
          ? `${serial} · ${code}`
          : code
        : null;

      renderCardTemplateDataUrl({
        redirectUrl,
        template: selectedTemplate,
        errorCorrectionLevel: ecLevel,
        stampText,
        targetWidth: 720,
      })
        .then((dataUrl) => {
          if (active) setPreviewUri(dataUrl);
        })
        .catch(() => {
          if (active) setPreviewUri('');
        })
        .finally(() => {
          if (active) setRenderingPreview(false);
        });
    } else {
      generateQrSvg(redirectUrl, {
        errorCorrectionLevel: ecLevel,
        margin: 4,
        captionCode: includeCaption ? code : undefined,
        captionSerial: includeCaption ? serial : undefined,
      })
        .then((svg) => {
          if (active) setPreviewUri(svgToDataUri(svg));
        })
        .catch(() => {
          if (active) setPreviewUri('');
        })
        .finally(() => {
          if (active) setRenderingPreview(false);
        });
    }

    return () => {
      active = false;
    };
  }, [redirectUrl, selectedTemplate, ecLevel, includeCaption, code, serial]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback unavailable in restricted frames
    }
  };

  const handleDownloadCard = async () => {
    if (!selectedTemplate) return;
    setDownloading('card');
    setDownloadError(null);
    try {
      await downloadSingleCardTemplate({
        code,
        serial,
        baseUrl,
        template: selectedTemplate,
        errorCorrectionLevel: ecLevel,
        includeStamp: includeCaption,
      });
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Print card export failed.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadSvg = async () => {
    if (!qrId) return;
    setDownloading('svg');
    setDownloadError(null);
    try {
      await api.downloadSvg(qrId, `${safeBaseName}.svg`, ecLevel, includeCaption);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'SVG download failed.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPng = async () => {
    if (!qrId) return;
    setDownloading('png');
    setDownloadError(null);
    try {
      await api.downloadPng(qrId, `${safeBaseName}.png`, ecLevel);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'PNG download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          {selectedTemplate ? 'Print-Ready Card' : 'Encoded Redirect QR'}
        </h2>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          ECC {ecLevel} · {selectedTemplate ? `${selectedTemplate.naturalWidth}×${selectedTemplate.naturalHeight}px` : '4-mod quiet zone'}
        </span>
      </div>

      {/* Physical Card Template Picker */}
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-slate-600">Card template</p>
        <CardTemplatePicker value={templateId} onChange={handleTemplateChange} compact />
      </div>

      {/* Live Composited Card or Plain QR Preview */}
      <div className="flex justify-center bg-slate-50 border border-slate-200 rounded-md p-3 sm:p-4">
        {previewUri ? (
          <img
            src={previewUri}
            alt={
              selectedTemplate
                ? `${selectedTemplate.name} with QR code encoding ${redirectUrl}`
                : `QR code encoding ${redirectUrl}`
            }
            referrerPolicy="no-referrer"
            className={
              selectedTemplate
                ? 'w-full max-w-[300px] h-auto rounded-md border border-slate-200/80 shadow-xs bg-white'
                : 'w-48 sm:w-52 h-auto max-w-full bg-white rounded-sm'
            }
          />
        ) : (
          <div className="w-full max-w-[280px] aspect-square bg-slate-100 rounded-md flex items-center justify-center text-xs text-slate-500">
            {renderingPreview ? 'Applying QR to card…' : 'Generating preview…'}
          </div>
        )}
      </div>

      <div>
        <p className="text-xs text-slate-500 mb-1">Permanent redirect address (encoded in QR)</p>
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
          <code className="text-xs font-mono text-slate-800 truncate flex-1 min-w-0" title={redirectUrl}>
            {redirectUrl}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy permanent redirect URL"
            className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-full sm:w-auto"
          role="group"
          aria-label="Error correction level"
        >
          <button
            type="button"
            onClick={() => setEcLevel('Q')}
            className={`flex-1 sm:flex-none px-2.5 min-h-[38px] sm:min-h-[30px] py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              ecLevel === 'Q'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Level Q (25%)
          </button>
          <button
            type="button"
            onClick={() => setEcLevel('H')}
            className={`flex-1 sm:flex-none px-2.5 min-h-[38px] sm:min-h-[30px] py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              ecLevel === 'H'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Level H (30%)
          </button>
        </div>

        <label className="inline-flex items-center gap-2.5 py-1 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeCaption}
            onChange={(e) => setIncludeCaption(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          {selectedTemplate ? 'Stamp serial & code on card' : 'Print code caption'}
        </label>
      </div>

      {showDownloads && qrId && (
        <div className="pt-3.5 border-t border-slate-100 space-y-2.5">
          {selectedTemplate && (
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={downloading !== null}
              className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] sm:min-h-[40px] text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {downloading === 'card'
                ? 'Rendering print card…'
                : `Download ${selectedTemplate.shortName} Card (PNG)`}
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={downloading !== null}
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium rounded-md disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer ${
                selectedTemplate
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              {downloading === 'svg' ? 'Exporting…' : 'QR Only (SVG)'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading !== null}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading === 'png' ? 'Exporting…' : 'QR Only (PNG)'}
            </button>
          </div>

          <a
            href={`/q/${encodeURIComponent(code)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[38px] text-xs font-medium rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Test Redirect (/q/{code})
          </a>

          {downloadError && (
            <p className="text-xs text-red-600" role="alert">
              {downloadError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
