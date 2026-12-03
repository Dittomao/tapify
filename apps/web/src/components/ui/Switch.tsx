import type { ReactNode } from 'react';
import './Switch.css';

/* From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/modern-quail-75
   MIT License, Copyright (c) Galahhad (Galahad)

   Adapted for Tapify's iOS 26 skin: a 51x31 track with a 27px white knob and
   the accent teal when on. The component keeps its API, its `sm` size and its
   class names; every visual rule is scoped to [data-ui="ios26"]. */

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Use when there is no visible label text. */
  ariaLabel?: string;
  /** `sm` is the dense table/row size. */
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
        <span className="usk-circle" />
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
