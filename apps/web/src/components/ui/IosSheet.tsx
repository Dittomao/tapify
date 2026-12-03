import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './IosSheet.css';

export type IosSheetVariant = 'sheet' | 'side' | 'alert';
export type IosSheetSize = 'sm' | 'md' | 'lg' | 'full';

export interface IosSheetProps {
  /** Whether the sheet is shown. The panel stays mounted for its exit. */
  open: boolean;
  /** Requests a close. Escape, the close button and the scrim call this. */
  onClose: () => void;
  /** Visible title. The sheet's accessible name unless `labelledBy` is set. */
  title?: React.ReactNode;
  /** Id of an external title element, for a caller-owned heading. */
  labelledBy?: string;
  /** Id of supporting text inside the panel. */
  describedBy?: string;
  /** Accessible name that overrides the visible title's text, for a title
      whose decorative layout does not read as a sentence. */
  ariaLabel?: string;
  children: React.ReactNode;
  /** Sticky action row below the scrolling body. */
  footer?: React.ReactNode;
  /**
   * `sheet` is a bottom sheet on phones and a centred dialog on desktop.
   * `side` is a bottom sheet on phones and a right drawer on desktop.
   * `alert` is a compact bottom sheet on phones and a centred alert on desktop.
   */
  variant?: IosSheetVariant;
  /** Desktop width. Mobile panels always span the viewport. */
  size?: IosSheetSize;
  /** When false, Escape, the scrim and the close button do not dismiss. */
  dismissible?: boolean;
  /** Hide the header close affordance for an alert that carries its own. */
  showClose?: boolean;
  className?: string;
  bodyClassName?: string;
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
].join(',');

/** Topmost sheet gets Escape and the focus trap. */
const sheetStack: symbol[] = [];

const isElementVisible = (element: HTMLElement): boolean => {
  if (element.closest('[inert]')) return false;
  const style = window.getComputedStyle(element);
  if (style.visibility === 'hidden' || style.display === 'none') return false;
  return element.getClientRects().length > 0;
};

function focusableInside(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isElementVisible);
}

function focusTarget(target: HTMLElement | null): void {
  if (!target || !target.isConnected) return;
  target.focus({ preventScroll: true });
}

/** Return focus to whatever opened the sheet, else the page's main landmark. */
function restoreFocus(trigger: HTMLElement | null): void {
  if (trigger && trigger.isConnected && isElementVisible(trigger)) {
    focusTarget(trigger);
    return;
  }
  const main =
    document.querySelector<HTMLElement>('main h1, [data-page-title], main') ??
    document.querySelector<HTMLElement>('main');
  if (!main) return;
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  focusTarget(main);
}

/* ── body scroll lock ────────────────────────────────────
   A fixed body is the one reliable lock on iOS Safari, where
   `overflow: hidden` alone still lets the page rubber-band. The
   counter keeps nested callers correct; today only one sheet is
   open at a time, but the primitive should not assume that. */
let lockCount = 0;
let lockState: {
  scrollY: number;
  overflow: string;
  position: string;
  top: string;
  width: string;
  paddingRight: string;
} | null = null;

function lockBody(): void {
  lockCount += 1;
  if (lockCount > 1) return;

  const body = document.body;
  lockState = {
    scrollY: window.scrollY,
    overflow: body.style.overflow,
    position: body.style.position,
    top: body.style.top,
    width: body.style.width,
    paddingRight: body.style.paddingRight,
  };

  const scrollbar = window.innerWidth - document.documentElement.clientWidth;
  body.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `-${lockState.scrollY}px`;
  body.style.width = '100%';
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  document.documentElement.dataset.ios26ScrollLock = 'true';
}

function unlockBody(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0 || !lockState) return;

  const body = document.body;
  const { scrollY } = lockState;
  body.style.overflow = lockState.overflow;
  body.style.position = lockState.position;
  body.style.top = lockState.top;
  body.style.width = lockState.width;
  body.style.paddingRight = lockState.paddingRight;
  lockState = null;
  delete document.documentElement.dataset.ios26ScrollLock;
  window.scrollTo({ top: scrollY, behavior: 'instant' });
}

