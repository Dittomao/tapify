import type { CSSProperties } from 'react';
import { cn } from '../../lib/cn';
import './CardMixBar.css';

export interface CardMixCounts {
  active: number;
  unassigned: number;
  disabled: number;
}

export interface CardMixBarProps {
  counts: CardMixCounts;
  total?: number;
  compact?: boolean;
  showLegend?: boolean;
  className?: string;
}

type CardStatus = keyof CardMixCounts;
type CardMixValues = Record<CardStatus, number>;

interface CardMixReading {
  counts: CardMixValues;
  percentages: CardMixValues;
  counted: number;
  denominator: number;
}

type SegmentStyle = CSSProperties & {
  '--tap-card-mix-width': string;
};

const CARD_STATUSES = [
  { status: 'active', label: 'Active' },
  { status: 'unassigned', label: 'Unassigned' },
  { status: 'disabled', label: 'Disabled' },
] as const satisfies ReadonlyArray<{ status: CardStatus; label: string }>;

function toCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(value, Number.MAX_SAFE_INTEGER);
}

function readCardMix(counts: CardMixCounts, total?: number): CardMixReading {
  const safeCounts: CardMixValues = {
    active: toCount(counts.active),
    unassigned: toCount(counts.unassigned),
    disabled: toCount(counts.disabled),
  };
  const counted = safeCounts.active + safeCounts.unassigned + safeCounts.disabled;
  // The supplied total is a floor: a stale total can never clip a status.
  const denominator = Math.max(counted, toCount(total ?? 0));
  const percentages: CardMixValues = { active: 0, unassigned: 0, disabled: 0 };

  if (denominator > 0 && Number.isFinite(denominator)) {
    for (const { status } of CARD_STATUSES) {
      const share = (safeCounts[status] / denominator) * 100;
      percentages[status] = Math.min(100, Math.max(0, share));
    }
  }

  return { counts: safeCounts, percentages, counted, denominator };
}

/**
 * Unrounded percentages for the three statuses.
 *
 * `total` defaults to the sum of the counts. When supplied it acts as a floor:
 * a stale total smaller than the counts cannot clip a status, while a larger
 * total leaves the difference to the neutral track.
 */
export function getCardMixPercentages(
  counts: CardMixCounts,
  total?: number
): Record<keyof CardMixCounts, number> {
  return readCardMix(counts, total).percentages;
}

/**
 * Exact painting widths, with one adjustment: when the statuses account for
 * the whole denominator, the last painted status is extended to 100%. That
 * closes a sub-pixel track hairline without rounding any status into a gap.
 */
function getSegmentWidths(reading: CardMixReading): CardMixValues {
  const widths = { ...reading.percentages };
  if (reading.counted <= 0 || reading.denominator !== reading.counted) {
    return widths;
  }

  let lastPainted: CardStatus | null = null;
  for (const { status } of CARD_STATUSES) {
    if (widths[status] > 0) lastPainted = status;
  }
  if (!lastPainted) return widths;

  let used = 0;
  for (const { status } of CARD_STATUSES) {
    if (status !== lastPainted) used += widths[status];
  }
  widths[lastPainted] = Math.min(100, Math.max(0, 100 - used));

  return widths;
}

function segmentStyle(width: number): SegmentStyle {
  return { '--tap-card-mix-width': `${width}%` };
}

function formatCount(value: number): string {
  return value.toLocaleString();
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  if (value < 1) return '<1%';
  return `${Math.round(value)}%`;
}

function getSummary(reading: CardMixReading): string {
  if (reading.denominator === 0) return 'No cards yet.';

  if (reading.counted === 0) {
    return `Card status unavailable (${formatCount(reading.denominator)} total).`;
  }

  // Percentages describe the bar; the pages already print the absolute counts
  // beside it, so repeating them here would be read twice.
  const statuses = CARD_STATUSES.map(
    ({ status }) => `${formatPercent(reading.percentages[status])} ${status}`
  ).join(', ');
  const remaining = reading.denominator - reading.counted;

  return remaining > 0
    ? `Card status mix: ${statuses}; ${formatCount(reading.counted)} of ${formatCount(reading.denominator)} counted.`
    : `Card status mix: ${statuses}.`;
}

export function CardMixBar({
  counts,
  total,
  compact = true,
  showLegend = !compact,
  className,
}: CardMixBarProps) {
  const reading = readCardMix(counts, total);
  const widths = getSegmentWidths(reading);
  const summary = getSummary(reading);

  return (
    <div
      className={cn('tap-card-mix', compact && 'tap-card-mix-compact', className)}
      role="img"
      aria-label={summary}
    >
      <div className="tap-card-mix-track" aria-hidden="true">
        {CARD_STATUSES.map(({ status }) =>
          widths[status] > 0 ? (
            <span
              key={status}
              className="tap-card-mix-segment"
              data-status={status}
              style={segmentStyle(widths[status])}
            />
          ) : null
        )}
      </div>
      {showLegend && (
        <ul className="tap-card-mix-legend" aria-hidden="true">
          {CARD_STATUSES.map(({ status, label }) => (
            <li className="tap-card-mix-legend-item" key={status}>
              <span className="tap-card-mix-dot" data-status={status} />
              <span className="tap-card-mix-label">{label}</span>
              <span className="tap-card-mix-value">
                <span className="tap-card-mix-count">{formatCount(reading.counts[status])}</span>
                <span className="tap-card-mix-separator">·</span>
                <span className="tap-card-mix-percent">
                  {formatPercent(reading.percentages[status])}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
