import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/cn';
import './ToastStack.css';

export type ToastTone = 'neutral' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastRecord extends ToastInput {
  id: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const EXIT_MS = 220;
const DEFAULT_DURATION_MS = 5000;

const TONE_ICONS = {
  neutral: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
} as const;

let toastSequence = 0;

function nextToastId(): string {
  toastSequence += 1;
  return `toast-${Date.now().toString(36)}-${toastSequence.toString(36)}`;
}

function ToastProviderView({
  toasts,
  leaving,
  paused,
  announcement,
  onDismiss,
  onPause,
  children,
}: {
  toasts: ToastRecord[];
  leaving: Set<string>;
  paused: boolean;
  announcement: string;
  onDismiss: (id: string) => void;
  onPause: (paused: boolean) => void;
  children: ReactNode;
}) {
  return (
    <>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="tap-toast-announcement"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {announcement}
          </div>,
          document.body
        )}
      {typeof document !== 'undefined' &&
        toasts.length > 0 &&
        createPortal(
          <ol
            className="tap-toast-list"
            aria-label="Notifications"
            data-expanded={paused ? '' : undefined}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onPause(true);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') onPause(false);
            }}
            onFocusCapture={() => onPause(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                onPause(false);
              }
            }}
          >
            {toasts.map((toast) => {
              const tone = toast.tone ?? 'neutral';
              const Icon = TONE_ICONS[tone];
              return (
                <li
                  key={toast.id}
                  className="tap-toast-slot"
                  inert={leaving.has(toast.id) ? true : undefined}
                >
                  <div className="tap-toast-fold">
                    <div
                      className="tap-toast-card"
                      data-tone={tone}
                      role={tone === 'error' ? 'alert' : 'group'}
                      aria-label={toast.title}
                    >
                      <Icon className="tap-toast-icon" size={16} strokeWidth={2} aria-hidden="true" />
                      <div className="tap-toast-copy">
                        <p className="tap-toast-title">{toast.title}</p>
                        {toast.description && (
                          <p className="tap-toast-description">{toast.description}</p>
                        )}
                        {toast.action && (
                          <button
                            type="button"
                            className="tap-toast-action btn btn-ghost btn-sm"
                            onClick={() => {
                              toast.action?.onClick();
                              onDismiss(toast.id);
                            }}
                          >
                            {toast.action.label}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        className="tap-toast-close btn btn-ghost btn-icon"
                        aria-label="Dismiss notification"
                        onClick={() => onDismiss(toast.id)}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>,
          document.body
        )}
    </>
  );
}

function ToastTimer({
  toast,
  paused,
  onDismiss,
}: {
  toast: ToastRecord;
  paused: boolean;
  onDismiss: (id: string) => void;
}) {
  const remaining = useRef(toast.duration ?? DEFAULT_DURATION_MS);
  const startedAt = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const duration = toast.duration ?? DEFAULT_DURATION_MS;
    remaining.current = duration;
    startedAt.current = 0;
    window.clearTimeout(timer.current);
    return () => window.clearTimeout(timer.current);
  }, [toast.duration, toast.id]);

  useEffect(() => {
    const duration = toast.duration ?? DEFAULT_DURATION_MS;
    if (duration <= 0) return;

    if (paused) {
      if (startedAt.current) {
        remaining.current -= performance.now() - startedAt.current;
        startedAt.current = 0;
      }
      window.clearTimeout(timer.current);
      return;
    }

    startedAt.current = performance.now();
    timer.current = window.setTimeout(
      () => onDismiss(toast.id),
      Math.max(0, remaining.current)
    );

    return () => {
      if (startedAt.current) {
        remaining.current -= performance.now() - startedAt.current;
        startedAt.current = 0;
      }
      window.clearTimeout(timer.current);
    };
  }, [onDismiss, paused, toast.duration, toast.id]);

  return null;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [paused, setPaused] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const dismissing = useRef(new Set<string>());
  const toastsRef = useRef<ToastRecord[]>([]);
  toastsRef.current = toasts;

  useEffect(() => {
    if (toasts.length === 0) setPaused(false);
  }, [toasts.length]);

  const dismiss = useCallback((id: string) => {
    if (dismissing.current.has(id)) return;
    dismissing.current.add(id);
    setLeaving((previous) => new Set(previous).add(id));
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
      setLeaving((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      dismissing.current.delete(id);
    }, EXIT_MS);
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const id = nextToastId();
    const record: ToastRecord = {
      ...input,
      id,
      tone: input.tone ?? 'neutral',
      duration: input.duration ?? DEFAULT_DURATION_MS,
    };
    setToasts((previous) => [record, ...previous]);
    setAnnouncement(
      [record.title, record.description].filter(Boolean).join('. ')
    );
    return id;
  }, []);

  const clear = useCallback(() => {
    for (const toast of toastsRef.current) dismiss(toast.id);
  }, [dismiss]);

  useEffect(() => {
    const overflow = toasts.slice(3).filter((toast) => !dismissing.current.has(toast.id));
    for (const toast of overflow) dismiss(toast.id);
  }, [dismiss, toasts]);

  const value = useMemo(() => ({ toast, dismiss, clear }), [clear, dismiss, toast]);

  return (
    <ToastContext.Provider value={value}>
      <ToastProviderView
        toasts={toasts}
        leaving={leaving}
        paused={paused}
        announcement={announcement}
        onDismiss={dismiss}
        onPause={setPaused}
      >
        {children}
      </ToastProviderView>
      {toasts.map((toast) => (
        <ToastTimer key={toast.id} toast={toast} paused={paused} onDismiss={dismiss} />
      ))}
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
