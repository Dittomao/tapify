import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';

export type RouteClass =
  | 'auth'
  | 'admin'
  | 'portal'
  | 'public-app'
  | 'public-document';

export type RouteMotion = 'push' | 'replace' | 'none' | 'section';

export interface RouteMeta {
  routeClass: RouteClass;
  motion: RouteMotion;
  /** Sentence-case page name used by the polite route announcer. */
  title: string;
}

interface RoutePattern extends RouteMeta {
  pattern: RegExp;
}

const AUTH_PATHS = new Set(['/login', '/portal/login']);

/**
 * Route metadata. The router reads this table only for the paths involved in a
 * navigation; it never imports page components or auth state.
 *
 * Order matters: the first matching pattern wins.
 */
const ROUTES: readonly RoutePattern[] = [
  { pattern: /^\/login$/, routeClass: 'auth', motion: 'none', title: 'Sign in' },
  {
    pattern: /^\/portal\/login$/,
    routeClass: 'auth',
    motion: 'none',
    title: 'Client sign in',
  },
  {
    pattern: /^\/q\/[^/]+$/,
    routeClass: 'public-document',
    motion: 'none',
    title: 'Card status',
  },
  {
    pattern: /^\/p\/[^/]+$/,
    routeClass: 'public-document',
    motion: 'none',
    title: 'Profile',
  },
  {
    pattern: /^\/activate\/[^/]+$/,
    routeClass: 'public-app',
    motion: 'push',
    title: 'Activate card',
  },
  {
    pattern: /^\/portal$/,
    routeClass: 'portal',
    motion: 'push',
    title: 'Client portal',
  },
  {
    pattern: /^\/admin\/manage$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Cards',
  },
  {
    pattern: /^\/admin\/clients$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Clients',
  },
  {
    pattern: /^\/admin\/qr\/new$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'New QR code',
  },
  {
    pattern: /^\/admin\/qr\/bulk$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Bulk generate',
  },
  {
    pattern: /^\/admin\/qr\/\d+$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Card details',
  },
  {
    pattern: /^\/admin$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Overview',
  },
  {
    pattern: /^\/$/,
    routeClass: 'admin',
    motion: 'push',
    title: 'Overview',
  },
];

const FALLBACK_ROUTE: RouteMeta = {
  routeClass: 'admin',
  motion: 'push',
  title: 'Overview',
};

function normalizePathname(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

/** Pure auth guard: true only for the frozen sign-in routes. */
export function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.has(normalizePathname(pathname));
}

/** Pure route guard: auth paths never animate, in either direction. */
export function shouldTransition(from: string, to: string): boolean {
  return !isAuthPath(from) && !isAuthPath(to);
}

export function getRouteMeta(pathname: string): RouteMeta {
  const clean = normalizePathname(pathname);
  const match = ROUTES.find((route) => route.pattern.test(clean));
  return match ?? FALLBACK_ROUTE;
}

export interface NavigateOptions {
  replace?: boolean;
  /** `none` commits without a transition (auth guard, logout, session expiry). */
  motion?: RouteMotion;
}

export interface RouterContextValue {
  pathname: string;
  search: string;
  /** Key of the current history entry. */
  key: string;
  navigate: (to: string, options?: NavigateOptions) => void;
}

interface LocationState {
  pathname: string;
  search: string;
  key: string;
}

interface TapifyHistoryState {
  tapify: true;
  key: string;
  index: number;
  scrollY: number;
  focusKey: string | null;
}

interface ViewTransitionHandle {
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (
    callback: () => void | Promise<void>
  ) => ViewTransitionHandle;
};

type TransitionKind = 'forward' | 'back' | 'replace';

const ROUTE_FADE_ATTRIBUTE = 'data-route-fade';
const ROUTE_FADE_CLEANUP_MS = 240;
const TRANSITION_WATCHDOG_MS = 380;

const RouterContext = createContext<RouterContextValue | null>(null);
const RouteAnnouncementContext = createContext<string>('');

let keySeed = 0;

