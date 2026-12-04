import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Copy, Info, Loader2, Plus } from 'lucide-react';
import { buildRedirectUrl, generateCode } from '@tapify/core';
import { generateQrSvg, type QrErrorCorrection } from '@tapify/qr';
import { api } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import {
  getCardTemplateById,
  getSavedTemplateId,
  setSavedTemplateId,
  type CardTemplateId,
} from '../lib/cardTemplates';
import { renderCardTemplateDataUrl } from '../lib/cardRenderer';
import { CardTemplatePicker } from '../components/CardTemplatePicker';
import { Generate } from '../components/Generate';
import { NfcGuideLink } from '../components/NfcGuideLink';
import { Button, buttonClass } from '../components/ui/Button';
import { LabelInput } from '../components/ui/LabelInput';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Switch } from '../components/ui/Switch';
import { useToast } from '../components/ui/ToastStack';
import './NewQrPage.css';

const ECC_OPTIONS = [
  { label: 'Q · 25%', value: 'Q' },
  { label: 'H · 30%', value: 'H' },
] as const;

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function NewQrPage() {
  const { navigate } = useRouter();
  const { toast } = useToast();

  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [templateId, setTemplateId] = useState<CardTemplateId>(() => getSavedTemplateId());
  const [templateTouched, setTemplateTouched] = useState(false);
  const [ecLevel, setEcLevel] = useState<QrErrorCorrection>('Q');
  const [stamp, setStamp] = useState(true);

  const [previewUri, setPreviewUri] = useState('');
  const [previousUri, setPreviousUri] = useState<string | null>(null);
  const [previewChanged, setPreviewChanged] = useState(false);
  const [renderingPreview, setRenderingPreview] = useState(true);
  const [copied, setCopied] = useState(false);

  // The sample code is generated once per visit; it is never the code that is created.
  const previewCode = useMemo(() => generateCode(6), []);
  const redirectUrl = useMemo(
    () => buildRedirectUrl(window.location.origin, previewCode),
    [previewCode]
  );
  const selectedTemplate = getCardTemplateById(templateId);

  const copyTimer = useRef<number | null>(null);
  const firstPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setRenderingPreview(true);

    const render = async (): Promise<string> => {
      if (selectedTemplate) {
        return renderCardTemplateDataUrl({
          redirectUrl,
          template: selectedTemplate,
          errorCorrectionLevel: ecLevel,
          stampText: stamp ? previewCode : null,
          targetWidth: 720,
        });
      }

      const svg = await generateQrSvg(redirectUrl, {
        errorCorrectionLevel: ecLevel,
        margin: 4,
        captionCode: stamp ? previewCode : undefined,
      });
      return svgToDataUri(svg);
    };

    render()
      .then((uri) => {
        if (active) setPreviewUri(uri);
      })
      .catch(() => {
        if (active) setPreviewUri('');
      })
      .finally(() => {
        if (active) setRenderingPreview(false);
      });

    return () => {
      active = false;
    };
  }, [redirectUrl, selectedTemplate, ecLevel, stamp, previewCode]);

  // The first preview arrives through Generate's own reveal. Every later
  // template/ECC/stamp change is a 120ms image crossfade, never a second run.
  useEffect(() => {
    if (!previewUri) return;
    const first = firstPreviewRef.current;

    if (!first) {
      firstPreviewRef.current = previewUri;
      return;
    }

    if (first === previewUri) return;

    firstPreviewRef.current = previewUri;
    setPreviousUri(first);
    setPreviewChanged(true);

    const timer = window.setTimeout(() => setPreviousUri(null), 180);
    return () => window.clearTimeout(timer);
  }, [previewUri]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    []
  );

  const handleTemplateChange = (next: CardTemplateId) => {
    if (next !== templateId) setTemplateTouched(true);
    setTemplateId(next);
    setSavedTemplateId(next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the address stays selectable.
    }
  };

  const handleCreate = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.createQr({
        label: label.trim() || undefined,
      });
      toast({
        title: 'QR created',
        description: `${res.qr.code} is ready for its destination.`,
        tone: 'success',
      });
      navigate(`/admin/qr/${res.qr.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(
        !message || /failed to fetch|load failed|networkerror/i.test(message)
          ? 'Could not reach the server. Check your connection and try again.'
          : message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleCreate();
  };

  const previewAlt = selectedTemplate
    ? `${selectedTemplate.name} with QR code encoding ${redirectUrl}`
    : `QR code encoding ${redirectUrl}`;

  const submitContent = (
    <>
      {submitting ? (
        <Loader2 className="new-qr-spinner" size={16} strokeWidth={2} aria-hidden="true" />
      ) : (
        <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
      )}
      {submitting ? 'Creating QR code…' : 'Create unassigned QR'}
    </>
  );

  return (
    <div className="new-qr-page" data-error={error ? 'true' : undefined}>
      <PageHeader
        title="New QR code"
        description={
          <>
            Create one permanent <span className="mono-id text-ink">/q/CODE</span> address; every
            card starts unassigned so it can be printed inactive.
          </>
        }
      />

      <div className="new-qr-layout">
        <form
          className="new-qr-form ui-group"
          onSubmit={handleSubmit}
          noValidate
          aria-labelledby="new-qr-form-title"
        >
          <div className="new-qr-form-body">
            <section className="new-qr-section">
              <div className="new-qr-section-head">
                <h2 id="new-qr-form-title" className="new-qr-section-title">
                  Card details
                </h2>
                <p className="new-qr-section-desc">
                  Only a card name is needed. The printed QR always points to the permanent
                  address.
                </p>
              </div>

              <LabelInput
                variant="ios"
                id="new-qr-label"
                label="Card name"
                type="text"
                value={label}
                onChange={setLabel}
                maxLength={120}
                placeholder="Front counter card"
                hint="Optional. A name you will recognize in the card list."
              />
            </section>

            <section className="new-qr-section" aria-label="Destination">
              <div className="new-qr-info">
                <Info className="new-qr-info-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
                <div className="new-qr-info-copy">
                  <p className="new-qr-info-title">Destination is set after creation</p>
                  <p className="new-qr-info-text">
                    Open the card after saving to add a redirect URL or a hosted profile page. If
                    you print it first, the first scan can choose the destination too.
                  </p>
                </div>
              </div>
            </section>

            <section className="new-qr-section">
              <h2 className="new-qr-section-title">What happens next</h2>
              <ol className="new-qr-steps">
                <li className="new-qr-step">
                  <span className="new-qr-step-num" aria-hidden="true">
                    1
                  </span>
                  <span className="new-qr-step-text">
                    Tapify issues a 6-character code and a permanent{' '}
                    <span className="mono-id">/q/CODE</span> address.
                  </span>
                </li>
                <li className="new-qr-step">
                  <span className="new-qr-step-num" aria-hidden="true">
                    2
                  </span>
                  <span className="new-qr-step-text">
                    The QR encodes that address, never the destination.
                  </span>
                </li>
                <li className="new-qr-step">
                  <span className="new-qr-step-num" aria-hidden="true">
                    3
                  </span>
                  <span className="new-qr-step-text">
                    Open the card to set a redirect URL or a hosted profile page. Change it later
                    without reprinting.
                  </span>
                </li>
              </ol>
            </section>

            {error ? (
              <div className="new-qr-error" role="alert">
                <AlertCircle
                  className="new-qr-error-icon"
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <p className="new-qr-error-text">{error}</p>
              </div>
            ) : null}

            <div className="new-qr-actions">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                aria-busy={submitting || undefined}
                className="new-qr-submit"
              >
                {submitContent}
              </Button>
              <Link to="/admin" className={buttonClass({ variant: 'secondary', size: 'lg' })}>
                Cancel
              </Link>
            </div>
          </div>
        </form>

        <aside className="new-qr-preview-col" aria-label="QR preview">
          <section className="new-qr-preview ui-group">
            <header className="new-qr-preview-head">
              <div className="new-qr-preview-head-copy">
                <h2 className="new-qr-preview-title">Preview</h2>
                <p className="new-qr-preview-sub">
                  Sample code <span className="new-qr-code">{previewCode}</span> · template carries
                  to the saved card
                </p>
              </div>
              <span className="new-qr-sample-chip">ECC {ecLevel}</span>
            </header>

            <div className="new-qr-preview-body">
              <div>
                <p className="new-qr-control-label">Card template</p>
                <div className="new-qr-template" data-touched={templateTouched || undefined}>
                  <CardTemplatePicker value={templateId} onChange={handleTemplateChange} compact />
                </div>
              </div>

              <div>
                <div className="new-qr-stage" aria-busy={renderingPreview || undefined}>
                  {previousUri ? (
                    <img
                      className="new-qr-preview-img"
                      src={previousUri}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                    />
                  ) : null}

                  {!previewUri ? (
                    renderingPreview ? (
                      <div className="new-qr-preview-loading skeleton">
                        <span>Preparing preview…</span>
                      </div>
                    ) : (
                      <p className="new-qr-preview-unavailable">
                        Preview unavailable. Try another template.
                      </p>
                    )
                  ) : previewChanged ? (
                    <img
                      key={previewUri}
                      className="new-qr-preview-img new-qr-preview-img-in"
                      src={previewUri}
                      alt={previewAlt}
                      draggable={false}
                    />
                  ) : (
                    <Generate
                      src={firstPreviewRef.current ?? previewUri}
                      alt={previewAlt}
                      variant="qr"
                      initialMade
                      auto
                      pace={2}
                      ripple={30}
                      corner={16}
                      actionLabel="Preview again"
                      className="new-qr-generate"
                    />
                  )}
                </div>
                <p className="new-qr-preview-note new-qr-stage-note">
                  Scan a test print before sending the card to production.
                </p>
              </div>

              <div>
                <p className="new-qr-control-label">Permanent address encoded in the QR</p>
                <div className="new-qr-address">
                  <code className="new-qr-address-value" title={redirectUrl}>
                    {redirectUrl}
                  </code>
                  <Button
                    variant="ghost"
                    onClick={handleCopy}
                    aria-label="Copy permanent redirect URL"
                    className="new-qr-copy"
                  >
                    {copied ? (
                      <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                    ) : (
                      <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>

              <div className="new-qr-controls">
                <div>
                  <p className="new-qr-control-label">Error correction</p>
                  <p className="new-qr-control-note">
                    Higher levels keep more of the code readable if the print is worn.
                  </p>
                  <SegmentedControl
                    options={ECC_OPTIONS}
                    value={ecLevel}
                    onChange={setEcLevel}
                    ariaLabel="Error correction level"
                    fullWidth
                    className="new-qr-ecc"
                  />
                </div>

                <div className="new-qr-switch-row">
                  <Switch checked={stamp} onChange={setStamp}>
                    {selectedTemplate ? 'Stamp QR ID on card' : 'Print QR ID caption'}
                  </Switch>
                </div>
              </div>
            </div>

            <div className="new-qr-nfc">
              <div className="new-qr-nfc-copy">
                <p className="new-qr-nfc-title">Card with an NFC tag?</p>
                <p className="new-qr-nfc-text">
                  The tag is programmed separately, after the destination is set.
                </p>
              </div>
              <NfcGuideLink newTab>Setup guide</NfcGuideLink>
            </div>
          </section>
        </aside>
      </div>

      <div className="new-qr-mobile-bar">
        {error ? (
          <div className="new-qr-mobile-error" role="alert">
            <AlertCircle
              className="new-qr-error-icon"
              size={16}
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <p className="new-qr-error-text">{error}</p>
          </div>
        ) : null}

        <div className="new-qr-mobile-bar-actions">
          <Link
            to="/admin"
            className={buttonClass({
              variant: 'secondary',
              size: 'lg',
              className: 'new-qr-mobile-cancel',
            })}
          >
            Cancel
          </Link>
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={submitting}
            aria-busy={submitting || undefined}
            onClick={() => void handleCreate()}
            className="new-qr-mobile-submit"
          >
            {submitContent}
          </Button>
        </div>
      </div>
    </div>
  );
}
