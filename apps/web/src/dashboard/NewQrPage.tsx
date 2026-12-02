import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { generateCode } from '@tapify/core';
import { api } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { QrPreviewCard } from '../components/QrPreviewCard';
import { PageHeader } from '../components/ui/PageHeader';
import { buttonClass } from '../components/ui/Button';
import { ExpandButton } from '../components/ui/ExpandButton';
import { LabelInput } from '../components/ui/LabelInput';
import { useToast } from '../components/ui/ToastStack';

export function NewQrPage() {
  const { navigate } = useRouter();
  const { toast } = useToast();
  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sample preview code so the admin sees what the permanent /q/<code> QR will look like
  const previewCode = useMemo(() => generateCode(6), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
            Create one permanent <span className="mono-id text-ink">/q/CODE</span> address. Every
            new card starts unassigned so it can be printed inactive.
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="panel lg:col-span-7" noValidate>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Card details</h2>
              <p className="panel-desc">
                Only a card name is needed. The printed QR always points to the permanent address.
              </p>
            </div>
          </div>

          <div className="panel-body space-y-5">
            <div>
              <LabelInput
                id="new-qr-label"
                label="Card name"
                type="text"
                value={label}
                onChange={setLabel}
                maxLength={120}
                describedBy="new-qr-label-hint"
              />
              <p id="new-qr-label-hint" className="hint">
                Optional. A name you will recognize in the card list.
              </p>
            </div>

            <div className="rounded-control border border-line bg-raised px-3.5 py-3">
              <p className="text-[12px] font-medium text-ink">Destination is set after creation</p>
              <p className="mt-1 text-[12px] leading-5 text-muted">
                Open the card after saving to add a redirect URL or a hosted profile page. If you
                print it now, the first scan can also choose the destination.
              </p>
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
                <li>Set a redirect or profile page in the card's detail view.</li>
              </ol>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <ExpandButton
                type="submit"
                label="Create unassigned QR"
                icon={Plus}
                tone="accent"
                expandWidth={232}
                disabled={submitting}
              />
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