function createHistoryKey(): string {
  keySeed += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}-${keySeed}`;
  }
  return `${Date.now().toString(36)}-${keySeed}-${Math.random().toString(36).slice(2)}`;
}

function createHistoryEntry(scrollY: number, index = 0): TapifyHistoryState {
  return {
    tapify: true,
    key: createHistoryKey(),
    index,
    scrollY,
    focusKey: null,
  };
}

function isTapifyHistoryState(value: unknown): value is TapifyHistoryState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<TapifyHistoryState>;
  return (
    candidate.tapify === true &&
    typeof candidate.key === 'string' &&
    typeof candidate.index === 'number' &&
    typeof candidate.scrollY === 'number'
  );
}

function readHistoryEntry(): TapifyHistoryState | null {
  if (typeof window === 'undefined') return null;
  return isTapifyHistoryState(window.history.state) ? window.history.state : null;
}

function readFocusKey(): string | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return null;
  if (active === document.body || active === document.documentElement) return null;
  const keyed = active.closest<HTMLElement>('[data-focus-key]');
  const explicit = keyed?.dataset.focusKey ?? active.dataset.focusKey;
  if (explicit) return explicit;
  if (active.id) return `#${active.id}`;
  return null;
}

function isElementVisible(element: HTMLElement): boolean {
  if (!element.isConnected) return false;
  if (element.closest('.sr-only, .ui-sr-only')) return false;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return element.getClientRects().length > 0;
}

function findFocusTarget(key: string): HTMLElement | null {
  if (key.startsWith('#')) {
    const byId = document.getElementById(key.slice(1));
    if (byId instanceof HTMLElement && isElementVisible(byId)) return byId;
  }

  const keyed = Array.from(
    document.querySelectorAll<HTMLElement>('[data-focus-key]')
  );
  return (
    keyed.find(
      (element) =>
        element.dataset.focusKey === key && isElementVisible(element)
    ) ?? null
  );
}

function focusMainContent(): void {
  const main =
    document.getElementById('main-content') ?? document.querySelector('main');
  if (!(main instanceof HTMLElement)) return;
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  main.focus({ preventScroll: true });
}

