import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './Search.css';

/* Search — from Bencho (bencho.dev/blocks/search, MIT).
   A search icon that becomes a search field, as one object.

   ONE OBJECT, NOT TWO. The obvious build is an icon that fades
   out and an input that fades in, and it is obvious because it
   is easy — but two things swapping is never mistaken for one
   thing changing, however well the crossfade is tuned. So there
   is a single box whose WIDTH is the state, and the icon and the
   field are both inside it the whole time.

   · The lens never moves relative to the box. It sits at a fixed
     inset from the left edge, and at the closed width that inset
     centres it — (48 - 20) / 2 is 14, and 14 is also the padding
     the open field wants.
   · Height never changes and the corner is fully round at every
     width, so the SHAPE is one rule rather than a tween.
   · The press is a real beat: it compresses before it expands,
     because a thing that yields before it moves reads as pushed.

   Tapify integration: controlled value, a toolbar slot that keeps
   its width so nothing around it reflows, a clear control, and no
   `inputMode="none"` — this is a real search, so touch keyboards
   must open. The wall-only glass is dropped; the project's inks,
   surface and hairline are mapped on the root. */

const springOf = (tune: number) => ({
  k: 0.08 + (tune / 100) * 0.16,
  d: 0.62 + (tune / 100) * 0.2,
});

function useSpring(target: number, tune = 50, instant = false) {
  const [at, setAt] = useState(target);
  const cur = useRef(target);
  const vel = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    if (instant) {
      cur.current = target;
      vel.current = 0;
      setAt(target);
      return;
    }
    const { k, d } = springOf(tune);
    let prev = 0;
    const tick = (t: number) => {
      const dt = prev ? clamp((t - prev) / 16.67, 0, 2.5) : 1;
      prev = t;
      vel.current += (target - cur.current) * k * dt;
      vel.current *= Math.pow(d, dt);
      cur.current += vel.current * dt;
      if (Math.abs(target - cur.current) < 0.02 && Math.abs(vel.current) < 0.02) {
        cur.current = target;
        vel.current = 0;
        setAt(target);
        raf.current = 0;
        return;
      }
      setAt(cur.current);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [target, tune, instant]);

  return at;
}

const stillness = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* the closed object: a circle, so the width IS the height */
const SHUT = 48;
/* the lens, and its inset — 14 centres it at 48 and pads the field */
const LENS = 20;
const INSET = (SHUT - LENS) / 2;
const CORNER = 24;
/* the resting field. A phone gets less room, so it gets SNUG. */
const WIDE = 240;
const SNUG = 220;

