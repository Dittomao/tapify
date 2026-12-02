import {
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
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

interface SelectionRange {
  start: number;
  end: number;
  caret: number;
}

const EMPTY_SELECTION: SelectionRange = { start: 0, end: 0, caret: 0 };

function readSelection(input: HTMLInputElement): SelectionRange {
  const valueLength = input.value.length;
  const start = Math.min(input.selectionStart ?? valueLength, valueLength);
  const end = Math.min(input.selectionEnd ?? start, valueLength);
  const caret = input.selectionDirection === 'backward' ? start : end;
  return { start, end, caret };
}

/** Maps a raw DOM string index to a position in the normalized code. */
function positionInCode(raw: string, index: number, length: number): number {
  return normalizeCodeConfirmValue(raw.slice(0, Math.max(0, index)), length).length;
}

function moveCaretToEnd(input: HTMLInputElement): void {
  const end = input.value.length;
  if (input.selectionStart !== end || input.selectionEnd !== end) {
    input.setSelectionRange(end, end);
  }
}

/**
 * A transparent native input sits over the decorative boxes. Native typing,
 * selection, paste, IME and mobile keyboards keep working, while the boxes are
 * presentational and hidden from assistive technology. Pointer clicks append;
 * arrow keys still allow deliberate in-place editing.
 */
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
  const cellCount =
    Number.isFinite(length) && length >= 1 ? Math.floor(length) : DEFAULT_CODE_LENGTH;
  const code = normalizeCodeConfirmValue(value, cellCount);

  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const pointerFocusRef = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [selection, setSelection] = useState<SelectionRange>(EMPTY_SELECTION);

  const syncSelection = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;

    const next = readSelection(input);
    setSelection((previous) =>
      previous.start === next.start &&
      previous.end === next.end &&
      previous.caret === next.caret
        ? previous
        : next
    );
  }, []);

  // The selection lives on the document, not on the input: dragging a selection
  // and moving the caret with the keyboard must both update the visual boxes.
  useEffect(() => {
    const handleSelectionChange = () => {
      const input = inputRef.current;
      if (input && document.activeElement === input) syncSelection();
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [syncSelection]);

  useEffect(() => {
    if (!disabled) return;
    composingRef.current = false;
    pointerFocusRef.current = false;
    setDraft(null);
    setSelection(EMPTY_SELECTION);
  }, [disabled]);

  // A press released outside the field never fires click. Finish the
  // append-on-click rule here, but leave a drag selection alone.
  useEffect(() => {
    const handlePointerUp = (event: PointerEvent) => {
      if (!pointerFocusRef.current) return;
      pointerFocusRef.current = false;
      if (event.button !== 0) return;

      const input = inputRef.current;
      if (!input || document.activeElement !== input) return;
      if (input.selectionStart === input.selectionEnd) {
        moveCaretToEnd(input);
        syncSelection();
      }
    };

    const handlePointerCancel = () => {
      pointerFocusRef.current = false;
    };

    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [syncSelection]);

  // Clamp the mirrored selection after an external value change or a shorter
  // length. Do not move a focused caret: that would fight in-place editing.
  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement === input) syncSelection();
  }, [cellCount, code, syncSelection]);

  const commitInput = useCallback(
    (input: HTMLInputElement) => {
      const raw = input.value;
      const rawCaret = readSelection(input).caret;
      const next = normalizeCodeConfirmValue(raw, cellCount);
      const nextCaret = Math.min(
        positionInCode(raw, rawCaret, cellCount),
        next.length,
      );

      if (raw !== next) {
        input.value = next;
        input.setSelectionRange(nextCaret, nextCaret);
      }

      syncSelection();
      if (next !== code) onChange(next);
    },
    [cellCount, code, onChange, syncSelection]
  );

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      if (composingRef.current) {
        setDraft(input.value);
        syncSelection();
        return;
      }
      commitInput(input);
    },
    [commitInput, syncSelection]
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const pasted = normalizeCodeConfirmValue(
        event.clipboardData?.getData('text') ?? '',
        cellCount
      );

      event.preventDefault();
      if (!pasted) return;

      composingRef.current = false;
      setDraft(null);

      const raw = input.value;
      const range = readSelection(input);
      const replacesAll = pasted.length >= cellCount;
      const next = replacesAll
        ? pasted
        : normalizeCodeConfirmValue(
            raw.slice(0, range.start) + pasted + raw.slice(range.end),
            cellCount
          );
      const nextCaret = replacesAll
        ? next.length
        : Math.min(
            positionInCode(raw, range.start, cellCount) + pasted.length,
            next.length
          );

      input.value = next;
      input.setSelectionRange(nextCaret, nextCaret);
      syncSelection();
      if (next !== code) onChange(next);
    },
    [cellCount, code, onChange, syncSelection]
  );

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      // A pointer focus is followed by the click handler below. A dropped
      // click should still append, so only pointer focus is skipped here.
      if (pointerFocusRef.current) return;
      moveCaretToEnd(event.currentTarget);
      syncSelection();
    },
    [syncSelection]
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      // A plain click anywhere in the segmented field appends; a drag that
      // produced a selection is left intact so it can be replaced.
      if (input.selectionStart === input.selectionEnd) {
        moveCaretToEnd(input);
      }
      pointerFocusRef.current = false;
      syncSelection();
    },
    [syncSelection]
  );

  const handleCompositionStart = useCallback(
    (event: CompositionEvent<HTMLInputElement>) => {
      composingRef.current = true;
      setDraft(event.currentTarget.value);
    },
    []
  );

  const handleCompositionEnd = useCallback(
    (event: CompositionEvent<HTMLInputElement>) => {
      composingRef.current = false;
      commitInput(event.currentTarget);
      setDraft(null);
    },
    [commitInput]
  );

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      if (composingRef.current || input.value !== code) {
        composingRef.current = false;
        commitInput(input);
      }
      pointerFocusRef.current = false;
      setDraft(null);
    },
    [code, commitInput]
  );

  const draftValue = draft ?? code;
  const visibleCode = normalizeCodeConfirmValue(draftValue, cellCount);
  const selectionStart = positionInCode(draftValue, selection.start, cellCount);
  const selectionEnd = positionInCode(draftValue, selection.end, cellCount);
  const caretIndex = positionInCode(draftValue, selection.caret, cellCount);
  const hasSelection = selectionStart !== selectionEnd;
  // During a selection the caret sits at one edge of the run. Put the focus
  // ring on the selected cell at that edge, not on the empty cell past it.
  const selectionActiveIndex =
    hasSelection && caretIndex === selectionEnd
      ? Math.max(0, selectionEnd - 1)
      : caretIndex;
  const activeIndex = hasSelection
    ? Math.min(selectionActiveIndex, cellCount - 1)
    : Math.min(caretIndex, visibleCode.length, cellCount - 1);

  return (
    <div className={cn('code-confirm-input', className)}>
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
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
          value={draftValue}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          autoFocus={autoFocus}
          onPointerDown={() => {
            pointerFocusRef.current = true;
          }}
          onFocus={handleFocus}
          onClick={handleClick}
          onSelect={syncSelection}
          onKeyUp={syncSelection}
          onChange={handleChange}
          onPaste={handlePaste}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onBlur={handleBlur}
        />
        <div className="code-confirm-input__cells" aria-hidden="true">
          {Array.from({ length: cellCount }, (_, index) => {
            const character = visibleCode[index];
            const selected = index >= selectionStart && index < selectionEnd;
            const active = index === activeIndex;
            const caretSide =
              active && !hasSelection
                ? character
                  ? caretIndex > index
                    ? 'after'
                    : 'before'
                  : 'center'
                : null;

            return (
              <span
                key={index}
                className="code-confirm-input__cell"
                data-filled={character ? true : undefined}
                data-active={active || undefined}
                data-selected={selected || undefined}
              >
                {character ? (
                  <span
                    key={character}
                    className="code-confirm-input__glyph"
                    data-caret={
                      caretSide === 'before' || caretSide === 'after'
                        ? caretSide
                        : undefined
                    }
                  >
                    {character}
                  </span>
                ) : caretSide ? (
                  <span className="code-confirm-input__caret" />
                ) : null}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