function focusPageHeading(): void {
  const main =
    document.getElementById('main-content') ?? document.querySelector('main');
  const heading =
    main?.querySelector<HTMLElement>('h1') ??
    document.querySelector<HTMLElement>('h1');
  if (!heading || !isElementVisible(heading)) {
    focusMainContent();
    return;
  }
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

function startViewTransition(
  callback: () => void
): ViewTransitionHandle | null {
  const start = (document as ViewTransitionDocument).startViewTransition;
  if (typeof start !== 'function') return null;
  return start.call(document, callback);
}

function triggerRouteFallbackFade(): void {
  const main =
    document.getElementById('main-content') ?? document.querySelector('main');
  if (!(main instanceof HTMLElement)) return;

  // Re-apply the attribute so a rapid fallback navigation replays the fade.
  main.removeAttribute(ROUTE_FADE_ATTRIBUTE);
  void main.offsetHeight;
  main.setAttribute(ROUTE_FADE_ATTRIBUTE, 'fast');

  const clear = () => main.removeAttribute(ROUTE_FADE_ATTRIBUTE);
  main.addEventListener('animationend', clear, { once: true });
  window.setTimeout(clear, ROUTE_FADE_CLEANUP_MS);
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isDocumentRoute(pathname: string): boolean {
  return getRouteMeta(pathname).routeClass === 'public-document';
}

/**
 * The auth guard renders LoginPage at any protected path, so the pathname is
 * not enough to know that the frozen auth screen owns the current document.
 * Its id/class is the stable marker; never add a motion attribute while it is
 * on screen, including the post-login commit.
 */
function documentShowsAuthPage(): boolean {
  return (
    document.getElementById('auth-title') !== null ||
    document.querySelector('.auth-panel') !== null
  );
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<LocationState>(() => {
    const entry = readHistoryEntry();
    return {
      pathname: window.location.pathname,
      search: window.location.search,
      key: entry?.key ?? '',
    };
  });
  const [announcement, setAnnouncement] = useState('');

  const locationRef = useRef(location);
  const entryRef = useRef<TapifyHistoryState | null>(readHistoryEntry());
  const navigationIdRef = useRef(0);
  const activeTransitionRef = useRef<{
    id: number;
    transition: ViewTransitionHandle;
  } | null>(null);
  const announceTimersRef = useRef<{ show: number; clear: number } | null>(null);

  const updateEntry = useCallback(
    (patch: Partial<Pick<TapifyHistoryState, 'scrollY' | 'focusKey'>>) => {
      const current = entryRef.current;
      if (!current) return;
      // Only write to the entry the browser actually has active. A bfcache
      // restore or a backgrounded tab can briefly report another entry's state.
      const live = window.history.state;
      if (!isTapifyHistoryState(live) || live.key !== current.key) return;
      const next: TapifyHistoryState = { ...current, ...patch };
      entryRef.current = next;
      try {
        window.history.replaceState(next, '', window.location.href);
      } catch {
        // A replaceState can fail in sandboxed or restored documents; scroll
        // restoration then falls back to the top of the next page.
      }
    },
    []
  );

  const commitLocation = useCallback(
    (
      next: LocationState,
      entry: TapifyHistoryState,
      mode: 'push' | 'replace' | 'pop',
      scrollTop: number
    ) => {
      const href = next.pathname + next.search;

      if (mode === 'push') {
        window.history.pushState(entry, '', href);
      } else if (mode === 'replace') {
        window.history.replaceState(entry, '', href);
      } else {
        window.history.replaceState(
          { ...entry, scrollY: scrollTop },
          '',
          window.location.href
        );
      }

      const committedEntry: TapifyHistoryState = { ...entry, scrollY: scrollTop };
      entryRef.current = committedEntry;
      locationRef.current = next;

      try {
        flushSync(() => setLocation(next));
      } catch {
        // If a transition callback lands outside React's sync boundary, the
        // route must still commit; React will render it in the next batch.
        setLocation(next);
      }
      window.scrollTo({
        top: Math.max(0, scrollTop),
        behavior: 'instant' as ScrollBehavior,
      });
    },
    []
  );

  const announceRoute = useCallback((pathname: string) => {
    const meta = getRouteMeta(pathname);
    if (
      meta.routeClass !== 'admin' &&
      meta.routeClass !== 'portal' &&
      meta.routeClass !== 'public-app'
    ) {
      setAnnouncement('');
      return;
    }

    const heading =
      document
        .querySelector('#main-content h1, main h1')
        ?.textContent?.trim() ?? '';
    const usableHeading = /^loading\b/i.test(heading) ? '' : heading;
    const base = usableHeading || meta.title;
    const text = / page$/i.test(base) ? base : `${base} page`;

    const timers = announceTimersRef.current;
    if (timers) {
      window.clearTimeout(timers.show);
      window.clearTimeout(timers.clear);
    }

    setAnnouncement('');
    const show = window.setTimeout(() => {
      setAnnouncement(text);
      const clear = window.setTimeout(() => setAnnouncement(''), 1000);
      announceTimersRef.current = { show: 0, clear };
    }, 40);
    announceTimersRef.current = { show, clear: 0 };
  }, []);

  const completeNavigation = useCallback(
    (
      id: number,
      toPath: string,
      kind: TransitionKind,
      focusKey: string | null,
      restoreScroll = 0
    ) => {
      if (id !== navigationIdRef.current) return;
      if (isAuthPath(toPath)) return;

      // A route that opens a sheet/dialog on mount owns focus itself.
      const openDialog = document.querySelector(
        '[role="dialog"][aria-modal="true"]'
      );
      if (!openDialog) {
        if (kind === 'back') {
          const restored = focusKey ? findFocusTarget(focusKey) : null;
          if (restored) {
            restored.focus({ preventScroll: true });
          } else {
            focusMainContent();
          }
        } else {
          focusPageHeading();
        }
      }

      // The first restore in the update callback can clamp while the new page
      // is still shorter than the saved position. Retry once the route has
      // committed and focus has settled.
      if (kind === 'back' && restoreScroll > 0) {
        window.scrollTo({
          top: restoreScroll,
          behavior: 'instant' as ScrollBehavior,
        });
      }

      announceRoute(toPath);
    },
    [announceRoute]
  );

  const finishTransition = useCallback(
    (
      id: number,
      kind: TransitionKind,
      toPath: string,
      focusKey: string | null,
      restoreScroll = 0
    ) => {
      // A newer navigation owns the document, focus and announcer.
      if (id !== navigationIdRef.current) return;
      if (activeTransitionRef.current?.id === id) {
        activeTransitionRef.current = null;
      }
      if (document.documentElement.getAttribute('data-vt') === kind) {
        document.documentElement.removeAttribute('data-vt');
      }
      completeNavigation(id, toPath, kind, focusKey, restoreScroll);
    },
    [completeNavigation]
  );

  const navigate = useCallback(
    (to: string, options?: NavigateOptions) => {
      const url = new URL(to, window.location.origin);
      const fromPath = locationRef.current.pathname;
      const fromMeta = getRouteMeta(fromPath);
      const toMeta = getRouteMeta(url.pathname);
      const requestedMotion = options?.motion ?? toMeta.motion;
      const replace = Boolean(options?.replace);

      const id = ++navigationIdRef.current;

      // Save the outgoing entry at the moment of navigation. Read scrollY now:
      // Safari can change it when its toolbar collapses. Trust the live history
      // state over the ref if they disagree (bfcache/background restore).
      const liveEntry = readHistoryEntry();
      const base =
        liveEntry ??
        entryRef.current ??
        createHistoryEntry(window.scrollY);
      const saved: TapifyHistoryState = {
        ...base,
        scrollY: window.scrollY,
        focusKey: readFocusKey(),
      };
      entryRef.current = saved;
      try {
        window.history.replaceState(saved, '', window.location.href);
      } catch {
        // Ignore; the new entry below still carries the destination.
      }

      const nextEntry = createHistoryEntry(
        0,
        replace ? saved.index : saved.index + 1
      );
      const nextLocation: LocationState = {
        pathname: url.pathname,
        search: url.search,
        key: nextEntry.key,
      };

      const kind: TransitionKind = replace ? 'replace' : 'forward';
      const allowed =
        requestedMotion !== 'none' &&
        shouldTransition(fromPath, url.pathname) &&
        fromMeta.routeClass !== 'public-document' &&
        !isDocumentRoute(url.pathname) &&
        !documentShowsAuthPage();
      const hidden = document.visibilityState === 'hidden';
      const reduced = prefersReducedMotion();
      const ongoing = activeTransitionRef.current;

      let committed = false;
      const commit = () => {
        if (committed || id !== navigationIdRef.current) return;
        committed = true;
        commitLocation(nextLocation, nextEntry, replace ? 'replace' : 'push', 0);
      };

      const settle = () => {
        completeNavigation(id, url.pathname, kind, null);
      };

      const commitWithoutTransition = (fade: boolean) => {
        commit();
        if (fade) triggerRouteFallbackFade();
        settle();
      };

      if (!allowed) {
        commitWithoutTransition(false);
        return;
      }

      if (ongoing) {
        // A second navigation wins. Skip the running snapshot and commit the
        // latest route immediately; never queue transitions.
        try {
          ongoing.transition.skipTransition();
        } catch {
          // The transition may already be finished.
        }
        activeTransitionRef.current = null;
        document.documentElement.removeAttribute('data-vt');
        commitWithoutTransition(false);
        return;
      }

      if (hidden) {
        commitWithoutTransition(false);
        return;
      }

      if (reduced) {
        // The route still changes; no snapshot, no slide, no fade.
        commitWithoutTransition(false);
        return;
      }

      const transition = (() => {
        try {
          document.documentElement.setAttribute('data-vt', kind);
          return startViewTransition(commit);
        } catch {
          document.documentElement.removeAttribute('data-vt');
          return null;
        }
      })();

      if (!transition) {
        // No View Transitions API (or startViewTransition threw): commit now
        // and add the 160ms opacity-only fallback. The route is usable first.
        document.documentElement.removeAttribute('data-vt');
        commitWithoutTransition(!reduced);
        return;
      }

      activeTransitionRef.current = { id, transition };
      // A skipped transition rejects `ready`; it is an expected control path.
      void transition.ready.catch(() => undefined);
      let settled = false;
      let watchdog = 0;
      const finish = (forceSkip = false) => {
        if (settled) return;
        settled = true;
        if (watchdog !== 0) window.clearTimeout(watchdog);
        if (forceSkip) {
          // End the pseudo tree even if the browser's `finished` is delayed;
          // the route has committed and the overlay must not keep eating clicks.
          try {
            transition.skipTransition();
          } catch {
            // Already finished.
          }
        }
        finishTransition(id, kind, url.pathname, null);
      };
      // Start the watchdog only after the update callback has committed the
      // new route. A slow React render must not let focus land on the old page.
      const scheduleWatchdog = () => {
        if (settled) return;
        watchdog = window.setTimeout(
          () => finish(true),
          TRANSITION_WATCHDOG_MS
        );
      };
      transition.updateCallbackDone.then(scheduleWatchdog, scheduleWatchdog);
      transition.finished.then(
        () => finish(false),
        () => finish(false)
      );
    },
    [commitLocation, completeNavigation, finishTransition]
  );

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    const existing = entryRef.current;
    if (!existing) {
      const entry = createHistoryEntry(window.scrollY);
      entryRef.current = entry;
      window.history.replaceState(entry, '', window.location.href);
      locationRef.current = { ...locationRef.current, key: entry.key };
      setLocation((previous) =>
        previous.key ? previous : { ...previous, key: entry.key }
      );
    } else if (!isTapifyHistoryState(window.history.state)) {
      window.history.replaceState(existing, '', window.location.href);
    }

    const onPopState = (event: PopStateEvent) => {
      const fromPath = locationRef.current.pathname;
      const fromMeta = getRouteMeta(fromPath);
      const toPath = window.location.pathname;
      const toMeta = getRouteMeta(toPath);
      const target = isTapifyHistoryState(event.state)
        ? event.state
        : createHistoryEntry(0);
      const id = ++navigationIdRef.current;

      // Attach router state to entries that predate this app load.
      try {
        window.history.replaceState(target, '', window.location.href);
      } catch {
        // Ignore; scroll/focus restoration still uses the in-memory target.
      }

      entryRef.current = target;
      const nextLocation: LocationState = {
        pathname: window.location.pathname,
        search: window.location.search,
        key: target.key,
      };
      locationRef.current = nextLocation;

      const scrollTop = Number.isFinite(target.scrollY) ? target.scrollY : 0;
      const allowed =
        shouldTransition(fromPath, toPath) &&
        fromMeta.routeClass !== 'public-document' &&
        toMeta.routeClass !== 'public-document' &&
        !documentShowsAuthPage();
      const reduced = prefersReducedMotion();
      const hidden = document.visibilityState === 'hidden';
      const ongoing = activeTransitionRef.current;

      let committed = false;
      const commit = () => {
        if (committed || id !== navigationIdRef.current) return;
        committed = true;
        commitLocation(nextLocation, target, 'pop', scrollTop);
      };

      const settle = () => {
        completeNavigation(id, toPath, 'back', target.focusKey, scrollTop);
      };

      if (!allowed) {
        commit();
        settle();
        return;
      }

      if (ongoing) {
        try {
          ongoing.transition.skipTransition();
        } catch {
          // The transition may already be finished.
        }
        activeTransitionRef.current = null;
        document.documentElement.removeAttribute('data-vt');
        commit();
        settle();
        return;
      }

      if (hidden) {
        commit();
        settle();
        return;
      }

      if (reduced) {
        commit();
        settle();
        return;
      }

      const transition = (() => {
        try {
          document.documentElement.setAttribute('data-vt', 'back');
          return startViewTransition(commit);
        } catch {
          document.documentElement.removeAttribute('data-vt');
          return null;
        }
      })();

      if (!transition) {
        document.documentElement.removeAttribute('data-vt');
        commit();
        if (!reduced) triggerRouteFallbackFade();
        settle();
        return;
      }

      activeTransitionRef.current = { id, transition };
      void transition.ready.catch(() => undefined);
      let settled = false;
      let watchdog = 0;
      const finish = (forceSkip = false) => {
        if (settled) return;
        settled = true;
        if (watchdog !== 0) window.clearTimeout(watchdog);
        if (forceSkip) {
          try {
            transition.skipTransition();
          } catch {
            // Already finished.
          }
        }
        finishTransition(id, 'back', toPath, target.focusKey, scrollTop);
      };
      const scheduleWatchdog = () => {
        if (settled) return;
        watchdog = window.setTimeout(
          () => finish(true),
          TRANSITION_WATCHDOG_MS
        );
      };
      transition.updateCallbackDone.then(scheduleWatchdog, scheduleWatchdog);
      transition.finished.then(
        () => finish(false),
        () => finish(false)
      );
    };

    let savedScrollFrame = 0;
    const onScroll = () => {
      if (savedScrollFrame !== 0) return;
      const entryKey = entryRef.current?.key;
      savedScrollFrame = window.requestAnimationFrame(() => {
        savedScrollFrame = 0;
        if (!entryKey || entryRef.current?.key !== entryKey) return;
        updateEntry({ scrollY: window.scrollY });
      });
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('scroll', onScroll);
      if (savedScrollFrame !== 0) {
        window.cancelAnimationFrame(savedScrollFrame);
      }
    };
  }, [commitLocation, completeNavigation, finishTransition, updateEntry]);

  useEffect(
    () => () => {
      const timers = announceTimersRef.current;
      if (!timers) return;
      window.clearTimeout(timers.show);
      window.clearTimeout(timers.clear);
    },
    []
  );

  const routerValue = useMemo<RouterContextValue>(
    () => ({
      pathname: location.pathname,
      search: location.search,
      key: location.key,
      navigate,
    }),
    [location.pathname, location.search, location.key, navigate]
  );

  return (
    <RouterContext.Provider value={routerValue}>
      <RouteAnnouncementContext.Provider value={announcement}>
        {children}
      </RouteAnnouncementContext.Provider>
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}

/** Text for the persistent shell's polite route live region. */
export function useRouteAnnouncement(): string {
  return useContext(RouteAnnouncementContext);
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
  replace?: boolean;
}

export function Link({ to, onClick, replace, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to, replace ? { replace: true } : undefined);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
