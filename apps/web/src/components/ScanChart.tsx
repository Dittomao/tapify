import { useState } from 'react';
import type { DailySeriesPoint } from '@tapify/core';
import { formatShortDay } from '../lib/format';

interface ScanChartProps {
  data: DailySeriesPoint[];
  title: string;
  subtitle?: string;
}

export function ScanChart({ data, title, subtitle }: ScanChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxScans = Math.max(1, ...data.map((d) => d.scans));
  const totalInRange = data.reduce((sum, d) => sum + d.scans, 0);
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <section
      aria-label={title}
      className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 sm:gap-3 mb-4 sm:mb-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums min-h-[1.25rem]">
          {activePoint ? (
            <span>
              {formatShortDay(activePoint.day)} ·{' '}
              <strong className="text-slate-900 font-semibold">{activePoint.scans}</strong>{' '}
              {activePoint.scans === 1 ? 'scan' : 'scans'}
            </span>
          ) : (
            <span>
              {totalInRange.toLocaleString()} scans across {data.length} days
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
          No scan activity recorded yet.
        </div>
      ) : (
        <div className="w-full">
          <div className="relative h-32 sm:h-36 flex items-end gap-1 sm:gap-2 pt-4 pb-1 border-b border-slate-200">
            {/* Subtle horizontal reference lines */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-4 border-t border-slate-100"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-slate-100"
            />

            {data.map((point, idx) => {
              const pct = point.scans > 0 ? Math.max(6, Math.round((point.scans / maxScans) * 100)) : 2;
              const isHovered = hoveredIdx === idx;
              return (
                <button
                  key={point.day}
                  type="button"
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  aria-label={`${formatShortDay(point.day)}: ${point.scans} scans`}
                  className="group relative flex-1 h-full flex items-end justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm cursor-pointer"
                >
                  <span
                    style={{ height: `${pct}%` }}
                    className={`w-full max-w-[32px] rounded-t-sm transition-colors duration-150 ${
                      point.scans === 0
                        ? 'bg-slate-200'
                        : isHovered
                          ? 'bg-blue-700'
                          : 'bg-blue-600/85 group-hover:bg-blue-700'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-2">
            <span>{data[0] ? formatShortDay(data[0].day) : ''}</span>
            <span>
              {data[Math.floor(data.length / 2)]
                ? formatShortDay(data[Math.floor(data.length / 2)]!.day)
                : ''}
            </span>
            <span>{data[data.length - 1] ? formatShortDay(data[data.length - 1]!.day) : ''}</span>
          </div>
        </div>
      )}
    </section>
  );
}
