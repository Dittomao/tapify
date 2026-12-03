import React from 'react';
import { cn } from '../lib/cn';

/**
 * Tapify's mark: a QR module with a tap ripple. The square is the printed card;
 * the arcs are the scan leaving it.
 */
export function BrandMark({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('h-7 w-7', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <rect x="0" y="0" width="32" height="32" rx="8" fill="currentColor" />
      <rect x="6" y="6" width="10" height="10" rx="2.5" fill="var(--brand-cutout, var(--surface))" />
      <rect x="9" y="9" width="4" height="4" rx="1" fill="currentColor" />
      <path
        d="M20.5 12.5a6.5 6.5 0 0 1 5 5"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M20.5 7.5a11.5 11.5 0 0 1 8 8"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
