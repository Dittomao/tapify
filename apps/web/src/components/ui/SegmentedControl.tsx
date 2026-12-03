import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { cn } from '../../lib/cn';
import { useReducedMotion } from '../../lib/useReducedMotion';
import './SegmentedControl.css';

export interface SegmentedControlOption<T extends string = string> {
  label: string;
  value: T;
  /** Optional count shown in a small tabular chip. */
  count?: number;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for assistive technology. */
  ariaLabel: string;
  /** Stretch segments equally across the container. */
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

/**
 * One controlled segmented control for view switches, status filters, tabs
 * and ECC. It is a radiogroup: one option is selected, arrow keys move the
 * selection, Home/End jump to the ends, and the thumb slides under the
 * selected segment with the panel motion token.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'md',
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const previousThumbRef = useRef({ x: 0, width: 0 });
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [thumb, setThumb] = useState({ x: 0, width: 0 });
  const [animate, setAnimate] = useState(false);
  const reducedMotion = useReducedMotion();

  const selectedIndex = options.findIndex((option) => option.value === value);
  const enabledIndexes = options
    .map((option, index) => (option.disabled || disabled ? -1 : index))
    .filter((index) => index >= 0);
  const selectedEnabled =
    selectedIndex >= 0 && !options[selectedIndex]?.disabled && !disabled;
  const tabbableIndex = selectedEnabled ? selectedIndex : (enabledIndexes[0] ?? -1);

  const optionSignature = options
    .map(
      (option) =>
        `${option.value}\u0001${option.label}\u0001${option.count ?? ''}\u0001${
          option.disabled ? '1' : '0'
        }`
    )
    .join('\u0002');

  useLayoutEffect(() => {
    const measure = () => {
      const selected = optionRefs.current[selectedIndex];
      if (!selected) {
        setThumb((previous) =>
          previous.width === 0 && previous.x === 0 ? previous : { x: 0, width: 0 }
        );
        return;
      }

      const next = { x: selected.offsetLeft, width: selected.offsetWidth };
      setThumb((previous) =>
        Math.abs(previous.x - next.x) < 0.5 && Math.abs(previous.width - next.width) < 0.5
          ? previous
          : next
      );
    };

    measure();

    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const option of optionRefs.current) {
      if (option) observer.observe(option);
    }
    return () => observer.disconnect();
  }, [selectedIndex, optionSignature, fullWidth, size, disabled]);

  // The thumb is placed before paint, but it must not slide in from the first
  // segment on mount. Animation turns on one frame after the first paint.
  useEffect(() => {
    if (animate) return;
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, [animate]);

  // Width changes are visualised with a FLIP transform: the new box is already
  // in the layout, but the first keyframe reproduces the old x/width with
  // scaleX. Nothing reflows and the label does not change weight.
  useLayoutEffect(() => {
    const element = thumbRef.current;
    const previous = previousThumbRef.current;
    previousThumbRef.current = thumb;
    if (!element || !animate || reducedMotion) return;
    if (previous.width <= 0 || thumb.width <= 0) return;
    if (
      Math.abs(previous.x - thumb.x) < 0.5 &&
      Math.abs(previous.width - thumb.width) < 0.5
    ) {
      return;
    }

    const dx = previous.x - thumb.x;
    const scale = previous.width / thumb.width;
    const animation = element.animate(
      [
        { transform: `translateX(${thumb.x + dx}px) scaleX(${scale})` },
        { transform: `translateX(${thumb.x}px) scaleX(1)` },
      ],
      {
        duration: 240,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      }
    );
    return () => animation.cancel();
  }, [thumb, animate, reducedMotion]);

  const selectAt = (index: number) => {
    const option = options[index];
    if (!option || option.disabled || disabled) return;
    if (option.value !== value) onChange(option.value);
    optionRefs.current[index]?.focus();
  };

  const move = (direction: 1 | -1) => {
    if (options.length === 0 || disabled) return;

    let cursor = selectedIndex >= 0 ? selectedIndex : direction > 0 ? -1 : 0;
    for (let step = 0; step < options.length; step += 1) {
      cursor = (cursor + direction + options.length) % options.length;
      const option = options[cursor];
      if (option && !option.disabled) {
        selectAt(cursor);
        return;
      }
    }
  };

  const jump = (edge: 'first' | 'last') => {
    if (options.length === 0 || disabled) return;
    const indexes = edge === 'first' ? options.map((_, i) => i) : options.map((_, i) => options.length - 1 - i);
    for (const index of indexes) {
      const option = options[index];
      if (option && !option.disabled) {
        selectAt(index);
        return;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Home':
        event.preventDefault();
        jump('first');
        break;
      case 'End':
        event.preventDefault();
        jump('last');
        break;
      default:
        break;
    }
  };

  return (
    <div
      ref={trackRef}
      className={cn('ios-seg', className)}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-fullwidth={fullWidth || undefined}
      data-size={size}
      data-animate={animate || undefined}
      data-ready={thumb.width > 0 || undefined}
      onKeyDown={handleKeyDown}
      style={
        {
          '--ios-seg-x': `${thumb.x}px`,
          '--ios-seg-width': `${thumb.width}px`,
        } as CSSProperties
      }
    >
      <span ref={thumbRef} className="ios-seg-thumb" aria-hidden="true" />

      {options.map((option, index) => {
        const selected = option.value === value;
        const countText =
          option.count === undefined
            ? null
            : Number.isFinite(option.count)
              ? option.count.toLocaleString()
              : '0';

        return (
          <button
            key={option.value}
            ref={(element) => {
              optionRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={countText === null ? option.label : `${option.label}, ${countText}`}
            className="ios-seg-option"
            data-selected={selected || undefined}
            tabIndex={index === tabbableIndex ? 0 : -1}
            disabled={disabled || option.disabled}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
          >
            <span className="ios-seg-label">{option.label}</span>
            {countText !== null && (
              <span className="ios-seg-count" aria-hidden="true">
                {countText}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
