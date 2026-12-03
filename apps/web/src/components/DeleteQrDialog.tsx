import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { QrLink } from '@tapify/core';
import { api } from '../lib/api';
import { Button } from './ui/Button';
import { CodeConfirmInput } from './ui/CodeConfirmInput';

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

  useEffect(() => {
    setConfirmation('');
    setDeleting(false);
    setError(null);
  }, [qr?.id]);

  useEffect(() => {
    if (!qr) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qr, deleting, onClose]);

  if (!qr) return null;

  const matches = confirmation.trim().toUpperCase() === qr.code;

  const handleDelete = async () => {
    if (!matches || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteQr(qr.id);
      onDeleted(qr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this card.');
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-qr-title"
      aria-describedby="delete-qr-help"
    >
      <div
        className="fixed inset-0 bg-black/50"
        onClick={() => !deleting && onClose()}
        aria-hidden="true"
      />

      <div className="relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-card sm:p-6 sm:pb-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-negative">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Permanent delete
            </p>
            <h2
              id="delete-qr-title"
              className="mt-2 text-base font-semibold tracking-[-0.01em] text-ink"
            >
              Delete <span className="mono-id">{qr.code}</span>?
            </h2>
            <p id="delete-qr-help" className="mt-1.5 max-w-[52ch] text-[13px] leading-5 text-muted">
              This removes the QR record, hosted profile, scan history, and analytics. Any printed
              copy of this card will stop working. The deletion is recorded in the audit log.
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close delete dialog"
            className="-mr-2 -mt-1 h-11 w-11 min-h-[44px] shrink-0 sm:h-9 sm:min-h-9 sm:w-9"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <p className="mt-4 rounded-control border border-negative/25 bg-negative-soft px-3.5 py-2.5 text-[12px] leading-5 text-negative-ink">
          Disabling the card is safer if the printed code may still be in use. Deletion cannot be
          undone.
        </p>

        <div className="mt-5">
          <CodeConfirmInput
            id="delete-qr-confirm"
            label={`Type ${qr.code} to confirm`}
            value={confirmation}
            onChange={(value) => {
              setConfirmation(value);
              if (error) setError(null);
            }}
            length={qr.code.length}
            invalid={Boolean(error)}
            disabled={deleting}
            autoFocus
          />
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-control border border-negative/30 bg-negative-soft px-3 py-2 text-[12px] leading-5 text-negative-ink"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={deleting}
            className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void handleDelete()}
            disabled={!matches || deleting}
            className="min-h-[44px] w-full sm:min-h-9 sm:w-auto"
          >
            {deleting ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </div>
      </div>
    </div>
  );
}
