import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Link } from '../../lib/router';
import './ExpandButton.css';

/* From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/smart-emu-83
   MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)

   Adapted for Tapify: scoped class names, a real text node for the
   label, keyboard-focus expansion, disabled state, an optional
   router link, per-action tone, and project tokens instead of the
   hard-coded red surface. The look, timings and motion are the
   original's: the circle widens into a pill while the icon grows
   and drops out of the bottom and the label rises into the top. */

type ExpandTone = 'accent' | 'positive' | 'warning' | 'success' | 'danger';

export interface ExpandButtonProps {
  /** The pill's label; also the accessible name unless ariaLabel is set. */
  label: string;
  icon: LucideIcon;
  tone?: ExpandTone;
  /** Width of the open pill, px. Fit the label. */
  expandWidth?: number;
  /** Closed circle diameter, px. 50 is the source; 38 fits a 48px bar. */
  size?: number;
  /**
   * Keep the closed footprint and let the open pill grow left over neighbouring
   * content instead of reflowing the row. Use inside tables and dense toolbars.
   */
  overlay?: boolean;
  /** Render as the app's client-side Link instead of a button. */
  to?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function ExpandButton({
  label,
  icon: Icon,
  tone = 'accent',
  expandWidth = 160,
  size = 50,
  overlay = false,
  to,
  onClick,
  type = 'button',
  disabled,
  ariaLabel,
  className,
}: ExpandButtonProps) {
  const content = (
    <>
      <Icon className="ub-icon" strokeWidth={2} aria-hidden="true" />
      <span className="ub-label" aria-hidden="true">
        {label}
      </span>
    </>
  );
  const style = {
    '--ub-w': `${expandWidth}px`,
    '--ub-size': `${size}px`,
  } as CSSProperties;
  const classes = `ub-btn${className ? ` ${className}` : ''}`;

  const element = to ? (
    <Link
      to={to}
      className={classes}
      style={style}
      data-tone={tone}
      aria-label={ariaLabel ?? label}
    >
      {content}
    </Link>
  ) : (
    <button
      type={type}
      className={classes}
      style={style}
      data-tone={tone}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
    >
      {content}
    </button>
  );

  if (overlay) {
    return (
      <span className="ub-slot" style={style}>
        {element}
      </span>
    );
  }

  return element;
}
