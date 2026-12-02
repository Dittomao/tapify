import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_CODE_LENGTH } from '@tapify/core';
import { cn } from '../../lib/cn';
import './CodeConfirmInput.css';

export interface CodeConfirmInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  id?: string;
  label: string;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function normalizeCodeConfirmValue(value: string, length = DEFAULT_CODE_LENGTH): string {
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, Math.max(0, length));
}

export function CodeConfirmInput({
  value,
  onChange,
  length = DEFAULT_CODE_LENGTH,
  id,
  label,
  describedBy,
  invalid,
  disabled,
  autoFocus,
  className,
}: CodeConfirmInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const cellCount = Number.isFinite(length) && length >= 1 ? Math.floor(length) : DEFAULT_CODE_LENGTH;
  const code = normalizeCodeConfirmValue(value, cellCount);
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0, caret: 0 });

  const syncSelection = useCallback((input: HTMLInputElement) => {
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    const caret = input.selectionDirection === 'backward' ? start : end;

    setSelection((previous) =>
      previous.start === start && previous.end === end && previous.caret === caret
        ? previous
        : { start, end, caret },
    );
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    // Mirror drag and touch selection as it moves, with onSelect as a fallback.
    const handleSelectionChange = () => syncSelection(input);
    input.addEventListener('selectionchange', handleSelectionChange);
    return () => input.removeEventListener('selectionchange', handleSelectionChange);
  }, [syncSelection]);

  function commitInput(input: HTMLInputElement) {
    const raw = input.value;
    const end = input.selectionEnd ?? raw.length;
    // Limit new text without cutting off existing characters after the caret.
    const suffix = normalizeCodeConfirmValue(raw.slice(end), cellCount);
    const prefix = normalizeCodeConfirmValue(raw.slice(0, end), cellCount - suffix.length);
    const next = prefix + suffix;

    if (raw !== next) {
      const start = input.selectionStart ?? end;
      const nextStart = normalizeCodeConfirmValue(raw.slice(0, start), prefix.length).length;
      const direction = input.selectionDirection ?? 'none';
      input.value = next;
      input.setSelectionRange(nextStart, prefix.length, direction);
    }

    syncSelection(input);
    if (next !== code) onChange(next);
  }

  const visibleCode = draft === null ? code : normalizeCodeConfirmValue(draft, cellCount);
  const activeIndex = Math.min(selection.caret, visibleCode.length, cellCount - 1);
  const hasSelection = selection.start !== selection.end;

  return (
    <div className={cn('code-confirm-input', className)}>
      <label className="label" htmlFor={inputId}>{label}</label>
      <div
        className="code-confirm-input__field"
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
        dir="ltr"
        style={{ '--code-confirm-length': cellCount } as CSSProperties}
      >
        <input
          ref={inputRef}
          id={inputId}
          className="code-confirm-input__input"
          type="text"
          value={draft ?? code}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          autoFocus={autoFocus}
          onFocus={(event) => {
            const input = event.currentTarget;
            if (input.selectionStart === input.selectionEnd && input.value.length > 0) {
              input.setSelectionRange(input.value.length, input.value.length);
            }
            syncSelection(input);
          }}
          onClick={(event) => {
            const input = event.currentTarget;
            if (input.selectionStart === input.selectionEnd) {
              input.setSelectionRange(input.value.length, input.value.length);
              syncSelection(input);
            }
          }}
          onSelect={(event) => syncSelection(event.currentTarget)}
          onChange={(event) => {
            const input = event.currentTarget;
            if (composing.current) {
              setDraft(input.value);
              syncSelection(input);
              return;
            }
            commitInput(input);
          }}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={(event) => {
            composing.current = false;
            setDraft(null);
            commitInput(event.currentTarget);
          }}
          onBlur={() => {
            composing.current = false;
            setDraft(null);
          }}
        />
        <div className="code-confirm-input__cells" aria-hidden="true">
          {Array.from({ length: cellCount }, (_, index) => {
            const character = visibleCode[index];
            const active = index === activeIndex;
            const selected = character && index >= selection.start && index < selection.end;
            const caret = selection.caret >= cellCount ? 'after' : 'before';

            return (
              <div
                key={index}
                className="code-confirm-input__cell"
                data-filled={!!character || undefined}
                data-active={active || undefined}
                data-selected={selected || undefined}
                data-caret={active && !hasSelection ? caret : undefined}
              >
                {character && (
                  <span key={character} className="code-confirm-input__character">
                    {character}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
