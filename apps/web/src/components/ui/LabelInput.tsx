import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/cn';
import './LabelInput.css';

/* Label input â€” from Bencho (bencho.dev/blocks/label-input, MIT).
   A field whose label is its placeholder until you are in it.
   On focus the label lifts into the top edge with a small hop
   running along its letters, the outline darkens in place, and
   the top line parts under the label from its middle outward.

   ONE THING MOVES
   It used to DRAW its outline out of the notch, both ways
   round the field - and that was the field performing, which
   is too much for a thing you focus forty times a day. Now the
   outline is always whole; focus only changes its ink and
   opens the gap. The label is the event, and the line makes
   room for it.

   The gap is two short paths across the notch, each from the
   middle to one side, retracted from the middle outward by a
   negative dash offset.

   Tapify integration: the bench preview owned its own value
   and a fixed 280px box; a real form needs a controlled value
   and a width that follows the column, so both are props here.
   The geometry is unchanged - only W becomes `width`. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const W = 280;
/* The block's own box. Forms can restyle it (this app's auth page asks for
   48px on phones); the geometry follows the rendered box. */
const H = 52;
/* the lifted label's size, against its resting one */
const S = 0.78;
/* the stroke sits half a stroke inside the box so none of it
   is clipped by the svg's own edge */
const IN = 0.75;

export interface LabelInputProps {
  /**
   * `notch` is the frozen auth field: label in the field until focus lifts it
   * through the top edge. `ios` is the app-skin field: label above, grouped
   * 44/48px box, hint and error below. Defaults to `notch`.
   */
  variant?: 'notch' | 'ios';
  /** The floating label, also the field's accessible name. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** `password` adds the reveal eye, as the block does. */
  type?: 'email' | 'password' | 'text' | 'url' | 'tel';
  id?: string;
  name?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  describedBy?: string;
  invalid?: boolean;
  maxLength?: number;
  /** Mobile keyboard hint; `url` is used by destination fields. */
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  /** Helper text under the `ios` field. Hidden while `error` is set. */
  hint?: ReactNode;
  /** Error text under the `ios` field. Sets the boundary and `aria-invalid`. */
  error?: string;
  /** Placeholder inside the `ios` field; the notch variant ignores it. */
  placeholder?: string;
  /** Fill the column instead of sitting at the block's 280px. */
  fluid?: boolean;
  /** The field's corner, px - at half the height it is a pill. */
  corner?: number;
  className?: string;
}

