import React from 'react';
import { cn } from '../../lib/cn';
import './Badge.css';

export type BadgeTone = 'neutral' | 'positive' | 'warning' | 'negative' | 'accent';

const TONES: Record<BadgeTone, string> = {
  neutral: 'badge-neutral',
  positive: 'badge-positive',
  warning: 'badge-warning',
  negative: 'badge-negative',
  accent: 'badge-accent',
};

export function Badge({
  tone = 'neutral',
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={cn('badge', TONES[tone], className)}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
