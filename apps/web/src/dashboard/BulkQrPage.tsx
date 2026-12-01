import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, CheckCircle2, Download, GripVertical, Layers, Printer, X } from 'lucide-react';
import {
  buildRedirectUrl,
  isTemporaryTestOrigin,
  type ClientAccountSummary,
  type QrLink,
} from '@tapify/core';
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
import {
  ClientDropDock,
  serializeQrDrag,
  type QrDragPayload,
} from '../components/ClientDropDock';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';

export function BulkQrPage() {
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
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);

  // Drag-and-drop client credential assignment state
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<number | null>(null);
  const [recentlyAssignedClientId, setRecentlyAssignedClientId] = useState<number | null>(null);

  const isTestOrigin = isTemporaryTestOrigin(publicBaseUrl);
  const selectedTemplate = getCardTemplateById(templateId);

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

  const batchLabel = createdBatch?.name ?? createdItems[0]?.batch_name ?? 'Generated Batch';
  const batchCode = createdBatch?.id ?? createdItems[0]?.batch_id ?? null;

  const batchOwnerSummary = useMemo(() => {
    if (createdItems.length === 0) return 'Admin Inventory';
    const ownerNames = new Set(createdItems.map((i) => i.owner_client_name ?? null));
    if (ownerNames.size === 1) {
      const only = createdItems[0]?.owner_client_name;
      return only ? `Assigned to ${only}` : 'Admin Inventory';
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

    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 100) {
      setError('Enter a whole number between 1 and 100.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.createBulkQrs({
        count: parsedCount,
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
      setRecentlyAssignedClientId(null);
      setPublicBaseUrl(res.publicBaseUrl || window.location.origin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk generation failed.');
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
          res.assignedQrs.length === 1 ? 'QR code' : 'QR codes'
        } (${payload.label}) to ${client.name}.`
      );
      window.setTimeout(() => {
        setRecentlyAssignedClientId((cur) => (cur === client.id ? null : cur));
      }, 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign QR codes to client.');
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
        includeStamp,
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
        includeCaption: includeStamp,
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
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
          Bulk QR Generation
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Generate a tracked batch of unassigned QR codes with one clean QR ID per card, ready to
          download for print or drag straight onto a client credential.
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
              {publicBaseUrl}/q/QR_ID
            </code>
            . Connect your permanent short domain before ordering physical printed cards.
          </p>
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-lg p-4 sm:p-6 space-y-5"
        noValidate
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-8">
            <label
              htmlFor="bulk-batch-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Batch name
            </label>
            <input
              id="bulk-batch-name"
              type="text"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="e.g. Downtown Cafe Print Run, December Acrylic Batch"
              maxLength={80}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              Every QR code in this run shares one automatic Batch ID so you can track, filter,
              download, or assign them together.
            </p>
          </div>

          <div className="sm:col-span-4">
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
            <p className="text-xs text-slate-500 mt-1">
              Each card gets one unique 6-character QR ID.
            </p>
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
                  Print size:{' '}
                  <span className="font-mono text-slate-700">
                    {selectedTemplate.naturalWidth}×{selectedTemplate.naturalHeight}px
                  </span>
                  . Each card stamps its single QR ID automatically.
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
                checked={includeStamp}
                onChange={(e) => setIncludeStamp(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              {selectedTemplate ? 'Stamp QR ID on card' : 'Caption SVGs with QR ID'}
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
            {creating ? 'Generating batch…' : `Generate Batch (${count || '0'} QRs)`}
          </button>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" role="alert">
            {error}
          </p>
        )}
      </form>

      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-lg px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {createdItems.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Tracked Batch Card + Streamlined Table */}
          <section
            aria-label="Generated batch results"
            className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            {/* Draggable Batch Header */}
            <div
              draggable
              data-testid="draggable-batch-card"
              onDragStart={startBatchDrag}
              onDragEnd={() => setActiveDrag(null)}
              className="p-4 border-b border-slate-200 bg-slate-50/70 hover:bg-blue-50/40 transition-colors cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className="mt-0.5 p-1.5 rounded border border-slate-200 bg-white text-slate-500 shrink-0"
                    title="Drag entire batch onto a client credential"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{batchLabel}</span>
                      </h2>
                      {batchCode && (
                        <span className="text-xs font-mono text-slate-500">{batchCode}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono tabular-nums text-slate-700 font-medium">
                        {createdItems.length} QR codes
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{batchOwnerSummary}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="text-blue-700 font-medium">
                        Drag onto a client to assign
                      </span>
                    </p>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-2 shrink-0"
                  draggable={false}
                  onDragStart={(e) => e.stopPropagation()}
                >
                  {selectedTemplate && (
                    <button
                      type="button"
                      onClick={handleDownloadCardsZip}
                      disabled={downloadingCardsZip}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {downloadingCardsZip && cardZipProgress
                        ? `Rendering ${cardZipProgress.done}/${cardZipProgress.total}…`
                        : `Download Cards (${createdItems.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    disabled={downloadingZip}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-md disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer ${
                      selectedTemplate
                        ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                        : 'text-white bg-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    {downloadingZip ? 'Packaging…' : 'QR-Only ZIP'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    disabled={downloadingCsv}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloadingCsv ? 'Exporting…' : 'CSV'}
                  </button>
                </div>
              </div>
            </div>

            {/* Contextual selection bar */}
            {selectedLinks.length > 0 && (
              <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums font-medium">
                    {selectedLinks.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDownloadModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[32px] text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Selected Cards
                </button>
              </div>
            )}

            {/* Mobile Result Cards */}
            <ul className="md:hidden divide-y divide-slate-200">
              {createdItems.map((item) => {
                const isChecked = selectedIds.has(item.id);
                return (
                  <li
                    key={item.id}
                    className={`p-3.5 space-y-2 ${isChecked ? 'bg-blue-50/40' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRowSelection(item.id)}
                          aria-label={`Select ${item.code}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer shrink-0"
                        />
                        <span className="font-mono font-semibold text-sm text-slate-900">
                          {item.code}
                        </span>
                        <span className="text-xs text-slate-500 truncate">
                          {item.owner_client_name ?? 'Admin Inventory'}
                        </span>
                      </div>
                      <StatusText status={item.status} />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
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
                );
              })}
            </ul>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 w-14">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAllRows}
                        aria-label="Select all generated QR codes"
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">QR ID</th>
                    <th className="py-2.5 px-3">Assigned To</th>
                    <th className="py-2.5 px-3">Redirect URL</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {createdItems.map((item) => {
                    const isChecked = selectedIds.has(item.id);
                    return (
                      <tr
                        key={item.id}
                        draggable
                        onDragStart={(e) => startRowDrag(e, item)}
                        onDragEnd={() => setActiveDrag(null)}
                        className={`hover:bg-slate-50/80 cursor-grab active:cursor-grabbing ${
                          isChecked ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowSelection(item.id)}
                              aria-label={`Select ${item.code}`}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {item.code}
                        </td>
                        <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                          {item.owner_client_name ? (
                            <span className="font-medium text-blue-700">
                              {item.owner_client_name}
                            </span>
                          ) : (
                            <span className="text-slate-500">Admin Inventory</span>
                          )}
                        </td>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right: Drag-and-Drop Client Credentials Dock */}
          <div className="lg:col-span-4 lg:sticky lg:top-6">
            <ClientDropDock
              clients={clients}
              activeDrag={activeDrag}
              quickAssignPayload={quickAssignPayload}
              assigningClientId={assigningClientId}
              recentlyAssignedClientId={recentlyAssignedClientId}
              onAssignToClient={handleAssignToClient}
              title="Drop onto Client Credential"
              subtitle="Drag the batch bar or any QR row onto a client below to transfer ownership immediately."
            />
          </div>
        </div>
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
