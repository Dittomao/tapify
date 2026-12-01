import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { buildRedirectUrl, type QrLink } from '@tapify/core';
import {
  DEFAULT_CARD_TEMPLATE_ID,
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
import { CardTemplatePicker } from './CardTemplatePicker';
import { Button } from './ui/Button';
import { Generate } from './Generate';

interface TemplateDownloadModalProps {
  open: boolean;
  links: QrLink[];
  baseUrl: string;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export function TemplateDownloadModal({
  open,
  links,
  baseUrl,
  onClose,
  onSuccess,
}: TemplateDownloadModalProps) {
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => {
    const saved = getSavedTemplateId();
    return saved === 'none' ? DEFAULT_CARD_TEMPLATE_ID : saved;
  });
  const [includeStamp, setIncludeStamp] = useState(true);
  const [previewState, setPreviewState] = useState<{ key: string; uri: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedTemplate = getCardTemplateById(templateId);
  const sampleLink = links[0] ?? null;
  const previewKey =
    open && sampleLink && selectedTemplate
      ? `${selectedTemplate.id}:${sampleLink.code}:${sampleLink.serial ?? ''}:${includeStamp ? '1' : '0'}`
      : '';
  const previewUri = previewState && previewState.key === previewKey ? previewState.uri : '';

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, downloading, onClose]);

  useEffect(() => {
    if (!open || !sampleLink || !selectedTemplate || !previewKey) {
      setPreviewState(null);
      return;
    }
    let active = true;
    const redirectUrl = buildRedirectUrl(baseUrl || window.location.origin, sampleLink.code);
    const stampText = includeStamp ? sampleLink.code : null;

    renderCardTemplateDataUrl({
      redirectUrl,
      template: selectedTemplate,
      errorCorrectionLevel: 'Q',
      stampText,
      targetWidth: 420,
    })
      .then((url) => {
        if (active) setPreviewState({ key: previewKey, uri: url });
      })
      .catch(() => {
        if (active) setPreviewState(null);
      });

    return () => {
      active = false;
    };
  }, [open, sampleLink, selectedTemplate, baseUrl, includeStamp, previewKey]);

  if (!open || links.length === 0) return null;

  const isSingle = links.length === 1;

  const handleDownload = async () => {
    if (!selectedTemplate || links.length === 0) return;
    setDownloading(true);
    setError(null);
    setProgress({ done: 0, total: links.length });

    try {
      const origin = baseUrl || window.location.origin;
      if (isSingle && sampleLink) {
        await downloadSingleCardTemplate({
          code: sampleLink.code,
          serial: null,
          baseUrl: origin,
          template: selectedTemplate,
          errorCorrectionLevel: 'Q',
          includeStamp,
        });
        onSuccess?.(`Downloaded print-ready ${selectedTemplate.shortName} card for ${sampleLink.code}.`);
      } else {
        await downloadBulkCardTemplateZip({
          links: links.map((l) => ({ ...l, serial: null })),
          baseUrl: origin,
          template: selectedTemplate,
          errorCorrectionLevel: 'Q',
          includeStamp,
          includeRawSvg: true,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        onSuccess?.(
          `Downloaded ${links.length} print-ready ${selectedTemplate.shortName} cards as ZIP.`
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed. Please try again.');
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Choose card template to download selected QR codes"
    >
      <div
        className="fixed inset-0 bg-black/40"
        onClick={() => !downloading && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 max-h-[92dvh] w-full space-y-5 overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-xl sm:rounded-card sm:p-6 sm:pb-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">
              Download QR cards
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              Choose a physical card template.{' '}
              {isSingle
                ? 'One print-ready PNG will be downloaded.'
                : 'All selected cards download as one ZIP with print-ready PNGs, SVGs and a manifest.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !downloading && onClose()}
            aria-label="Close download modal"
            className="btn btn-ghost btn-icon -mr-2 -mt-1 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <CardTemplatePicker
          value={templateId}
          onChange={(id) => {
            if (id !== 'none') {
              setTemplateId(id);
              setSavedTemplateId(id);
            }
          }}
          includePlainOption={false}
        />

        <div className="grid grid-cols-1 items-center gap-4 rounded-card border border-line bg-raised p-4 sm:grid-cols-12">
          <div className="flex justify-center sm:col-span-5">
            {previewUri ? (
              <Generate
                src={previewUri}
                alt={`Preview of ${sampleLink?.code ?? 'QR'} on ${selectedTemplate?.shortName ?? 'template'}`}
                variant="qr"
                initialMade
                auto
                pace={2}
                ripple={30}
                corner={8}
                actionLabel="Preview again"
                className="w-40 max-w-[180px] sm:w-full"
              />
            ) : (
              <div className="skeleton aspect-square w-40 max-w-[180px] sm:w-full" />
            )}
          </div>

          <div className="space-y-3 sm:col-span-7">
            <div>
              <p className="text-[13px] font-medium text-ink">
                {selectedTemplate?.name ?? 'Card template'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                {isSingle
                  ? `1 PNG · QR ID ${sampleLink?.code ?? ''}`
                  : `${links.length} PNG cards + SVGs + manifest.csv`}
              </p>
            </div>

            <p className="max-h-20 overflow-y-auto rounded-[4px] border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-5 text-muted">
              {links
                .slice(0, 8)
                .map((item) => item.code)
                .join(', ')}
              {links.length > 8 ? ` +${links.length - 8} more` : ''}
            </p>

            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={includeStamp}
                onChange={(e) => setIncludeStamp(e.target.checked)}
                className="h-4 w-4 shrink-0 rounded-[3px] border-line-strong accent-[var(--accent)]"
              />
              Stamp QR ID on card
            </label>
          </div>
        </div>

        {error && (
          <p
            className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[13px] text-negative-ink"
            role="alert"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 pt-1 sm:flex-row sm:items-center">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={downloading}
            className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {downloading && progress
              ? isSingle
                ? 'Rendering PNG…'
                : `Rendering ${progress.done}/${progress.total}…`
              : isSingle
                ? 'Download card PNG'
                : `Download ${links.length} cards (ZIP)`}
          </Button>
        </div>
      </div>
    </div>
  );
}
