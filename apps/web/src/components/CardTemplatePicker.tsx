import { Check, QrCode } from 'lucide-react';
import { CARD_TEMPLATES, type CardTemplateId } from '../lib/cardTemplates';
import { cn } from '../lib/cn';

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
  const cardClass = (selected: boolean) =>
    cn(
      'group relative flex min-w-0 flex-col items-center rounded-control border p-1.5 text-left transition-[background-color,border-color,box-shadow] duration-[var(--motion-hover,120ms)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
      compact ? 'gap-1 rounded-[10px]' : 'gap-1.5',
      selected
        ? 'border-accent bg-accent-soft ring-2 ring-accent ring-offset-2 ring-offset-surface'
        : 'border-line bg-surface hover:border-line-strong hover:bg-raised'
    );
  const thumbnailClass = (selected: boolean) =>
    cn(
      'relative aspect-square w-full overflow-hidden rounded-[6px] border bg-raised',
      selected ? 'border-accent/40' : 'border-line'
    );

  return (
    <div
      className={cn('grid gap-2', gridCols, compact && 'gap-1.5')}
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
            aria-label={tpl.name}
            onClick={() => onChange(tpl.id)}
            title={tpl.name}
            data-selected={selected ? 'true' : undefined}
            className={cardClass(selected)}
          >
            <span className={thumbnailClass(selected)}>
              <img
                src={tpl.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </span>
            <span
              className={cn(
                'w-full truncate px-0.5 text-center text-[11px] font-medium leading-tight',
                selected ? 'text-accent-ink' : 'text-ink'
              )}
            >
              {compact
                ? tpl.shortName.replace(' Review', '').replace(' Platforms', '')
                : tpl.shortName}
            </span>
            {selected ? <SelectionCheck /> : null}
          </button>
        );
      })}

      {includePlainOption && (
        <button
          type="button"
          role="radio"
          aria-checked={value === 'none'}
          aria-label="Plain QR"
          onClick={() => onChange('none')}
          data-selected={value === 'none' ? 'true' : undefined}
          className={cardClass(value === 'none')}
        >
          <span className={cn(thumbnailClass(value === 'none'), 'flex flex-col items-center justify-center')}>
            <QrCode
              className={compact ? 'h-5 w-5 text-ink' : 'h-7 w-7 text-ink'}
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <span className="mt-1 text-[11px] text-faint">QR only</span>
          </span>
          <span
            className={cn(
              'w-full truncate px-0.5 text-center text-[11px] font-medium leading-tight',
              value === 'none' ? 'text-accent-ink' : 'text-ink'
            )}
          >
            Plain QR
          </span>
          {value === 'none' ? <SelectionCheck /> : null}
        </button>
      )}
    </div>
  );
}

function SelectionCheck() {
  return (
    <span
      className="absolute right-1 top-1 z-10 grid h-5 w-5 place-items-center rounded-full border border-accent bg-surface text-accent"
      aria-hidden="true"
    >
      <Check className="h-3 w-3" strokeWidth={2.6} />
    </span>
  );
}
