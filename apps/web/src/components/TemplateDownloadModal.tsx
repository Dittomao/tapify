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
    const stampText = includeStamp
      ? sampleLink.serial
        ? `${sampleLink.serial} · ${sampleLink.code}`
        : sampleLink.code
      : null;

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
          serial: sampleLink.serial,
          baseUrl: origin,
          template: selectedTemplate,
          errorCorrectionLevel: 'Q',
          includeStamp,
        });
        onSuccess?.(`Downloaded print-ready ${selectedTemplate.shortName} card for ${sampleLink.code}.`);
      } else {
        await downloadBulkCardTemplateZip({
          links,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Choose card template to download selected QR codes"
    >
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={() => !downloading && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-lg p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Download QR Cards ({links.length} {isSingle ? 'selected' : 'selected'})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose the physical card template below.{' '}
              {isSingle
                ? 'Your selected QR code will download as a print-ready PNG.'
                : 'All selected QR codes will download together in one print-ready ZIP.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !downloading && onClose()}
            aria-label="Close download modal"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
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

        {/* Live preview + options */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          <div className="sm:col-span-5 flex justify-center">
            {previewUri ? (
              <img
                src={previewUri}
                alt={`Preview of ${sampleLink?.code ?? 'QR'} on ${selectedTemplate?.shortName ?? 'template'}`}
                referrerPolicy="no-referrer"
                className="w-40 sm:w-full max-w-[180px] h-auto bg-white rounded border border-slate-200/80"
              />
            ) : (
              <div className="w-40 sm:w-full max-w-[180px] aspect-square bg-slate-200/60 rounded animate-pulse" />
            )}
          </div>

          <div className="sm:col-span-7 space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {selectedTemplate?.name ?? 'Card Template'}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                {isSingle
                  ? `1 PNG · ${sampleLink?.serial ? `${sampleLink.serial} · ` : ''}${sampleLink?.code ?? ''}`
                  : `${links.length} PNG cards + SVGs + manifest.csv`}
              </p>
            </div>

            <div className="text-[11px] text-slate-600 font-mono bg-white border border-slate-200 rounded px-2.5 py-2 max-h-20 overflow-y-auto">
              {links
                .slice(0, 6)
                .map((item) => (item.serial ? `${item.serial} (${item.code})` : item.code))
                .join(', ')}
              {links.length > 6 ? ` +${links.length - 6} more` : ''}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeStamp}
                onChange={(e) => setIncludeStamp(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
              />
              Stamp serial &amp; code on card
            </label>
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
            {error}
          </p>
        )}

        <div className="pt-1 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={downloading}
            className="w-full sm:w-auto px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading && progress
              ? isSingle
                ? 'Rendering PNG…'
                : `Rendering ${progress.done}/${progress.total}…`
              : isSingle
                ? 'Download Card PNG'
                : `Download ${links.length} Cards (ZIP)`}
          </button>
        </div>
      </div>
    </div>
  );
}
