import React, { useMemo, useState } from 'react';
import { generateCode, validateDestinationUrl } from '@tapify/core';
import { api } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { QrPreviewCard } from '../components/QrPreviewCard';
import { PageHeader } from '../components/ui/PageHeader';
import { Button, buttonClass } from '../components/ui/Button';

export function NewQrPage() {
  const { navigate } = useRouter();
  const [label, setLabel] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sample preview code so the admin sees what the permanent /q/<code> QR will look like
  const previewCode = useMemo(() => generateCode(6), []);

  const urlCheck = useMemo(() => {
    if (!destinationUrl.trim()) return null;
    return validateDestinationUrl(destinationUrl);
  }, [destinationUrl]);

  const destinationInvalid = Boolean(destinationUrl.trim() && urlCheck && !urlCheck.valid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (destinationUrl.trim() && urlCheck && !urlCheck.valid) {
      setError(urlCheck.error ?? 'Invalid destination URL.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createQr({
        label: label.trim() || undefined,
        destinationUrl: destinationUrl.trim() || undefined,
      });
      navigate(`/admin/qr/${res.qr.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create QR code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="New QR code"
        description={
          <>
            Create one permanent <span className="mono-id text-ink">/q/CODE</span> address. Leave the
            destination blank to print the card inactive.
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="panel lg:col-span-7" noValidate>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Card details</h2>
              <p className="panel-desc">
                The name is for your ledger; the destination is where the first scan goes.
              </p>
            </div>
          </div>

          <div className="panel-body space-y-5">
            <div>
              <label htmlFor="new-qr-label" className="label">
                Card name
              </label>
              <input
                id="new-qr-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Sharma Dental — Front Desk"
                maxLength={120}
                aria-describedby="new-qr-label-hint"
                className="input"
              />
              <p id="new-qr-label-hint" className="hint">
                Optional. A name you will recognize in the card list.
              </p>
            </div>

            <div>
              <label htmlFor="new-qr-destination" className="label">
                Destination URL
              </label>
              <input
                id="new-qr-destination"
                type="url"
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://g.page/r/your-business/review"
                aria-invalid={destinationInvalid ? true : undefined}
                aria-describedby={
                  destinationInvalid ? 'new-qr-destination-error' : 'new-qr-destination-hint'
                }
                className="input font-mono"
              />
              {destinationInvalid ? (
                <p
                  id="new-qr-destination-error"
                  className="hint text-negative-ink"
                  role="alert"
                >
                  {urlCheck?.error ?? 'Invalid destination URL.'}
                </p>
              ) : (
                <p id="new-qr-destination-hint" className="hint">
                  Optional. HTTPS only. Leave it blank to create the card unassigned; cards are
                  manufactured inactive.
                </p>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2.5 text-[13px] leading-5 text-negative-ink"
              >
                {error}
              </p>
            )}

            <div className="border-t border-line pt-5">
              <h3 className="text-[12px] font-medium text-ink">What happens next</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[12px] leading-5 text-muted marker:font-mono marker:text-faint">
                <li>Tapify issues a 6-character code.</li>
                <li>
                  The QR encodes the permanent{' '}
                  <span className="mono-id text-[12px] text-ink">/q/CODE</span> URL.
                </li>
                <li>You can change the destination later without reprinting the card.</li>
              </ol>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className="min-h-[44px] w-full sm:min-h-10 sm:w-auto"
              >
                {submitting
                  ? 'Creating…'
                  : destinationUrl.trim()
                    ? 'Create & activate QR'
                    : 'Create unassigned QR'}
              </Button>
              <Link
                to="/admin"
                className={buttonClass({
                  variant: 'secondary',
                  size: 'lg',
                  className: 'min-h-[44px] w-full sm:min-h-10 sm:w-auto',
                })}
              >
                Cancel
              </Link>
            </div>
          </div>
        </form>

        <div className="lg:sticky lg:top-20 lg:col-span-5">
          <QrPreviewCard
            code={previewCode}
            serial={null}
            baseUrl={window.location.origin}
            showDownloads={false}
          />
          <p className="mt-3 px-1 text-[12px] leading-5 text-muted">
            Preview uses a sample code; your selected template carries through to the print-ready
            PNG card you can download after saving.
          </p>
        </div>
      </div>
    </div>
  );
}
