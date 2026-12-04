import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type SyntheticEvent,
} from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  GripVertical,
  LoaderCircle,
  Printer,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  buildRedirectUrl,
  isTemporaryTestOrigin,
  type ClientAccountSummary,
  type QrLink,
} from '@tapify/core';
import { generateQrSvg } from '@tapify/qr';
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
import {
  ClientDropDock,
  serializeQrDrag,
  type QrDragPayload,
} from '../components/ClientDropDock';
import { Generate } from '../components/Generate';
import { NfcGuideLink } from '../components/NfcGuideLink';
import { RollingCounter } from '../components/RollingCounter';
import { StatusText } from '../components/StatusText';
import { TemplateDownloadModal } from '../components/TemplateDownloadModal';
import { Button } from '../components/ui/Button';
import { Checkbox } from '../components/ui/Checkbox';
import { LabelInput } from '../components/ui/LabelInput';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Switch } from '../components/ui/Switch';
import { useToast } from '../components/ui/ToastStack';
import './BulkQrPage.css';

const SAMPLE_CODE = '7K2M9Q';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Spinner() {
  return <LoaderCircle className="bulk-spin" size={16} aria-hidden="true" />;
}

export function BulkQrPage() {
  const { toast } = useToast();
  const [batchName, setBatchName] = useState('');
  const [count, setCount] = useState('10');
  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [ecLevel, setEcLevel] = useState<'Q' | 'H'>('Q');
  const [includeStamp, setIncludeStamp] = useState(true);
  const [includePng, setIncludePng] = useState(true);
  const [templateTouched, setTemplateTouched] = useState(false);

  const [preview, setPreview] = useState<{ uri: string; key: string } | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [downloadingCardsZip, setDownloadingCardsZip] = useState(false);
  const [cardZipProgress, setCardZipProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [downloadingSingleId, setDownloadingSingleId] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [createdItems, setCreatedItems] = useState<QrLink[]>([]);
  const [createdBatch, setCreatedBatch] = useState<{ id: string | null; name: string | null } | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [publicBaseUrl, setPublicBaseUrl] = useState(window.location.origin);

  const [clients, setClients] = useState<ClientAccountSummary[]>([]);
  const [activeDrag, setActiveDrag] = useState<QrDragPayload | null>(null);
  const [assigningClientId, setAssigningClientId] = useState<number | null>(null);
  const [recentlyAssignedClientId, setRecentlyAssignedClientId] = useState<number | null>(null);

  const progressTimer = useRef<number | null>(null);
  const selectAllWrap = useRef<HTMLSpanElement | null>(null);

  const selectedTemplate = getCardTemplateById(templateId);
  const isTestOrigin = isTemporaryTestOrigin(publicBaseUrl);

  const parsedCount = Number(count);
  const countIsValid =
    Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 100;
  const summaryCount = countIsValid ? parsedCount : null;
  const summaryBatchName = batchName.trim() || 'Automatic';
  const downloadSummary = selectedTemplate
    ? 'Print-card ZIP · QR ZIP · manifest.csv'
    : includePng
      ? 'QR ZIP (SVGs + PNGs) · manifest.csv'
      : 'QR ZIP (SVGs) · manifest.csv';
  const createdAt = createdItems[0]?.created_at ?? null;
  const batchLabel = createdBatch?.name ?? createdItems[0]?.batch_name ?? 'Generated batch';
  const batchCode = createdBatch?.id ?? createdItems[0]?.batch_id ?? null;
  const resultsTitle =
    batchCode && batchLabel === `Batch ${batchCode}` ? 'Generated batch' : batchLabel;
  const createLabel = summaryCount
    ? `Generate ${summaryCount} ${summaryCount === 1 ? 'card' : 'cards'}`
    : 'Generate cards';

  const selectedLinks = useMemo(
    () => createdItems.filter((item) => selectedIds.has(item.id)),
    [createdItems, selectedIds]
  );

  const allSelected =
    createdItems.length > 0 && createdItems.every((item) => selectedIds.has(item.id));

  const quickAssignPayload: QrDragPayload | null = useMemo(() => {
    if (createdItems.length === 0) return null;
    if (selectedLinks.length > 0) {
      return {
        qrIds: selectedLinks.map((item) => item.id),
        label:
          selectedLinks.length === createdItems.length
            ? batchLabel
            : `${selectedLinks.length} selected from ${batchLabel}`,
      };
    }
    return {
      qrIds: createdItems.map((item) => item.id),
      label: batchLabel,
    };
  }, [createdItems, selectedLinks, batchLabel]);

  const stopProgressTimer = () => {
    if (progressTimer.current !== null) {
      window.clearInterval(progressTimer.current);
      progressTimer.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (progressTimer.current !== null) {
        window.clearInterval(progressTimer.current);
      }
    };
  }, []);

  const loadClients = useCallback(async () => {
    try {
      const res = await api.listClients();
      setClients(res.clients);
    } catch {
      // Non-blocking: the dock can stay empty while the client list is offline.
    }
  }, []);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  useEffect(() => {
    const input = selectAllWrap.current?.querySelector<HTMLInputElement>('input');
    if (input) input.indeterminate = selectedLinks.length > 0 && !allSelected;
  }, [selectedLinks.length, allSelected]);

  useEffect(() => {
    let active = true;
    const sampleRedirect = buildRedirectUrl(publicBaseUrl, SAMPLE_CODE);
    const key = `${templateId}|${ecLevel}|${includeStamp ? 'stamp' : 'plain'}|${publicBaseUrl}`;

    const render = selectedTemplate
      ? renderCardTemplateDataUrl({
          redirectUrl: sampleRedirect,
          template: selectedTemplate,
          errorCorrectionLevel: ecLevel,
          stampText: includeStamp ? SAMPLE_CODE : null,
          targetWidth: 460,
        })
      : generateQrSvg(sampleRedirect, {
          errorCorrectionLevel: ecLevel,
          margin: 4,
          captionCode: includeStamp ? SAMPLE_CODE : undefined,
        }).then(svgToDataUri);

    render
      .then((uri) => {
        if (!active) return;
        setPreview({ uri, key });
        setPreviewFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setPreview(null);
        setPreviewFailed(true);
      });

    return () => {
      active = false;
    };
  }, [selectedTemplate, templateId, publicBaseUrl, ecLevel, includeStamp]);

  const startBatchProgress = () => {
    stopProgressTimer();
    setBatchProgress(0.06);
    progressTimer.current = window.setInterval(() => {
      setBatchProgress((current) =>
        current >= 0.92 ? current : Math.min(0.92, current + Math.max(0.025, (0.92 - current) * 0.18))
      );
    }, 200);
  };

  const handleTemplateChange = (next: CardTemplateId) => {
    setTemplateTouched(true);
    setTemplateId(next);
    setSavedTemplateId(next);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDownloadError(null);
    setNotice(null);
    setActiveDrag(null);
    setDownloadModalOpen(false);

    const parsed = Number(count);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      setError('Enter a whole number between 1 and 100.');
      return;
    }

    setCreating(true);
    startBatchProgress();
    try {
      const res = await api.createBulkQrs({
        count: parsed,
        batchName: batchName.trim() || undefined,
      });
      setBatchProgress(1);
      setCreatedItems(res.items);
      setCreatedBatch(
        res.batch ?? {
          id: res.items[0]?.batch_id ?? null,
          name: res.items[0]?.batch_name ?? null,
        }
      );
      setCopiedId(null);
      setSelectedIds(new Set());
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
      setBatchProgress(0);
      setError(err instanceof Error ? err.message : 'Batch generation failed. Try again.');
    } finally {
      stopProgressTimer();
      setCreating(false);
    }
  };

  const handleAssignToClient = async (client: ClientAccountSummary, payload: QrDragPayload) => {
    if (payload.qrIds.length === 0) return;
    setAssigningClientId(client.id);
    setDownloadError(null);
    setNotice(null);
    try {
      const res = await api.assignClientQrs(client.id, {
        mode: 'ids',
        qrIds: payload.qrIds,
      });
      const updatedMap = new Map(res.assignedQrs.map((qr) => [qr.id, qr]));
      setCreatedItems((previous) => previous.map((item) => updatedMap.get(item.id) ?? item));
      setClients((previous) =>
        previous.map((entry) => (entry.id === res.client.id ? res.client : entry))
      );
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
        setRecentlyAssignedClientId((current) => (current === client.id ? null : current));
      }, 2600);
    } catch (err) {
      setDownloadError(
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
    setDownloadError(null);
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
      toast({
        title: 'Print cards ready',
        description: `${createdItems.length} card ${
          createdItems.length === 1 ? 'file' : 'files'
        } and the manifest.`,
        tone: 'success',
      });
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Card ZIP download failed. Try again.'
      );
    } finally {
      setDownloadingCardsZip(false);
      setCardZipProgress(null);
    }
  };

  const handleDownloadSingleCard = async (item: QrLink) => {
    if (!selectedTemplate) return;
    setDownloadingSingleId(item.id);
    setDownloadError(null);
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
      setDownloadError(err instanceof Error ? err.message : 'Card download failed. Try again.');
    } finally {
      setDownloadingSingleId(null);
    }
  };

  const handleDownloadZip = async () => {
    if (createdItems.length === 0) return;
    setDownloadingZip(true);
    setDownloadError(null);
    try {
      await api.downloadBulkZip({
        ids: createdItems.map((i) => i.id),
        errorCorrectionLevel: ecLevel,
        includeCaption: includeStamp,
        includePng,
      });
      toast({
        title: 'ZIP downloaded',
        description: `${createdItems.length} ${
          createdItems.length === 1 ? 'QR code' : 'QR codes'
        } and the manifest.`,
        tone: 'success',
      });
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'ZIP download failed. Try again.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (createdItems.length === 0) return;
    setDownloadingCsv(true);
    setDownloadError(null);
    try {
      await api.downloadCsv(createdItems.map((i) => i.id));
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Manifest export failed. Try again.');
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
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllRows = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(createdItems.map((item) => item.id)));
  };

  const startBatchDrag = (event: DragEvent<HTMLElement>) => {
    if (createdItems.length === 0) return;
    const payload: QrDragPayload = {
      qrIds: createdItems.map((item) => item.id),
      label: batchLabel,
    };
    serializeQrDrag(event, payload);
    setActiveDrag(payload);
  };

  const startRowDrag = (event: DragEvent<HTMLElement>, item: QrLink) => {
    const ids = selectedIds.has(item.id) ? Array.from(selectedIds) : [item.id];
    const payload: QrDragPayload = {
      qrIds: ids,
      label: ids.length === 1 ? item.code : `${ids.length} selected QR codes`,
    };
    serializeQrDrag(event, payload);
    setActiveDrag(payload);
  };

  const handleStartAnotherBatch = (event?: SyntheticEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    setCreatedItems([]);
    setCreatedBatch(null);
    setSelectedIds(new Set());
    setDownloadModalOpen(false);
    setNotice(null);
    setDownloadError(null);
    setError(null);
    setCopiedId(null);
    setActiveDrag(null);
    setAssigningClientId(null);
    setRecentlyAssignedClientId(null);
    setDownloadingSingleId(null);
    setDownloadingCardsZip(false);
    setCardZipProgress(null);
    setDownloadingZip(false);
    setDownloadingCsv(false);
    setBatchProgress(0);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const previewKey = useMemo(() => preview?.key ?? '', [preview]);

  return (
    <div className="bulk-page">
      <PageHeader
        title="Bulk generate"
        description="Create a print run of inactive cards, then download print-card ZIPs, QR files and the manifest."
      />

      {isTestOrigin && (
        <div className="bulk-warning" role="note">
          <div className="bulk-warning-head">
            <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
            <p className="bulk-warning-title">Testing address in use</p>
          </div>
          <p className="bulk-warning-body">
            These cards encode{' '}
            <code className="bulk-warning-code">{publicBaseUrl}/q/QR_ID</code>. Connect the
            permanent domain before ordering printed cards.
          </p>
        </div>
      )}

      <div className="bulk-layout">
        <form
          id="bulk-generate-form"
          onSubmit={handleGenerate}
          aria-labelledby="bulk-setup-title"
          aria-busy={creating}
          className="ui-group bulk-setup"
          noValidate
        >
          <div className="bulk-group-head">
            <h2 id="bulk-setup-title" className="bulk-group-title">
              Batch setup
            </h2>
            <p className="bulk-group-description">
              One batch ID is shared by every card in this run. Each card gets its own
              six-character code.
            </p>
          </div>

          <div className="bulk-block bulk-fields">
            <div className="bulk-field">
              <LabelInput
                id="bulk-batch-name"
                variant="ios"
                label="Batch name"
                type="text"
                value={batchName}
                onChange={setBatchName}
                maxLength={80}
                hint="Optional. A name you will recognize in the card list."
              />
            </div>

            <div className="bulk-field bulk-quantity">
              <div className="bulk-label-row">
                <span className="bulk-label">Quantity</span>
                <span className="bulk-limit">1–100</span>
              </div>
              <RollingCounter
                value={countIsValid ? parsedCount : 10}
                onChange={(next) => setCount(String(next))}
                start={10}
                min={1}
                max={100}
                label="Quantity"
                corner={10}
              />
              <p className="bulk-hint">Each card gets one unique code.</p>
            </div>
          </div>

          <section className="bulk-block" aria-labelledby="bulk-template-title">
            <div className="bulk-block-head">
              <h3 id="bulk-template-title" className="bulk-block-title">
                Card template
              </h3>
              <p className="bulk-block-note">
                {selectedTemplate
                  ? `Each card uses ${selectedTemplate.name}.`
                  : 'Plain QR codes without card artwork.'}
              </p>
            </div>
            <div
              className="bulk-template-picker"
              data-touched={templateTouched || undefined}
            >
              <CardTemplatePicker value={templateId} onChange={handleTemplateChange} />
            </div>
          </section>

          <section className="bulk-block bulk-inline" aria-labelledby="bulk-ecc-title">
            <div className="bulk-inline-copy">
              <h3 id="bulk-ecc-title" className="bulk-block-title">
                Error correction
              </h3>
              <p className="bulk-block-note">
                Higher correction keeps the code readable through more print wear.
              </p>
            </div>
            <div className="bulk-seg">
              <SegmentedControl
                options={[
                  { label: 'Q · 25%', value: 'Q' },
                  { label: 'H · 30%', value: 'H' },
                ]}
                value={ecLevel}
                onChange={setEcLevel}
                ariaLabel="QR error correction"
                fullWidth
              />
            </div>
          </section>

          <section className="bulk-block bulk-switches" aria-label="Print options">
            <div className="bulk-switch-row">
              <div className="bulk-switch-copy">
                <p className="bulk-switch-title">
                  {selectedTemplate ? 'Stamp QR ID on card' : 'Caption SVGs with QR ID'}
                </p>
                <p className="bulk-switch-description">
                  {selectedTemplate
                    ? 'Prints the six-character code on the card artwork.'
                    : 'Adds the code beneath the QR in the exported SVG and PNG.'}
                </p>
              </div>
              <Switch
                checked={includeStamp}
                onChange={setIncludeStamp}
                ariaLabel={
                  selectedTemplate ? 'Stamp QR ID on card' : 'Caption SVGs with QR ID'
                }
              />
            </div>

            {!selectedTemplate && (
              <div className="bulk-switch-row">
                <div className="bulk-switch-copy">
                  <p className="bulk-switch-title">Include 1024px PNGs in ZIP</p>
                  <p className="bulk-switch-description">
                    Adds a high-resolution PNG beside each SVG and the manifest.
                  </p>
                </div>
                <Switch
                  checked={includePng}
                  onChange={setIncludePng}
                  ariaLabel="Include 1024px PNGs in ZIP"
                />
              </div>
            )}
          </section>

          {error && (
            <div className="bulk-error" role="alert">
              <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          <div className="bulk-form-actions">
            <p className="bulk-form-note">
              {createdItems.length > 0
                ? 'This batch is ready. Generate another batch to start a new run.'
                : summaryCount
                  ? `${summaryCount} ${
                      summaryCount === 1 ? 'card' : 'cards'
                    } will be created inactive.`
                  : 'Choose a quantity from 1 to 100.'}
            </p>
            {createdItems.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="bulk-generate-btn"
                onClick={handleStartAnotherBatch}
                disabled={
                  downloadingCardsZip ||
                  downloadingZip ||
                  downloadingCsv ||
                  downloadingSingleId !== null
                }
              >
                <RefreshCw size={17} aria-hidden="true" />
                Generate another batch
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="bulk-generate-btn"
                disabled={creating}
                aria-busy={creating}
              >
                {creating ? <Spinner /> : <QrCode size={17} aria-hidden="true" />}
                {creating ? 'Generating…' : createLabel}
              </Button>
            )}
          </div>

          {creating && (
            <div className="bulk-progress-block">
              <div className="bulk-progress-label">
                <span>Generating cards</span>
                <span>{summaryCount ? `${summaryCount} in this run` : 'Working…'}</span>
              </div>
              <div
                className="bulk-progress-track"
                role="progressbar"
                aria-label="Batch generation progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(batchProgress * 100)}
                aria-valuetext={
                  summaryCount
                    ? `Generating ${summaryCount} ${summaryCount === 1 ? 'card' : 'cards'}`
                    : 'Generating cards'
                }
              >
                <span
                  className="bulk-progress-fill"
                  style={{ transform: `scaleX(${batchProgress})` }}
                />
              </div>
            </div>
          )}
        </form>

        <aside className="bulk-summary" aria-labelledby="bulk-summary-title">
          <section className="ui-group bulk-summary-card">
            <div className="bulk-group-head">
              <h2 id="bulk-summary-title" className="bulk-group-title">
                Run summary
              </h2>
              <p className="bulk-group-description">Updates as you set the batch.</p>
            </div>

            <div className="bulk-summary-body">
              <div
                className="bulk-preview"
                aria-busy={!preview && !previewFailed}
              >
                {preview ? (
                  <div key={previewKey} className="bulk-preview-frame">
                    <Generate
                      src={preview.uri}
                      alt={`Sample ${selectedTemplate?.name ?? 'QR code'} for code ${SAMPLE_CODE}`}
                      variant="qr"
                      initialMade
                      corner={14}
                      actionLabel="Preview again"
                      className="bulk-preview-gen"
                    />
                  </div>
                ) : previewFailed ? (
                  <p className="bulk-preview-empty">Preview unavailable.</p>
                ) : (
                  <div className="bulk-preview-skeleton skeleton" aria-hidden="true" />
                )}
                <p className="bulk-preview-caption">Sample code {SAMPLE_CODE}</p>
              </div>

              <dl className="bulk-summary-list">
                <div className="bulk-summary-row">
                  <dt>Cards</dt>
                  <dd className="bulk-summary-count">{summaryCount ?? '—'}</dd>
                </div>
                <div className="bulk-summary-row">
                  <dt>Batch</dt>
                  <dd className="bulk-summary-value" title={summaryBatchName}>
                    {summaryBatchName}
                  </dd>
                </div>
                <div className="bulk-summary-row">
                  <dt>Template</dt>
                  <dd className="bulk-summary-value">
                    {selectedTemplate?.shortName ?? 'Plain QR'}
                  </dd>
                </div>
                <div className="bulk-summary-row">
                  <dt>Error correction</dt>
                  <dd className="bulk-summary-mono">
                    {ecLevel === 'Q' ? 'Q · 25%' : 'H · 30%'}
                  </dd>
                </div>
                <div className="bulk-summary-row bulk-summary-row-block">
                  <dt>Downloads</dt>
                  <dd>{downloadSummary}</dd>
                </div>
              </dl>

              <p className="bulk-inactive-note">
                <span>Cards are manufactured inactive.</span> Each code stays unassigned until it
                is activated or assigned to a client.
              </p>

              <div className="bulk-nfc">
                <p className="bulk-nfc-text">NFC tags are programmed after the print run.</p>
                <NfcGuideLink newTab>NFC setup guide</NfcGuideLink>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <div className="bulk-sticky">
        {creating && (
          <span className="bulk-sticky-progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${batchProgress})` }} />
          </span>
        )}
        <div className="bulk-sticky-copy">
          <span className="bulk-sticky-count">
            {createdItems.length > 0
              ? `${createdItems.length} ${createdItems.length === 1 ? 'card' : 'cards'}`
              : summaryCount
                ? `${summaryCount} ${summaryCount === 1 ? 'card' : 'cards'}`
                : 'Set a quantity'}
          </span>
          <span className="bulk-sticky-note">
            {createdItems.length > 0 ? 'Batch created' : 'Created inactive'}
          </span>
        </div>
        {createdItems.length > 0 ? (
          <form
            className="bulk-sticky-form"
            aria-label="Start another batch"
            onSubmit={handleStartAnotherBatch}
          >
            <Button
              type="submit"
              variant="secondary"
              size="lg"
              className="bulk-generate-btn"
              disabled={
                downloadingCardsZip ||
                downloadingZip ||
                downloadingCsv ||
                downloadingSingleId !== null
              }
            >
              <RefreshCw size={17} aria-hidden="true" />
              Generate another batch
            </Button>
          </form>
        ) : (
          <Button
            type="submit"
            form="bulk-generate-form"
            variant="primary"
            size="lg"
            className="bulk-generate-btn"
            disabled={creating}
            aria-busy={creating}
          >
            {creating ? <Spinner /> : <QrCode size={17} aria-hidden="true" />}
            {creating ? 'Generating…' : createLabel}
          </Button>
        )}
      </div>

      {createdItems.length > 0 && (
        <div className="bulk-results-frame">
          <section className="ui-group bulk-results" aria-labelledby="bulk-results-title">
            <header className="bulk-results-head">
              <div
                className="bulk-results-heading"
                draggable
                data-testid="draggable-batch-card"
                onDragStart={startBatchDrag}
                onDragEnd={() => setActiveDrag(null)}
                title="Drag the batch to a client"
              >
                <div className="bulk-results-title-row">
                  <span className="bulk-results-grip" aria-hidden="true">
                    <GripVertical size={15} />
                  </span>
                  <h2 id="bulk-results-title" className="bulk-results-title">
                    {resultsTitle}
                  </h2>
                  {batchCode && <span className="bulk-results-code">{batchCode}</span>}
                </div>
                <p className="bulk-results-meta">
                  <span>
                    {createdItems.length} {createdItems.length === 1 ? 'card' : 'cards'}
                  </span>
                  {createdAt && <span>Created {formatDateTime(createdAt)}</span>}
                  <span className="bulk-results-inactive">Inactive until activated</span>
                </p>
              </div>

              <div className="bulk-results-actions">
                {selectedTemplate && (
                  <Button
                    variant="primary"
                    onClick={() => void handleDownloadCardsZip()}
                    disabled={downloadingCardsZip}
                    aria-busy={downloadingCardsZip}
                    className="bulk-print-btn"
                    title="Print-ready PNG cards, SVGs and manifest"
                    aria-label={
                      downloadingCardsZip && cardZipProgress
                        ? `Preparing print cards: ${cardZipProgress.done} of ${cardZipProgress.total}`
                        : 'Download print cards'
                    }
                  >
                    {downloadingCardsZip ? <Spinner /> : <Printer size={16} aria-hidden="true" />}
                    {downloadingCardsZip && cardZipProgress
                      ? `Preparing ${cardZipProgress.done}/${cardZipProgress.total}…`
                      : 'Download print cards'}
                  </Button>
                )}
                <Button
                  variant={selectedTemplate ? 'secondary' : 'primary'}
                  onClick={() => void handleDownloadZip()}
                  disabled={downloadingZip}
                  aria-busy={downloadingZip}
                  title={includePng ? 'QR SVGs, PNGs and manifest' : 'QR SVGs and manifest'}
                  aria-label={
                    downloadingZip
                      ? 'Downloading ZIP'
                      : `Download ZIP of QR SVGs${includePng ? ', PNGs' : ''} and manifest`
                  }
                >
                  {downloadingZip ? <Spinner /> : <Archive size={16} aria-hidden="true" />}
                  {downloadingZip ? 'Downloading…' : 'Download ZIP'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void handleDownloadCsv()}
                  disabled={downloadingCsv}
                  aria-busy={downloadingCsv}
                  title="Download manifest.csv"
                  aria-label={downloadingCsv ? 'Exporting manifest' : 'Export manifest as CSV'}
                >
                  {downloadingCsv ? <Spinner /> : <FileText size={16} aria-hidden="true" />}
                  {downloadingCsv ? 'Exporting…' : 'Export manifest'}
                </Button>
              </div>
            </header>

          {downloadingCardsZip && cardZipProgress && (
            <div className="bulk-progress-block bulk-results-progress">
              <div className="bulk-progress-label">
                <span>Preparing print cards</span>
                <span>
                  {cardZipProgress.done} of {cardZipProgress.total}
                </span>
              </div>
              <div
                className="bulk-progress-track"
                role="progressbar"
                aria-label="Print card ZIP progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={
                  cardZipProgress.total > 0
                    ? Math.round((cardZipProgress.done / cardZipProgress.total) * 100)
                    : 0
                }
                aria-valuetext={`${cardZipProgress.done} of ${cardZipProgress.total} cards rendered`}
              >
                <span
                  className="bulk-progress-fill"
                  style={{
                    transform: `scaleX(${
                      cardZipProgress.total > 0
                        ? cardZipProgress.done / cardZipProgress.total
                        : 0
                    })`,
                  }}
                />
              </div>
            </div>
          )}

          {downloadError && (
            <div className="bulk-error bulk-results-error" role="alert">
              <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
              <p>{downloadError}</p>
            </div>
          )}

          {notice && (
            <div className="bulk-notice">
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
              <p role="status">{notice}</p>
              <button
                type="button"
                className="bulk-notice-dismiss"
                aria-label="Dismiss notice"
                onClick={() => setNotice(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          <div
            className="bulk-selectbar"
            role="group"
            aria-label="Batch selection"
            data-active={selectedLinks.length > 0 || undefined}
          >
            <span ref={selectAllWrap} className="bulk-selectbar-check-wrap">
              <Checkbox
                checked={allSelected}
                onChange={toggleAllRows}
                ariaLabel="Select all generated cards"
                className="bulk-selectbar-check"
              />
            </span>
            <span className="bulk-selectbar-label" aria-live="polite">
              {selectedLinks.length > 0
                ? `${selectedLinks.length} selected`
                : 'Select all'}
            </span>
            {selectedLinks.length > 0 && (
              <>
                <button
                  type="button"
                  className="bulk-selectbar-clear"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </button>
                <div className="bulk-selectbar-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDownloadModalOpen(true)}
                  >
                    <Download size={16} aria-hidden="true" />
                    Download selected cards
                  </Button>
                </div>
              </>
            )}
          </div>

          <span className="sr-only" role="status" aria-live="polite">
            {copiedId ? 'Redirect URL copied to clipboard.' : ''}
          </span>

          <ul className="bulk-result-list">
            {createdItems.map((item) => {
              const isCopied = copiedId === item.id;
              const isChecked = selectedIds.has(item.id);
              const owner = item.owner_client_name ?? 'Admin inventory';
              const redirectUrl = buildRedirectUrl(publicBaseUrl, item.code);
              return (
                <li
                  key={item.id}
                  draggable
                  onDragStart={(event) => startRowDrag(event, item)}
                  onDragEnd={() => setActiveDrag(null)}
                  data-selected={isChecked || undefined}
                  className={`bulk-result-row${isChecked ? ' is-selected' : ''}`}
                >
                  <span
                    className="bulk-row-grip"
                    aria-hidden="true"
                    title="Drag this card to a client"
                  >
                    <GripVertical size={14} />
                  </span>

                  <div className="bulk-row-check">
                    <Checkbox
                      checked={isChecked}
                      onChange={() => toggleRowSelection(item.id)}
                      ariaLabel={`Select ${item.code}`}
                    />
                  </div>

                  <div className="bulk-result-identity">
                    <span className="bulk-result-code">{item.code}</span>
                    <StatusText status={item.status} />
                  </div>

                  <div className="bulk-result-meta">
                    <span className="bulk-result-owner" title={owner}>
                      {owner}
                    </span>
                    <code title={redirectUrl}>{redirectUrl}</code>
                  </div>

                  <div className="bulk-result-actions">
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      aria-label={
                        isCopied
                          ? `Copied redirect URL for ${item.code}`
                          : `Copy redirect URL for ${item.code}`
                      }
                      title="Copy redirect URL"
                      className="bulk-row-action"
                    >
                      {isCopied ? (
                        <Check size={17} className="bulk-copy-check" aria-hidden="true" />
                      ) : (
                        <Copy size={17} aria-hidden="true" />
                      )}
                    </button>

                    {selectedTemplate && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadSingleCard(item)}
                        disabled={downloadingSingleId === item.id}
                        aria-label={
                          downloadingSingleId === item.id
                            ? `Rendering card for ${item.code}`
                            : `Download card for ${item.code}`
                        }
                        title={`Download ${selectedTemplate.shortName} card`}
                        className="bulk-row-action"
                      >
                        {downloadingSingleId === item.id ? (
                          <Spinner />
                        ) : (
                          <Download size={17} aria-hidden="true" />
                        )}
                      </button>
                    )}

                    <Link to={`/admin/qr/${item.id}`} className="bulk-inspect">
                      Inspect
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="bulk-dock" aria-label="Assign generated cards">
          <ClientDropDock
            clients={clients}
            activeDrag={activeDrag}
            quickAssignPayload={quickAssignPayload}
            assigningClientId={assigningClientId}
            recentlyAssignedClientId={recentlyAssignedClientId}
            onAssignToClient={handleAssignToClient}
            title="Assign to client"
            subtitle="Drag the batch header or a card row onto a client, or use Assign."
          />
        </aside>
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
