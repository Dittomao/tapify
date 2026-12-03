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
import { Switch } from './ui/Switch';
import { Generate } from './Generate';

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
    <div className="ui-group overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-[22px] tracking-[-0.01em] text-ink">
            {selectedTemplate ? 'Print-ready card' : 'Redirect QR'}
          </h2>
          <p className="mt-0.5 max-w-[52ch] text-[12px] leading-5 text-muted">
            The printed code stays the same when you change the destination.
          </p>
        </div>
        <span className="rounded-full bg-raised px-2.5 py-1 font-mono text-[11px] text-muted tabular-nums">
          ECC {ecLevel} ·{' '}
          {selectedTemplate
            ? `${selectedTemplate.naturalWidth}×${selectedTemplate.naturalHeight}px`
            : '4-module quiet zone'}
        </span>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink">Card template</p>
          <CardTemplatePicker value={templateId} onChange={handleTemplateChange} compact />
        </div>

        <div
          className="rounded-[16px] border border-line bg-raised p-4 sm:p-5"
          data-qr-target={code}
        >
          <div className="flex justify-center">
            {previewUri ? (
              <Generate
                src={previewUri}
                alt={
                  selectedTemplate
                    ? `${selectedTemplate.name} with QR code encoding ${redirectUrl}`
                    : `QR code encoding ${redirectUrl}`
                }
                variant="qr"
                initialMade
                auto
                pace={2}
                ripple={30}
                corner={16}
                actionLabel="Preview again"
                className="w-full max-w-[320px]"
              />
            ) : (
              <div
                className="flex aspect-square w-full max-w-[300px] items-center justify-center rounded-[16px] border border-line bg-surface text-center text-[12px] leading-5 text-muted"
                aria-busy={renderingPreview || undefined}
              >
                {renderingPreview ? 'Applying QR to card…' : 'Generating preview…'}
              </div>
            )}
          </div>
          <p className="mt-3 text-center text-[11px] leading-4 text-faint">
            Scan a test print before sending the card to production.
          </p>
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink">
            Permanent address encoded in the QR
          </p>
          <div className="flex items-center gap-2 rounded-control border border-line bg-raised py-1 pl-3 pr-1">
            <code
              className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink tabular-nums"
              title={redirectUrl}
            >
              {redirectUrl}
            </code>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              aria-label="Copy permanent redirect URL"
              className="min-h-11 shrink-0 px-2 sm:min-h-9"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-positive" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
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
              className={`min-h-11 flex-1 sm:min-h-9 ${ecLevel === 'Q' ? 'bg-surface text-ink shadow-none' : ''}`}
            >
              Level Q (25%)
            </button>
            <button
              type="button"
              onClick={() => setEcLevel('H')}
              aria-pressed={ecLevel === 'H'}
              className={`min-h-11 flex-1 sm:min-h-9 ${ecLevel === 'H' ? 'bg-surface text-ink shadow-none' : ''}`}
            >
              Level H (30%)
            </button>
          </div>

          <Switch checked={includeCaption} onChange={setIncludeCaption} className="py-1">
            {selectedTemplate ? 'Stamp QR ID on card' : 'Print QR ID caption'}
          </Switch>
        </div>

        {showDownloads && qrId ? (
          <div className="space-y-2.5 border-t border-line pt-4">
            {selectedTemplate ? (
              <Button
                variant="primary"
                onClick={handleDownloadCard}
                disabled={downloading !== null}
                className="min-h-11 w-full"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                {downloading === 'card'
                  ? 'Rendering print card…'
                  : `Download ${selectedTemplate.shortName} card (PNG)`}
              </Button>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant={selectedTemplate ? 'secondary' : 'primary'}
                onClick={handleDownloadSvg}
                disabled={downloading !== null}
                className="min-h-11 sm:min-h-9"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {downloading === 'svg' ? 'Exporting…' : 'QR only (SVG)'}
              </Button>
              <Button
                variant="secondary"
                onClick={handleDownloadPng}
                disabled={downloading !== null}
                className="min-h-11 sm:min-h-9"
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
                className: 'min-h-11 w-full sm:min-h-9',
              })}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Test redirect (/q/{code})
            </a>

            {downloadError ? (
              <p className="text-[12px] leading-5 text-negative" role="alert">
                {downloadError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
