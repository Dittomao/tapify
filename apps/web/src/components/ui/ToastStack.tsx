import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import './ToastStack.css';

export type ToastTone = 'neutral' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Auto-dismiss delay in milliseconds. `0` keeps the toast until it is dismissed. */
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastRecord extends Omit<ToastInput, 'tone' | 'duration'> {
  id: string;
  tone: ToastTone;
  duration: number;
  exiting: boolean;
}

interface ToastContextValue {
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

interface Announcement {
  id: string;
  text: string;
  assertive: boolean;
}

type ToastAction =
  | { type: 'add'; toast: ToastRecord }
  | { type: 'exit'; id: string }
  | { type: 'exit-all' }
  | { type: 'remove'; id: string };

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE = 3;
const MAX_RENDERED = MAX_VISIBLE + 3;
const MAX_ANNOUNCEMENTS = 4;
const DEFAULT_DURATION_MS = 5000;
/** Keep in sync with the exit transition in ToastStack.css. */
const EXIT_MS = 180;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const TONE_ICONS = {
  neutral: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
} as const;

const TONE_SPOKEN: Record<ToastTone, string | null> = {
  neutral: null,
  success: null,
  warning: 'Warning',
  error: 'Error',
};

let toastSequence = 0;

function nextToastId(): string {
  toastSequence += 1;
  return `toast-${Date.now().toString(36)}-${toastSequence.toString(36)}`;
}

function normalizeDuration(value: number | undefined): number {
  if (value === undefined) return DEFAULT_DURATION_MS;
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

function announcementText(title: string, description: string | undefined, tone: ToastTone): string {
  const spokenTone = TONE_SPOKEN[tone];
  return [spokenTone ? `${spokenTone}.` : null, title, description].filter(Boolean).join(' ');
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function toastReducer(state: ToastRecord[], action: ToastAction): ToastRecord[] {
  switch (action.type) {
    case 'add': {
      const active = state.filter((toast) => !toast.exiting);
      const overflowCount = Math.max(0, active.length + 1 - MAX_VISIBLE);
      const overflowIds =
        overflowCount === 0
          ? null
          : new Set(active.slice(0, overflowCount).map((toast) => toast.id));
      const next = [...state, action.toast];

      if (!overflowIds) return next;
      return next.map((toast) =>
        overflowIds.has(toast.id) ? { ...toast, exiting: true } : toast
      );
    }
    case 'exit': {
      let changed = false;
      const next = state.map((toast) => {
        if (toast.id !== action.id || toast.exiting) return toast;
        changed = true;
        return { ...toast, exiting: true };
      });
      return changed ? next : state;
    }
    case 'exit-all': {
      if (state.every((toast) => toast.exiting)) return state;
      return state.map((toast) => (toast.exiting ? toast : { ...toast, exiting: true }));
    }
    case 'remove': {
      const next = state.filter((toast) => toast.id !== action.id);
      return next.length === state.length ? state : next;
    }
  }
}

/**
 * One timer per toast. Remaining time is measured only while the stack is
 * not paused, so hover/focus and background tabs freeze rather than reset it.
 */
function ToastTimer({
  toastId,
  duration,
  paused,
  onDismiss,
}: {
  toastId: string;
  duration: number;
  paused: boolean;
  onDismiss: (id: string) => void;
}) {
  const remaining = useRef(duration);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (duration <= 0 || paused) return;

    startedAt.current = performance.now();
    const handle = window.setTimeout(() => {
      startedAt.current = null;
      onDismiss(toastId);
    }, remaining.current);

    return () => {
      window.clearTimeout(handle);
      if (startedAt.current !== null) {
        remaining.current = Math.max(
          0,
          remaining.current - (performance.now() - startedAt.current)
        );
        startedAt.current = null;
      }
    };
  }, [duration, onDismiss, paused, toastId]);

  return null;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, dispatch] = useReducer(toastReducer, []);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [pointerExpanded, setPointerExpanded] = useState(false);
  const [focusExpanded, setFocusExpanded] = useState(false);
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );

  const listRef = useRef<HTMLOListElement | null>(null);
  const exitTimers = useRef(new Map<string, number>());
  const returnFocus = useRef(new Map<string, HTMLElement>());
  const focusIntent = useRef<{ toastId: string; returnTo: HTMLElement | null } | null>(
    null
  );
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;

  const expanded = pointerExpanded || focusExpanded;
  const paused = expanded || pageHidden;

  useEffect(() => {
    const onVisibilityChange = () => {
      setPageHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // An exiting card needs one removal timer, whichever path marked it as exiting.
  useEffect(() => {
    for (const toast of toasts) {
      if (!toast.exiting || exitTimers.current.has(toast.id)) continue;

      const handle = window.setTimeout(
        () => {
          exitTimers.current.delete(toast.id);
          returnFocus.current.delete(toast.id);
          dispatch({ type: 'remove', id: toast.id });
        },
        prefersReducedMotion() ? 0 : EXIT_MS
      );
      exitTimers.current.set(toast.id, handle);
    }
  }, [toasts]);

  useEffect(() => {
    const timers = exitTimers.current;
    return () => {
      for (const handle of timers.values()) window.clearTimeout(handle);
      timers.clear();
    };
  }, []);

  // Do not carry a stale hover/focus pause into the next batch of toasts.
  useEffect(() => {
    if (toasts.length > 0) return;
    setPointerExpanded(false);
    setFocusExpanded(false);
  }, [toasts.length]);

  // The list is bottom-anchored; keep the newest card in view when it outgrows the viewport.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
  }, [expanded, toasts.length]);

  const markFocusIntentIfNeeded = useCallback((id: string) => {
    const list = listRef.current;
    if (!list) return;

    const card = list.querySelector<HTMLElement>(`[data-toast-id="${id}"]`);
    const active = document.activeElement;
    if (!card || !(active instanceof HTMLElement) || !card.contains(active)) return;

    focusIntent.current = {
      toastId: id,
      returnTo: returnFocus.current.get(id) ?? null,
    };
  }, []);

  // If the focused toast was removed, land on the front of the remaining stack
  // (or the control that opened the toast) instead of dropping focus to <body>.
  useEffect(() => {
    const intent = focusIntent.current;
    if (!intent) return;

    const target = toasts.find((toast) => toast.id === intent.toastId);
    if (target) {
      // The exit was superseded (for example by a batched update): forget it.
      if (!target.exiting) focusIntent.current = null;
      return;
    }

    focusIntent.current = null;
    const active = document.activeElement;

    if (
      active instanceof HTMLElement &&
      active.isConnected &&
      active.closest('.tap-toast-list')
    ) {
      return;
    }

    const focusWasLost =
      !active ||
      !active.isConnected ||
      active === document.body ||
      active === document.documentElement;
    if (!focusWasLost) return;

    const list = listRef.current;
    const closes = list?.querySelectorAll<HTMLButtonElement>(
      '.tap-toast-slot:not([inert]) .tap-toast-close'
    );
    const nextClose = closes && closes.length > 0 ? closes[closes.length - 1] : null;

    if (nextClose) {
      nextClose.focus();
    } else if (intent.returnTo?.isConnected) {
      intent.returnTo.focus();
    }
  }, [toasts]);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextToastId();
      const tone = input.tone ?? 'neutral';

      const activeElement = document.activeElement;
      if (
        activeElement instanceof HTMLElement &&
        activeElement !== document.body &&
        !activeElement.closest('.tap-toast-list')
      ) {
        returnFocus.current.set(id, activeElement);
      }

      // Adding this toast may push out the oldest one. Preserve focus if the
      // keyboard is currently inside that card (the stack can be fanned open).
      const activeToasts = toastsRef.current.filter((item) => !item.exiting);
      const overflowCount = Math.max(0, activeToasts.length + 1 - MAX_VISIBLE);
      for (const overflowed of activeToasts.slice(0, overflowCount)) {
        markFocusIntentIfNeeded(overflowed.id);
      }

      dispatch({
        type: 'add',
        toast: {
          ...input,
          id,
          tone,
          duration: normalizeDuration(input.duration),
          exiting: false,
        },
      });
      setAnnouncements((previous) =>
        [
          ...previous,
          {
            id,
            text: announcementText(input.title, input.description, tone),
            assertive: tone === 'error',
          },
        ].slice(-MAX_ANNOUNCEMENTS)
      );
      return id;
    },
    [markFocusIntentIfNeeded]
  );

  const dismiss = useCallback(
    (id: string) => {
      markFocusIntentIfNeeded(id);
      dispatch({ type: 'exit', id });
    },
    [markFocusIntentIfNeeded]
  );

  const clear = useCallback(() => {
    const focusedCard =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.closest<HTMLElement>('[data-toast-id]')
        : null;
    const focusedId = focusedCard?.dataset.toastId;
    if (focusedId) markFocusIntentIfNeeded(focusedId);

    dispatch({ type: 'exit-all' });
  }, [markFocusIntentIfNeeded]);

  const value = useMemo(() => ({ toast, dismiss, clear }), [clear, dismiss, toast]);

  // Depth counts active cards newer than this one, so removing the front card
  // promotes the card above it while the exiting card collapses in place.
  const depthById = new Map<string, number>();
  let newerActive = 0;
  for (let index = toasts.length - 1; index >= 0; index -= 1) {
    const item = toasts[index];
    if (!item) continue;
    depthById.set(item.id, Math.min(newerActive, MAX_VISIBLE - 1));
    if (!item.exiting) newerActive += 1;
  }

  const portalRoot = typeof document === 'undefined' ? null : document.body;
  const politeAnnouncements = announcements.filter((item) => !item.assertive);
  const assertiveAnnouncements = announcements.filter((item) => item.assertive);
  // Keep a burst from mounting hundreds of transient exit slots. The newest
  // cards (active + the three closest exiting) are always the ones rendered.
  const visibleToasts =
    toasts.length > MAX_RENDERED ? toasts.slice(-MAX_RENDERED) : toasts;

  return (
    <ToastContext.Provider value={value}>
      {children}

      {toasts.map((item) =>
        item.exiting ? null : (
          <ToastTimer
            key={item.id}
            toastId={item.id}
            duration={item.duration}
            paused={paused}
            onDismiss={dismiss}
          />
        )
      )}

      {portalRoot &&
        createPortal(
          <>
            <div
              className="tap-toast-live"
              role="status"
              aria-live="polite"
              aria-atomic="false"
            >
              {politeAnnouncements.map((item) => (
                <p key={item.id}>{item.text}</p>
              ))}
            </div>
            <div
              className="tap-toast-live"
              role="alert"
              aria-live="assertive"
              aria-atomic="false"
            >
              {assertiveAnnouncements.map((item) => (
                <p key={item.id}>{item.text}</p>
              ))}
            </div>

            {visibleToasts.length > 0 && (
              <ol
                ref={listRef}
                className="tap-toast-list"
                aria-label="Notifications"
                data-expanded={expanded ? 'true' : undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'touch') setPointerExpanded(true);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType !== 'touch') setPointerExpanded(false);
                }}
                onFocusCapture={(event) => {
                  if (
                    event.target instanceof HTMLElement &&
                    event.target.matches(':focus-visible')
                  ) {
                    setFocusExpanded(true);
                  }
                }}
                onBlurCapture={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setFocusExpanded(false);
                  }
                }}
              >
                {visibleToasts.map((item) => {
                  const depth = depthById.get(item.id) ?? 0;
                  const collapsed = !expanded && depth > 0 && !item.exiting;
                  const Icon = TONE_ICONS[item.tone];
                  const spokenTone = TONE_SPOKEN[item.tone];
                  const titleId = `${item.id}-title`;

                  return (
                    <li
                      key={item.id}
                      className="tap-toast-slot"
                      data-toast-id={item.id}
                      data-depth={depth}
                      data-collapsed={collapsed ? 'true' : undefined}
                      data-exiting={item.exiting ? 'true' : undefined}
                      inert={item.exiting || collapsed ? true : undefined}
                    >
                      <div className="tap-toast-fold">
                        <div
                          className="tap-toast-card"
                          data-tone={item.tone}
                          role="group"
                          aria-labelledby={titleId}
                        >
                          <Icon
                            className="tap-toast-icon"
                            size={16}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <div className="tap-toast-copy">
                            <p className="tap-toast-title" id={titleId}>
                              {spokenTone && (
                                <span className="tap-toast-sr-only">{spokenTone}: </span>
                              )}
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="tap-toast-description">{item.description}</p>
                            )}
                            {item.action && (
                              <button
                                type="button"
                                className="tap-toast-action"
                                onClick={() => {
                                  try {
                                    item.action?.onClick();
                                  } finally {
                                    dismiss(item.id);
                                  }
                                }}
                              >
                                {item.action.label}
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            className="tap-toast-close"
                            aria-label={`Dismiss notification: ${item.title}`}
                            onClick={() => dismiss(item.id)}
                          >
                            <X size={14} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </>,
          portalRoot
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error('useToast must be used inside ToastProvider.');
  }
  return value;
}
