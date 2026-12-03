import { useRef } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import './Search.css';

/* iOS 26 search field.
   The field is static: a filled 38px (44px on mobile) rounded control with a
   leading magnifier and a clear button. The old Bencho block behind this file
   expanded a search icon into a field; that behaviour is retired for app
   surfaces. The props stay compatible with the old callers, but `give`,
   `spring` and `compact` no longer drive motion: `compact` only limits the
   width for toolbar slots. */

export interface SearchProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  /** A fixed field width in px; by default the field fills its column. */
  width?: number;
  /** A toolbar slot: a restrained width instead of the full column. */
  compact?: boolean;
  /** @deprecated The static field has no magnet. Kept for API compatibility. */
  give?: number;
  /** @deprecated The static field has no width spring. Kept for API compatibility. */
  spring?: number;
  className?: string;
}

export function Search({
  value,
  onChange,
  label = 'Search',
  placeholder = 'Search',
  width,
  compact = false,
  className,
}: SearchProps) {
  const field = useRef<HTMLInputElement | null>(null);

  const clear = () => {
    onChange('');
    field.current?.focus();
  };

  return (
    <div
      className={cn('ios-search', className)}
      data-compact={compact || undefined}
      style={width ? { width: `${Math.max(120, width)}px`, maxWidth: '100%' } : undefined}
    >
      <SearchIcon className="ios-search-icon" size={16} strokeWidth={2} aria-hidden="true" />

      <input
        ref={field}
        className="ios-search-input"
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || value.length === 0) return;
          event.preventDefault();
          onChange('');
        }}
      />

      {value.length > 0 && (
        <button
          className="ios-search-clear"
          type="button"
          aria-label="Clear search"
          onPointerDown={(event) => event.preventDefault()}
          onClick={clear}
        >
          <X size={14} strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
