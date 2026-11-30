import { QrCode } from 'lucide-react';
import { CARD_TEMPLATES, type CardTemplateId } from '../lib/cardTemplates';

interface CardTemplatePickerProps {
  value: CardTemplateId;
  onChange: (id: CardTemplateId) => void;
  includePlainOption?: boolean;
  compact?: boolean;
}

export function CardTemplatePicker({
  value,
  onChange,
  includePlainOption = true,
  compact = false,
}: CardTemplatePickerProps) {
  const gridCols = includePlainOption
    ? compact
      ? 'grid-cols-2 sm:grid-cols-4'
      : 'grid-cols-2 sm:grid-cols-4'
    : 'grid-cols-3';

  return (
    <div
      className={`grid ${gridCols} gap-2`}
      role="radiogroup"
      aria-label="Physical card print template"
    >
      {CARD_TEMPLATES.map((tpl) => {
        const selected = value === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(tpl.id)}
            className={`group flex flex-col items-center text-left rounded-md border p-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              selected
                ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/25'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
            }`}
          >
            <div className="w-full aspect-square rounded-sm overflow-hidden bg-slate-100 border border-slate-200/80">
              <img
                src={tpl.imageUrl}
                alt={tpl.name}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
            <span
              className={`mt-1.5 text-[11px] font-medium leading-tight text-center truncate w-full px-0.5 ${
                selected ? 'text-blue-800' : 'text-slate-700'
              }`}
            >
              {tpl.shortName}
            </span>
          </button>
        );
      })}

      {includePlainOption && (
        <button
          type="button"
          role="radio"
          aria-checked={value === 'none'}
          onClick={() => onChange('none')}
          className={`group flex flex-col items-center text-left rounded-md border p-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            value === 'none'
              ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/25'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
          }`}
        >
          <div className="w-full aspect-square rounded-sm bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center text-slate-500">
            <QrCode className={compact ? 'w-6 h-6 text-slate-700' : 'w-8 h-8 text-slate-700'} />
            <span className="text-[10px] font-mono text-slate-400 mt-1">QR only</span>
          </div>
          <span
            className={`mt-1.5 text-[11px] font-medium leading-tight text-center truncate w-full px-0.5 ${
              value === 'none' ? 'text-blue-800' : 'text-slate-700'
            }`}
          >
            Plain QR
          </span>
        </button>
      )}
    </div>
  );
}
