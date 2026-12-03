import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
import { Switch } from './ui/Switch';
import { Generate } from './Generate';
import { IosSheet } from './ui/IosSheet';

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
    sampleLink && selectedTemplate
      ? `${selectedTemplate.id}:${sampleLink.code}:${sampleLink.serial ?? ''}:${includeStamp ? '1' : '0'}`
      : '';
  const previewUri = previewState && previewState.key === previewKey ? previewState.uri : '';

  useEffect(() => {
    if (!open) return;
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!sampleLink || !selectedTemplate || !previewKey) {
      setPreviewState(null);
      return;
    }
    /* Keep the last preview mounted through the sheet's exit. */
    if (!open) return;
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

  if (links.length === 0) return null;

  const isSingle = links.length === 1;
  const progressPct =
    progress && progress.total > 0 ? Math.min(1, progress.done / progress.total) : 0;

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
    <IosSheet
      open={open}
      onClose={onClose}
      variant="sheet"
      size="lg"
      dismissible={!downloading}
      title="Download QR cards"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={downloading}
            className="min-h-11 w-full sm:min-h-9 sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-busy={downloading || undefined}
            className="min-h-11 w-full sm:min-h-9 sm:w-auto"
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
        </>
      }
    >
      <div className="space-y-5">
        <p className="text-[13px] leading-5 text-muted">
          Choose a physical card template.{' '}
          {isSingle
            ? 'One print-ready PNG will be downloaded.'
            : 'All selected cards download as one ZIP with print-ready PNGs, SVGs and a manifest.'}
        </p>

        <div className="ui-group overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <p className="text-[13px] font-medium text-ink">Card template</p>
            <p className="mt-0.5 text-[12px] leading-5 text-muted">
              {selectedTemplate?.name ?? 'Choose a template'}
            </p>
          </div>
          <div className="p-3">
            <CardTemplatePicker
              value={templateId}
              onChange={(id) => {
                if (id !== 'none') {
                  setTemplateId(id);
                  setSavedTemplateId(id);
                }
              }}
              includePlainOption={false}
              compact
            />
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-4 rounded-[16px] border border-line bg-raised p-4 sm:grid-cols-12">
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
                corner={16}
                actionLabel="Preview again"
                className="w-full max-w-[190px]"
              />
            ) : (
              <div
                className="skeleton aspect-square w-full max-w-[190px]"
                aria-busy="true"
              />
            )}
          </div>

          <div className="space-y-3 sm:col-span-7">
            <div>
              <p className="text-[13px] font-medium text-ink">
                {selectedTemplate?.name ?? 'Card template'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] leading-4 text-muted">
                {isSingle
                  ? `1 PNG · QR ID ${sampleLink?.code ?? ''}`
                  : `${links.length} PNG cards + SVGs + manifest.csv`}
              </p>
            </div>

            <p className="max-h-20 overflow-y-auto rounded-[8px] border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-5 text-muted">
              {links
                .slice(0, 8)
                .map((item) => item.code)
                .join(', ')}
              {links.length > 8 ? ` +${links.length - 8} more` : ''}
            </p>

            <Switch checked={includeStamp} onChange={setIncludeStamp}>
              Stamp QR ID on card
            </Switch>
          </div>
        </div>

        {downloading && !isSingle ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
              <span>Rendering print files</span>
              <span className="tabular-nums">
                {progress?.done ?? 0} / {progress?.total ?? links.length}
              </span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-active"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress?.total ?? links.length}
              aria-valuenow={progress?.done ?? 0}
              aria-label="Card render progress"
            >
              <div
                className="h-full origin-left rounded-full bg-accent transition-transform duration-[var(--motion-ui,200ms)] ease-linear"
                style={{ transform: `scaleX(${progressPct})` }}
              />
            </div>
          </div>
        ) : null}

        {error ? (
          <p
            className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[13px] leading-5 text-negative-ink"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>
    </IosSheet>
  );
}
