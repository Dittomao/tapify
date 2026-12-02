import { useId, useMemo, useState } from 'react';
import type { DailySeriesPoint } from '@tapify/core';
import { formatShortDay } from '../lib/format';

interface ScanChartProps {
  data: DailySeriesPoint[];
  title: string;
  subtitle?: string;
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

export function ScanChart({ data, title, subtitle }: ScanChartProps) {
  const chartTitleId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const totalInRange = data.reduce((sum, point) => sum + point.scans, 0);
  const maxScans = Math.max(0, ...data.map((point) => point.scans));
  const { axisMax, ticks } = useMemo(() => buildScale(maxScans), [maxScans]);
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const first = data[0];
  const middle = data[Math.floor(data.length / 2)];
  const last = data[data.length - 1];

  return (
    <section className="panel" aria-labelledby={chartTitleId}>
      <div className="panel-header items-baseline">
        <div className="min-w-0">
          <h2 id={chartTitleId} className="panel-title">
            {title}
          </h2>
          {subtitle && <p className="panel-desc">{subtitle}</p>}
        </div>
        <p className="ml-auto text-[12px] text-muted" aria-live="polite">
          {activePoint ? (
            <>
              {formatShortDay(activePoint.day)} ·{' '}
              <span className="font-medium text-ink tabular-nums">{activePoint.scans}</span>{' '}
              {activePoint.scans === 1 ? 'scan' : 'scans'}
            </>
          ) : (
            <>
              <span className="font-medium text-ink tabular-nums">{totalInRange.toLocaleString()}</span>{' '}
              scans across {data.length} days
            </>
          )}
        </p>
      </div>

      <div className="panel-body pt-4">
        {data.length === 0 ? (
          <div className="empty-state min-h-[10rem]">
            <p className="text-sm text-muted">No scan activity recorded yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
            <div
              className="relative h-[11.5rem] text-right text-[11px] leading-none text-faint tabular-nums"
              aria-hidden="true"
            >
              {ticks.map((tick, index) => (
                <span
                  key={`${tick}-${index}`}
                  className="absolute right-0 -translate-y-1/2"
                  style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>

            <div>
              <div className="relative h-[11.5rem]">
                {ticks.map((tick, index) => (
                  <div
                    key={`grid-${tick}-${index}`}
                    aria-hidden="true"
                    className={
                      index === ticks.length - 1
                        ? 'absolute inset-x-0 bottom-0 border-t border-line-strong'
                        : 'absolute inset-x-0 border-t border-chart-grid'
                    }
                    style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                  />
                ))}

                <div className="absolute inset-0 flex items-end gap-[3px] sm:gap-1.5">
                  {data.map((point, index) => {
                    const height =
                      point.scans > 0 ? Math.max(2, (point.scans / axisMax) * 100) : 0;
                    const isActive = hoveredIdx === index;
                    return (
                      <button
                        key={point.day}
                        type="button"
                        onMouseEnter={() => setHoveredIdx(index)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onFocus={() => setHoveredIdx(index)}
                        onBlur={() => setHoveredIdx(null)}
                        onClick={() => setHoveredIdx((current) => (current === index ? null : index))}
                        aria-label={`${formatShortDay(point.day)}: ${point.scans} scans`}
                        className="group relative flex h-full flex-1 items-end justify-center"
                      >
                        <span
                          className={`w-full max-w-[30px] rounded-t-[2px] transition-colors duration-150 ${
                            point.scans === 0
                              ? 'bg-line'
                              : isActive
                                ? 'bg-accent'
                                : 'bg-accent/75 group-hover:bg-accent'
                          }`}
                          style={{ height: `${height}%` }}
                        />
                        {isActive && (
                          <span className="pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-[4px] bg-ink px-1.5 py-0.5 text-[10px] font-medium text-canvas">
                            {point.scans}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2 flex justify-between text-[11px] text-faint tabular-nums">
                <span>{first ? formatShortDay(first.day) : ''}</span>
                <span className="hidden sm:inline">{middle ? formatShortDay(middle.day) : ''}</span>
                <span>{last ? formatShortDay(last.day) : ''}</span>
              </div>
            </div>
          </div>
        )}
      </div>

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
    </section>
  );
}
