/* From Uiverse.io by ahmed_8975 - https://uiverse.io/ahmed_8975/tiny-moose-42
   MIT License, Copyright (c) ahmed_8975 (Ahmed Nadhim) */

import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import './Checkbox.css';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Use when there is no visible label text. */
  ariaLabel?: string;
  /** Visible text beside the checkbox (becomes its accessible name). */
  children?: ReactNode;
  id?: string;
  name?: string;
  className?: string;
  /** Render without its own label wrapper, for use inside an existing label. */
  bare?: boolean;
}

export function Checkbox({
  checked,
  onChange,
  disabled,
  ariaLabel,
  children,
  id,
  name,
  className,
  bare,
}: CheckboxProps) {
  const rootClass = cn('tap-checkbox', className);
  const control = (
    <>
      <input
        id={id}
        name={name}
        className="tap-checkbox__input"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        aria-label={children && !bare ? undefined : ariaLabel}
      />
      <span className="tap-checkbox__box" aria-hidden="true">
        <svg
          className="tap-checkbox__check"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    </>
  );

  if (bare) {
    return <span className={rootClass}>{control}</span>;
  }

  return (
    <label className={rootClass}>
      {control}
      {children ? <span className="tap-checkbox__label">{children}</span> : null}
    </label>
  );
}
