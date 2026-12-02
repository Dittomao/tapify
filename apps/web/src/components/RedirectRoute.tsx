import React from 'react';
import { ArrowRight, QrCode } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * Tapify's signature element: the permanent route from the printed card to its
 * current destination. It is shown wherever a QR is explained, never for chrome.
 */
export function RedirectRoute({
  code,
  destination,
  status = 'active',
  className,
  compact = false,
}: {
  code: string;
  destination: string | null;
  status?: 'active' | 'unassigned' | 'disabled';
  className?: string;
  compact?: boolean;
}) {
  const destinationLabel = destination
    ? destination.replace(/^https?:\/\//i, '').replace(/\/$/, '')
    : status === 'unassigned'
      ? 'Destination not set'
      : 'No destination';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-control border border-line bg-raised px-3 py-2',
        className
      )}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
        <QrCode className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        Card
      </span>
      <span className="mono-id text-[12px] font-medium text-ink">{code}</span>
      <ArrowRight className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
      <span className="mono-id text-[11px] text-muted">/q/{code}</span>
      <ArrowRight className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
      {compact ? (
        <span className="max-w-[18rem] truncate text-[12px] text-ink" title={destinationLabel}>
          {destinationLabel}
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink" title={destinationLabel}>
          {destinationLabel}
        </span>
      )}
      <span
        className={cn(
          'ml-auto h-1.5 w-1.5 shrink-0 rounded-full',
          status === 'active'
            ? 'bg-positive'
            : status === 'unassigned'
              ? 'bg-warning'
              : 'bg-faint'
        )}
        aria-hidden="true"
      />
      <span className="sr-only">Status: {status}</span>
    </div>
  );
}
