import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { QrLink } from '@tapify/core';
import { api } from '../lib/api';
import { Button } from './ui/Button';
import { CodeConfirmInput } from './ui/CodeConfirmInput';
import { IosSheet } from './ui/IosSheet';

interface DeleteQrDialogProps {
  qr: QrLink | null;
  onClose: () => void;
  onDeleted: (qr: QrLink) => void;
}

/**
 * Permanent deletion is admin-only and needs the printed code typed back.
 * The API writes the qr_deletions audit snapshot before removing the record.
 */
export function DeleteQrDialog({ qr, onClose, onDeleted }: DeleteQrDialogProps) {
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* Keep the last card visible through the sheet's exit. */
  const [lastQr, setLastQr] = useState<QrLink | null>(qr);

  useEffect(() => {
    if (!qr) return;
    setLastQr(qr);
    setConfirmation('');
    setDeleting(false);
    setError(null);
  }, [qr]);

  const activeQr = qr ?? lastQr;
  if (!activeQr) return null;

  const matches = confirmation.trim().toUpperCase() === activeQr.code;

  const handleDelete = async () => {
    if (!matches || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteQr(activeQr.id, activeQr.code);
      onDeleted(activeQr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this card.');
      setDeleting(false);
    }
  };

  return (
    <IosSheet
      open={Boolean(qr)}
      onClose={onClose}
      variant="alert"
      size="sm"
      dismissible={!deleting}
      describedBy="delete-qr-help"
      title={
        <span className="block">
          <span className="flex items-center gap-1.5 text-[11px] font-medium leading-4 text-negative">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Permanent delete
          </span>
          <span className="mt-1 block">
            Delete <span className="mono-id text-ink">{activeQr.code}</span>?
          </span>
        </span>
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={deleting}
            className="min-h-11 w-full sm:min-h-9 sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void handleDelete()}
            disabled={!matches || deleting}
            className="min-h-11 w-full sm:min-h-9 sm:w-auto"
          >
            {deleting ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p id="delete-qr-help" className="max-w-[52ch] text-[13px] leading-5 text-muted">
          This removes the QR record, hosted profile, scan history, and analytics. Any printed copy
          of this card will stop working. The deletion is recorded in the audit log.
        </p>

        <p className="rounded-control border border-negative/25 bg-negative-soft px-3.5 py-2.5 text-[12px] leading-5 text-negative-ink">
          Disabling the card is safer if the printed code may still be in use. Deletion cannot be
          undone.
        </p>

        <CodeConfirmInput
          id="delete-qr-confirm"
          label={`Type ${activeQr.code} to confirm`}
          value={confirmation}
          onChange={(value) => {
            setConfirmation(value);
            if (error) setError(null);
          }}
          length={activeQr.code.length}
          describedBy="delete-qr-help"
          invalid={Boolean(error)}
          disabled={deleting}
          autoFocus
        />

        {error ? (
          <p
            role="alert"
            className="rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] leading-5 text-negative-ink"
          >
            {error}
          </p>
        ) : null}
      </div>
    </IosSheet>
  );
}
