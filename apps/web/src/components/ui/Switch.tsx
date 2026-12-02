import type { ReactNode } from 'react';
import './Switch.css';

/* From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/modern-quail-75
   MIT License, Copyright (c) Galahhad (Galahad)

   Adapted for Tapify: scoped class names, a focusable input instead of
   display:none, a compact size for dense tables, and project tokens for
   the track, knob and icons. The look and motion are the source's: a
   pill track whose knob carries a cross when off and a checkmark when
   on, with the small white effect that slides under the knob. */

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Use when there is no visible label text. */
  ariaLabel?: string;
  /** `sm` is the table/row size; `md` is the source's 46×24. */
  size?: 'md' | 'sm';
  /** Visible text beside the switch (becomes its accessible name). */
  children?: ReactNode;
  id?: string;
  name?: string;
  className?: string;
  /** Render without its own label wrapper, for use inside an existing label. */
  bare?: boolean;
}

export function Switch({
  checked,
  onChange,
  disabled,
  ariaLabel,
  size = 'md',
  children,
  id,
  name,
  className,
  bare,
}: SwitchProps) {
  const rootClass = `usk${size === 'sm' ? ' usk-sm' : ''}${className ? ` ${className}` : ''}`;
  const control = (
    <>
      <input
        id={id}
        name={name}
        className="usk-input"
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        aria-label={children && !bare ? undefined : ariaLabel}
      />
      <span className="usk-slider" aria-hidden="true">
        <span className="usk-circle">
          <svg className="usk-cross" viewBox="0 0 365.696 365.696">
            <path d="M243.188 182.86 356.32 69.726c12.5-12.5 12.5-32.766 0-45.247L341.238 9.398c-12.504-12.503-32.77-12.503-45.25 0L182.86 122.528 69.727 9.374c-12.5-12.5-32.766-12.5-45.247 0L9.375 24.457c-12.5 12.504-12.5 32.77 0 45.25l113.152 113.152L9.398 295.99c-12.503 12.503-12.503 32.769 0 45.25L24.48 356.32c12.5 12.5 32.766 12.5 45.247 0l113.132-113.132L295.99 356.32c12.503 12.5 32.769 12.5 45.25 0l15.081-15.082c12.5-12.504 12.5-32.77 0-45.25zm0 0" />
          </svg>
          <svg className="usk-check" viewBox="0 0 24 24">
            <path d="M9.707 19.121a.997.997 0 0 1-1.414 0l-5.646-5.647a1.5 1.5 0 0 1 0-2.121l.707-.707a1.5 1.5 0 0 1 2.121 0L9 14.171l9.525-9.525a1.5 1.5 0 0 1 2.121 0l.707.707a1.5 1.5 0 0 1 0 2.121z" />
          </svg>
        </span>
      </span>
    </>
  );

  if (bare) {
    return <span className={rootClass}>{control}</span>;
  }

  return (
    <label className={rootClass}>
      {control}
      {children ? <span className="usk-text">{children}</span> : null}
    </label>
  );
}
