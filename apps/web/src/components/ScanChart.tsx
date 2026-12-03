import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { DailySeriesPoint } from '@tapify/core';
import { formatShortDay } from '../lib/format';
import { cn } from '../lib/cn';
import './ScanChart.css';

interface ScanChartProps {
  data: DailySeriesPoint[];
  title: string;
  subtitle?: string;
  /** Drop the outer grouped surface, for use inside another grouped panel. */
  bare?: boolean;
  className?: string;
}

/**
 * Counts get integer tick steps: 0/20/40/60, never 0/12.5/25/37.5.
 */
function buildScale(maxScans: number): { axisMax: number; ticks: number[] } {
  if (maxScans <= 0) {
    return { axisMax: 2, ticks: [2, 1, 0] };
  }

  const roughStep = maxScans / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const step = Math.max(
    1,
    Math.round((normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude)
  );
  const axisMax = Math.ceil(maxScans / step) * step;
  const ticks: number[] = [];
  for (let value = axisMax; value >= 0; value -= step) {
    ticks.push(value);
  }
  return { axisMax, ticks };
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/* Below 640px, fourteen bars cannot each reach a 24px pointer target.
   The bars stay as a visual summary and stop being interactive; the
   visible Daily scans table below carries the same 14 days at 44px rows. */
const MOBILE_CHART_QUERY = '(max-width: 639px)';

function useMobileChart(): boolean {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MOBILE_CHART_QUERY).matches
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(MOBILE_CHART_QUERY);
    const onChange = () => setMobile(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return mobile;
}

const STAGGER_MS = 24;

export function ScanChart({ data, title, subtitle, bare = false, className }: ScanChartProps) {
  const chartTitleId = useId();
  const mobile = useMobileChart();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(reducedMotion);
  const [staggering, setStaggering] = useState(false);
  const hasRevealed = useRef(reducedMotion());
  const totalInRange = data.reduce((sum, point) => sum + point.scans, 0);
  const maxScans = Math.max(0, ...data.map((point) => point.scans));
  const { axisMax, ticks } = useMemo(() => buildScale(maxScans), [maxScans]);
  const activePoint = !mobile && hoveredIdx !== null ? data[hoveredIdx] : null;
  const first = data[0];
  const middle = data[Math.floor(data.length / 2)];
  const last = data[data.length - 1];

  /* Reveal once, when the first data arrives. A refit or a filter
     changes the fills in place; it never replays the stagger. */
  useEffect(() => {
    if (data.length === 0) {
      hasRevealed.current = reducedMotion();
      setRevealed(reducedMotion());
      return;
    }
    if (hasRevealed.current) return;
    if (reducedMotion()) {
      hasRevealed.current = true;
      setRevealed(true);
      return;
    }
    setStaggering(true);
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      // Commit the reveal only when the frame actually runs. StrictMode's
      // mount cleanup cancels this frame; marking the ref before the callback
      // would leave the bars at their initial scale forever.
      hasRevealed.current = true;
      setRevealed(true);
    });
    const timer = window.setTimeout(
      () => setStaggering(false),
      400 + Math.min(data.length, 14) * STAGGER_MS + 120
    );
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [data.length]);

  return (
    <section
      className={cn('ios-chart', bare ? 'ios-chart--bare' : 'ui-group', className)}
      aria-labelledby={chartTitleId}
      data-bare={bare ? 'true' : undefined}
    >
      <div className="ios-chart__head">
        <div className="ios-chart__heading">
          <h2 id={chartTitleId} className="ios-chart__title">
            {title}
          </h2>
          {subtitle ? <p className="ios-chart__subtitle">{subtitle}</p> : null}
        </div>
        <p className="ios-chart__summary" aria-live="polite">
          {activePoint ? (
            <>
              {formatShortDay(activePoint.day)} ·{' '}
              <span data-numeric="">{activePoint.scans}</span>{' '}
              {activePoint.scans === 1 ? 'scan' : 'scans'}
            </>
          ) : (
            <>
              <span data-numeric="">{totalInRange.toLocaleString()}</span> scans across{' '}
              {data.length} {data.length === 1 ? 'day' : 'days'}
            </>
          )}
        </p>
      </div>

      <div className="ios-chart__body">
        {data.length === 0 ? (
          <div className="ios-chart__empty">
            <p>No scan activity recorded yet.</p>
          </div>
        ) : (
          <div className="ios-chart__grid">
            <div className="ios-chart__axis" aria-hidden="true">
              {ticks.map((tick, index) => (
                <span
                  key={`${tick}-${index}`}
                  className="ios-chart__tick"
                  style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>

            <div className="ios-chart__plot-column">
              <div className="ios-chart__plot">
                {ticks.map((tick, index) => (
                  <div
                    key={`grid-${tick}-${index}`}
                    aria-hidden="true"
                    className={
                      index === ticks.length - 1
                        ? 'ios-chart__gridline ios-chart__gridline--base'
                        : 'ios-chart__gridline'
                    }
                    style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                  />
                ))}

                <div
                  className="ios-chart__bars"
                  data-revealed={revealed ? 'true' : 'false'}
                  data-staggering={staggering ? 'true' : 'false'}
                >
                  {data.map((point, index) => {
                    const ratio = axisMax > 0 ? Math.min(1, point.scans / axisMax) : 0;
                    const isActive = !mobile && hoveredIdx === index;
                    const isZero = point.scans === 0;
                    const edge =
                      index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle';
                    const barStyle = {
                      '--bar-ratio': ratio,
                      '--bar-delay': `${Math.min(index, 13) * STAGGER_MS}ms`,
                    } as CSSProperties;
                    const barLabel = `${formatShortDay(point.day)}: ${point.scans} ${
                      point.scans === 1 ? 'scan' : 'scans'
                    }`;
                    const content = (
                      <>
                        <span className="ios-chart__track" aria-hidden="true">
                          <span
                            className="ios-chart__fill"
                            style={
                              isZero
                                ? { transform: 'scaleY(0)', transition: 'none' }
                                : undefined
                            }
                          />
                        </span>
                        {isActive ? (
                          <span className="ios-chart__tip" aria-hidden="true">
                            <span className="ios-chart__tip-day">
                              {formatShortDay(point.day)}
                            </span>
                            <span className="ios-chart__tip-value">
                              {point.scans} {point.scans === 1 ? 'scan' : 'scans'}
                            </span>
                          </span>
                        ) : null}
                      </>
                    );

                    if (mobile) {
                      return (
                        <span
                          key={point.day}
                          className="ios-chart__bar"
                          data-zero={isZero ? 'true' : undefined}
                          aria-hidden="true"
                          style={barStyle}
                        >
                          {content}
                        </span>
                      );
                    }

                    return (
                      <button
                        key={point.day}
                        type="button"
                        className="ios-chart__bar"
                        data-active={isActive ? 'true' : undefined}
                        data-zero={isZero ? 'true' : undefined}
                        data-edge={edge}
                        onMouseEnter={() => setHoveredIdx(index)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onFocus={() => setHoveredIdx(index)}
                        onBlur={() => setHoveredIdx(null)}
                        onClick={() =>
                          setHoveredIdx((current) => (current === index ? null : index))
                        }
                        aria-label={barLabel}
                        style={barStyle}
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ios-chart__days" aria-hidden="true">
                <span>{first ? formatShortDay(first.day) : ''}</span>
                <span className="ios-chart__day-middle">
                  {middle ? formatShortDay(middle.day) : ''}
                </span>
                <span>{last ? formatShortDay(last.day) : ''}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {data.length === 0 ? null : mobile ? (
        <details className="ios-chart__daily">
          <summary className="ios-chart__daily-summary">
            Daily scans
            <span className="ios-chart__daily-chevron" aria-hidden="true">
              ⌄
            </span>
          </summary>
          <table>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Scans</th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.day}>
                  <th scope="row">{formatShortDay(point.day)}</th>
                  <td>{point.scans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : (
        <table className="sr-only">
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Scans</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.day}>
                <th scope="row">{formatShortDay(point.day)}</th>
                <td>{point.scans}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
