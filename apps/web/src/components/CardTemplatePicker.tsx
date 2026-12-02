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
  const gridCols = includePlainOption ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3';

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
            title={tpl.name}
            className={`group flex flex-col items-center rounded-control border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
              selected
                ? 'border-accent bg-accent-soft'
                : 'border-line bg-surface hover:border-line-strong hover:bg-raised'
            }`}
          >
            <div className="aspect-square w-full overflow-hidden rounded-[3px] border border-line bg-raised">
              <img
                src={tpl.imageUrl}
                alt={tpl.name}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
            <span
              className={`mt-1.5 w-full truncate px-0.5 text-center text-[11px] font-medium leading-tight ${
                selected ? 'text-accent-ink' : 'text-ink'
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
          className={`group flex flex-col items-center rounded-control border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
            value === 'none'
              ? 'border-accent bg-accent-soft'
              : 'border-line bg-surface hover:border-line-strong hover:bg-raised'
          }`}
        >
          <div className="flex aspect-square w-full flex-col items-center justify-center rounded-[3px] border border-line bg-raised text-muted">
            <QrCode className={compact ? 'h-6 w-6 text-ink' : 'h-8 w-8 text-ink'} aria-hidden="true" />
            <span className="mt-1 font-mono text-[10px] text-faint">QR only</span>
          </div>
          <span
            className={`mt-1.5 w-full truncate px-0.5 text-center text-[11px] font-medium leading-tight ${
              value === 'none' ? 'text-accent-ink' : 'text-ink'
            }`}
          >
            Plain QR
          </span>
        </button>
      )}
    </div>
  );
}
