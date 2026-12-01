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
import { Button, buttonClass } from './ui/Button';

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
      const stampText = includeCaption ? code : null;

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
        serial: null,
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
    <div className="panel">
      <div className="panel-header items-center">
        <div>
          <h2 className="panel-title">
            {selectedTemplate ? 'Print-ready card' : 'Redirect QR'}
          </h2>
          <p className="panel-desc">
            The printed code stays the same when you change the destination.
          </p>
        </div>
        <span className="font-mono text-[11px] text-muted tabular-nums">
          ECC {ecLevel} · {selectedTemplate ? `${selectedTemplate.naturalWidth}×${selectedTemplate.naturalHeight}px` : '4-module quiet zone'}
        </span>
      </div>

      <div className="panel-body space-y-4">
        <div className="space-y-1.5">
          <p className="text-[12px] font-medium text-muted">Card template</p>
          <CardTemplatePicker value={templateId} onChange={handleTemplateChange} compact />
        </div>

        <div className="flex justify-center rounded-card border border-line bg-raised p-3 sm:p-4">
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
                  ? 'h-auto w-full max-w-[300px] rounded-[4px] border border-line bg-white'
                  : 'h-auto w-48 max-w-full rounded-[2px] bg-white sm:w-52'
              }
            />
          ) : (
            <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-[4px] bg-surface text-xs text-muted">
              {renderingPreview ? 'Applying QR to card…' : 'Generating preview…'}
            </div>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-medium text-muted">
            Permanent address encoded in the QR
          </p>
          <div className="flex items-center gap-2 rounded-control border border-line bg-raised px-3 py-2">
            <code
              className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink"
              title={redirectUrl}
            >
              {redirectUrl}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy permanent redirect URL"
              className="btn btn-ghost btn-sm shrink-0 px-1.5 text-muted hover:text-ink"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-positive" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
          <div
            className="segmented w-full sm:w-auto"
            role="group"
            aria-label="Error correction level"
          >
            <button
              type="button"
              onClick={() => setEcLevel('Q')}
              aria-pressed={ecLevel === 'Q'}
              className={`min-h-[38px] flex-1 sm:min-h-[30px] ${ecLevel === 'Q' ? 'bg-surface text-ink shadow-none' : ''}`}
            >
              Level Q (25%)
            </button>
            <button
              type="button"
              onClick={() => setEcLevel('H')}
              aria-pressed={ecLevel === 'H'}
              className={`min-h-[38px] flex-1 sm:min-h-[30px] ${ecLevel === 'H' ? 'bg-surface text-ink shadow-none' : ''}`}
            >
              Level H (30%)
            </button>
          </div>

          <label className="inline-flex cursor-pointer select-none items-center gap-2.5 py-1 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={includeCaption}
              onChange={(e) => setIncludeCaption(e.target.checked)}
              className="h-4 w-4 rounded-[3px] border-line-strong accent-[var(--accent)]"
            />
            {selectedTemplate ? 'Stamp QR ID on card' : 'Print QR ID caption'}
          </label>
        </div>

        {showDownloads && qrId && (
          <div className="space-y-2.5 border-t border-line pt-4">
            {selectedTemplate && (
              <Button
                variant="primary"
                onClick={handleDownloadCard}
                disabled={downloading !== null}
                className="min-h-[44px] w-full sm:min-h-10"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                {downloading === 'card'
                  ? 'Rendering print card…'
                  : `Download ${selectedTemplate.shortName} card (PNG)`}
              </Button>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant={selectedTemplate ? 'secondary' : 'primary'}
                onClick={handleDownloadSvg}
                disabled={downloading !== null}
                className="min-h-[44px] sm:min-h-9"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {downloading === 'svg' ? 'Exporting…' : 'QR only (SVG)'}
              </Button>
              <Button
                variant="secondary"
                onClick={handleDownloadPng}
                disabled={downloading !== null}
                className="min-h-[44px] sm:min-h-9"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {downloading === 'png' ? 'Exporting…' : 'QR only (PNG)'}
              </Button>
            </div>

            <a
              href={`/q/${encodeURIComponent(code)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({
                variant: 'ghost',
                className: 'min-h-[44px] w-full sm:min-h-9',
              })}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Test redirect (/q/{code})
            </a>

            {downloadError && (
              <p className="text-[12px] text-negative" role="alert">
                {downloadError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
