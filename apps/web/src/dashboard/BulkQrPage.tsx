import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GripVertical,
  Printer,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  isTemporaryTestOrigin,
  type ClientAccountSummary,
  type QrLink,
} from '@tapify/core';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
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
import { RollingCounter } from '../components/RollingCounter';
import { LabelInput } from '../components/ui/LabelInput';
import { useToast } from '../components/ui/ToastStack';
import {
  ClientDropDock,
  serializeQrDrag,
  type QrDragPayload,
} from '../components/ClientDropDock';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { Button, buttonClass } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageHeader';

export function BulkQrPage() {
  const { toast } = useToast();
  const [batchName, setBatchName] = useState('');
  const [count, setCount] = useState('10');
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [ecLevel, setEcLevel] = useState<'Q' | 'H'>('Q');
  const [includeStamp, setIncludeStamp] = useState(true);
  const [includePng, setIncludePng] = useState(true);

  const [clients, setClients] = useState<ClientAccountSummary[]>([]);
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
  const [notice, setNotice] = useState<string | null>(null);

  const [createdItems, setCreatedItems] = useState<QrLink[]>([]);
  const [createdBatch, setCreatedBatch] = useState<{ id: string | null; name: string | null } | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);

  // Drag-and-drop client credential assignment state
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<number | null>(null);
  const [recentlyAssignedClientId, setRecentlyAssignedClientId] = useState<number | null>(null);

  const isTestOrigin = isTemporaryTestOrigin(publicBaseUrl);
  const selectedTemplate = getCardTemplateById(templateId);

  const parsedCount = Number(count);
  const countIsValid =
    Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 100;
  const summaryCount = countIsValid ? parsedCount : null;
  const summaryBatchName = batchName.trim() || 'Automatic';
  const downloadSummary = selectedTemplate
    ? 'One ZIP: PNG cards, SVGs, manifest.csv'
    : includePng
      ? 'One ZIP: SVGs, PNGs, manifest.csv'
      : 'One ZIP: SVGs, manifest.csv';
  const createdAt = createdItems[0]?.created_at ?? null;

  const loadClients = useCallback(async () => {
    try {
      const res = await api.listClients();
      setClients(res.clients);
    } catch {
      // Non-blocking: client list can remain empty if offline
    }
  }, []);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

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
    const sampleRedirect = buildRedirectUrl(publicBaseUrl, '7K2M9Q');

    renderCardTemplateDataUrl({
      redirectUrl: sampleRedirect,
      template: selectedTemplate,
      errorCorrectionLevel: ecLevel,
      stampText: includeStamp ? '7K2M9Q' : null,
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
  }, [selectedTemplate, publicBaseUrl, ecLevel, includeStamp]);

  const selectedLinks = useMemo(
    () => createdItems.filter((item) => selectedIds.has(item.id)),
    [createdItems, selectedIds]
  );

  const allSelected =
    createdItems.length > 0 && createdItems.every((item) => selectedIds.has(item.id));

  const batchLabel = createdBatch?.name ?? createdItems[0]?.batch_name ?? 'Generated batch';
  const batchCode = createdBatch?.id ?? createdItems[0]?.batch_id ?? null;

  const batchOwnerSummary = useMemo(() => {
    if (createdItems.length === 0) return 'Admin inventory';
    const ownerNames = new Set(createdItems.map((i) => i.owner_client_name ?? null));
    if (ownerNames.size === 1) {
      const only = createdItems[0]?.owner_client_name;
      return only || 'Admin inventory';
    }
    return 'Mixed owners';
  }, [createdItems]);

  const quickAssignPayload: QrDragPayload | null = useMemo(() => {
    if (createdItems.length === 0) return null;
    if (selectedLinks.length > 0) {
      return {
        qrIds: selectedLinks.map((i) => i.id),
        label:
          selectedLinks.length === createdItems.length
            ? batchLabel
            : `${selectedLinks.length} selected from ${batchLabel}`,
      };
    }
    return {
      qrIds: createdItems.map((i) => i.id),
      label: batchLabel,
    };
  }, [createdItems, selectedLinks, batchLabel]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsed = Number(count);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      setError('Enter a whole number between 1 and 100.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.createBulkQrs({
        count: parsed,
        batchName: batchName.trim() || undefined,
      });
      setCreatedItems(res.items);
      setCreatedBatch(
        res.batch ?? {
          id: res.items[0]?.batch_id ?? null,
          name: res.items[0]?.batch_name ?? null,
        }
      );
      setSelectedIds(new Set());
      setCopiedId(null);
      setRecentlyAssignedClientId(null);
      setPublicBaseUrl(res.publicBaseUrl || window.location.origin);
      toast({
        title: 'Batch created',
        description: `${res.items.length} ${res.items.length === 1 ? 'card' : 'cards'} generated${
          batchName.trim() ? ` in ${batchName.trim()}` : ''
        }.`,
        tone: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch generation failed. Try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleAssignToClient = async (client: ClientAccountSummary, payload: QrDragPayload) => {
    if (payload.qrIds.length === 0) return;
    setAssigningClientId(client.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.assignClientQrs(client.id, {
        mode: 'ids',
        qrIds: payload.qrIds,
      });
      const updatedMap = new Map(res.assignedQrs.map((q) => [q.id, q]));
      setCreatedItems((prev) => prev.map((item) => updatedMap.get(item.id) ?? item));
      setClients((prev) => prev.map((c) => (c.id === res.client.id ? res.client : c)));
      setSelectedIds(new Set());
      setRecentlyAssignedClientId(client.id);
      setNotice(
        `Assigned ${res.assignedQrs.length} ${
          res.assignedQrs.length === 1 ? 'card' : 'cards'
        } (${payload.label}) to ${client.name}.`
      );
      toast({
        title: 'Cards assigned',
        description: `${res.assignedQrs.length} ${
          res.assignedQrs.length === 1 ? 'card' : 'cards'
        } moved to ${client.name}.`,
        tone: 'success',
      });
      window.setTimeout(() => {
        setRecentlyAssignedClientId((cur) => (cur === client.id ? null : cur));
      }, 2600);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not assign cards to this client. Try again.'
      );
    } finally {
      setAssigningClientId(null);
      setActiveDrag(null);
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
        includeStamp,
        includeRawSvg: true,
        onProgress: (done, total) => setCardZipProgress({ done, total }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Card ZIP download failed. Try again.');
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
        includeStamp,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Card download failed. Try again.');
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
        includeCaption: includeStamp,
        includePng,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP download failed. Try again.');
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
      setError(err instanceof Error ? err.message : 'Manifest export failed. Try again.');
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handleCopy = async (item: QrLink) => {
    try {
      await navigator.clipboard.writeText(buildRedirectUrl(publicBaseUrl, item.code));
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1600);
    } catch {
      // Clipboard access can be blocked; the URL stays visible in the row.
    }
  };

  const toggleRowSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllRows = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(createdItems.map((i) => i.id)));
  };

  const startBatchDrag = (e: React.DragEvent) => {
    const payload: QrDragPayload = {
      qrIds: createdItems.map((i) => i.id),
      label: batchLabel,
    };
    serializeQrDrag(e, payload);
    setActiveDrag(payload);
  };

  const startRowDrag = (e: React.DragEvent, item: QrLink) => {
    const ids = selectedIds.has(item.id) ? Array.from(selectedIds) : [item.id];
    const payload: QrDragPayload = {
      qrIds: ids,
      label: ids.length === 1 ? item.code : `${ids.length} selected QR codes`,
    };
    serializeQrDrag(e, payload);
    setActiveDrag(payload);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk generate"
        description="Create a print run of inactive cards, then download the PNG cards, SVGs and manifest in one ZIP."
      />

      {isTestOrigin && (
        <div
          role="note"
          className="rounded-card border border-warning/30 bg-warning-soft px-4 py-3 text-[12px] leading-5 text-warning-ink"
        >
          <p className="font-medium">Testing address in use</p>
          <p className="mt-1">
            These cards encode{' '}
            <code className="break-all rounded-[4px] border border-warning/30 bg-surface px-1.5 py-0.5 font-mono text-[11px] text-warning-ink">
              {publicBaseUrl}/q/QR_ID
            </code>
            . Connect the permanent domain before ordering printed cards.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <form
          onSubmit={handleGenerate}
          aria-labelledby="bulk-setup-title"
          aria-busy={creating}
          className="panel lg:col-span-7 xl:col-span-8"
          noValidate
        >
          <div className="panel-header">
            <div>
              <h2 id="bulk-setup-title" className="panel-title">
                Batch setup
              </h2>
              <p className="panel-desc">One batch ID is shared by every card in this run.</p>
            </div>
          </div>

          <div className="panel-body space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <LabelInput
                  id="bulk-batch-name"
                  label="Batch name"
                  type="text"
                  value={batchName}
                  onChange={setBatchName}
                  maxLength={80}
                />
                <p className="hint">
                  Optional. Every card shares one automatic batch ID, so the run can be tracked,
                  filtered and assigned together.
                </p>
              </div>

              <div className="sm:col-span-4">
                <p className="label">Quantity (1â€“100)</p>
                <RollingCounter
                  value={countIsValid ? parsedCount : 10}
                  onChange={(next) => setCount(String(next))}
                  start={10}
                  min={1}
                  max={100}
                  label="Quantity"
                  corner={10}
                />
                <p className="hint">Each card gets one unique 6-character code.</p>
              </div>
            </div>

            {/* Physical card template selector */}
            <div className="border-t border-line pt-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-[13px] font-medium leading-5 text-ink">Card template</p>
                <p className="text-[12px] text-muted">
                  {selectedTemplate
                    ? `Each card uses ${selectedTemplate.name}.`
                    : 'Export raw SVG and PNG codes without card artwork.'}
                </p>
              </div>
              <div className="mt-3">
                <CardTemplatePicker value={templateId} onChange={handleTemplateChange} />
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="max-w-[42ch]">
                  <p className="text-[13px] font-medium leading-5 text-ink">Error correction</p>
                  <p className="mt-0.5 text-[12px] leading-5 text-muted">
                    Higher correction keeps the code readable through more print wear.
                  </p>
                </div>
                <div
                  className="segmented w-full sm:w-auto"
                  role="group"
                  aria-label="QR error correction"
                >
                  <button
                    type="button"
                    onClick={() => setEcLevel('Q')}
                    aria-pressed={ecLevel === 'Q'}
                    className={`min-h-11 flex-1 px-3 sm:min-h-7 sm:flex-none ${
                      ecLevel === 'Q' ? 'bg-surface text-ink shadow-none' : ''
                    }`}
                  >
                    ECC Q (25%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEcLevel('H')}
                    aria-pressed={ecLevel === 'H'}
                    className={`min-h-11 flex-1 px-3 sm:min-h-7 sm:flex-none ${
                      ecLevel === 'H' ? 'bg-surface text-ink shadow-none' : ''
                    }`}
                  >
                    ECC H (30%)
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-1 border-t border-line pt-3">
                <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-[13px] text-ink sm:min-h-9">
                  <input
                    type="checkbox"
                    checked={includeStamp}
                    onChange={(e) => setIncludeStamp(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded-[3px] border-line-strong accent-[var(--accent)]"
                  />
                  {selectedTemplate ? 'Stamp QR ID on card' : 'Caption SVGs with QR ID'}
                </label>

                {!selectedTemplate && (
                  <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-[13px] text-ink sm:min-h-9">
                    <input
                      type="checkbox"
                      checked={includePng}
                      onChange={(e) => setIncludePng(e.target.checked)}
                      className="h-4 w-4 shrink-0 rounded-[3px] border-line-strong accent-[var(--accent)]"
                    />
                    Include 1024px PNGs in ZIP
                  </label>
                )}
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-[12px] leading-5 text-negative-ink"
              >
                {error}
              </p>
            )}

            <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] leading-5 text-muted">
                {summaryCount
                  ? `${summaryCount} ${
                      summaryCount === 1 ? 'card' : 'cards'
                    } will be created inactive.`
                  : 'Enter a quantity from 1 to 100.'}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={creating}
                className="min-h-11 w-full sm:w-auto"
              >
                {creating
                  ? 'Generatingâ€¦'
                  : summaryCount
                    ? `Generate ${summaryCount} ${summaryCount === 1 ? 'card' : 'cards'}`
                    : 'Generate cards'}
              </Button>
            </div>
          </div>
        </form>

        {/* Live run summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-16 xl:col-span-4">
          <section aria-labelledby="bulk-summary-title" className="panel">
            <div className="panel-header">
              <div>
                <h2 id="bulk-summary-title" className="panel-title">
                  Run summary
                </h2>
                <p className="panel-desc">Updates as you set the batch.</p>
              </div>
            </div>

            <div className="panel-body space-y-4">
              {selectedTemplate && (
                <div className="flex justify-center rounded-control border border-line bg-raised p-3">
                  {sampleCardUri ? (
                    <img
                      src={sampleCardUri}
                      alt={`Sample ${selectedTemplate.name}`}
                      referrerPolicy="no-referrer"
                      className="h-auto max-h-[220px] w-auto max-w-full rounded-[3px]"
                    />
                  ) : (
                    <div className="skeleton aspect-square w-full max-w-[200px]" />
                  )}
                </div>
              )}

              <dl className="text-[12px]">
                <div className="flex items-baseline justify-between gap-4 border-t border-line py-2 first:border-t-0 first:pt-0">
                  <dt className="text-muted">Cards</dt>
                  <dd className="font-mono text-[13px] font-medium tabular-nums text-ink">
                    {summaryCount ?? 'â€”'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-line py-2">
                  <dt className="shrink-0 text-muted">Batch</dt>
                  <dd
                    className="min-w-0 truncate text-right font-medium text-ink"
                    title={summaryBatchName}
                  >
                    {summaryBatchName}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-line py-2">
                  <dt className="shrink-0 text-muted">Template</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedTemplate?.shortName ?? 'Plain QR'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-line py-2">
                  <dt className="shrink-0 text-muted">Error correction</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {ecLevel === 'Q' ? 'Q Â· 25%' : 'H Â· 30%'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-line py-2">
                  <dt className="shrink-0 text-muted">Downloads</dt>
                  <dd className="max-w-[24ch] text-right leading-5 text-ink">{downloadSummary}</dd>
                </div>
              </dl>

              <p className="border-t border-line pt-3 text-[12px] leading-5 text-muted">
                <span className="font-medium text-ink">Cards are manufactured inactive.</span> Each
                code stays unassigned until it is activated or assigned to a client.
              </p>
            </div>
          </section>
        </aside>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-card border border-positive/30 bg-positive-soft px-3.5 py-3 text-[12px] leading-5 text-positive-ink sm:items-center"
        >
          <span className="flex min-w-0 items-start gap-2 sm:items-center">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0"
              aria-hidden="true"
            />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className={buttonClass({
              variant: 'ghost',
              className:
                'h-11 w-11 min-h-11 shrink-0 px-0 text-positive-ink hover:text-positive-ink sm:h-9 sm:w-9 sm:min-h-9',
            })}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {createdItems.length > 0 && (
        <section
          aria-label="Generated batch results"
          className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start"
        >
          <div className="panel overflow-hidden xl:col-span-8">
            <header
              draggable
              data-testid="draggable-batch-card"
              onDragStart={startBatchDrag}
              onDragEnd={() => setActiveDrag(null)}
              className="cursor-grab border-b border-line px-4 py-4 active:cursor-grabbing sm:px-5"
            >
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h2 className="break-words text-[1.0625rem] font-semibold leading-6 tracking-[-0.01em] text-ink">
                      {batchLabel}
                    </h2>
                    {batchCode && <span className="mono-id text-accent">{batchCode}</span>}
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
                    Drag to assign, or use Assign to client.
                  </p>
                </div>

                <div
                  className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
                  draggable={false}
                  onDragStart={(e) => e.stopPropagation()}
                >
                  {selectedTemplate && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleDownloadCardsZip}
                      disabled={downloadingCardsZip}
                      title="Print-ready PNG cards, SVGs and manifest"
                      aria-label={
                        downloadingCardsZip && cardZipProgress
                          ? `Rendering ${cardZipProgress.done} of ${cardZipProgress.total} card PNGs`
                          : 'Download template ZIP with print-ready card PNGs, SVGs and manifest'
                      }
                      className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingCardsZip && cardZipProgress
                        ? `Rendering ${cardZipProgress.done}/${cardZipProgress.total}â€¦`
                        : 'Download template'}
                    </Button>
                  )}
                  <Button
                    variant={selectedTemplate ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={handleDownloadZip}
                    disabled={downloadingZip}
                    title={includePng ? 'QR SVGs, PNGs and manifest' : 'QR SVGs and manifest'}
                    aria-label={
                      downloadingZip
                        ? 'Downloading ZIP'
                        : `Download ZIP of QR SVGs${includePng ? ', PNGs' : ''} and manifest`
                    }
                    className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    {downloadingZip ? 'Downloadingâ€¦' : 'Download ZIP'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDownloadCsv}
                    disabled={downloadingCsv}
                    title="Download manifest.csv"
                    aria-label={downloadingCsv ? 'Exporting manifest' : 'Export manifest as CSV'}
                    className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {downloadingCsv ? 'Exportingâ€¦' : 'Export manifest'}
                  </Button>
                </div>
              </div>

              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line pt-3 text-[12px]">
                <div className="flex items-baseline gap-2">
                  <dt className="text-muted">Cards</dt>
                  <dd className="font-mono font-medium tabular-nums text-ink">
                    {createdItems.length}
                  </dd>
                </div>
                <div className="flex items-baseline gap-2">
                  <dt className="text-muted">Created</dt>
                  <dd className="text-ink">{createdAt ? formatDateTime(createdAt) : 'â€”'}</dd>
                </div>
                <div className="flex items-baseline gap-2">
                  <dt className="text-muted">Owner</dt>
                  <dd className="text-ink">{batchOwnerSummary}</dd>
                </div>
              </dl>
            </header>

            <span className="sr-only" role="status" aria-live="polite">
              {copiedId ? 'Redirect URL copied to clipboard.' : ''}
            </span>

            {selectedLinks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-accent-soft px-4 py-2.5 text-[12px] text-accent-ink sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="font-medium tabular-nums">
                    {selectedLinks.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="min-h-11 text-[12px] underline underline-offset-2 sm:min-h-0"
                  >
                    Clear
                  </button>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDownloadModalOpen(true)}
                  className="min-h-11 w-full sm:min-h-8 sm:w-auto"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download selected cards
                </Button>
              </div>
            )}

            {/* Mobile: two-line rows */}
            <ul className="divide-y divide-line md:hidden">
              {createdItems.map((item) => {
                const isChecked = selectedIds.has(item.id);
                const isCopied = copiedId === item.id;
                const redirectUrl = buildRedirectUrl(publicBaseUrl, item.code);
                return (
                  <li key={item.id} className={isChecked ? 'bg-accent-soft' : undefined}>
                    <div className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <label className="-my-2.5 -ml-3 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(item.id)}
                            aria-label={`Select ${item.code}`}
                            className="h-5 w-5 rounded-[3px] border-line-strong accent-[var(--accent)]"
                          />
                        </label>
                        <span className="mono-id text-[12px] font-semibold text-ink">
                          {item.code}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                          {item.owner_client_name ?? 'Admin inventory'}
                        </span>
                        <StatusText status={item.status} />
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        <code
                          className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted"
                          title={redirectUrl}
                        >
                          {redirectUrl}
                        </code>
                        <div className="flex shrink-0 items-center">
                          <button
                            type="button"
                            onClick={() => void handleCopy(item)}
                            aria-label={
                              isCopied
                                ? `Copied redirect URL for ${item.code}`
                                : `Copy redirect URL for ${item.code}`
                            }
                            className={buttonClass({
                              variant: 'ghost',
                              className:
                                'h-11 w-11 min-h-11 px-0 text-muted hover:text-ink',
                            })}
                          >
                            {isCopied ? (
                              <Check className="h-4 w-4 text-positive" aria-hidden="true" />
                            ) : (
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          {selectedTemplate && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadSingleCard(item)}
                              disabled={downloadingSingleId === item.id}
                              aria-label={
                                downloadingSingleId === item.id
                                  ? `Rendering card PNG for ${item.code}`
                                  : `Download card PNG for ${item.code}`
                              }
                              className={buttonClass({
                                variant: 'ghost',
                                className:
                                  'h-11 w-11 min-h-11 px-0 text-muted hover:text-ink',
                              })}
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          <Link
                            to={`/admin/qr/${item.id}`}
                            className="inline-flex min-h-11 items-center px-2 text-[12px] font-medium text-ink hover:underline"
                          >
                            Inspect
                          </Link>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop: ledger table */}
            <div className="table-wrap hidden md:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="w-14 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAllRows}
                        aria-label="Select all generated QR codes"
                        className="h-4 w-4 rounded-[3px] border-line-strong accent-[var(--accent)]"
                      />
                    </th>
                    <th scope="col">Code</th>
                    <th scope="col">Assigned to</th>
                    <th scope="col">Redirect URL</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="pr-4 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {createdItems.map((item) => {
                    const isChecked = selectedIds.has(item.id);
                    const isCopied = copiedId === item.id;
                    const redirectUrl = buildRedirectUrl(publicBaseUrl, item.code);
                    return (
                      <tr
                        key={item.id}
                        draggable
                        onDragStart={(e) => startRowDrag(e, item)}
                        onDragEnd={() => setActiveDrag(null)}
                        className={`cursor-grab active:cursor-grabbing ${
                          isChecked ? 'bg-accent-soft hover:bg-accent-soft' : ''
                        }`}
                      >
                        <td className="pl-4 pr-2">
                          <div className="inline-flex items-center gap-1.5">
                            <GripVertical
                              className="h-3.5 w-3.5 shrink-0 text-faint"
                              aria-hidden="true"
                            />
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowSelection(item.id)}
                              aria-label={`Select ${item.code}`}
                              className="h-4 w-4 rounded-[3px] border-line-strong accent-[var(--accent)]"
                            />
                          </div>
                        </td>
                        <td>
                          <span className="mono-id text-[12px] font-semibold text-ink">
                            {item.code}
                          </span>
                        </td>
                        <td className="text-[12px]">
                          {item.owner_client_name ? (
                            <span className="font-medium text-ink">
                              {item.owner_client_name}
                            </span>
                          ) : (
                            <span className="text-muted">Admin inventory</span>
                          )}
                        </td>
                        <td>
                          <code
                            className="mono-id block max-w-[240px] truncate text-[11px] text-muted"
                            title={redirectUrl}
                          >
                            {redirectUrl}
                          </code>
                        </td>
                        <td>
                          <StatusText status={item.status} />
                        </td>
                        <td className="pr-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(item)}
                              aria-label={
                                isCopied
                                  ? `Copied redirect URL for ${item.code}`
                                  : `Copy redirect URL for ${item.code}`
                              }
                              title="Copy redirect URL"
                              className={buttonClass({
                                variant: 'ghost',
                                className:
                                  'h-11 w-11 min-h-11 px-0 text-muted hover:text-ink sm:h-8 sm:w-8 sm:min-h-8',
                              })}
                            >
                              {isCopied ? (
                                <Check className="h-4 w-4 text-positive" aria-hidden="true" />
                              ) : (
                                <Copy className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                            {selectedTemplate && (
                              <button
                                type="button"
                                onClick={() => void handleDownloadSingleCard(item)}
                                disabled={downloadingSingleId === item.id}
                                title={`Download card PNG for ${item.code}`}
                                className={buttonClass({
                                  variant: 'ghost',
                                  size: 'sm',
                                  className: 'text-muted hover:text-ink',
                                })}
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                {downloadingSingleId === item.id ? 'Renderingâ€¦' : 'Card PNG'}
                              </button>
                            )}
                            <Link
                              to={`/admin/qr/${item.id}`}
                              className="inline-flex min-h-8 items-center px-2 text-[12px] font-medium text-ink hover:underline"
                            >
                              Inspect
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 xl:sticky xl:top-16">
            <ClientDropDock
              clients={clients}
              activeDrag={activeDrag}
              quickAssignPayload={quickAssignPayload}
              assigningClientId={assigningClientId}
              recentlyAssignedClientId={recentlyAssignedClientId}
              onAssignToClient={handleAssignToClient}
              title="Assign to client"
              subtitle="Drag the batch header or any card row onto a client. With nothing selected, the whole batch is assigned."
            />
          </div>
        </section>
      )}

      <TemplateDownloadModal
        open={downloadModalOpen}
        links={selectedLinks}
        baseUrl={publicBaseUrl}
        onClose={() => setDownloadModalOpen(false)}
        onSuccess={(message) => {
          setNotice(message);
          setSelectedIds(new Set());
        }}
      />
    </div>
  );
}