export function LabelInput({
  variant = 'notch',
  label,
  value,
  onChange,
  type = 'email',
  id,
  name,
  autoComplete,
  required,
  disabled,
  autoFocus,
  describedBy,
  invalid,
  maxLength,
  inputMode,
  hint,
  error,
  placeholder,
  fluid = true,
  corner = 20,
  className,
}: LabelInputProps) {
  const fallbackRadius = clamp(corner, 0, H / 2);
  const secret = type === 'password';
  const generatedId = `lbi-${useId().replace(/:/g, '')}`;
  const inputId = id ?? generatedId;
  const helperId = error || hint ? `${inputId}-helper` : undefined;
  const described = [describedBy, helperId].filter(Boolean).join(' ') || undefined;
  const isInvalid = invalid || Boolean(error);

  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const [flip, setFlip] = useState(0);
  const [width, setWidth] = useState(W);
  const [height, setHeight] = useState(H);
  const [radius, setRadius] = useState(fallbackRadius);
  const input = useRef<HTMLInputElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  /* the notch is the label's own width, so it is measured */
  const lab = useRef<HTMLLabelElement | null>(null);
  const [lw, setLw] = useState(40);
  useLayoutEffect(() => {
    if (lab.current) setLw(lab.current.offsetWidth);
  }, [label]);

  /* a column, not a bench slab: the box follows the form. Height and
     corner are read from the rendered box too, so a form can restyle
     them with a breakpoint without the notch geometry going stale. */
  useLayoutEffect(() => {
    const rootEl = root.current;
    const boxEl = box.current;
    if (!rootEl || !boxEl) return;

    const measure = () => {
      const boxRect = boxEl.getBoundingClientRect();
      const nextWidth = fluid
        ? Math.max(200, Math.round(rootEl.getBoundingClientRect().width))
        : W;
      const nextHeight = Math.max(40, Math.round(boxRect.height));
      const nextRadius =
        Number.parseFloat(window.getComputedStyle(boxEl).borderTopLeftRadius) || 0;

      setWidth((current) => (current === nextWidth ? current : nextWidth));
      setHeight((current) => (current === nextHeight ? current : nextHeight));
      setRadius((current) => (Math.abs(current - nextRadius) < 0.25 ? current : nextRadius));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rootEl);
    ro.observe(boxEl);
    return () => ro.disconnect();
  }, [fluid, corner]);

  /* a password that is hidden again starts from a clean eye */
  useEffect(() => {
    if (!focus) setShow(false);
  }, [focus]);

  const up = focus || value.length > 0;

  /* where the label sits, and the gap it leaves
     Never inside the corner's curve: the notch has to open on
     the straight part of the top edge, so a rounder field
     starts its label further in. */
  const r = clamp(radius, 0, height / 2);
  const lx = Math.max(14, r + 4);
  const x0 = Math.max(r * 0.6, lx - 5);
  const x1 = lx + lw * S + 5;
  const a = r - IN;
  const R = width - IN;
  const B = height - IN;
  const mid = width / 2;
  /* the gap, as two halves from its middle to each side */
  const nm = (x0 + x1) / 2;
  const gapL = `M${nm},${IN} L${x0},${IN}`;
  const gapR = `M${nm},${IN} L${x1},${IN}`;
  /* right: from the notch, clockwise, to the bottom middle */
  const right =
    r > 0
      ? `M${x1},${IN} L${R - r},${IN} A${a},${a} 0 0 1 ${R},${r} L${R},${height - r} A${a},${a} 0 0 1 ${R - r},${B} L${mid},${B}`
      : `M${x1},${IN} L${R},${IN} L${R},${B} L${mid},${B}`;
  /* left: from the notch, the other way round, to the same point */
  const left =
    r > 0
      ? `M${x0},${IN} L${r},${IN} A${a},${a} 0 0 0 ${IN},${r} L${IN},${height - r} A${a},${a} 0 0 0 ${r},${B} L${mid},${B}`
      : `M${x0},${IN} L${IN},${IN} L${IN},${B} L${mid},${B}`;

  const reveal = () => {
    setShow((s) => !s);
    setFlip((f) => f + 1);
  };

  if (variant === 'ios') {
    const fieldType = secret && !show ? 'password' : secret ? 'text' : type;

    return (
      <div
        ref={root}
        className={cn('lbi', 'lbi-ios', className)}
        data-variant="ios"
        data-disabled={disabled || undefined}
      >
        <label className="lbi-ios-label" htmlFor={inputId}>
          {label}
        </label>

        <div
          className="lbi-ios-field"
          data-invalid={isInvalid || undefined}
          data-disabled={disabled || undefined}
        >
          <input
            ref={input}
            id={inputId}
            name={name}
            className="lbi-ios-input"
            type={fieldType}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            autoComplete={autoComplete}
            maxLength={maxLength}
            inputMode={inputMode}
            required={required}
            disabled={disabled}
            autoFocus={autoFocus}
            placeholder={placeholder}
            aria-label={label}
            aria-invalid={isInvalid || undefined}
            aria-describedby={described}
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />

          {secret && (
            <button
              className="lbi-ios-eye"
              type="button"
              data-show={show}
              disabled={disabled}
              onPointerDown={(e) => e.preventDefault()}
              onClick={reveal}
              aria-label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
              aria-controls={inputId}
            >
              <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
              <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>

        {(error || hint) && (
          <p
            id={helperId}
            className={cn('lbi-ios-hint', error && 'lbi-ios-hint-error')}
            role={error ? 'alert' : undefined}
          >
            {error || hint}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      ref={root}
      className={cn('lbi', className)}
      data-variant="notch"
      data-up={up}
      data-focus={focus}
      data-filled={value.length > 0}
      data-fluid={fluid}
    >
      <div
        ref={box}
        className="lbi-box"
        style={
          {
            width,
            height: 'var(--lbi-h, 52px)',
            borderRadius: `var(--lbi-corner, ${fallbackRadius}px)`,
            '--lbi-x': `${lx}px`,
          } as CSSProperties
        }
      >
        <svg
          className="lbi-ring"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
        >
          <path d={right} />
          <path d={left} />
          <path className="lbi-gap" d={gapL} pathLength={1} />
          <path className="lbi-gap" d={gapR} pathLength={1} />
        </svg>

        <label className="lbi-label" htmlFor={inputId} ref={lab}>
          {[...label].map((ch, i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </label>

        <input
          ref={input}
          id={inputId}
          name={name}
          className="lbi-field"
          data-flip={flip % 2}
          type={secret && !show ? 'password' : secret ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          autoComplete={autoComplete}
          maxLength={maxLength}
          inputMode={inputMode}
          required={required}
          disabled={disabled}
          autoFocus={autoFocus}
          aria-label={label}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          style={
            {
              paddingRight: secret ? 48 : lx,
            } as CSSProperties
          }
        />

        {secret && (
          <button
            className="lbi-eye"
            type="button"
            data-show={show}
            disabled={disabled}
            /* A pointer press keeps focus in the field; the button itself
               stays in the tab order so the reveal is keyboard-reachable. */
            onPointerDown={(e) => e.preventDefault()}
            onClick={reveal}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            aria-controls={inputId}
          >
            <Eye size={16} strokeWidth={2} aria-hidden="true" />
            <EyeOff size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}



