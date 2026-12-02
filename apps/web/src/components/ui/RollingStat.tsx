import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from '../../lib/chatcn-micro';
import { cn } from '../../lib/cn';
import './RollingStat.css';

export interface RollingStatProps {
  value: number;
  className?: string;
  ariaLabel?: string;
  animateOnMount?: boolean;
  durationMs?: number;
  locale?: string;
}

const DEFAULT_DURATION_MS = 700;
const DIGIT_STAGGER_MS = 32;
const MAX_STAGGER_MS = 128;

export function RollingStat({
  value,
  className,
  ariaLabel,
  animateOnMount = false,
  durationMs = DEFAULT_DURATION_MS,
  locale,
}: RollingStatProps) {
  const { formatter, digits } = useMemo(() => {
    const formatter = new Intl.NumberFormat(locale);
    const digits = Array.from({ length: 10 }, (_, digit) => formatter.format(digit));
    return { formatter, digits };
  }, [locale]);

  const reducedMotion = useReducedMotion();
  const duration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : DEFAULT_DURATION_MS;
  const canAnimate = !reducedMotion && duration > 0;
  const [holdingZero, setHoldingZero] = useState(animateOnMount && canAnimate);

  useEffect(() => {
    if (!holdingZero) return;

    // Let the zero positions paint before moving to the latest value.
    let rollFrame: number | undefined;
    const paintFrame = window.requestAnimationFrame(() => {
      rollFrame = window.requestAnimationFrame(() => setHoldingZero(false));
    });

    return () => {
      window.cancelAnimationFrame(paintFrame);
      if (rollFrame !== undefined) window.cancelAnimationFrame(rollFrame);
    };
  }, [holdingZero]);

  const parts = formatter.formatToParts(Number.isFinite(value) ? value : 0);
  const formatted = parts.map((part) => part.value).join('');
  const characters = parts.flatMap(({ type, value: text }) => {
    const glyphs = type === 'integer' || type === 'fraction' ? Array.from(text) : [text];
    return glyphs.map((glyph) => ({ type, text: glyph }));
  });

  // Key from the ones column so existing strips survive a change in grouping or digit count.
  let integerPlace = characters.filter(({ type }) => type === 'integer').length;
  let fractionPlace = 0;
  const startAtZero = holdingZero && canAnimate;

  return (
    <span className={cn('tap-rolling-stat', className)}>
      <span className="sr-only">{ariaLabel ? `${ariaLabel}: ${formatted}` : formatted}</span>
      <span className="tap-rolling-stat-value" aria-hidden="true">
        {characters.map(({ type, text }, index) => {
          if (type !== 'integer' && type !== 'fraction') {
            return <span key={`${type}-${type === 'group' ? integerPlace : index}`}>{text}</span>;
          }

          const place = type === 'integer' ? --integerPlace : --fractionPlace;
          const digit = digits.indexOf(text);
          if (digit === -1) return <span key={`digit-${place}`}>{text}</span>;

          const delay = Math.min(Math.abs(place) * DIGIT_STAGGER_MS, MAX_STAGGER_MS, duration / 5);

          return (
            <span key={`digit-${place}`} className="tap-rolling-stat-digit">
              <span
                className="tap-rolling-stat-strip"
                style={{
                  transform: `translateY(${startAtZero ? 0 : -digit * 10}%)`,
                  transitionDuration: `${duration}ms`,
                  transitionDelay: `${delay}ms`,
                }}
              >
                {digits.map((glyph) => <span key={glyph}>{glyph}</span>)}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