function longestTransitionMs(panel: HTMLElement): number {
  const style = window.getComputedStyle(panel);
  const parse = (value: string): number[] =>
    value
      .split(',')
      .map((part) => {
        const trimmed = part.trim();
        if (trimmed.endsWith('ms')) return Number.parseFloat(trimmed) || 0;
        if (trimmed.endsWith('s')) return (Number.parseFloat(trimmed) || 0) * 1000;
        return 0;
      });
  const durations = parse(style.transitionDuration);
  const delays = parse(style.transitionDelay);
  const total = durations.map((duration, index) => duration + (delays[index] ?? 0));
  return Math.max(0, ...total);
}

const MOBILE_SHEET_QUERY = '(max-width: 767px)';

function isMobileSheetViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(MOBILE_SHEET_QUERY).matches
  );
}

function isInteractiveDragTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, [contenteditable="true"], [data-no-drag]'
    )
  );
}

export function IosSheet({
  open,
  onClose,
  title,
  labelledBy,
  describedBy,
  ariaLabel,
  children,
  footer,
  variant = 'sheet',
  size = 'md',
  dismissible = true,
  showClose = true,
  className,
  bodyClassName,
}: IosSheetProps) {
  const generatedTitleId = useId();
  const ownTitleId = title && !labelledBy ? generatedTitleId : undefined;
  const titleId = labelledBy ?? ownTitleId;
  const [present, setPresent] = useState(open);
  const [phase, setPhase] = useState<'enter' | 'entered' | 'exit'>(open ? 'enter' : 'exit');
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const restoredRef = useRef(false);
  const stackIdRef = useRef<symbol>(Symbol('ios-sheet'));
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastY: number;
    lastT: number;
    height: number;
    active: boolean;
    samples: Array<{ y: number; t: number }>;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const settleTimerRef = useRef(0);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  onCloseRef.current = onClose;
  dismissibleRef.current = dismissible;

  /* Capture the opener before React's autoFocus can move focus into the
     panel. This runs during render, when `open` first flips true; a passive
     effect is too late for a field with native autoFocus. */
  if (typeof document !== 'undefined') {
    if (open && !wasOpenRef.current) {
      const active = document.activeElement;
      triggerRef.current =
        active instanceof HTMLElement && active !== document.body && active !== document.documentElement
          ? active
          : null;
    }
    wasOpenRef.current = open;
  }

  /* Mount, enter, exit. The parent owns `open`; the panel owns its exit. */
  useEffect(() => {
    if (open) {
      restoredRef.current = false;
      setPresent(true);
      setPhase('enter');
      return;
    }
    if (!present) return;
    setPhase('exit');
  }, [open, present]);

  useEffect(() => {
    if (!present || !open || phase !== 'enter') return;
    const frame = window.requestAnimationFrame(() => setPhase('entered'));
    return () => window.cancelAnimationFrame(frame);
  }, [present, open, phase]);

  /* Capture the trigger before the first focus move. */
  useEffect(() => {
    if (!open || !present) return;
    if (!triggerRef.current && document.activeElement instanceof HTMLElement) {
      const active = document.activeElement;
      if (
        active !== document.body &&
        active !== document.documentElement &&
        !panelRef.current?.contains(active)
      ) {
        triggerRef.current = active;
      }
    }
    restoredRef.current = false;
  }, [open, present]);

  /* Initial focus: a field that asked for it, then the close button.
     This does not wait on the entrance: focus must be in the dialog as
     soon as it is in the DOM, and a background tab throttles rAF. */
  useEffect(() => {
    if (!open || !present) return;
    const panel = panelRef.current;
    if (!panel) return;
    if (panel.contains(document.activeElement)) return;
    const preferred =
      panel.querySelector<HTMLElement>('[autofocus], [data-ios26-autofocus]') ??
      closeRef.current ??
      focusableInside(panel)[0] ??
      panel;
    focusTarget(preferred);
  }, [open, present]);

  /* Escape, Tab trap, and topmost-sheet ownership. */
  useEffect(() => {
    if (!present) return;
    const id = stackIdRef.current;
    sheetStack.push(id);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (sheetStack[sheetStack.length - 1] !== id) return;
      const panel = panelRef.current;
      if (!panel) return;

      if (event.key === 'Escape') {
        if (!dismissibleRef.current) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = focusableInside(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        focusTarget(panel);
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;

      if (!panel.contains(active)) {
        event.preventDefault();
        focusTarget(event.shiftKey ? last : first);
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        focusTarget(last);
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        focusTarget(first);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const index = sheetStack.indexOf(id);
      if (index >= 0) sheetStack.splice(index, 1);
    };
  }, [present]);

  /* Body lock for the panel's whole life, including the exit. */
  useEffect(() => {
    if (!present) return;
    lockBody();
    return () => unlockBody();
  }, [present]);

  /* Restore focus as soon as the close starts, not after the animation. */
  useEffect(() => {
    if (open || !present || restoredRef.current) return;
    restoredRef.current = true;
    restoreFocus(triggerRef.current);
    setPhase('exit');

    const panel = panelRef.current;
    if (!panel) {
      setPresent(false);
      return;
    }
    const fallback = window.setTimeout(
      () => setPresent(false),
      longestTransitionMs(panel) + 120
    );
    return () => window.clearTimeout(fallback);
  }, [open, present]);

  const handlePanelTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (open) return;
      if (event.propertyName === 'transform') {
        setPresent(false);
        return;
      }
      /* Reduced motion transitions opacity only; the normal panel also
         transitions opacity, but its transform is the longer exit and the
         fallback timer covers it. Do not unmount on the shorter fade. */
      if (event.propertyName === 'opacity') {
        const properties = window.getComputedStyle(event.currentTarget).transitionProperty;
        if (!properties.includes('transform')) setPresent(false);
      }
    },
    [open]
  );

  const handleScrim = useCallback(() => {
    if (dismissibleRef.current) onClose();
  }, [onClose]);

  /* Drag-to-dismiss: mobile bottom sheet only. The panel follows the finger
     after a 6px vertical threshold; the scrim dims with it. Release either
     settles back on the sheet spring or asks the parent to close. */
  useEffect(() => {
    if (!open || !present) return;
    dragRef.current = null;
    setDragging(false);
    setSettling(false);
    if (settleTimerRef.current !== 0) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = 0;
    }
    rootRef.current?.style.removeProperty('--sheet-drag-y');
    rootRef.current?.style.removeProperty('--sheet-scrim-opacity');
  }, [open, present]);

  useEffect(
    () => () => {
      if (settleTimerRef.current !== 0) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = 0;
      }
    },
    []
  );

  const handlePanelPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!open || phase !== 'entered' || !dismissibleRef.current) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!isMobileSheetViewport()) return;

      const target = event.target as HTMLElement;
      const handle = target.closest('[data-sheet-grabber], [data-sheet-header]');
      if (!handle) return;
      if (isInteractiveDragTarget(target)) return;

      const panel = panelRef.current;
      const scroll = panel?.querySelector<HTMLElement>('[data-sheet-scroll]');
      if (!panel || (scroll && scroll.scrollTop > 0)) return;

      const now = performance.now();
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastY: event.clientY,
        lastT: now,
        height: panel.getBoundingClientRect().height,
        active: false,
        samples: [{ y: event.clientY, t: now }],
      };
    },
    [open, phase]
  );

  const handlePanelPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      const now = performance.now();
      const dy = event.clientY - drag.startY;
      const dx = event.clientX - drag.startX;

      if (!drag.active) {
        if (Math.abs(dy) < 6) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.5) {
          dragRef.current = null;
          return;
        }
        if (dy <= 0) {
          dragRef.current = null;
          return;
        }
        drag.active = true;
        setSettling(false);
        if (settleTimerRef.current !== 0) {
          window.clearTimeout(settleTimerRef.current);
          settleTimerRef.current = 0;
        }
        rootRef.current?.removeAttribute('data-settling');
        rootRef.current?.setAttribute('data-dragging', 'true');
        setDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // A scripted pointer or a browser without capture.
        }
      }

      event.preventDefault();
      const offset = Math.max(0, dy);
      const progress = drag.height > 0 ? Math.min(1, offset / drag.height) : 0;
      rootRef.current?.style.setProperty('--sheet-drag-y', `${offset}px`);
      rootRef.current?.style.setProperty(
        '--sheet-scrim-opacity',
        `${Math.max(0, 1 - progress)}`
      );

      drag.lastY = event.clientY;
      drag.lastT = now;
      drag.samples.push({ y: event.clientY, t: now });
      while (drag.samples.length > 2 && now - drag.samples[0]!.t > 100) {
        drag.samples.shift();
      }
    },
    []
  );

  const finishDrag = useCallback((cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (!drag.active) return;

    const panel = panelRef.current;
    try {
      panel?.releasePointerCapture(drag.pointerId);
    } catch {
      // Never captured.
    }
    setDragging(false);
    rootRef.current?.removeAttribute('data-dragging');

    const now = performance.now();
    const y = Math.max(0, drag.lastY - drag.startY);
    const threshold = Math.min(drag.height * 0.35, 160);
    const first = drag.samples[0];
    const last = drag.samples[drag.samples.length - 1];
    let velocity = 0;
    if (
      first &&
      last &&
      now - drag.lastT <= 100 &&
      last.t - first.t >= 1
    ) {
      velocity = (last.y - first.y) / (last.t - first.t);
    }

    const dismiss =
      !cancelled &&
      dismissibleRef.current &&
      (y >= threshold || velocity > 0.55);

    if (dismiss) {
      // Keep the current offset so the exit starts where the finger left it.
      onCloseRef.current();
      return;
    }

    setSettling(true);
    rootRef.current?.setAttribute('data-settling', 'true');
    rootRef.current?.style.setProperty('--sheet-scrim-opacity', '1');
    rootRef.current?.style.setProperty('--sheet-drag-y', '0px');
    if (settleTimerRef.current !== 0) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = 0;
      setSettling(false);
    }, 420);
  }, []);

  const handlePanelPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragRef.current?.pointerId === event.pointerId) {
        finishDrag(false);
      }
    },
    [finishDrag]
  );

  const handlePanelPointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragRef.current?.pointerId === event.pointerId) {
        finishDrag(true);
      }
    },
    [finishDrag]
  );

  const handleLostPointerCapture = useCallback(() => {
    if (dragRef.current) finishDrag(true);
  }, [finishDrag]);

  if (!present || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={rootRef}
      className="ios-sheet-root"
      data-ui="ios26"
      data-ios26-sheet=""
      data-variant={variant}
      data-size={size}
      data-phase={phase}
      data-open={open ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : undefined}
      data-settling={settling ? 'true' : undefined}
    >
      <div className="ios-sheet-scrim" aria-hidden="true" onClick={handleScrim} />

      <div
        ref={panelRef}
        className={`ios-sheet-panel ui-glass-strong${
          footer ? ' ios-sheet-panel--with-footer' : ''
        }${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        aria-hidden={phase === 'exit' ? true : undefined}
        inert={phase === 'exit' ? true : undefined}
        tabIndex={-1}
        data-sheet-surface=""
        onTransitionEnd={handlePanelTransitionEnd}
        onPointerDown={handlePanelPointerDown}
        onPointerMove={handlePanelPointerMove}
        onPointerUp={handlePanelPointerUp}
        onPointerCancel={handlePanelPointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
      >
        <div className="ios-sheet-grabber" aria-hidden="true" data-sheet-grabber="">
          <span />
        </div>

        <header className="ios-sheet-head" data-sheet-header="">
          <div className="ios-sheet-head-text">
            {title ? (
              <h2 id={ownTitleId} className="ios-sheet-title">
                {title}
              </h2>
            ) : null}
          </div>

          {showClose ? (
            <button
              ref={closeRef}
              type="button"
              className="ios-sheet-close"
              onClick={onClose}
              disabled={!dismissible}
              aria-label="Close"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </header>

        <div
          className={`ios-sheet-body${bodyClassName ? ` ${bodyClassName}` : ''}`}
          data-sheet-scroll=""
        >
          {children}
        </div>

        {footer ? (
          <div className="ios-sheet-footer" data-sheet-footer="">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
