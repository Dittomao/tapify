import { useMemo, type CSSProperties } from 'react';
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

interface DigitToken {
  kind: 'digit';
  key: string;
  digit: number;
  /** 0 for the ones column, 1 for tens … and negative for fractions. */
  place: number;
}

interface TextToken {
  kind: 'text';
  key: string;
  text: string;
}

type Token = DigitToken | TextToken;

interface NumberFormatting {
  formatter: Intl.NumberFormat;
  digitGlyphs: string[];
  digitForGlyph: Map<string, number>;
}

function createFormatting(locale?: string): NumberFormatting {
  let formatter: Intl.NumberFormat;

  try {
    formatter = new Intl.NumberFormat(locale);
  } catch {
    // A malformed locale is a caller bug, not a reason to take the dashboard down.
    formatter = new Intl.NumberFormat();
  }

  const digitGlyphs = Array.from({ length: 10 }, (_, digit) => formatter.format(digit));
  const digitForGlyph = new Map<string, number>();
  digitGlyphs.forEach((glyph, digit) => digitForGlyph.set(glyph, digit));

  return { formatter, digitGlyphs, digitForGlyph };
}

interface FormattedValue {
  tokens: Token[];
  formatted: string;
}

function formatValue(formatting: NumberFormatting, value: number): FormattedValue {
  const parts = formatting.formatter.formatToParts(value);
  const formatted = parts.map((part) => part.value).join('');
  const integerCount = parts.reduce(
    (count, part) => (part.type === 'integer' ? count + Array.from(part.value).length : count),
    0,
  );

  let integerPlace = integerCount;
  let fractionPlace = 1;
  const tokens: Token[] = [];

  for (const part of parts) {
    if (part.type !== 'integer' && part.type !== 'fraction') {
      tokens.push({
        kind: 'text',
        key: `text-${tokens.length}-${part.type}`,
        text: part.value,
      });
      continue;
    }

    for (const glyph of Array.from(part.value)) {
      if (part.type === 'integer') {
        integerPlace -= 1;
        const digit = formatting.digitForGlyph.get(glyph);
        const key = `int-${integerPlace}`;

        if (digit === undefined) {
          tokens.push({ kind: 'text', key, text: glyph });
        } else {
          tokens.push({ kind: 'digit', key, digit, place: integerPlace });
        }
      } else {
        const place = fractionPlace;
        const digit = formatting.digitForGlyph.get(glyph);
        const key = `frac-${place}`;

        if (digit === undefined) {
          tokens.push({ kind: 'text', key, text: glyph });
        } else {
          tokens.push({ kind: 'digit', key, digit, place: -place });
        }

        fractionPlace += 1;
      }
    }
  }

  return { tokens, formatted };
}

/** The ones column moves first; each column further out starts a beat later. */
function staggerDelay(place: number, duration: number): number {
  if (duration <= 0) return 0;
  return Math.round(
    Math.min(Math.abs(place) * DIGIT_STAGGER_MS, MAX_STAGGER_MS, duration / 5),
  );
}

export function RollingStat({
  value,
  className,
  ariaLabel,
  animateOnMount = false,
  durationMs = DEFAULT_DURATION_MS,
  locale,
}: RollingStatProps) {
  const formatting = useMemo(() => createFormatting(locale), [locale]);

  const duration = Number.isFinite(durationMs)
    ? Math.max(0, Math.round(durationMs))
    : DEFAULT_DURATION_MS;

  // A non-finite metric is an unavailable value, not a zero. Rendering a zero
  // would quietly lie; rolling an old value would leave a stale number on screen.
  const finiteValue = Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : null;
  const result = useMemo(
    () => (finiteValue === null ? null : formatValue(formatting, finiteValue)),
    [formatting, finiteValue],
  );

  const label = ariaLabel?.trim() || undefined;
  const accessibleText = result === null
    ? (label ? `${label}: not available` : 'Not available')
    : (label ? `${label}: ${result.formatted}` : result.formatted);

  return (
    <span
      className={cn('tap-rolling-stat', className)}
      data-animate-on-mount={animateOnMount && duration > 0 ? '' : undefined}
      style={{ '--tap-rolling-stat-duration': `${duration}ms` } as CSSProperties}
    >
      <span className="tap-rolling-stat-sr">{accessibleText}</span>
      <span className="tap-rolling-stat-value" aria-hidden="true">
        {result === null ? (
          <span className="tap-rolling-stat-static">—</span>
        ) : (
          result.tokens.map((token) => {
            if (token.kind === 'text') {
              return (
                <span key={token.key} className="tap-rolling-stat-static">
                  {token.text}
                </span>
              );
            }

            return (
              <span key={token.key} className="tap-rolling-stat-digit">
                <span
                  className="tap-rolling-stat-strip"
                  style={{
                    '--tap-rolling-digit': String(token.digit),
                    '--tap-rolling-stat-delay': `${staggerDelay(token.place, duration)}ms`,
                  } as CSSProperties}
                >
                  {formatting.digitGlyphs.map((glyph, index) => (
                    <span key={index}>{glyph}</span>
                  ))}
                </span>
              </span>
            );
          })
        )}
      </span>
    </span>
  );
}