export interface SearchProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  /** The resting field width, px. */
  width?: number;
  /** Toolbar slot: fixed width, flush left, no wall margin. */
  compact?: boolean;
  /** How far it leans toward the cursor, 0..100. */
  give?: number;
  /** How the width settles, 0..100. */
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
  give = 30,
  spring = 20,
  className,
}: SearchProps) {
  const [snug, setSnug] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  );
  useEffect(() => {
    const room = window.matchMedia('(max-width: 760px)');
    const read = () => setSnug(room.matches);
    room.addEventListener('change', read);
    return () => room.removeEventListener('change', read);
  }, []);

  const span = width ?? (snug ? SNUG : WIDE);
  const frame = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const beat = useRef(0);
  const rest = useRef(0);

  const [open, setOpen] = useState(false);
  const [press, setPress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lean, setLean] = useState({ x: 0, y: 0 });
  const still = stillness();

  /* a value from the page keeps the field open, even after a blur */
  const shown = open || value.trim().length > 0;

  useEffect(
    () => () => {
      window.clearTimeout(beat.current);
      window.clearTimeout(rest.current);
    },
    []
  );

  const target = shown ? Math.max(SHUT, span) : SHUT;
  const w = useSpring(target, clamp(spring, 0, 100), still);
  const p = clamp((w - SHUT) / Math.max(1, Math.max(SHUT, span) - SHUT), 0, 1);

  /* the magnet: measured from the frame, off once open */
  useEffect(() => {
    const el = frame.current;
    if (!el || shown || still) return;
    let raf = 0;
    let at = { x: 0, y: 0 };
    const publish = () => {
      raf = 0;
      setLean(at);
    };
    const read = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      const k = b.width / (el.offsetWidth || b.width) || 1;
      const dx = (e.clientX - (b.left + b.width / 2)) / k;
      const dy = (e.clientY - (b.top + b.height / 2)) / k;
      const d = Math.hypot(dx, dy);
      const R = 110;
      if (d > R) {
        if (at.x || at.y) {
          at = { x: 0, y: 0 };
          if (!raf) raf = requestAnimationFrame(publish);
        }
        return;
      }
      const pull = (1 - d / R) ** 1.4 * (2 + (give / 100) * 5);
      at = { x: (dx / (d || 1)) * pull, y: (dy / (d || 1)) * pull };
      if (!raf) raf = requestAnimationFrame(publish);
    };
    const gone = () => {
      at = { x: 0, y: 0 };
      if (!raf) raf = requestAnimationFrame(publish);
    };
    document.addEventListener('pointermove', read, { passive: true });
    document.addEventListener('pointerleave', gone);
    return () => {
      document.removeEventListener('pointermove', read);
      document.removeEventListener('pointerleave', gone);
      cancelAnimationFrame(raf);
    };
  }, [shown, give, still]);

  /* compress, then expand, then focus */
  const start = () => {
    if (shown) return;
    setPress(true);
    window.clearTimeout(beat.current);
    beat.current = window.setTimeout(
      () => {
        setPress(false);
        setOpen(true);
        /* let the aria-hidden clear with the render before the
           field takes focus; same task, one frame later */
        requestAnimationFrame(() => field.current?.focus());
      },
      still ? 0 : 90
    );
  };

  /* away with nothing typed closes; a value is the reason it exists */
  const away = () => {
    if (!value.trim()) setOpen(false);
  };

  const tapped = () => {
    setBusy(true);
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => setBusy(false), 340);
  };

  const clear = () => {
    onChange('');
    setOpen(false);
    field.current?.blur();
  };

  return (
    <div
      className={`sek${className ? ` ${className}` : ''}`}
      ref={frame}
      data-open={shown || undefined}
      data-press={press || undefined}
      data-busy={busy || undefined}
      data-compact={compact || undefined}
      data-filled={value.length > 0 || undefined}
      data-flat={still || undefined}
      style={
        {
          '--sek-r': `${clamp(CORNER, 0, CORNER)}px`,
          '--w': `${w.toFixed(2)}px`,
          '--p': p.toFixed(3),
          '--say': clamp((p - 0.55) / 0.45, 0, 1).toFixed(3),
          '--lx': `${lean.x.toFixed(2)}px`,
          '--ly': `${lean.y.toFixed(2)}px`,
          '--inset': `${INSET}px`,
          '--lens': `${LENS}px`,
          '--shut': `${SHUT}px`,
          /* a toolbar slot keeps the open width so the controls
             beside it never move; the wall frame keeps its margins */
          '--frame': `${compact ? Math.max(SHUT, span) : Math.max(SHUT, span) + 26}px`,
          '--frameh': `${compact ? SHUT : SHUT + 40}px`,
        } as CSSProperties
      }
    >
      <div className="sek-skin">
        {/* drawn, not imported: the lens thickens a hair while you type */}
        <svg className="sek-lens" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="7.6" cy="7.6" r="5.4" />
          <path d="M11.6 11.6 L15.4 15.4" />
        </svg>

        <input
          ref={field}
          className="sek-field"
          type="text"
          value={value}
          placeholder={placeholder}
          aria-label={label}
          aria-hidden={!shown || undefined}
          tabIndex={shown ? 0 : -1}
          onChange={(e) => {
            onChange(e.target.value);
            tapped();
          }}
          onBlur={away}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            onChange('');
            setOpen(false);
            field.current?.blur();
          }}
        />

        {value.length > 0 && (
          <button
            className="sek-clear"
            type="button"
            aria-label="Clear search"
            onPointerDown={(e) => e.preventDefault()}
            onClick={clear}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <path d="M5.5 5.5 L12.5 12.5 M12.5 5.5 L5.5 12.5" />
            </svg>
          </button>
        )}

        {/* the way in, and only while there is a way in */}
        {!shown && <button type="button" className="sek-hit" aria-label={label} onClick={start} />}
      </div>
    </div>
  );
}
