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

const CARD_STATUSES = [
  { status: 'active', label: 'Active' },
  { status: 'unassigned', label: 'Unassigned' },
  { status: 'disabled', label: 'Disabled' },
] as const;

function validCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Unrounded percentages; any excess in the supplied total remains neutral. */
export function getCardMixPercentages(counts: CardMixCounts, total?: number) {
  const active = validCount(counts.active);
  const unassigned = validCount(counts.unassigned);
  const disabled = validCount(counts.disabled);
  // A stale total should never clip one of the three statuses.
  const denominator = Math.max(active + unassigned + disabled, validCount(total ?? 0));

  if (denominator === 0) return { active: 0, unassigned: 0, disabled: 0 };

  return {
    active: (active / denominator) * 100,
    unassigned: (unassigned / denominator) * 100,
    disabled: (disabled / denominator) * 100,
  };
}

export function CardMixBar({
  counts,
  total,
  compact = true,
  showLegend = !compact,
  className,
}: CardMixBarProps) {
  const percentages = getCardMixPercentages(counts, total);
  const statuses = CARD_STATUSES.map(({ status, label }) => ({
    status,
    label,
    count: validCount(counts[status]).toLocaleString(),
  }));
  const isEmpty = statuses.every(({ status }) => percentages[status] === 0);
  const summary = isEmpty
    ? 'No cards yet'
    : `Card status: ${statuses.map(({ status, count }) => `${count} ${status}`).join(', ')}`;

  return (
    <div className={cn('tap-card-mix', compact && 'tap-card-mix-compact', className)}>
      <div className="tap-card-mix-track" role="img" aria-label={summary}>
        {statuses.map(({ status }) => (
          <span
            key={status}
            className={`tap-card-mix-segment tap-card-mix-${status}`}
            style={{ '--tap-card-mix-width': `${percentages[status]}%` } as CSSProperties}
            aria-hidden="true"
          />
        ))}
      </div>
      {showLegend && (
        <ul className="tap-card-mix-legend" role="list" aria-label="Card status counts">
          {statuses.map(({ status, label, count }) => (
            <li className="tap-card-mix-legend-item" key={status}>
              <span className={`tap-card-mix-dot tap-card-mix-${status}`} aria-hidden="true" />
              <span>{label}</span>{' '}
              <span className="tap-card-mix-count">{count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
