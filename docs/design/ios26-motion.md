# Tapify — iOS 26 Motion System

**Status:** design specification, not implemented  
**Branch:** `feat/ios26-ui-kit`  
**Date:** 2026-12-03  
**Scope:** every route except `/login` and `/portal/login`  
**Owner of this document:** motion system research; application code is owned by the UI kit workstream

This document defines the motion language, exact tokens, page-transition architecture, shared-element
behavior, sheet/dialog behavior, control feedback, data motion, per-page briefs, accessibility,
performance limits, verification, and file ownership for the Tapify iOS 26 redesign.

It is a specification, not a code change. Nothing in this document has been applied to the app.

**Companion documents:**

- `docs/design/ios26-direction.md` — the product direction and the non-negotiable motion list.
- `docs/design/ios26-ui-kit.md` — the iOS 26 UI kit audit: geometry, materials, component sizes, and
  the licensing boundary. It explicitly found no motion tokens; this document supplies them.
- `docs/design/ios26-page-map.md` — page ownership and per-page motion requests.
- `docs/design/ios26-foundation-briefs.md`, `ios26-page-briefs.md`, `ios26-verification.md` — the
  foundation, page, and QA briefs that consume this system.

Where the UI kit and this document meet: the kit supplies shape and size (sheet radius, tab-bar
geometry, control metrics); this document supplies timing, easing, distance, and behavior. If a
geometry choice changes (for example a 38px kit radius or a floating 62px tab bar), the motion values
stay the same; only the element's box changes.

## How to read the claims

| Tag | Meaning |
|---|---|
| **[Repo]** | Observed in the current repository (router, components, CSS). |
| **[HIG]** | Stated by Apple Human Interface Guidelines, WWDC sessions, or Apple documentation. |
| **[Measured]** | A number published by a third party that measured Apple's frameworks; treated as evidence, not as an Apple-published token. |
| **[Inference]** | A Tapify decision derived from Apple behavior, the installed skills, or platform constraints. It is not an Apple-published value. |
| **[Proposed]** | A decision this document makes for Tapify. Implement it as written unless a later decision record replaces it. |
| **[Not yet verified]** | A check that must run after implementation; this document does not claim it has run. |

**Relationship to `DESIGN.md`.** The current `DESIGN.md` says: “Motion is feedback only: transforms
and opacity, 120–260ms for most feedback, 420ms maximum. No animated layout properties, no page or
block entrance animations.” That rule remains true for content blocks and most controls. This
document adds three things the redesign requires: route transitions, floating-chrome motion (sheets,
menus, toasts), and data-arrival motion. A route transition is navigation continuity, not a block
entrance; the public profile's single authored entrance (§9.11) is the one public-page exception.
The document still forbids block entrance choreography on page load and keeps every timed animation
at or under 420ms; the one exception is the user-driven drag settle described in §5.3.

**Auth is out of scope.** `/login` and `/portal/login` keep their current design and behavior. The
router must skip view transitions for those paths, and no motion class or `view-transition-name` may
be applied to the login page. See §3.2 and §13.

---

## 1. Motion principles and hierarchy

### 1.1 Thesis: paper, hand, glass

Tapify is a grouped workspace: opaque content surfaces, ink, one teal data signal, and floating glass
chrome. That world gives the motion language its three materials. “Paper” here means the content
plane, not the retired warm-paper skin.

| Material | What it is | How it moves |
|---|---|---|
| **Paper** | Page content: headings, grouped panels, tables, charts, forms, KPI cells, content surfaces | **It does not perform.** It is placed, replaced, or crossfaded. No entrance choreography, no hover lift, no scale. |
| **Hand** | Controls under the pointer or finger: buttons, rows, switches, checkboxes, segmented controls, tabs | **Immediate feedback.** 120–200ms, one transform at most, no bounce. It should feel like a physical key, not an animation. |
| **Glass** | Floating chrome only: the inset sidebar, top bar when scrolled, bottom tab bar, sheets, dialogs, drawers, menus, toasts | **The only layer allowed depth.** It may rise, settle, slide, and scale from 0.98. It never carries content. |

This is the load-bearing rule of the system:

> **Paper stays still. The hand answers. Glass floats.**

A second rule follows from it: **if nothing changed, nothing moves.** Motion is a consequence of a
state change, a spatial relationship, or a direct gesture. It is never an entrance for its own sake.

### 1.2 Tone and personality

| Axis | Choice | Why |
|---|---|---|
| Calm ↔ kinetic | **Calm, with precise acceleration** | A dashboard is worked in, not watched. Calm is the baseline; precision is the character. |
| Soft ↔ sharp | **Sharp** | The product is an instrument. Rounded shapes come from iOS 26 geometry, not from elastic motion. |
| Personality | **Corporate with Premium restraint** | Enter 160–240ms, panels 240–360ms, no overshoot beyond ~1%, no elastic. |

`[Inference]` Apple's Liquid Glass motion is fluid and responsive to touch, but Apple explicitly says
to make motion optional and to avoid motion on frequent UI interactions. A literal translation of
liquid morphing into a data dashboard would be wrong: it would compete with the data and cost frames.
Tapify translates the *behavior* — materialize, settle, respond — not the *spectacle*.

### 1.3 Motion hierarchy

| Level | Name | What belongs here | Budget |
|---|---|---|---|
| **0** | Still | Page layout, headings, tables at rest, charts at rest, the content plane, the sidebar width, the login page | No animation, ever |
| **1** | Feedback | Button press, hover, focus ring, switch, checkbox, row selection, tab/segmented selection | 120-200ms, one transform, no layout |
| **2** | Continuity | Route transition, sheet/dialog open/close, shared QR element, sidebar slide-over | 160–360ms, one hero + fade supports |
| **3** | Data arrival | KPI count/odometer, bar reveal, list insertion, skeleton crossfade, toast | 160–420ms, capped stagger |
| **4** | Signature | QR card lift (shared element), redirect-route trace | Once per action/screen, 360–420ms |

**Rule:** never run a Level 2, 3, and 4 gesture at the same time. A page transition owns the frame;
data animations wait until `transition.finished`. A sheet owns the frame; toasts wait or stack after.

### 1.4 What never moves

- Page content on load: no fade-up sections, no staggered panels, no chart draw-in before data. Bars
  reveal once when data arrives, not on the empty first paint. The one exception is the public
  profile's single authored entrance (§9.11).
- The sidebar width, the content plane, the top-bar height, the bottom-nav height.
- Table rows on hover (color only), cards on hover (border/background only, no lift).
- Typography, gridlines, axis labels, the brand mark.
- The login page: no route transition, no motion tokens, no shared element.
- Anything whose only purpose is decoration: no parallax, no floating blobs, no pulsing dots, no
  shimmer gradients, no auto-playing carousels, no scroll hijacking.

### 1.5 How many things move at once

| Moment | Maximum moving elements | Notes |
|---|---|---|
| Button press | 1 | The button transform; color may change at the same time |
| Segmented/tab change | 2 | The thumb/indicator transform + label color |
| Page transition | 3 | Old content snapshot, new content snapshot, one shared element |
| Sheet open | 3 | Panel, scrim, optional background surface at 0.985 scale |
| KPI arrival | 1 number group | Up to 4 digit columns, one gesture |
| Chart reveal | 1 chart | Up to 14 bars in one stagger, gridlines static |
| List insertion | 6 rows + container | 40ms stagger, cap 200ms total |
| Toast | 1 card + stack reflow | Never animate the page behind it |

Hard ceiling: **8 animated elements at once**, and only one of them may be a moving transform larger
than 16px. The exceptions are the shared QR morph and a sheet/drawer's edge travel, both of which
are spatial and user-initiated. If a design needs more, it is a scene, not an app screen; cut it.

### 1.6 Signature moments

Tapify gets two, and only two.

1. **The card lift.** A QR preview thumbnail in the card list becomes the large preview in the
   inspector or detail page. It reads as lifting a printed card off the sheet. Implemented with the
   native View Transitions API; fallback is a normal drawer/detail entrance with a QR crossfade.
2. **The route trace.** On a successful activation, the `Card CODE → /q/CODE → destination` strip
   draws its 1px teal line once, left to right, 360ms, then stops. It is information: it shows the
   permanent address becoming live. It is not used on every page, and never loops.

A third “wow” moment would cancel the first two. Do not add one.

---

## 2. Exact tokens

All tokens live in `apps/web/src/styles/ios26-motion.css` and are consumed by component CSS. Scope them to
`[data-ui="ios26"]`, the same firewall the redesign already uses for its skin, so `/login` and
`/portal/login` never see a motion token. Do not hard-code a duration or easing in a component.

### 2.1 Duration scale

Base unit: **40ms**. Durations are multiples of 20ms, and most are multiples of 40ms.

| Token | Value | Use |
|---|---:|---|
| `--motion-instant` | `0ms` | State that must not animate: typing, keyboard repeat, live drag position |
| `--motion-press` | `120ms` | Pointer down / key down on a control |
| `--motion-hover` | `120ms` | Hover color, border, background |
| `--motion-fast` | `160ms` | Checkbox, small icon swap, focus-adjacent color, toast exit |
| `--motion-ui` | `200ms` | Menus, popovers, dialog enter, toast enter, tab label |
| `--motion-panel` | `240ms` | Segmented thumb, tab indicator, list reorder |
| `--motion-sheet-in` | `360ms` | Mobile bottom sheet / drawer enter |
| `--motion-sheet-out` | `240ms` | Mobile bottom sheet / drawer exit |
| `--motion-page-out` | `160ms` | Outgoing page snapshot |
| `--motion-page-in` | `240ms` | Incoming page snapshot |
| `--motion-shared` | `360ms` | QR shared-element morph |
| `--motion-chart` | `400ms` | Bar reveal |
| `--motion-data` | `320ms` | KPI odometer / count; plus 20ms digit stagger, total ≤400ms |
| `--motion-toast-in` | `200ms` | Toast entrance |
| `--motion-toast-out` | `160ms` | Toast exit |
| `--motion-skeleton` | `160ms` | Skeleton-to-content crossfade |

**Rule:** exit is ~70% of the matching entrance. The exceptions are the sheet (240/360 = 67%) and
the page (160/240 = 67%), both intentional.

### 2.2 Easing and springs

Apple does not publish a universal UI easing curve. The values below are Tapify's; the spring
constants that approximate iOS system behavior are marked `[Measured]`/`[Inference]`.

| Token | Value | Use |
|---|---|---|
| `--motion-ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entrances, press release, hover moves, anything arriving |
| `--motion-ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exits and dismissals only |
| `--motion-ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | A control that moves between two on-screen positions: segmented thumb, tab indicator, sidebar pill |
| `--motion-ease-sheet` | `cubic-bezier(0.32, 0.72, 0, 1)` | Sheets, drawers, menus, the shared QR morph |
| `--motion-ease-spring` | critically damped spring, see Appendix B | Drag release and any settle that must preserve gesture velocity |
| `--motion-ease-linear` | `linear` | Progress bars and indeterminate loaders only |

Only these five timed curves, plus `linear` for progress. A sixth timed curve must be justified in
a code comment and in the PR description.

**Why these curves**

- `0.22, 1, 0.36, 1` is a quint-out: it starts moving immediately and lands softly. It is the
  workhorse for UI under 400ms.
- `0.4, 0, 1, 1` is an ease-in for things leaving. It gets out of the way quickly.
- `0.65, 0, 0.35, 1` is a symmetric in-out for a control that travels between two positions; it has
  no overshoot, which matches an ink-first instrument.
- `0.32, 0.72, 0, 1` is the drawer/sheet curve used by iOS-style bottom sheets. It decelerates hard
  at the end, so a rising sheet feels weighted rather than springy.
- The spring is critically damped (no overshoot) or very lightly underdamped (≤1%). No elastic.

### 2.3 Distances, scales, opacity, stagger

| Token | Value | Use |
|---|---:|---|
| `--motion-distance-1` | `4px` | Exit drift, tiny icon shift |
| `--motion-distance-2` | `8px` | Menu enter, toast enter, row insertion |
| `--motion-distance-3` | `12px` | Dialog enter, panel shift |
| `--motion-distance-4` | `16px` | Maximum content travel |
| `--motion-distance-dialog` | `24px` | Desktop dialog rise |
| `--motion-scale-press` | `0.97` | Button press |
| `--motion-scale-press-sm` | `0.94` | Icon button press |
| `--motion-scale-enter` | `0.98` | Menu/dialog enter; never below 0.95 |
| `--motion-scale-exit` | `0.99` | Menu/dialog exit |
| `--motion-scale-drag` | `1.015` | Dragged card lift |
| `--motion-scale-surface` | `0.985` | Mobile surface behind a sheet; optional |
| `--motion-opacity-scrim` | `0.32` | Sheet/dialog scrim |
| `--motion-stagger` | `40ms` | List rows, chart bars; KPI digits use 20ms |
| `--motion-stagger-max` | `6` | Maximum staggered items |
| `--motion-stagger-total` | `200ms` | Hard cap on total stagger delay |
| `--motion-blur-nav` | `28px` | Top bar / bottom nav blur radius (matches `.ui-glass`) |
| `--motion-blur-overlay` | `24px` | Menu/popover/toast blur; sheets use the 40px `ui-glass-strong` |

**Distance rule:** content travels ≤16px. Sheets and drawers are the exception because their travel
is the spatial relationship (they come from the edge). A full-width page never slides horizontally.

**Scale rule:** nothing enters from `scale(0)`. Content never scales; only floating chrome may use
0.98. A press may use 0.97 on a button, never on a row or a card.

### 2.4 Semantic recipes

| Interaction | Property | Duration | Easing | Distance / scale |
|---|---|---|---|---|
| Button press down | `transform` | `--motion-press` | `--motion-ease-out` | `scale(0.97)` |
| Button release | `transform` | `--motion-fast` | `--motion-ease-out` | `scale(1)` |
| Hover color/border | `background-color`, `border-color`, `color` | `--motion-hover` | `ease` | none |
| Focus ring | `outline` | `0ms` | none | none (must be instant) |
| Switch knob | `transform` | `180ms` | `--motion-ease-out` | `translateX(22px)` |
| Checkbox check | `stroke-dashoffset` | `--motion-fast` | `--motion-ease-out` | draw |
| Segmented thumb | `transform` | `--motion-panel` | `--motion-ease-in-out` | `translateX` + `scaleX` |
| Sidebar active pill | `transform` | `--motion-panel` | `--motion-ease-in-out` | `translateY` |
| Menu/popover | `opacity`, `transform` | `--motion-ui` | `--motion-ease-out` | `translateY(8px) scale(0.98)` |
| Dialog | `opacity`, `transform` | `--motion-ui` | `--motion-ease-out` | `translateY(12px) scale(0.98)` |
| Mobile sheet | `transform` | `--motion-sheet-in` | `--motion-ease-sheet` | `translateY(100%)` |
| Desktop drawer | `transform` | `--motion-sheet-in` | `--motion-ease-sheet` | `translateX(100%)` |
| Page enter | `opacity` | `--motion-page-in` | `--motion-ease-out` | none |
| Page exit | `opacity` | `--motion-page-out` | `--motion-ease-in` | none |
| Shared QR | position/size snapshots | `--motion-shared` | `--motion-ease-sheet` | native morph |
| KPI odometer | `transform` | `--motion-data` | `--motion-ease-out` | digit strips |
| Chart bar | `transform: scaleY()` | `--motion-chart` | `--motion-ease-out` | 0→ratio |
| Toast enter | `opacity`, `transform` | `--motion-toast-in` | spring (see §2.5) | `translateY(8px)` |
| Toast exit | `opacity`, `transform` | `--motion-toast-out` | `--motion-ease-in` | `translateX(60px)` |
| Skeleton → content | `opacity` | `--motion-skeleton` | `--motion-ease-out` | none |

### 2.5 Spring constants for the Motion library

`framer-motion` is already a dependency (`apps/web/package.json`, used by `ToastStack`). Use these
constants only where a CSS transition cannot do the job: drag release, interruptible toast stacking,
and a sheet settle that inherits gesture velocity. Do not add another motion library.

| Name | Response | Damping ratio | Stiffness | Damping | Bounce | Use |
|---|---:|---:|---:|---:|---:|---|
| `SPRING.sheet` | 0.344s | 1.00 | 334 | 36.5 | 0 | Sheet settle after drag; no overshoot. Its visual settle may reach ~430ms; this is the one user-driven exception to the 420ms cap |
| `SPRING.snappy` | 0.35s | 0.85 | 322 | 30.5 | ~0.6% | Toast/stack, small glass settle |
| `SPRING.press` | 0.22s | 1.00 | 816 | 57.1 | 0 | Press release, if a CSS transition is not enough |
| `SPRING.toast` | — | — | 380 | 34 | — | Keep the current `ToastStack` spring |

`[Measured]` SwiftUI's named springs share a 0.5s response: `.smooth` is damping ratio 1.0,
`.snappy` is 0.85, `.bouncy` is 0.7. The UIKit default sheet spring (`UISpringTimingParameters()`)
is measured at a 0.344s response with damping ratio 1.0. `[Inference]` Tapify uses these as
reference points, not as a requirement to reproduce UIKit.

**Motion constants** (`apps/web/src/lib/motion.ts`):

```ts
export const SPRING = {
  sheet: { type: 'spring', stiffness: 334, damping: 36.5, mass: 1 },
  snappy: { type: 'spring', stiffness: 322, damping: 30.5, mass: 1 },
  press: { type: 'spring', stiffness: 816, damping: 57.1, mass: 1 },
} as const;
```

### 2.6 CSS token block (summary)

The complete block, including the reduced-motion and reduced-transparency overrides, is in
Appendix A. The core is:

```css
[data-ui="ios26"] {
  --motion-press: 120ms;
  --motion-hover: 120ms;
  --motion-fast: 160ms;
  --motion-ui: 200ms;
  --motion-panel: 240ms;
  --motion-sheet-in: 360ms;
  --motion-sheet-out: 240ms;
  --motion-page-out: 160ms;
  --motion-page-in: 240ms;
  --motion-shared: 360ms;
  --motion-chart: 400ms;
  --motion-data: 320ms;
  --motion-toast-in: 200ms;
  --motion-toast-out: 160ms;
  --motion-skeleton: 160ms;

  --motion-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --motion-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --motion-ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --motion-ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --motion-ease-spring: linear(/* see Appendix B */);

  --motion-distance-2: 8px;
  --motion-distance-4: 16px;
  --motion-scale-press: 0.97;
  --motion-scale-enter: 0.98;
  --motion-stagger: 40ms;
  --motion-stagger-total: 200ms;
  --motion-opacity-scrim: 0.32;
}
```

---

## 3. Page transitions

### 3.1 Route and transition model

`[Repo]` `apps/web/src/lib/router.tsx` is a 77-line custom router: React context, `pushState` /
`replaceState`, `popstate`, and `window.scrollTo({ top: 0, behavior: 'instant' })` on every
`navigate`. It has no route metadata, no scroll restoration, no focus management, and no transition
layer. `App.tsx` renders a separate `<AppShell>` element in every admin branch. React will usually
reuse the same component type at the same position, but the structure does not guarantee a persistent
shell; a route-table refactor is required before page transitions are reliable.

**Route classes**

| Class | Paths | Transition |
|---|---|---|
| `auth` | `/login`, `/portal/login` | **None.** Never start a view transition. Never set `view-transition-name`. No motion CSS targets these pages. |
| `admin` | `/admin`, `/admin/manage`, `/admin/clients`, `/admin/qr/new`, `/admin/qr/bulk`, `/admin/qr/:id` | Shell static; content crossfade; optional QR shared element |
| `portal` | `/portal` | Same as admin, but the portal shell is its own persistent shell; local section switches are not route transitions |
| `public-app` | `/activate/:code` | Content crossfade; success state owns the signature route trace |
| `public-document` | `/q/:code`, `/p/:code` | **No SPA transition.** These are server responses or server-rendered documents. `/q` is a 302 and must stay instant. `/p` is CSS-only. |

`[Proposed]` Add a route table in `App.tsx` (or a new `routes.tsx`) with this shape:

```ts
type RouteMotion = 'push' | 'replace' | 'none' | 'section';

interface RouteMeta {
  pattern: RegExp | string;
  auth?: boolean;
  motion: RouteMotion;
  shared?: 'qr';
  title: string;
}
```

The router reads metadata only for the `from` and `to` paths. It must not import page components or
auth state; the route table is the single source of truth for `auth`.

### 3.2 Auth-route exclusion

`[Proposed]` The router owns a pure function, testable without a DOM:

```ts
const AUTH_PATHS = new Set(['/login', '/portal/login']);

export function isAuthPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return AUTH_PATHS.has(clean);
}

export function shouldTransition(from: string, to: string): boolean {
  return !isAuthPath(from) && !isAuthPath(to);
}
```

Rules:

1. `navigate('/login')` and `navigate('/portal/login')` commit without a view transition.
2. Navigation *from* either auth path commits without a view transition. This covers the post-login
   redirect, logout, and the auth guard's `replace` calls.
3. `options.motion === 'none'` (auth guard, logout, session expiry) always commits without a
   transition, even on a non-auth path.
4. The CSS in `ios26-motion.css` is gated by `html[data-vt]`. The attribute is set only around an app
   transition and removed in `finally`. The login page therefore never sees the pseudo-element
   animations, even if a future bug starts a transition.
5. No `view-transition-name` is ever placed on the login form, its panel, its brand column, or its
   background. Do not add motion classes to `LoginPage.tsx` or `LoginPage.css`.
6. The login page's existing CSS and DOM are untouched. If the global reduced-motion blanket in
   `index.css` is replaced (see §10.1), verify `/login` visually before and after; that is a
   separate, explicitly reviewed change.

### 3.3 Native View Transitions architecture

`[HIG]`/`[Measured]` Same-document view transitions are Baseline as of October 2025: Chrome 111,
Safari 18, Firefox 144. `document.startViewTransition()` takes a callback (or an options object in
newer engines). The callback runs after the old state is snapshotted and before the new state is
snapshotted. `view-transition-name` must be unique among rendered elements; a duplicate makes
`ViewTransition.ready` reject and the whole transition is skipped. `[MDN]`

`[Proposed]` Use the callback form, not the options object, for the widest support. Carry the
transition kind in a `data-vt` attribute so CSS does not depend on view-transition types (Firefox
147 / Safari 18.2 for types).

**Router responsibilities**

1. Keep `pathname`, `search`, and a history `key` in React state.
2. On mount, set `history.scrollRestoration = 'manual'`. Without this, Chrome and Safari may restore
   scroll after the view-transition callback and override the router's restoration. Tapify owns
   scroll for SPA routes.
3. Store `{ tapify: true, key, index, scrollY, focusKey }` in `history.state`.
4. On `navigate(to, { replace, motion })`:
   - If `motion === 'none'` or `shouldTransition(from, to)` is false, commit synchronously.
   - Otherwise capture the current scroll position and focus key into the current history entry.
   - Set `document.documentElement.dataset.vt = kind` (`forward`, `back`, `replace`, `qr-open`,
     `qr-close`).
   - Call `document.startViewTransition(update)`.
   - `update` must synchronously commit React and restore/scroll:
     ```ts
     import { flushSync } from 'react-dom';

     let committed = false;
     const commit = () => {
       if (committed) return;
       committed = true;
       flushSync(() => setLocation(next));
       // For push/replace: scroll to 0. For pop: restore saved scrollY.
       window.scrollTo({ top: targetScroll, behavior: 'instant' });
       moveSharedElementName(); // optional, see §4
       // Focus is moved after `finished`, not here: focusing during the
       // snapshot can scroll the new page before the browser captures it.
     };
     ```
   - If `startViewTransition` is missing, or throws, or `document.visibilityState === 'hidden'`,
     call `commit()` directly. The `committed` guard makes a throw after `flushSync` safe. Never
     leave the app on the old route because a transition failed.
   - Keep the returned `ViewTransition`. If a second navigation starts before `finished`, call
     `current.skipTransition()` and commit the new route **without** a transition. Do not queue
     transitions; a fast double-click should feel instant, not choreographed.
   - In `finally`, delete `document.documentElement.dataset.vt` and clear shared-element names.
5. On `popstate`:
   - Read `history.state.scrollY` and `focusKey`.
   - Set `data-vt="back"`.
   - In the update callback, `flushSync` the new location, then `scrollTo` the saved position
     before the new snapshot is taken.
   - After `finished`, restore focus to `[data-focus-key="..."]` if it exists and is visible;
     otherwise focus the main content. Use `preventScroll: true`.
6. On the first mount, do not animate and do not focus. Initial load is not a navigation.

**Why `flushSync` matters.** React 19 batches state updates. If the router calls `setLocation(next)`
inside the view-transition callback without `flushSync`, React may not have painted the new route
when the browser takes the new snapshot. The result is a crossfade from the old page to the old page.
`flushSync` is appropriate here because this is an event-handler boundary, not a render phase.

**Why scroll happens inside the callback.** The browser snapshots the old state before the callback.
If the router scrolls to top in a layout effect after the transition starts, the new snapshot may
capture the old scroll position or a flash. Scroll inside the callback, immediately after
`flushSync`.

### 3.4 Persistent shell vs content

`[Repo]` The current `AppShell` contains the floating glass sidebar, sticky glass toolbar, grouped
content area, and mobile tab bar. `[Proposed]` Refactor the admin branches to one persistent layout:

```tsx
// shape, not code to write now
<AdminLayout>                 // AppShell, rendered once for all /admin routes
  <aside data-vt-sidebar>     // view-transition-name: app-sidebar
    <Sidebar />
  </aside>
  <header data-vt-topbar>     // view-transition-name: app-topbar
    <TopBar />
  </header>
  <main>                      // NOT named: it can be taller than the viewport
    <div data-vt-content>     // grouped content, NOT named
      {page}
    </div>
  </main>
  <nav data-vt-tabbar>        // view-transition-name: app-tabbar (mobile)
    <MobileTabBar />
  </nav>
</AdminLayout>
```

**Snapshot names**

| Element | `view-transition-name` | Animation |
|---|---|---|
| Desktop sidebar | `app-sidebar` | none (static) |
| Top bar | `app-topbar` | none (static) |
| Mobile tab bar | `app-tabbar` | none (static) |
| QR preview (when shared) | `qr-preview` | native morph, 360ms |
| Root (content + sheet + ground) | `root` | old fades out; new fades in |

**Why the content is not named.** A `view-transition-name` snapshots the element's whole border box.
The page content wrapper can be taller than the viewport (a long card table, a bulk preview grid), so
naming it can create a very large snapshot and a group-size animation that stretches the page. The
root snapshot is always viewport-sized and is the correct container for content. Lift only the
chrome out of it.

**Why the shell is lifted.** Naming the fixed/sticky chrome removes it from the root snapshot and
lets us freeze it with `animation: none`. The root snapshot then contains the content surfaces and
the canvas ground; because the surfaces and ground are drawn from the same tokens on both routes, the
only visible change is the content crossfade. The shell never shifts.

`[Proposed]` CSS:

```css
html[data-vt]::view-transition-old(app-sidebar),
html[data-vt]::view-transition-new(app-sidebar),
html[data-vt]::view-transition-old(app-topbar),
html[data-vt]::view-transition-new(app-topbar),
html[data-vt]::view-transition-old(app-tabbar),
html[data-vt]::view-transition-new(app-tabbar) { animation: none; }

html[data-vt]::view-transition-old(root) {
  animation: motion-page-out var(--motion-page-out) var(--motion-ease-in) both;
}
html[data-vt]::view-transition-new(root) {
  animation: motion-page-in var(--motion-page-in) var(--motion-ease-out) both;
}

@keyframes motion-page-out { to { opacity: 0; } }
@keyframes motion-page-in { from { opacity: 0; } }
```

**Why no translate on the route root.** The root snapshot is the whole viewport. Translating it down
8px exposes an 8px strip of canvas under the top bar because the chrome has been lifted out. A
crossfade is the correct route transition for a flat, data-first app; the depth and spatial joy come
from the shared QR element and the floating chrome, not from moving the page. This also keeps the
route transition outside the vestibular-trigger category.

**Cost warning:** every named element is a separate snapshot. The shell names are viewport-sized and
few; do not name cards, KPI cells, table rows, charts, individual panels, or the tall content
wrapper. `view-transition-name` is a transition tool, not a styling utility.

### 3.5 Scroll, focus, and route announcements

**Scroll**

- Push/replace: save current `scrollY` to the current history entry, then scroll to `0` inside the
  update callback. The old snapshot keeps the old scroll position; the new snapshot starts at the
  top.
- Pop: restore `history.state.scrollY` inside the update callback. If the state is missing, scroll
  to `0`.
- Use `behavior: 'instant'`. Never use smooth scrolling for route changes; it fights the transition
  and can make the new page arrive before the scroll settles.
- On iOS Safari, `window.scrollY` can be fractional and the toolbar changes the viewport. Read it
  immediately before the transition; do not cache it from a scroll listener.
- If a sheet is open during navigation, close it without animation first; do not let a modal persist
  into a new route.

**Focus**

- After `transition.finished`, focus the page's `h1` (preferred) or `main` with `tabindex="-1"`, using
  `preventScroll: true`. The `h1` must be present and visible; if it is `sr-only` during loading,
  focus `main`.
- On initial load, do not move focus.
- On back, restore the saved `focusKey` if it still exists and is not obscured; otherwise focus main.
- If the new route renders a dialog/sheet immediately (e.g., deep link to an inspector), focus the
  dialog and skip the page focus.
- Never focus an element inside the outgoing snapshot. The snapshot is not interactive.

**Announcement**

Add one polite live region in the persistent shell:

```html
<div id="route-announcer" role="status" aria-live="polite" class="sr-only"></div>
```

After the transition (or immediately on fallback), set its text to the new page title, e.g.
“Cards page”. Clear it after 1s to allow the same title to be announced again. Do not announce on
initial load.

**Reduced motion**

- The route commits immediately with no crossfade, matching §3.6. There is no translate.
- Shared elements are skipped: the QR appears at its destination size.
- Scroll restoration and focus behavior are unchanged.

### 3.6 Fallback for unsupported browsers

`[Proposed]` Three levels:

1. **Native view transition available** (and not reduced motion): full transition.
2. **No `document.startViewTransition`**: commit synchronously; add `data-route-fade` to the content
   container for a 160ms opacity-only fade. No transform, no shared element. Remove the attribute on
   `animationend` or after 200ms.
3. **Reduced motion, hidden tab, or `motion: 'none'`**: commit synchronously with no fade.

The fallback must not delay the route change. The new page is usable immediately; the fade is
decoration on top, never a gate.

### 3.7 Edge cases and guards

| Case | Behavior |
|---|---|
| Double navigation within 150ms | `skipTransition()` on the running transition; commit the second route without animation |
| `startViewTransition` throws | Catch, commit without transition; log once in dev |
| Duplicate `view-transition-name` | Never happens by construction: fixed names, one shared element, cleanup in `finally` |
| `document.visibilityState === 'hidden'` | Skip the transition; commit synchronously |
| A sheet/dialog is open | Close it first (no animation), then navigate |
| Route is `/q/:code` | No SPA transition; server 302 must not wait for animation |
| Route is `/p/:code` | Separate document; no SPA transition; CSS-only motion |
| Route is `/login` or `/portal/login` | No transition, no shared element, no motion class |
| Data is still loading | Transition the shell/content; skeleton is part of the new page. Do not wait for data |
| Theme switches during a transition | Do not start a route transition while the theme is animating; theme change is a 160ms color transition, not a VT |
| Browser back during a transition | Skip current; restore scroll/focus for the back entry |

---

## 4. Shared-element transition: QR preview

### 4.1 When it runs

`[Proposed]` The QR shared element runs only when all of these are true:

- The source is a QR thumbnail in `/admin/manage`, `/admin` recent cards, `/admin/qr/new` preview,
  or `/portal` card list. The redesign may add a 40–48px QR thumbnail to a row; if a row has no QR
  image, the card-code tile is the source. Do not generate a QR only to animate it.
- The destination is the QR inspector drawer or `/admin/qr/:id` / `/portal` inspector.
- The source is at least 25% visible in the viewport.
- The destination QR image is present and has decoded, or can decode within 120ms. If the detail
  fetch or QR render is async, prefetch on row hover/focus/pointerdown and cache the preview; if the
  cache is still empty when the user clicks, skip the shared element and use the normal drawer
  entrance. Do not delay opening the drawer to wait for a morph.
- `document.startViewTransition` exists and reduced motion is off.
- No other transition is running and no modal is open.
- The destination is not `/login` or `/portal/login` (never).

For the route case (`/admin/manage` → `/admin/qr/:id`), the source thumbnail and the detail
`QrPreviewCard` both carry the QR image. For the drawer case, the source thumbnail and the drawer
preview both carry it.

### 4.2 Stable implementation

Use one fixed name, `qr-preview`. Only one element may carry it at a time. Do not generate a name per
card; that creates uniqueness bugs and makes cleanup harder.

**Warm the target first.** The destination often needs a fetch and a QR render. Before the click:

- On row `pointerenter`, `focus`, and `pointerdown`, call the same detail/preview loader and store the
  result in a small `Map<qrId, preview>` cache.
- The drawer/detail reads the cache synchronously on first render. If the cache is cold, it renders a
  skeleton and the shared element is skipped; the drawer opens normally.
- Do not block the click on the prefetch. The cache is an optimization, not a requirement.
- Clear the cache when the card is updated (destination, status, label) so the preview is never
  stale.
- The shared target must be a plain `<img>` of the cached preview, not `Generate`'s canvas. `Generate`
  is an animated reveal; a canvas target can be blank at snapshot time. Put the plain image on top
  for the morph, then hand off to `Generate` (or keep the image) after `finished`.

This is what makes the morph stable: the destination QR exists in the first post-update frame, so the
browser can snapshot it. A shared element that waits on a network request or a canvas paint will
always be flaky.

**Open (list → inspector/detail)**

1. Find the source element: `[data-qr-source="<code>"]`. It must contain or be the QR image.
2. If another element already has `qr-preview`, clear it first.
3. Set `source.style.viewTransitionName = 'qr-preview'`. Do not set it in render.
4. Set `document.documentElement.dataset.vt = 'qr-open'`.
5. Start the transition:
   ```ts
   const vt = document.startViewTransition(async () => {
     flushSync(() => openInspector(qrId));

     // The source may still be mounted behind the scrim. Remove its name so the
     // target is the only element carrying qr-preview.
     source.style.viewTransitionName = '';

     const target = document.querySelector('[data-qr-target="<code>"]');
     if (!target) return;

     const img = target.querySelector('img');
     const decoded = img
       ? await Promise.race([
           img.decode().then(() => true).catch(() => false),
           new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 120)),
         ])
       : true;

     if (decoded) target.style.viewTransitionName = 'qr-preview';
   });
   ```
6. `await vt.finished` in a `finally` block; clear both names and delete `data-vt`.
7. If the target never got the name (decode failed, target missing), the transition still runs as a
   normal content crossfade. That is the safe fallback.

**Close (inspector/detail → list)**

1. Only run if the source row still exists and is visible in the viewport. If the list was filtered,
   re-fetched, or scrolled away, skip the shared element and use the normal drawer exit.
2. Set the target preview's name to `qr-preview`.
3. Set `data-vt="qr-close"`.
4. In the update callback, `flushSync` the close, then move the name to the source row, then clear the
   target's name.
5. Await `finished`; clear names; restore focus to the row that opened the inspector.

**Route case**

- On `Link` click to `/admin/qr/:id`, the router can carry an optional `shared` descriptor:
  `{ name: 'qr-preview', source: code }`.
- The router sets the name on the source **before** `startViewTransition`, and the destination page
  claims it in a layout effect after mount. Because the router callback must not await React effects,
  the destination page should expose a `data-qr-target` node synchronously on first render; the router
  can assign the name immediately after `flushSync`.
- If the destination QR is generated asynchronously (data URL), wait for `img.decode()` with the
  120ms cap. If it misses, skip the name; the page still transitions.

### 4.3 CSS

```css
html[data-vt='qr-open']::view-transition-group(qr-preview),
html[data-vt='qr-close']::view-transition-group(qr-preview) {
  animation-duration: var(--motion-shared);
  animation-timing-function: var(--motion-ease-sheet);
}

html[data-vt='qr-open']::view-transition-old(qr-preview),
html[data-vt='qr-open']::view-transition-new(qr-preview),
html[data-vt='qr-close']::view-transition-old(qr-preview),
html[data-vt='qr-close']::view-transition-new(qr-preview) {
  height: 100%;
  object-fit: contain;
  background: var(--surface);
}

html[data-vt='qr-open']::view-transition-image-pair(qr-preview),
html[data-vt='qr-close']::view-transition-image-pair(qr-preview) {
  border-radius: var(--radius-card);
  overflow: clip;
}
```

- Use `object-fit: contain`, not `cover`, so QR modules are never cropped.
- Both source and target use the same 8px radius (`--radius-card`) and a white surface. The image
  pair's radius does not animate; a radius jump is more noticeable than a constant radius.
- Do not animate a blur or a shadow on the snapshot. The morph is position/size + crossfade.

### 4.4 Fallback

- No View Transitions: the drawer slides in (320ms `--motion-ease-sheet`); the QR image inside
  crossfades from the old preview to the new one over 160ms. No morph.
- Reduced motion: the drawer fades in 120ms; the QR appears at its final size. No slide, no morph.
- Target decode fails: skip the name; the normal content transition runs. The user sees the drawer
  open with the QR already in place.
- Source is off-screen: skip the shared element. Do not scroll the list to find it; that would be a
  second, competing motion.

### 4.5 Failure modes to design out

| Failure | Cause | Prevention |
|---|---|---|
| Whole transition skipped | Two elements with `qr-preview` | Clear any existing name before assigning; one fixed name |
| QR blurred for the whole morph | Low-resolution source snapshot | Render the target at ≥560px wide; use the same image source; accept a short blur only during the morph |
| QR cropped | `object-fit: cover` and non-square box | `contain` + square aspect ratio |
| Blank target snapshot | Data URL not decoded | `img.decode()` with 120ms cap; skip name on timeout |
| Name stuck after close | Exception before cleanup | `try/finally` around `finished`; clear in `finally` |
| Focus lost after morph | Drawer removed before focus return | Store trigger; focus it after `finished`, fallback to main |
| Double transition on double-click | Two `startViewTransition` calls | `skipTransition()` + commit second without animation |

---

## 5. Sheets and dialogs

`[Repo]` There are three separate implementations today: `QrInspectorDrawer.tsx`,
`DeleteQrDialog.tsx`, and `TemplateDownloadModal.tsx`, plus a mobile menu in `AppShell.tsx`. They
duplicate scrim, Escape, and panel markup. `[Proposed]` Replace their internals with one `IosSheet`
primitive. Keep the public props so pages do not change their data logic.

### 5.1 Anatomy

| Part | Spec |
|---|---|
| Scrim | `position: fixed; inset: 0; background: rgb(0 0 0 / var(--motion-opacity-scrim));` no blur |
| Panel - mobile bottom sheet | `position: fixed; inset-inline: 0; bottom: 0; max-height: 92dvh; border-radius: 34px 34px 0 0; padding-bottom: calc(16px + env(safe-area-inset-bottom));` |
| Panel — desktop dialog | centered, `max-width: 440px`, `border-radius: 20px`, `max-height: 86dvh`, 24px padding |
| Panel — desktop drawer | right edge, `width: 440px`, full height, `border-left: 1px solid var(--line)`, no radius on the outer edge |
| Grabber | 36×5px, radius 999px, `--line-strong`, 44px hit area, only on a draggable mobile sheet |
| Title row | sticky inside the panel, 56px, title + close button (44×44), border-bottom 1px `--line` |
| Body | scrolls independently; `overscroll-behavior: contain`; `-webkit-overflow-scrolling: touch` |
| Footer | sticky bottom, safe-area padding; primary action right, secondary left |

### 5.2 Enter and exit

| Variant | Enter | Exit |
|---|---|---|
| Mobile bottom sheet | `translateY(100%) → 0`, 360ms `--motion-ease-sheet`; scrim 0→0.32, 200ms | `0 → translateY(100%)`, 240ms `--motion-ease-in`; scrim 0.32→0, 160ms |
| Desktop dialog | `opacity 0→1`, `translateY(12px)→0`, `scale(0.98)→1`, 200ms `--motion-ease-out`; scrim 160ms | `opacity 1→0`, `translateY(0→4px)`, 160ms `--motion-ease-in`; scrim 160ms |
| Desktop drawer | `translateX(100%)→0`, 360ms `--motion-ease-sheet`; scrim 0→0.24, 200ms | `0→translateX(100%)`, 240ms `--motion-ease-in`; scrim 160ms |
| Mobile menu (sidebar) | `translateX(-100%)→0`, 320ms `--motion-ease-sheet`; scrim 200ms | reverse, 200ms |

`[Repo]` The current `ios26.css` uses a 260ms `ui-sheet-up` for the mobile navigation sheet. That
is a one-off; either promote it to the 320ms sheet token or keep 260ms if the shorter sheet tests
better. Do not keep two sheet durations in the system.

- The sheet radius comes from the direction: 34px top on mobile, 20px on desktop. The iOS 26
  reference kit measured a 38px top radius; the product mapping chose 34px. Do not animate the radius
  during a transition; the enter/exit and drag math are independent of it.
- The sheet entrance may be a Motion spring (`SPRING.sheet`) instead of the CSS curve. If it is, the
  spring is the same 360ms perceptual duration and no overshoot; do not mix a spring entrance with a
  cubic-bezier exit in a way that changes the settle point. The CSS curve is the no-JS approximation.
- The panel starts at its final size. Do not animate `height`, `max-height`, `width`, or `top`.
- If the sheet has detents, animate `translateY` between detents; never animate the panel's height.
- On close, keep the panel mounted until the exit finishes (or use `@starting-style` +
  `transition-behavior: allow-discrete`). Remove it after `transitionend` / WAAPI `finished`.
- During exit, the scrim gets `pointer-events: none` and `aria-hidden="true"` on the panel.
- Do not animate `backdrop-filter` on the panel. If the panel is glass, it has a static blur; the
  entrance animates transform and opacity only.

`[HIG]` On iOS, people expect to swipe a sheet down to dismiss it. On iPad, the page/form sheet is
centered over a dimmed background. `[Inference]` Tapify uses a bottom sheet on phones, a centered
dialog for short confirmations, and a right drawer for the QR inspector on desktop.

### 5.3 Drag-to-dismiss math

Only the mobile bottom sheet is draggable by its body/header. A dialog and a desktop drawer are not.

| Constant | Value |
|---|---:|
| Drag start threshold | `6px` vertical movement; below this, a tap passes through |
| Axis lock | vertical; if horizontal movement exceeds vertical by 1.5×, cancel drag |
| Dismiss distance | `min(0.35 × sheetHeight, 160px)` |
| Dismiss velocity | `0.55 px/ms` downward, measured over the last 100ms |
| Dismiss on velocity | Yes, even below the distance threshold, if velocity > 0.55 |
| Settle if neither | Spring to `translateY(0)` with release velocity |
| Rubber band past full height | `0.2 ×` over-drag |
| Scrim opacity while dragging | `0.32 × (1 - progress)` clamped 0–0.32 |
| Max drag before dismissal animation | 100% of sheet height |

**Pointer logic**

1. `pointerdown` on the grabber or the panel header. Record `startY`, `startTime`, `lastY`,
   `lastTime`, `velocity = 0`.
2. Do not capture the pointer until movement passes 6px. A tap on Cancel/Done must work.
3. On `pointermove`, if the panel's scroll container is at `scrollTop > 0`, do not drag the sheet;
   let the content scroll. At `scrollTop === 0`, dragging down moves the sheet.
4. Apply `transform: translateY(max(0, dy))` directly via a ref, not React state. Cache the rect at
   drag start; do not read layout per move.
5. On `pointerup`, compute velocity from the last 100ms. If `dy > distance || velocity > 0.55`,
   dismiss; else settle to 0.
6. Dismiss animation starts at the release velocity, not zero. Use the Motion `SPRING.sheet` (or a
   WAAPI spring approximation) so the finger-to-animation handoff has no seam.
7. Under reduced motion, the drag still follows the finger (the user is causing it), but release
   snaps to the end state without an inertial settle.

**Velocity trap:** do not use `event.movementY`; it is inconsistent across browsers. Use the
difference between consecutive `clientY` samples and the timestamps from `performance.now()`.

### 5.4 Focus, Escape, and safe areas

- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` pointing at the title, optional
  `aria-describedby`.
- On open: focus the first meaningful control. Priority: `[autofocus]` → the close button → the
  first focusable field. Do not focus the panel container.
- Trap focus inside the panel: Tab/Shift+Tab loop. Prefer `inert` on the app root and the portal
  root's siblings over a manual trap; `inert` also blocks pointer and screen-reader access.
- Escape closes the topmost sheet. If a confirmation is open inside it, Escape cancels the
  confirmation first, not the sheet.
- Return focus to the element that opened the sheet. If it no longer exists, focus the page `h1` or
  `main`.
- Clicking the scrim closes only if the sheet is dismissible. A destructive confirmation or an
  unsaved form must set `dismissible={false}` and show an explicit Cancel.
- Safe areas: bottom padding `calc(16px + env(safe-area-inset-bottom))`; top padding
  `calc(12px + env(safe-area-inset-top))` for a full-height sheet; the grabber sits below the top
  safe area.
- Scroll lock: `overflow: hidden` on `html`/`body`; compensate the scrollbar with
  `padding-right: var(--scrollbar-width)`. On iOS, use `position: fixed; top: -scrollY; width: 100%`
  and restore on close. Do not animate the body.
- One sheet at a time. If an action inside the inspector needs confirmation, show an inline
  confirmation panel inside the inspector, not a second modal. `[HIG]` says to display one sheet at
  a time from the main interface.

### 5.5 Desktop vs mobile

| Viewport | Inspector | Delete confirmation | Download/template picker |
|---|---|---|---|
| `< 768px` | Full-height bottom sheet, 92dvh, drag handle | Bottom sheet, compact, `dismissible={false}` | Bottom sheet, scrollable |
| `≥ 768px` | Right drawer, 440px, scrim 0.24 | Centered dialog, 440px, scrim 0.32 | Centered dialog, 520px, scrim 0.32 |

The same `IosSheet` component renders both; CSS decides the variant. Do not branch in page code on
`window.innerWidth`; use a media query or a `useMediaQuery` hook only for behavior that CSS cannot
express (e.g., which element gets initial focus).

### 5.6 Reduced motion and reduced transparency

- Reduced motion: no slide, no scale. The panel fades in/out over 120ms; the scrim fades over 120ms.
  The sheet is immediately at its final position. Drag still follows the finger; release snaps.
- Reduced transparency: the panel and scrim become opaque surfaces. The scrim stays for modality but
  is a solid `rgb(0 0 0 / 0.32)`; the panel becomes `--surface` with a 1px `--line-strong` border and
  no `backdrop-filter`. Do not rely on translucency to separate the panel from the page.
- Forced colors: `background: Canvas; color: CanvasText; border: 1px solid CanvasText;` and no
  shadow. The scrim becomes `Canvas` at 0.6 opacity or a 1px border on the panel; test legibility.

---

## 6. Sticky navigation and scroll-edge glass

### 6.1 Structure

`[Repo]` The in-progress `AppShell` already tracks `scrolled` with a `scroll` listener
(`window.scrollY > 8`) and has the `[data-ui="ios26"]` skin values (248px sidebar, 56px toolbar,
64px tab bar, 12px inset, 26px shell radius). `[Proposed]` Replace the scroll listener with the
sentinel/scroll-timeline pattern below; keep the skin's geometry. Split the shell into:

- **Sidebar** (desktop): floating glass chrome, `var(--ui-sidebar-width)` (248px), inset 12px,
  radius 26px in the current skin. Its glass is static: it does not change on scroll and does not
  participate in the page transition. On mobile it becomes a Sheet (§5).
- **Top bar** (desktop + mobile): `var(--ui-toolbar-height)` (56px), transparent at rest, glass when
  content scrolls under it.
- **Mobile bottom tab bar**: `var(--ui-tabbar-height)` (64px) + safe area, glass always (it floats
  over content).
- **Scroll edge layer**: one absolutely positioned pseudo-element or child of the top bar, with a
  static `backdrop-filter` and an opacity that goes 0→1 over the first 56px of scroll.

### 6.2 Thresholds and intensities

| Scroll position | Top bar | Border | Breadcrumb |
|---|---|---|---|
| `0–8px` | transparent, no blur visible | none | full trail |
| `8–56px` | glass opacity ramps 0→1 | border opacity ramps 0→0.8 | full trail |
| `56–72px` | glass fully on | 1px `--line` at 0.8 | trail begins collapsing |
| `>72px` | glass on | 1px `--line` | current page only |

**Glass recipe (top bar and bottom tab bar)**

```css
.app-chrome {
  background: color-mix(in oklab, var(--canvas) 78%, transparent);
  -webkit-backdrop-filter: blur(var(--motion-blur-nav)) saturate(1.2);
  backdrop-filter: blur(var(--motion-blur-nav)) saturate(1.2);
  border-bottom: 1px solid color-mix(in oklab, var(--line) 80%, transparent);
}
```

- In dark mode, mix with `--canvas` (near-black) and keep the border at `--line`.
- The blur radius is static. Only the layer's opacity changes.
- At rest the layer has `opacity: 0`; the top bar's own background is transparent. The text remains
  fully legible because the page ground is the same `--canvas`.
- The glass layer must not cover the content area; it is only behind the 56px bar.

**Compaction without layout**

The top bar stays 56px. It does not shrink. “Compaction” means:

- The breadcrumb trail's earlier items fade and slide out by 4px over 160ms; the current page label
  stays.
- On mobile, the page title in the bar crossfades from the full title to the current-page label over
  160ms.
- The primary action and theme toggle never move. This avoids layout shift and a moving target under
  the pointer.

`[HIG]` iOS large titles transition to a standard title on scroll. `[Inference]` Tapify's top bar is
already compact at 56px; a literal large-title collapse would add layout motion for little gain. The
breadcrumb fade is the web equivalent.

### 6.3 Performance-safe scroll handling

**Primary path — CSS scroll timeline** `[Measured]` Baseline October 2026: Chrome 115, Safari 26,
Firefox 159.

```css
@supports (animation-timeline: scroll()) {
  @media (prefers-reduced-motion: no-preference) {
    .app-scroll-edge {
      animation: scroll-edge-in linear both;
      animation-timeline: scroll(root block);
      animation-range: 0 56px;
    }
  }
}
@keyframes scroll-edge-in { from { opacity: 0; } to { opacity: 1; } }
```

This runs on the compositor, reads no layout, and has no JS. The border can be animated the same way
with a second layer, or simply switch on at the end of the range.

**Fallback — sentinel + IntersectionObserver**

```html
<div data-scroll-sentinel aria-hidden="true"></div>
```

```ts
const io = new IntersectionObserver(
  ([entry]) => {
    document.documentElement.dataset.scrolled = entry.isIntersecting ? 'false' : 'true';
  },
  { rootMargin: '-8px 0px 0px 0px', threshold: 0 }
);
io.observe(document.querySelector('[data-scroll-sentinel]')!);
```

The class toggles the glass layer's opacity with a 160ms transition. No `scroll` listener, no layout
reads.

**If a scroll listener is unavoidable** (e.g., a future progress bar): one passive listener, one
`requestAnimationFrame` write, never read layout in the handler. Write a CSS variable or data
attribute; do not call `setState` per frame.

### 6.4 Blur budget

| Layer | Blur | Persistent? |
|---|---:|---|
| Desktop sidebar glass | 28px | Persistent on desktop; static |
| Top bar glass | 28px | Only when scrolled; one layer |
| Mobile bottom tab bar | 28px | Always on mobile |
| Sheet/dialog panel | 40px (`ui-glass-strong`) | Only while open; transient |
| Toast | 24px | Only while visible |
| Menus/popovers | 24px | Only while open |

- Maximum **2 persistent** backdrop-filter layers in a viewport (desktop: sidebar + top bar; mobile:
  top bar + bottom nav).
- Maximum **3** during a modal (mobile: top bar + bottom nav + sheet; desktop: sidebar + top bar +
  sheet). If a toast appears while a sheet is open, the toast uses an opaque surface or waits; it
  does not become a fourth glass layer.
- Never on content cards, panels, tables, KPI strips, charts, or rows.
- No nested backdrop-filter (a glass toast inside a glass sheet).
- If `prefers-reduced-transparency: reduce` or `prefers-contrast: more`, set all glass layers to
  opaque surfaces and remove `backdrop-filter`.

---

## 7. Controls

### 7.1 Control matrix

| Control | Rest | Hover | Press | Focus-visible | Duration |
|---|---|---|---|---|---|
| Primary button | near-black fill | 88% black + 12% accent, 120ms | `scale(0.97)`, 120ms down / 160ms up | 2px accent ring, 2px offset, instant | 120/160ms |
| Secondary button | white + 1px line | `--raised`, 120ms | `scale(0.97)` | same | 120/160ms |
| Ghost/icon button | transparent | `--raised`, 120ms | `scale(0.94)` | same | 120/160ms |
| Danger button | white + negative line | `--negative-soft`, 120ms | `scale(0.97)` | same | 120/160ms |
| Segmented control | `--raised` track, surface thumb | label ink, 120ms | thumb follows selection | ring on the group, 2px | 240ms thumb |
| Switch | 51×31 track, 27px knob | track darkens slightly | knob translates 20px, icons scale | ring on track, 2px | 180ms |
| Checkbox | 22px, 2px border | border `--ink` | check draws | ring 2px, 2px offset | 160ms |
| Table row | `--surface` | `--raised`, 120ms | `--active`, 120ms | inset 2px ring | 120ms |
| Tab | muted label | ink, 120ms | indicator slides | ring on tab | 240ms indicator |
| Sidebar item | muted | `--raised`, 120ms | `--accent-soft` via shared pill; accent icon | ring inset 2px | 240ms pill |
| Bottom tab | muted icon + label | ink, 120ms | icon 1.08 | ring | 160ms icon, 240ms indicator |

### 7.2 Button press and hover

- Press: `transform: scale(var(--motion-scale-press))` on `:active`, 120ms down, 160ms release.
  Icon buttons use 0.94.
- Do not animate `box-shadow` on hover. The button has no rest shadow; if a floating action needs
  one, it is a static shadow on a pseudo-element and only its opacity changes.
- Hover is behind `@media (hover: hover) and (pointer: fine)`. Touch devices get press feedback only.
- Do not change `font-weight` on hover or selection; it reflows the label. Use color/opacity.
- Loading: keep the label, replace the icon with a 16px spinner, lock the button width with
  `min-width` or a hidden sizer. No layout shift. `aria-busy="true"`, `disabled`.
- Disabled: `opacity: 0.55`, `cursor: not-allowed`; no hover/active transform.

### 7.3 Segmented control thumb

`[Repo]` `.segmented` currently applies `background: var(--surface)` to the selected child. That
animates color, not position. `[Proposed]` A single thumb layer:

```html
<div class="segmented" role="group">
  <span class="segmented-thumb" aria-hidden="true"></span>
  <button aria-pressed="true">Q</button>
  <button aria-pressed="false">H</button>
</div>
```

- The thumb is absolutely positioned; the buttons are equal-width columns (`grid-auto-columns: 1fr`)
  so the thumb only needs `translateX()` plus `scaleX()` if widths differ.
- If the options have different widths, measure the selected button and animate
  `transform: translateX(dx) scaleX(w / baseWidth)`. The thumb has no text, so `scaleX` distortion is
  invisible. Keep the labels outside the thumb.
- Duration 240ms, `--motion-ease-in-out`. No overshoot.
- The selected label changes color/opacity over 120ms; no font-weight change.
- Reduced motion: thumb jumps to position; color still changes.
- Keyboard: arrow keys move selection and focus; Home/End jump; the thumb follows focus/selection.

### 7.4 iOS switch

`[Repo]` `Switch.css` animates `left` and uses `transition: all 0.2s cubic-bezier(0.27, 0.2, 0.25,
1.51)`. That is a layout animation and an overshoot curve. Replace it.

- Track: 51×31, radius 999px; off `--line-strong`, on `--accent` (teal is the one selected control
  on a screen; this is that control). Dark theme: off `--line-strong`, on `--accent`.
- Knob: 27px, white in light, `--surface` in dark; `transform: translateX(0 → 20px)`.
- Icons: cross scale 1→0, check scale 0→1, 160ms; color inherits the track/knob.
- Track color: 160ms `ease`.
- Focus ring on the track: 2px `--accent`, 2px offset.
- Reduced motion: knob jumps, track/icon color changes 120ms; no transform.
- Hit area: at least 44×44 on mobile; the visible track is 51×31.

### 7.5 Checkbox

`[Repo]` `Checkbox.css` uses `backdrop-filter: blur(10px)` on the box; remove it. A checkbox is
content, not glass.

- 22×22, 2px border, 3px radius; checked fill `--ink` in light / `--primary` in dark; check is a
  2px white path. In dense table rows the visual box may be 18–20px, but the hit area stays 44px on
  mobile and the check draw is the same 160ms.
- Check draw: `stroke-dasharray: 1; stroke-dashoffset: 1 → 0`, 160ms `--motion-ease-out`.
- Indeterminate: 2px bar `scaleX(0 → 1)`, 160ms.
- Hover: border `--ink` 120ms; no fill change until checked.
- Focus: 2px `--accent` ring, 2px offset.
- Reduced motion: check appears instantly; color changes 120ms.

### 7.6 Row selection

- Hover: `background: --raised`, 120ms; no transform.
- Selected: `background: --active`, 160ms; no accent bar, no lift. The checkbox and `aria-selected`
  carry the state; color is not the only signal.
- Press: `background: --active`, 120ms.
- Focus: inset 2px `--accent` ring (`outline-offset: -2px`) so it is not clipped by the table wrapper.
- Bulk selection bar: slides up from `translateY(16px)` + opacity, 200ms `--motion-ease-out`; exits
  160ms. It floats; a static shadow is allowed, but no backdrop-filter unless it is a glass bar.

### 7.7 Tabs and underline indicator

- Tab labels: muted → ink 120ms.
- Indicator: 2px, `transform: translateX()` + `scaleX()`, 240ms `--motion-ease-in-out`. The indicator
  is a separate absolutely positioned element; do not animate `left` or `width`.
- Keep the tab row's height fixed; the indicator sits on the bottom border.
- Keyboard: ArrowLeft/Right, Home/End; focus follows selection; `aria-selected`.
- Counts inside tabs: do not animate the number on every tab switch; if the count changes, a 160ms
  crossfade is enough.

### 7.8 Sidebar active state and mobile tab bar

**Sidebar**

`[Proposed]` One pill layer behind the nav items, not a background on each item:

```html
<nav class="nav">
  <span class="nav-pill" aria-hidden="true"></span>
  <a class="nav-item" aria-current="page">…</a>
</nav>
```

- All items have the same height (44px in the current direction; density may reduce to 40) and the
  same width (sidebar inner width), so the pill only needs `transform: translateY()`.
- Pill fill: `--accent-soft`; active icon `--accent`; active label `--accent-ink` (or ink if contrast
  demands). This is the one selected control in the sidebar.
- Duration 240ms `--motion-ease-in-out`; text/icon color 120ms.
- On first render, set the pill position without animation (`data-no-anim` for one frame).
- On route change, the pill moves to the new item; the old item's text fades to muted.
- Reduced motion: pill jumps; text color 120ms.
- Do not animate sidebar width or collapse on desktop. The mobile sidebar is a Sheet and uses
  §5.2.

**Mobile bottom tab bar**

- Five items, `var(--ui-tabbar-height)` (64px) + safe area, glass (see §6). If the design adopts the
  iOS 26 kit's floating 360×62 bar inset 21px, keep the same item motion; the bar's own entrance is a
  200ms fade/8px rise, not a layout change. The current full-width 64px bar is the fallback.
- Active: icon scales 1→1.08, 160ms; label ink; an indicator 24×3px translates between items over
  240ms. The indicator is ink, not accent; teal is reserved for data.
- The tab bar is shell, not content. It never participates in the page transition.
- Do not hide the tab bar on scroll; it is a stable navigation target.

### 7.9 Focus model

- Focus is instant: no transition on the ring. A keyboard user must never wait for a ring to appear.
- Ring: 2px `--focus` (teal), 2px offset. On dark surfaces use `--focus` but verify 3:1 against the
  surface; if not, use `--ink`.
- Inset ring for rows and table cells (`outline-offset: -2px`).
- `:focus-visible` only; do not show rings on mouse click.
- Never remove the outline without a replacement.
- Focus order follows reading order; sheets trap focus; the skip link remains first.
- When a control disappears after an action (e.g., a row is deleted), move focus to the next row or
  the list heading, not `<body>`.

---

## 8. Data and content motion

### 8.1 KPI count-up without layout shift

`[Repo]` `RollingStat` already lays out the final digit count on the first frame and rolls digit
strips with `transform`. This is the preferred mechanism; do not replace it with a text tween that
changes width.

- Duration: `--motion-data` (320ms). Digit stagger: 20ms, capped at 80ms (4 columns); total ≤400ms.
- Run once when the first successful data load replaces the skeleton. Do not roll on every poll or
  refetch. On a value change, tween from the old value to the new over 240ms; if the digit count
  changes, re-layout once before the tween (the new width is the final width).
- Render the final formatted value in an `sr-only` element; the visual digits are `aria-hidden`.
- `font-variant-numeric: tabular-nums` on every KPI, table figure, counter, and chart label.
- Reserve width with the final value, not a fixed `ch` guess: `RollingStat` already does this. If a
  plain numeric tween is used, render an invisible sizer containing the final string in the same
  font and position the animated value absolutely over it.
- No animation for `0 → 0`; print zero immediately. No animation when `prefers-reduced-motion`.
- Do not animate the label, the unit, or the note. They are static.

### 8.2 Chart bar reveal

`[Repo]` `ScanChart` renders bars as spans with an inline `height` percentage. Animating `height`
would be layout. `[Proposed]` Change the bar markup to a full-height track with an inner fill whose
`transform: scaleY(ratio)` is the bar. The track height stays fixed; only the fill's transform
changes.

- First reveal: `scaleY(0.001) → ratio`, `transform-origin: bottom`, 400ms `--motion-ease-out`,
  24ms stagger per bar, max 14 bars (336ms total). Gridlines, axis ticks, and labels are static.
- Data update: animate the existing fill from the old ratio to the new ratio with a 240ms
  `--motion-ease-out`; do not re-mount the bars. If the number of bars changes, crossfade the chart
  plot 160ms and lay out the new bars at their final ratio; do not stagger a full re-entry.
- Hover/focus: bar color changes 120ms; the tooltip fades in 120ms, no scale.
- Zero: no stub, no minimum height. A real zero prints as zero in the summary; the bar has no fill.
- No line draw-on animation. If a line chart is added later, crossfade the path or use a
  `clip-path` reveal; do not animate `stroke-dashoffset` across a long path.
- Reduced motion: bars appear at final ratio; no grow, no stagger.

### 8.3 List stagger

- Only for **newly inserted rows** after a user action: create, assign, import, approve. Not for the
  first page load, not for filter/sort, not for pagination.
- One exception: the Overview attention/recent lists and the Clients grouped list may reveal once
  when their **first data** arrives (not on page mount), max 4 rows, 40ms, 200ms. It never replays on
  filter, tab, search, or refetch. This is the only “list entrance” in the app.
- 40ms per row, max 6 rows (200ms total); `translateY(8px)` + opacity, 200ms `--motion-ease-out`.
- Existing rows never re-animate. A sort uses FLIP: measure first rects, reorder, measure last,
  invert with `transform`, play 240ms. Batch all reads before writes.
- A filter change updates rows in place; changed values crossfade 120ms. If rows are replaced
  entirely, crossfade the list container 120ms; do not stagger.
- Pagination: crossfade the table body 120ms; scroll the table's top into view only if it is below
  the fold, with `behavior: 'instant'`.
- Reduced motion: no translate, no stagger; rows appear immediately or with a 120ms opacity fade.

### 8.4 Skeleton to content

`[Repo]` `.skeleton` uses a 1.6s opacity pulse and `DESIGN.md` says no shimmer gradients. `[Proposed]`
Keep a static skeleton at the final size, then crossfade:

- Skeleton: `background: --raised`, radius 4px, no gradient, no shimmer. If loading lasts >400ms,
  add a slow opacity pulse 1→0.72→1, 1.2s, `ease-in-out`, paused when the tab is hidden or the
  element is off-screen. Under reduced motion, no pulse.
- Content: fade in 160ms; skeleton fades out 120ms; overlap 80ms. Both occupy the same box; no
  layout shift.
- The skeleton's dimensions must match the final content's dimensions (value height, row height,
  chart height). Do not use a generic block that changes height when content lands.
- If the data arrives during a page transition, let the page transition finish first; then run the
  skeleton crossfade. Do not stack them.

### 8.5 Toasts

`[Repo]` `ToastStack` already has a spring stack, focus handling, timers, and live regions. Keep the
logic; the redesign moves it from the current bottom-right dock to the top banner described below.
Align the visuals and tokens without rewriting the timer/focus behavior.

- Enter: `opacity 0→1`, `translateY(8px)→0`, 200ms; stack reflow uses the existing spring
  (`SPRING.toast` 380/34) or `SPRING.snappy` if the stack feels too loose.
- Exit: `opacity 1→0`, `translateX(60px)`, 160ms `--motion-ease-in`.
- Max 3 visible; older cards tuck with 14px peek and 0.95 scale; hover/focus expands.
- Placement: a top banner on mobile and desktop, `top: calc(12px + env(safe-area-inset-top))`,
  centered, max-width 520px; the direction's toast is top, not bottom. It must not cover the toolbar's
  primary action; if the toolbar is 56px, the toast starts below it.
- Pause the timer on hover, focus, and hidden tab; resume without resetting.
- Do not animate `height`; every toast is 64px with a 10px gap.
- Reduced motion: fade only 120ms; no translate/scale; stack reflow instant.
- Live regions: polite for success/info, assertive for error; include the tone word for errors.

### 8.6 Empty and error transitions

- Empty state: crossfade in 160ms; no scale, no illustration animation. Keep the frame and the
  heading. The sentence and the next action are static.
- Error: crossfade in 160ms; `role="alert"`; negative color on a small icon and text, not as a
  full-bleed background. Never shake the form.
- Error → success: replace the message with a 160ms crossfade; do not slide the whole form.
- A field error appears under the field with a 120ms opacity fade; the field border changes 120ms.
  Do not animate the field's height; reserve the helper line.
- No confetti, no checkmark burst, no sound.

### 8.7 Drag and drop feedback

`[Repo]` `ManageQrsPage` uses HTML5 drag with `ClientDropDock`. `[Proposed]` Keep the data flow;
add motion states:

- Drag start: the source card gets `transform: scale(1.015)` and a static shadow pseudo-element
  whose opacity goes 0→1 over 140ms. The original row dims to 0.4 opacity. No rotation.
- Drag ghost: follows the pointer with `transform: translate3d()`, no transition while moving.
- Valid drop target: 1px `--accent` border + `--accent-soft` background, 120ms. Invalid:
  `--negative` border + `--negative-soft`, 120ms.
- Drop: the ghost settles to the target with a 220ms `--motion-ease-out`; the source row returns to
  full opacity 160ms. If the drop is rejected, the ghost fades out 120ms and the target highlight
  fades 120ms.
- Keyboard alternative: a “Assign to client” menu on the row; drag is never the only way.
- Reduced motion: no lift/scale; highlight and opacity only; drop is instant.

---

## 9. Per-page motion brief

All admin and portal pages share the same page transition (§3). The table below states the one
motion event each page is allowed to own, plus what must stay still. If a page needs a second
signature event, it is out of budget.

### 9.0 Conflicts resolved

`docs/design/ios26-page-briefs.md` asks for “sections fade/rise once” on Overview, “grouped list
reveal” on Clients, and a “card entrance” on Public status. `DESIGN.md` and the app-screen guidance
forbid page/block entrance choreography. This document resolves the conflict as follows:

- No whole section fades or rises. The Overview attention/recent lists and the Clients grouped list
  reveal **rows** once on first data arrival, max 4, 40ms, 200ms. The section frame is always visible.
- Public status gets one 200ms card fade/8px because it is a single public status card, not an app
  section.
- The public profile gets its one authored entrance (avatar fade + link rows), because it is a public
  landing page, not an app screen.
- “Template selection spring” is a 160ms `scale(0.98)→1`, no bounce. “Sheets slide with a spring” is
  `SPRING.sheet` when Motion is used; the CSS sheet curve is the fallback.

### 9.1 Summary

| Route | Page question | Owned motion | Transition |
|---|---|---|---|
| `/admin` | Is the workspace healthy today? | KPI odometer + one chart reveal | Content crossfade |
| `/admin/manage` | Which card needs attention? | QR card lift to inspector; row selection | Content crossfade + shared QR |
| `/admin/clients` | Who is waiting on us? | Client tab indicator; request row state | Content crossfade |
| `/admin/qr/new` | Create one permanent address | QR preview crossfade when generated | Content crossfade |
| `/admin/qr/bulk` | Print a run of inactive cards | Quantity counter + progress bar | Content crossfade |
| `/admin/qr/:id` | What is this card doing? | QR preview + status confirmation | Content crossfade + shared QR |
| `/portal` | What do I have, and what did I request? | KPI odometer + section crossfade + QR lift | Portal content crossfade |
| `/activate/:code` | Set up this card once | Route trace on success | Content crossfade |
| `/q/:code` | Where does this go? | None | No SPA transition; 302 |
| `/p/:code` | Who is this? | Avatar fade + link-row stagger + press | Separate document; CSS only |

### 9.2 `/admin` — Overview

- **Job:** answer “is the workspace healthy today?” with the KPI strip and the one chart.
- **Hero:** the KPI strip; the largest figure answers the title sentence.
- **Allowed:**
  - `RollingStat` odometer on first data arrival: 320ms, 20ms digit stagger (max 80ms).
  - `ScanChart` bars grow once: 400ms, 24ms stagger, max 14.
  - Filter tabs: underline/thumb slides 240ms; list updates in place, no stagger.
  - First data arrival may stagger the attention/recent rows once: max 4 rows, 40ms, 200ms. It never
    replays on filter, search, or refetch. This is data arrival, not a page-load entrance.
  - Copy button: icon swaps to check 160ms; no toast for copy.
  - Bulk selection bar: rises 16px + fade 200ms.
  - Export buttons: spinner in place; toast on completion (200ms).
- **Never:** section fade-ups, card hover lift, KPI sparkline, chart redraw on every filter (update
  bars in place), count-up on refetch.
- **Transition:** content crossfade; shell static.
- **Reduced motion:** KPI final value; bars final; filter thumb instant; selection bar fades only.

### 9.3 `/admin/manage` — Cards

- **Job:** scan the catalog, find a card, open it, assign it, or act in bulk.
- **Hero:** the card list/table; the row is the unit.
- **Allowed:**
  - QR thumbnail lifts into the inspector/detail (§4).
  - Row hover `--raised` 120ms; selected `--active` 160ms; checkbox draw 160ms.
  - Sort: FLIP 240ms; filter: in-place update, no stagger; pagination: body crossfade 120ms.
  - View switch List ↔ Batches: crossfade 160ms; batch rows expand with grid `0fr→1fr` 240ms
    (one at a time; this is the one layout exception).
  - Mobile filter sheet: `IosSheet` 360ms in / 240ms out; applying filters crossfades the list
    120ms, no stagger.
  - Drag to client dock: lift 1.015 + shadow opacity 140ms; target highlight 120ms; drop settle
    220ms.
  - Bulk action bar: rise 16px + fade 200ms.
- **Never:** stagger the 25-row page on load; animate table column widths; row lift; QR morph if the
  row is off-screen; re-stagger after every filter.
- **Transition:** content crossfade; shared QR if the source row is visible.
- **Reduced motion:** no morph, no lift; row/selection color only; expand instant; drop instant.

### 9.4 `/admin/clients` — Clients

- **Job:** see who is waiting, open a client, approve a request.
- **Hero:** the client/request list; pending request count.
- **Allowed:**
  - KPI odometer on first load: 320ms, 20ms digit stagger.
  - Tabs (Clients / Requests): indicator slides 240ms; content crossfades 160ms.
  - First data arrival may reveal the grouped list once: max 4 rows, 40ms, 200ms; no replay on tab
    switch or refetch.
  - Approve/decline: status pill crossfades 160ms; row stays in place; no confetti.
  - Expandable client row: grid `0fr→1fr` 240ms; one at a time.
  - Counter in the request form: existing RollingCounter spring; no extra motion.
- **Never:** card hover lift; a full-page re-entrance after approve; a toast plus an inline banner
  for the same event (pick one; the toast is enough).
- **Transition:** content crossfade.
- **Reduced motion:** indicator instant; rows/status fade 120ms; expand instant.

### 9.5 `/admin/qr/new` — New QR

- **Job:** create one unassigned card and understand the permanent address.
- **Hero:** the form; the live QR preview is support.
- **Allowed:**
  - QR preview: `Generate` already owns a canvas reveal/ripple. Keep that as the one preview motion;
    do not stack a second crossfade or scale on top. On template/ECC change, crossfade the image
    120ms. Under reduced motion, render the final card with `initialMade` and skip the run.
  - Template card selection: 160ms `scale(0.98)→1` + border 120ms, one card at a time; no spring
    bounce.
  - Submit: button spinner; on success navigate to detail with the standard page transition. Do not
    morph the sample preview (it is a different code).
  - Sticky preview on desktop: no motion; it is position: sticky, not animated.
- **Never:** form field entrance animations; a stepper animation; auto-scroll to the preview.
- **Transition:** content crossfade.
- **Reduced motion:** preview appears; no scale; button spinner is essential and stays.

### 9.6 `/admin/qr/bulk` — Bulk generate

- **Job:** choose a quantity and a template, generate a print run, download the ZIP.
- **Hero:** the quantity and the batch setup; the progress is the only data motion.
- **Allowed:**
  - Quantity: `RollingCounter` spring; no extra stagger.
  - ECC segmented thumb: 240ms; template picker selection: border/background 120ms + `scale(0.98)→1`
    160ms, no bounce; preview crossfade 160ms.
  - Generate: determinate progress bar `scaleX(0→1)` 200ms per update, linear; no width animation.
    The button shows a spinner and a label; no layout shift.
  - Result: rows fade in 160ms; do not stagger 100 rows. The ZIP download is a toast.
- **Never:** confetti; a full-screen progress overlay; animating the count of generated cards with a
  separate odometer; a page transition during generation.
- **Transition:** content crossfade, but skip the VT if the page is heavy (many card previews) and
  use the 160ms fallback fade.
- **Reduced motion:** progress bar still updates (it is information) but without easing; rows
  instant; counter instant.

### 9.7 `/admin/qr/:id` — Card detail

- **Job:** inspect one card, change destination, disable/re-enable, download the card.
- **Hero:** the QR preview and the destination; the route strip explains the permanent address.
- **Allowed:**
  - Shared QR from the list (§4); if entered directly, a 160ms preview crossfade. `Generate`'s own
    reveal is the only preview animation; do not add another.
  - Destination type Redirect ↔ Profile: crossfade the form 160ms + 8px settle; no height animation.
  - Save: button spinner; success feedback crossfades 160ms; no toast if an inline “Saved” stamp is
    visible (one feedback, not two).
  - Disable/re-enable: inline confirmation; status pill crossfades 160ms; no modal shake.
  - Delete: typed-code dialog (Sheet); destructive confirm; after deletion navigate to the list with
    a 160ms fade, not a shared morph.
  - `ScanChart`: bar reveal once, 400ms; update in place. History rows do not stagger; a newly
    appended row fades 160ms.
- **Never:** animate the whole form on load; slide the route strip; a second chart; a confetti success.
- **Transition:** content crossfade + shared QR (open); back to list optionally shared QR if the
  row is visible.
- **Reduced motion:** no morph/slide; form crossfade 120ms; chart final.

### 9.8 `/portal` — Client portal

- **Job:** see my cards and their scans; request more cards.
- **Hero:** the client's card summary; the request action.
- **Allowed:**
  - KPI odometer 320ms; chart bars 400ms once.
  - Section switch “My cards” ↔ “Request cards”: local crossfade 160ms + 8px; not a route
    transition. The header title crossfades; the shell stays.
  - QR inspector: shared QR from the client card list; otherwise the same Sheet behavior.
  - Request form: counter spring; submit spinner; success panel crossfade 160ms; no confetti.
- **Never:** the admin sidebar motion; accent on nav; page-load stagger; a full-page transition
  between portal sections.
- **Transition:** portal content crossfade; shared QR for inspector.
- **Reduced motion:** all of the above fade only; shared element skipped.

### 9.9 `/activate/:code` — First-scan activation

- **Job:** let the first scanner choose a redirect URL or a hosted profile, then activate.
- **Hero:** the choice; the success state is the signature.
- **Allowed:**
  - Choice cards: selected border/background 140ms; no lift.
  - Choice → form: crossfade 160ms + 8px; the page does not slide.
  - Submit: spinner; error message fades 120ms; do not shake.
  - Success: the `RedirectRoute` trace draws once, 360ms `--motion-ease-out`, left to right; the
    check icon draws 240ms; the success heading fades in 160ms. No confetti, no sound.
  - “Manage in dashboard” uses the standard route transition if authenticated.
- **Never:** a full-screen success takeover with a zoom; an auto-redirect animation; a QR morph (no
  source thumbnail).
- **Transition:** content crossfade. `/activate` is a public app route; it may use VT, but skip it
  if the user arrived from a scanned card and the page is the first paint (no previous SPA state).
- **Reduced motion:** no trace; success is static; check appears instantly.

### 9.10 `/q/:code` — Redirect

- **Job:** redirect a scan to the destination with a 302, or show the public status fallback if the
  code is unknown/disabled.
- **Motion:** **none** for the redirect. The 302 must be immediate. Do not enable cross-document view
  transitions on the redirect route. If the client fallback `PublicStatusPage` renders, it gets one
  200ms fade/8px card entrance and a 160ms status-icon crossfade; no stagger.
- **Never:** a loading animation before the redirect; a transition that delays the 302; a shared
  element; analytics beacons that block the response.
- **Reduced motion:** the fallback fade is removed.

### 9.11 `/p/:code` — Hosted profile

- **Job:** present a person/business and their links.
- **Hero:** the profile header (avatar, name, headline) and the link list.
- **Allowed (CSS only; the page has no app JS):**
  - One authored public-page entrance: the avatar fades in 200ms, then the link rows rise 8px with
    opacity, 40ms stagger, max 6 rows (200ms total). This is the profile's one signature; the page is
    a public landing, not an app screen.
  - Link card press: `transform: scale(0.985)` 120ms down / 160ms up; hover border `--line-strong`
    160ms.
  - Chevron shifts 2px on hover, 120ms.
- **Never:** a second entrance for the whole profile; a social icon bounce; a background video; an
  infinite loop.
- **Transition:** separate document; no SPA transition. The browser's default navigation is fine.
- **Reduced motion:** avatar and link rows at their final state; no press scale; border/color only.

### 9.12 `/login` and `/portal/login` — out of scope

- No route transition, no shared element, no motion class, no token changes.
- The login page's current design and behavior are untouched.
- The only shared routing change is the router's `isAuthPath` guard, which must be unit-tested. No
  shared style or component change in this plan targets the login page.

---

## 10. Accessibility

### 10.1 `prefers-reduced-motion`

`[Repo]` `index.css` currently has a global:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

That is a blunt kill switch. It removes useful opacity/crossfade cues, and it makes `transitionend`
fire almost instantly, which can break state machines. `[Proposed]` Replace it with token overrides
plus targeted rules. Keep a safety net only for unknown third-party motion, not for the design
system.

**Tier table**

| Motion | Tier | Reduced behavior |
|---|---|---|
| Page content crossfade | 2 | Opacity only, 120ms |
| Sheet slide/scale | 2 | Opacity only, 120ms; no slide/scale |
| Shared QR morph | 2 | Skip; destination appears at final size |
| Button press scale | 2 | No scale; color feedback 120ms |
| Segmented/tab/sidebar indicator slide | 2 | Instant position; color 120ms |
| Switch knob travel | 2 | Instant knob; color 120ms |
| KPI odometer | 3 | Final value immediately |
| Chart bar grow | 3 | Final ratio immediately |
| List stagger | 3 | No stagger; 120ms opacity or instant |
| Skeleton pulse | 3 | No pulse; static skeleton |
| Toast enter/exit | 2 | Opacity only, 120ms |
| Drag lift/scale | 2 | No lift; highlight only |
| Drag follow | Direct manipulation | **Keep**; the user is causing the motion |
| Spinner | 3 (essential) | Keep; it communicates loading |
| Focus ring | 3 | Keep, instant |
| Color/background changes | 3 | Keep, 120ms |

**Token overrides**

```css
@media (prefers-reduced-motion: reduce) {
  [data-ui="ios26"] {
    --motion-distance-1: 0px;
    --motion-distance-2: 0px;
    --motion-distance-3: 0px;
    --motion-distance-4: 0px;
    --motion-distance-dialog: 0px;
    --motion-scale-press: 1;
    --motion-scale-press-sm: 1;
    --motion-scale-enter: 1;
    --motion-scale-exit: 1;
    --motion-scale-drag: 1;
    --motion-scale-surface: 1;
    --motion-stagger: 0ms;
    --motion-stagger-total: 0ms;
    --motion-page-out: 100ms;
    --motion-page-in: 120ms;
    --motion-sheet-in: 120ms;
    --motion-sheet-out: 100ms;
    --motion-shared: 0ms;
    --motion-chart: 0ms;
    --motion-data: 0ms;
    --motion-toast-in: 120ms;
    --motion-toast-out: 100ms;
    --motion-skeleton: 80ms;
  }
}
```

**Targeted CSS for positional controls**

The token overrides collapse distances, but a segmented thumb, tab indicator, sidebar pill, and
switch knob move by measured pixel values, not by a distance token. Add:

```css
@media (prefers-reduced-motion: reduce) {
  .segmented-thumb,
  .tab-indicator,
  .nav-pill,
  .switch-knob {
    transition: none;
  }
}
```

**JS**

- `useReducedMotion()` must listen to `matchMedia('(prefers-reduced-motion: reduce)')` changes, not
  read once. A user can toggle the OS setting without reloading.
- Skip `document.startViewTransition`; use the 120ms opacity fallback or no fade.
- Do not start the QR shared element.
- Do not animate the chart/count; set the final state.
- Do not auto-play anything. Any loop that remains (spinner) must stop when the tab is hidden.
- Under reduced motion, `@starting-style` must not hide content. Put hidden initial states inside
  `@media (prefers-reduced-motion: no-preference)`.

### 10.2 `prefers-reduced-transparency`

`[Measured]` Chrome/Edge 118+ support it; Firefox has it behind a flag; Safari (macOS/iOS) does not
support it as of late 2026. Therefore:

- The default glass must be legible without the media query: 78% canvas tint + 16px blur, text in
  full ink.
- When `prefers-reduced-transparency: reduce`, replace all glass with opaque surfaces:
  ```css
  @media (prefers-reduced-transparency: reduce) {
    .app-chrome, .app-tabbar, .sheet-panel, .toast, .menu {
      background: var(--surface);
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      border-color: var(--line-strong);
    }
  }
  ```
- Use `prefers-contrast: more` as the Safari proxy: thicker borders, no translucency, stronger
  focus ring.
- Provide a site-level “Solid surfaces” option only if product decides to add it; until then, the
  default must pass contrast. Do not claim that iOS Reduce Transparency is honored in Safari; it
  cannot be detected.

### 10.3 `forced-colors: active`

- Remove all `backdrop-filter`, background images, gradients, and shadows.
- Surfaces: `background: Canvas; color: CanvasText; border: 1px solid CanvasText`.
- Focus: `outline: 3px solid Highlight; outline-offset: 2px`.
- Selected states must use a border or a system color, not a pale tint alone.
- Charts: `forced-color-adjust: none` on the data marks, with `background: Highlight` or
  `stroke: Highlight`; keep the axis labels in CanvasText.
- Status pills: a 1px border plus text; do not rely on the tint.
- Test the switch, checkbox, segmented control, tabs, selected row, and disabled states.

### 10.4 Focus and keyboard

- Skip link first; focus moves to main/h1 after navigation; return focus after sheets.
- Focus ring instant, 2px, 2px offset; inset for rows.
- Sheets: `inert` background, focus trap, Escape, return focus.
- Drag/drop: keyboard alternative; no drag-only action.
- Tabs/segmented: arrow keys, Home/End; roving tabindex or `aria-activedescendant`.
- `aria-busy` on loading regions; `aria-live` for toasts and route changes.
- Do not use `tabindex > 0`.

### 10.5 No motion-only information

Every motion has a static equivalent:

- Switch: check/cross icons + color + `aria-checked`.
- Toast: icon + text + live region.
- Status: text + pill, not color alone.
- Chart: accessible summary/table with the same numbers.
- Drag: menu alternative; drop target has text.
- Page transition: the new `h1` and route announcement.
- KPI odometer: `sr-only` final value.
- Skeleton: `aria-busy`; the final content is announced when ready.

### 10.6 Vestibular safety

- No parallax, no 3D rotation, no zoom, no large-area horizontal slide.
- Content travel ≤16px; sheets are the only large travel and are user-initiated.
- No infinite loops except the essential spinner; pause when hidden/off-screen.
- No scroll hijacking, no smooth-scroll library, no `scroll-behavior: smooth` for route changes.
- No overshoot beyond ~1%; no elastic/bounce on interface elements.
- Motion never blocks input; every animation is interruptible or skippable.
- Respect `prefers-reduced-motion` live; do not require a reload.

---

## 11. Performance budget

### 11.1 Property rules

| Allowed | Condition |
|---|---|
| `transform` | Preferred for all movement, scale, thumb/indicator, bar fill |
| `opacity` | Preferred for fades, scrims, skeleton crossfade |
| `clip-path` | Only for small reveals; test paint cost; not on text |
| `grid-template-rows` | Only for a single accordion/batch expansion at a time; 240ms |
| `stroke-dashoffset` | Only for a small check icon; not charts |
| `background-color`, `border-color`, `color` | Short color feedback; acceptable |
| `outline` | Instant focus ring; no transition |

| Never animate | Why |
|---|---|
| `width`, `height`, `top`, `left`, `margin`, `padding` | Layout every frame |
| `box-shadow` | Paint; use a pseudo-element opacity |
| `filter: blur()` / `backdrop-filter` radius | Expensive; use a static layer + opacity |
| `background-position` | Paint; use a translated child |
| `font-weight` | Reflow |
| `scroll-behavior: smooth` for route changes | Fights VT and focus |

### 11.2 `will-change`

- Only on an element that is about to animate, added within 200ms of the animation (pointerdown,
  hover intent, sheet opening) and removed on `transitionend` / `animationend`.
- Never blanket-apply to lists, table rows, page containers, or more than 8 elements.
- View Transitions do not need `will-change`; the browser manages snapshots.
- For the drag ghost, set `will-change: transform` on pointerdown and clear on pointerup.

### 11.3 Backdrop-filter layers

- Max 2 persistent (desktop: sidebar + top bar; mobile: top bar + bottom tab bar).
- Max 3 during an overlay; never nested.
- Blur radius: 28px nav, 24px toast/menus, 40px sheet/dialog (`ui-glass-strong`). The 40px is
  transient-only, never for a persistent bar. If frames drop, reduce the sheet to 28px before
  removing the glass entirely.
- Never on content.
- Fallback: solid `color-mix` surface when `backdrop-filter` is unsupported or reduced transparency
  is on.
- Test on a mid-tier Android; if the top bar + tab bar together drop frames while scrolling, remove
  the top-bar blur on that breakpoint and use a 92% opaque tint.

### 11.4 View Transitions snapshot cost

- Named elements: max 4 (`app-sidebar`, `app-topbar`, `app-tabbar`, `qr-preview`), plus the root.
- Root snapshot: viewport-sized; it carries the grouped content and the canvas ground. Animate it
  with opacity only.
- Do not name the content wrapper, large scroll containers, or elements taller than the viewport.
- Pause videos/canvas/animations before starting a transition; snapshots of live media are costly.
- Skip VT when:
  - `document.visibilityState === 'hidden'`;
  - a sheet/dialog is open;
  - the route is auth, `/q`, or `/p`;
  - the previous transition is still running;
  - the page declares `data-motion-heavy="true"` (e.g., bulk preview grid).
- Budget: transition start main-thread work ≤50ms; total page transition ≤300ms; no long task >50ms.
- If the budget is exceeded on a route, drop the shared element first, then drop the shell names and
  fall back to a root-only crossfade, then use the 160ms fade.

### 11.5 60fps testing plan

`[Not yet verified]` Run after implementation.

1. Chrome DevTools → Performance, 6× CPU slowdown, record a route transition, a sheet open/close, a
   filter change, a chart update, and a switch toggle.
2. Confirm no purple Layout or green Paint bands during the animation window. Only Composite Layers
   (and the expected paint when text color changes).
3. Check `document.getAnimations()`: no animation with `iterations: Infinity` except the spinner.
4. Check `PerformanceObserver` for `longtask` and `layout-shift`: no long task >50ms; CLS <0.02.
5. Check `long-animation-frame` (LoAF) where supported: no LoAF >50ms during a transition.
6. Measure frame intervals with a `requestAnimationFrame` sampler for 800ms; p95 ≤20ms at 60Hz.
7. Test the `ios26-verification.md` viewport matrix (1440×1000, 1280×800, 1024×768, 768×900,
   430×932, 390×844, 390×667); light and dark; reduced motion; forced colors; contrast.
8. Test on a real mid-tier Android and an iPhone if available; emulation is not a substitute for
   backdrop-filter and VT snapshot cost.

---

## 12. Verification plan using the browse MCP

`[Not yet verified]` This is the plan. It assumes the dev server is running at
`http://localhost:3000` and an authenticated admin session is available. Do not modify the login
page while testing. `docs/design/ios26-verification.md` holds the broader page QA matrix; this
section adds the motion-specific checks and gates.

### 12.1 Setup

1. `browse.status` — confirm the extension is connected.
2. Open a tab group `motion-qa`:
   `browse.tabs({ action: 'new', url: 'http://localhost:3000/admin', group: 'motion-qa' })`.
3. Start console capture: `browse.console({ action: 'start', tab })`.
4. Use the viewport matrix in `ios26-verification.md`: 1440×1000, 1280×800, 1024×768, 768×900,
   430×932, 390×844, 390×667. At minimum, run motion checks at 1440, 1024, and 390.
5. Screenshots go to a temp folder outside the repo, e.g.
   `C:\Users\neeru\AppData\Local\Temp\opencode\motion-qa\`, so the only repo change is this document.

### 12.2 Screenshot matrix

| Page | Rest | Mid-transition | Reduced motion | Forced colors | Contrast more |
|---|---|---|---|---|---|
| `/admin` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/admin/manage` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/admin/clients` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/admin/qr/new` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/admin/qr/bulk` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/admin/qr/:id` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/portal` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/activate/:code` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/q/:code` (fallback) | ✓ | n/a | ✓ | ✓ | ✓ |
| `/p/:code` | ✓ | n/a | ✓ | ✓ | ✓ |
| `/login`, `/portal/login` | ✓ (before/after) | n/a | ✓ | ✓ | ✓ |

For the login page, the expected result is **pixel-identical** before and after the router change,
except for the browser's own rendering. Use `browse.screenshot_diff` with a baseline taken before
the change.

### 12.3 Emulation

```js
await tools.browse.emulate({ tab, reducedMotion: 'reduce' });
await tools.browse.emulate({ tab, forcedColors: 'active' });
await tools.browse.emulate({ tab, contrast: 'more' });
await tools.browse.emulate({ tab, colorScheme: 'dark' });
await tools.browse.emulate({ tab, viewport: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true } });
```

`prefers-reduced-transparency` is not exposed by `browse.emulate`. Test it by forcing the fallback
class/attribute in dev (`data-glass="solid"`) and by manual Chrome DevTools emulation; mark Safari as
unsupported and test the default opaque enough surface manually.

### 12.4 Runtime checks

**Animations**

```js
document.getAnimations().map((a) => ({
  name: a.animationName ?? a.transitionProperty ?? a.id,
  target: a.effect?.target?.tagName,
  duration: a.effect?.getTiming?.().duration,
  iterations: a.effect?.getTiming?.().iterations,
  playState: a.playState,
}))
```

Pass: no `Infinity` iterations except the loading spinner; page/sheet animations are in the
expected duration range; no animation on the login page.

**Long tasks / layout shift**

```js
window.__motionQA = { longtasks: [], shifts: [], loafs: [] };
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) window.__motionQA.longtasks.push(e.duration);
}).observe({ type: 'longtask', buffered: true });
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (!e.hadRecentInput) window.__motionQA.shifts.push(e.value);
  }
}).observe({ type: 'layout-shift', buffered: true });
if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__motionQA.loafs.push(e.duration);
  }).observe({ type: 'long-animation-frame', buffered: true });
}
```

Pass: no long task >50ms; CLS <0.02; no LoAF >50ms in the transition window.

**Frame interval sampler**

```js
await new Promise((resolve) => {
  const samples = [];
  let last = performance.now();
  const start = last;
  function frame(now) {
    samples.push(now - last);
    last = now;
    if (now - start < 800) requestAnimationFrame(frame);
    else {
      const sorted = [...samples].sort((a, b) => a - b);
      resolve({
        frames: samples.length,
        p50: sorted[Math.floor(sorted.length * 0.5)],
        p95: sorted[Math.floor(sorted.length * 0.95)],
        max: Math.max(...samples),
      });
    }
  }
  requestAnimationFrame(frame);
});
```

Pass: p95 ≤20ms at 60Hz; no frame >50ms.

**View transition timing**

```js
// Run in the page's main world before a navigation; the app must expose the
// transition object in dev, or attach a one-off wrapper:
const original = document.startViewTransition?.bind(document);
window.__vtTimings = [];
document.startViewTransition = (cb) => {
  const t0 = performance.now();
  const vt = original(cb);
  vt.ready.then(() => window.__vtTimings.push({ phase: 'ready', ms: performance.now() - t0 }));
  vt.finished.then(() => window.__vtTimings.push({ phase: 'finished', ms: performance.now() - t0 }));
  return vt;
};
```

Pass: ready ≤120ms; finished ≤300ms for a page transition; no transition on `/login`.

**Slow-motion screenshots**

Override tokens before a click, then screenshot at 300ms:

```js
document.documentElement.style.setProperty('--motion-page-in', '1200ms');
document.documentElement.style.setProperty('--motion-page-out', '800ms');
document.documentElement.style.setProperty('--motion-sheet-in', '1200ms');
```

Capture at 300ms and 900ms to see the mid-transition shape. Reset the properties after.

### 12.5 Console checks

- Start capture before interacting.
- Read `errorsOnly: true` after each scenario.
- Fail on:
  - `View transition was skipped` caused by duplicate `view-transition-name`;
  - React `flushSync was called from inside a lifecycle method`;
  - `AbortError` from `img.decode()`;
  - CSP violations from a new inline style or script;
  - any uncaught error in a sheet close or focus return.

### 12.6 Functional scenarios

1. Navigate `/admin` → `/admin/manage` → `/admin/qr/:id` → back. Verify scroll restoration, focus on
   h1/back-row, and no double transition.
2. Open the inspector from a visible row; verify the QR morph; close; verify focus returns to the
   row.
3. Open the inspector from a row scrolled out of view; verify no morph and no error.
4. Open/close the delete dialog; verify Escape, scrim, focus trap, return focus.
5. Drag the mobile sheet down slowly and quickly; verify distance and velocity thresholds.
6. Toggle the switch, checkbox, segmented control, tabs, and sidebar items; verify no layout shift
   and the correct reduced-motion behavior.
7. Filter the card list; verify no stagger, no row lift, and no chart/table layout animation.
8. Trigger a toast; verify pause on hover/focus, exit timing, and live region text.
9. Navigate to `/login` and `/portal/login`; verify no view transition, no `data-vt` attribute, and no
   `[data-ui="ios26"]` ancestor. The login page must not inherit the motion tokens.
10. Force `document.startViewTransition = undefined`; navigate; verify the 160ms fade fallback and
    no errors.
11. Emulate reduced motion; repeat 1–8; verify no transforms, no shared element, no count-up, and
    focus/scroll unchanged.
12. Emulate forced colors and contrast more; screenshot every control state.

### 12.7 Pass/fail gates

- [ ] Login page pixel-identical (or intentionally unchanged) before/after.
- [ ] No route transition on auth paths.
- [ ] No duplicate-name skip errors.
- [ ] Scroll and focus correct on push, pop, and replace.
- [ ] Shared QR morph opens and closes; fallback works when the row is off-screen.
- [ ] Sheet focus trap, Escape, return focus, safe areas, drag thresholds.
- [ ] No layout shift from KPI, chart, skeleton, toast, or selection.
- [ ] Reduced motion: no transform, no shared morph, no count-up; content still updates.
- [ ] Reduced transparency / forced colors / contrast: opaque, legible, focus visible.
- [ ] No long task >50ms or CLS ≥0.02 in the measured scenarios.
- [ ] No console errors.

---

## 13. Implementation file plan

No code is written here. This is ownership, so the work can be split into reviewable PRs.

### 13.1 Files and responsibilities

| File | Owns | Change |
|---|---|---|
| `apps/web/src/lib/router.tsx` | Navigation state, history state, scroll/focus restoration, auth exclusion, VT orchestration | Refactor; add `RouteMotion`, `isAuthPath`, `shouldTransition`, `commitLocation`; keep `Link` API compatible |
| `apps/web/src/lib/view-transition.ts` (new) | `startViewTransition` wrapper, `flushSync`, `skipTransition`, `data-vt`, timing guards, `finally` cleanup | New |
| `apps/web/src/lib/useReducedMotion.ts` (new) | Live `useReducedMotion`, `useReducedTransparency`, `prefersReducedMotion()` | New; Foundation 4 owns |
| `apps/web/src/lib/motion.ts` (new) | `SPRING` constants, shared timing helpers | New; Foundation 4 owns |
| `apps/web/src/lib/shared-qr.ts` (new) | `qr-preview` name assignment/cleanup, decode-with-timeout, open/close helpers | New |
| `apps/web/src/styles/ios26.css` | Existing `[data-ui="ios26"]` skin: colour, geometry, glass, shell | Other workstream owns this file; do not duplicate its tokens. Add motion there only if the team decides not to split files |
| `apps/web/src/styles/ios26-motion.css` (new) | Tokens, page-transition pseudo-elements, reduced motion/transparency/forced-colors, shared-element CSS | New; imported after `ios26.css`; tokens scoped to `[data-ui="ios26"]` |
| `apps/web/src/styles/index.css` | Existing component classes; remove the global reduced-motion `!important` blanket; move control transitions to tokens | Edit |
| `apps/web/src/components/motion/RouteAnnouncer.tsx` (new) | Polite live region for route titles | New |
| `apps/web/src/components/motion/PageTransition.tsx` (new) | Fallback fade class and route-level transition metadata consumer; no wrapper around pages if VT handles it | New |
| `apps/web/src/components/ui/IosSheet.tsx` (new) + `IosSheet.css` | One dialog/sheet/drawer primitive: scrim, focus trap, Escape, drag, safe areas, desktop/mobile variants | New; Foundation 3 owns |
| `apps/web/src/components/ui/ToastStack.tsx` / `.css` | Keep logic; align tokens, exit, reduced motion | Edit |
| `apps/web/src/components/ui/Switch.css` | Replace `left`/`all` with transform, remove overshoot | Edit |
| `apps/web/src/components/ui/Checkbox.css` | Remove backdrop-filter; add draw-on check | Edit |
| `apps/web/src/components/ui/SegmentedControl.tsx` (new) | Shared sliding thumb; used by ECC, filters, bulk | New |
| `apps/web/src/components/ui/RollingStat.tsx` / `.css` | Duration 320ms, stagger 20ms, reduced-motion final state | Foundation 2 owns; edit |
| `apps/web/src/components/ScanChart.tsx` | Full-height track + scaled fill; reveal class; update-in-place | Edit |
| `apps/web/src/components/AppShell.tsx` | Split persistent shell, scroll-edge header, sidebar pill, mobile tab bar | In-progress redesign already has the glass shell, focus trap and mobile sheet; keep those, replace the scroll listener, add the shared nav pill/indicator, and make the shell persistent across routes |
| `apps/web/src/styles/ios26.css` (shell section) | Nav pill, tab indicator, scroll-edge glass, safe areas | Extend the existing file; Foundation 1 owns it |
| `apps/web/src/dashboard/App.tsx` | Route table with metadata; one persistent `AdminLayout`/`PortalLayout`; auth guard uses `motion: 'none'` | Refactor |
| `apps/web/src/dashboard/*Page.tsx` | Add `data-qr-source` / `data-qr-target`; replace local dialog markup with `IosSheet`; no per-page animation code | Page agents only; do not edit shared components |
| `apps/web/src/components/QrInspectorDrawer.tsx` | Use `IosSheet`; shared target; focus return | Foundation 3 |
| `apps/web/src/components/DeleteQrDialog.tsx` | Use `IosSheet`; destructive confirm; typed code | Foundation 3 |
| `apps/web/src/components/TemplateDownloadModal.tsx` | Use `IosSheet` | Foundation 3 |
| `apps/web/src/edge/profile-page.ts` | CSS-only avatar fade, link-row stagger, press, reduced motion; no JS | Page 10 |
| `apps/web/src/dashboard/LoginPage.tsx` / `LoginPage.css` | **Do not touch** | None |
| `docs/design/ios26-motion.md` | This spec | This document |

**Ownership follows `docs/design/ios26-page-map.md`.** Foundation 4 owns the router, the motion hooks,
`ios26-motion.css`, and this document. Foundation 3 owns `IosSheet`, `QrPreviewCard`, `ScanChart`,
`RollingCounter`, and `Generate`. Foundation 2 owns the control CSS. Foundation 1 owns `ios26.css`
and `AppShell`. Page agents add only `data-qr-source` / `data-qr-target` and page-scoped CSS; they do
not fork shared motion code. The login page is owned by no one on this workstream.

### 13.2 PR slices

1. **Tokens + accessibility foundation.** Add `ios26-motion.css`, `useReducedMotion.ts`, `motion.ts`, replace the global
   reduced-motion blanket, update button/switch/checkbox/segmented primitives. No route changes. Test
   `/login` pixel-identical.
2. **Persistent shell + scroll edge.** Refactor `AppShell` into shell regions; add the scroll-edge
   layer, sidebar pill, mobile tab indicator. No page transitions yet.
3. **Sheet primitive.** Build `IosSheet`, migrate the three modals and the mobile menu. Test focus,
   Escape, drag, safe areas.
4. **Router + page transitions.** Add route metadata, history state, `flushSync`, VT wrapper, auth
   exclusion, scroll/focus restoration, fallback. Test all routes except shared element.
5. **Shared QR.** Add the fixed `qr-preview` name, source/target markers, decode timeout, open/close,
   fallback.
6. **Data motion.** KPI timing, chart tracks/reveal, skeleton crossfade, toast tokens, list insertion,
   drag states.
7. **Per-page polish + QA.** Apply the per-page briefs, run the browse MCP matrix, fix, record.

Each PR must keep the login page untouched and must not commit generated QA screenshots.

### 13.3 Code review checklist

- No `transition: all`.
- No animation of `width`, `height`, `top`, `left`, `margin`, `padding`, `box-shadow`, `filter`, or
  `backdrop-filter` radius.
- No `!important` in motion code except an intentional third-party safety net.
- Every transform animation has a reduced-motion path.
- Every sheet has a focus trap, Escape, return focus, and safe-area padding.
- Every `view-transition-name` is unique at all times and cleaned up in `finally`.
- No motion on `/login` or `/portal/login`.
- No new dependency; `framer-motion` is already present.

---

## 14. Unresolved risks and open questions

1. **Router refactor is invasive.** Moving from per-branch `<AppShell>` to a persistent layout
   changes React reconciliation and could reveal stale state in `AppShell` (mobile menu open, scroll
   position). Test the mobile menu and theme toggle across every route. `[Risk: medium]`
2. **`flushSync` inside `startViewTransition`.** React 19 may warn if a state update originates in a
   lifecycle; the router calls it from event handlers and `popstate`, which is the supported path,
   but verify no warning in StrictMode. `[Risk: medium]`
3. **Safari view-transition differences.** Safari 18.0 supports the callback but not the options
   object/types; the plan avoids types. Safari may snapshot `position: fixed` elements differently;
   test the fixed sidebar/top bar and the mobile tab bar. `[Risk: medium]`
4. **QR decode timing.** Data-URL QR images may not be decoded when the new snapshot is taken. The
   120ms cap is a guess; measure on a slow device. If it fails often, skip the morph and ship the
   fade fallback. `[Risk: medium]`
5. **Scroll restoration on iOS Safari.** The toolbar changes the viewport and `scrollY` can be
   fractional; restoring inside the VT callback may fight Safari's own scroll restoration. Test
   back/forward with the toolbar expanded and collapsed. `[Risk: high]`
6. **Auth exclusion is only as good as the route table and the DOM scope.** A future route or a
   redirect through a non-auth path could start a transition on the login screen; an app root that
   puts `data-ui="ios26"` on a common ancestor could leak the skin and motion tokens into `/login`.
   Keep `isAuthPath` pure and unit-test it; render the auth route outside the `[data-ui="ios26"]`
   subtree; gate CSS with `data-vt`. `[Risk: medium]`
7. **The global reduced-motion blanket.** Removing it changes behavior on the login page and any
   component not yet migrated. Do it in a dedicated PR with before/after screenshots of `/login`.
   `[Risk: medium]`
8. **`prefers-reduced-transparency` is not available in Safari.** iOS users who enable Reduce
   Transparency get the default glass. The default must be legible; do not rely on the media query.
   A site-level solid-surface toggle is a product decision, not assumed here. `[Risk: medium]`
9. **Backdrop-filter cost on low-end Android.** Two persistent layers can drop frames during scroll.
   The fallback is a 92% opaque tint; test on a real device before shipping the glass. `[Risk:
   medium]`
10. **View Transition snapshot cost on `/admin/manage` and `/admin/qr/bulk`.** Large tables and
    preview grids may exceed the 50ms start budget. Keep the named elements to 3–4; skip the shared
    element first, then the VT. `[Risk: medium]`
11. **Chart markup change.** The current `ScanChart` bars use inline `height`; the transform-only
    reveal requires a full-height track + inner fill. This is a visual refactor and must preserve the
    chart's current axis, labels, and zero behavior. `[Risk: low]`
12. **Framer Motion bundle.** It is already present for toasts, so using it for drag settle is free.
    Do not add GSAP, Lenis, or another animation library; the system does not need them. `[Risk:
    low]`
13. **No motion on first page load vs. KPI count-up.** The KPI odometer is data arrival, not page
    entrance. If product reads it as an entrance animation, set it to the final value and keep only
    the chart reveal. This is a judgment call to confirm in review. `[Open question]`
14. **Should the mobile tab bar hide on scroll?** iOS sometimes hides it; Tapify keeps it fixed for a
    stable target. If product wants hiding, it must be a translateY on the shell, not a layout
    change, and it needs its own reduced-motion path. `[Open question]`
15. **Should cross-document view transitions be enabled for `/p/:code`?** This spec says no: the
    profile page is a separate document, CSS-only, and should be readable instantly. Revisit only if
    the profile becomes an SPA route. `[Open question]`
16. **`Generate` is an existing motion island.** It runs a canvas QR reveal with a ripple and has its
    own reduced-motion flag. It is not driven by the tokens in this document. Audit it: it must not
    run on every render, must stop when off-screen/hidden, and must settle immediately under reduced
    motion. If it cannot meet the budget, set `initialMade` by default in the redesigned pages.
    `[Risk: medium]`

---

## Appendix A — CSS tokens and global rules

This is the intended content of `apps/web/src/styles/ios26-motion.css`. It is a specification, not a file
that exists yet.

```css
[data-ui="ios26"] {
  /* Duration */
  --motion-instant: 0ms;
  --motion-press: 120ms;
  --motion-hover: 120ms;
  --motion-fast: 160ms;
  --motion-ui: 200ms;
  --motion-panel: 240ms;
  --motion-sheet-in: 360ms;
  --motion-sheet-out: 240ms;
  --motion-page-out: 160ms;
  --motion-page-in: 240ms;
  --motion-shared: 360ms;
  --motion-chart: 400ms;
  --motion-data: 320ms;
  --motion-toast-in: 200ms;
  --motion-toast-out: 160ms;
  --motion-skeleton: 160ms;

  /* Easing */
  --motion-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --motion-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --motion-ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --motion-ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --motion-ease-spring: linear(
    0, 0.0432 4.2%, 0.1402 8.3%, 0.2575 12.5%, 0.3764 16.7%,
    0.4867 20.8%, 0.584 25%, 0.667 29.2%, 0.7361 33.3%,
    0.7925 37.5%, 0.838 41.7%, 0.8743 45.8%, 0.9029 50%,
    0.9254 54.2%, 0.9428 58.3%, 0.9564 62.5%, 0.9668 66.7%,
    0.9748 70.8%, 0.9809 75%, 0.9856 79.2%, 0.9892 83.3%,
    0.9918 87.5%, 0.9939 91.7%, 0.9954 95.8%, 1
  );
  --motion-ease-linear: linear;

  /* Distance and scale */
  --motion-distance-1: 4px;
  --motion-distance-2: 8px;
  --motion-distance-3: 12px;
  --motion-distance-4: 16px;
  --motion-distance-dialog: 24px;
  --motion-scale-press: 0.97;
  --motion-scale-press-sm: 0.94;
  --motion-scale-enter: 0.98;
  --motion-scale-exit: 0.99;
  --motion-scale-drag: 1.015;
  --motion-scale-surface: 0.985;

  /* Material and stagger */
  --motion-opacity-scrim: 0.32;
  --motion-stagger: 40ms;
  --motion-stagger-max: 6;
  --motion-stagger-total: 200ms;
  --motion-blur-nav: 28px;
  --motion-blur-overlay: 24px;
}

/* Page transition: only while the router has set data-vt. */
html[data-vt]::view-transition-old(app-sidebar),
html[data-vt]::view-transition-new(app-sidebar),
html[data-vt]::view-transition-old(app-topbar),
html[data-vt]::view-transition-new(app-topbar),
html[data-vt]::view-transition-old(app-tabbar),
html[data-vt]::view-transition-new(app-tabbar) { animation: none; }

html[data-vt]::view-transition-old(root) {
  animation: motion-page-out var(--motion-page-out) var(--motion-ease-in) both;
}
html[data-vt]::view-transition-new(root) {
  animation: motion-page-in var(--motion-page-in) var(--motion-ease-out) both;
}

@keyframes motion-page-out { to { opacity: 0; } }
@keyframes motion-page-in { from { opacity: 0; } }

/* Shared QR */
html[data-vt='qr-open']::view-transition-group(qr-preview),
html[data-vt='qr-close']::view-transition-group(qr-preview) {
  animation-duration: var(--motion-shared);
  animation-timing-function: var(--motion-ease-sheet);
}
html[data-vt='qr-open']::view-transition-old(qr-preview),
html[data-vt='qr-open']::view-transition-new(qr-preview),
html[data-vt='qr-close']::view-transition-old(qr-preview),
html[data-vt='qr-close']::view-transition-new(qr-preview) {
  height: 100%;
  object-fit: contain;
  background: var(--surface);
}
html[data-vt='qr-open']::view-transition-image-pair(qr-preview),
html[data-vt='qr-close']::view-transition-image-pair(qr-preview) {
  border-radius: var(--radius-card);
  overflow: clip;
}

/* Reduced motion: tokens collapse, transforms drop out. */
@media (prefers-reduced-motion: reduce) {
  [data-ui="ios26"] {
    --motion-distance-1: 0px;
    --motion-distance-2: 0px;
    --motion-distance-3: 0px;
    --motion-distance-4: 0px;
    --motion-distance-dialog: 0px;
    --motion-scale-press: 1;
    --motion-scale-press-sm: 1;
    --motion-scale-enter: 1;
    --motion-scale-exit: 1;
    --motion-scale-drag: 1;
    --motion-scale-surface: 1;
    --motion-stagger: 0ms;
    --motion-stagger-total: 0ms;
    --motion-page-out: 100ms;
    --motion-page-in: 120ms;
    --motion-sheet-in: 120ms;
    --motion-sheet-out: 100ms;
    --motion-shared: 0ms;
    --motion-chart: 0ms;
    --motion-data: 0ms;
    --motion-toast-in: 120ms;
    --motion-toast-out: 100ms;
    --motion-skeleton: 80ms;
  }

  .segmented-thumb,
  .tab-indicator,
  .nav-pill,
  .switch-knob {
    transition: none;
  }
}

/* Reduced transparency: glass becomes opaque. */
@media (prefers-reduced-transparency: reduce) {
  .app-chrome,
  .app-tabbar,
  .sheet-panel,
  .tst-toast,
  .menu {
    background: var(--surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    border-color: var(--line-strong);
  }
}

/* Increased contrast: stronger edges, no translucency. */
@media (prefers-contrast: more) {
  .app-chrome,
  .app-tabbar,
  .sheet-panel,
  .tst-toast,
  .menu {
    background: var(--surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    border-color: var(--ink);
  }
  :focus-visible { outline-width: 3px; }
}

/* Forced colors: system palette, no material effects. */
@media (forced-colors: active) {
  .app-chrome,
  .app-tabbar,
  .sheet-panel,
  .tst-toast,
  .menu {
    background: Canvas;
    color: CanvasText;
    border: 1px solid CanvasText;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  :focus-visible { outline: 3px solid Highlight; }
  .chart-bar { forced-color-adjust: none; background: Highlight; }
}
```

**Implementation note (verified during the Foundation 4 pass).** `::view-transition-*` pseudo-elements
inherit from the document root element, not from a `[data-ui="ios26"]` element inside `<body>`. The
page-transition rules above therefore cannot read the scoped `--motion-page-*` tokens directly. The
implementation mirrors the four page values (`--motion-page-out`, `--motion-page-in`,
`--motion-ease-out`, `--motion-ease-in`) on `html[data-vt]` for the lifetime of a transition only.
Because the attribute is set by the router and removed in `finally`, the auth routes still never carry
a motion token. The scoped token block remains the single source for every other value.

---

## Appendix B — Spring math and linear() generation

`[Measured]` The SwiftUI/UIKit conversion used by public measurements:

```ts
const dampingRatio = bounce >= 0 ? 1 - bounce : 1 / (1 + bounce);
const mass = 1;
const stiffness = ((2 * Math.PI) / response) ** 2;
const damping = (4 * Math.PI * dampingRatio) / response;
```

For `.smooth` (response 0.5, bounce 0 → ratio 1): stiffness 157.9, damping 25.1.  
For `.snappy` (response 0.5, bounce 0.15 → ratio 0.85): stiffness 157.9, damping 21.4.  
For `.bouncy` (response 0.5, bounce 0.3 → ratio 0.7): stiffness 157.9, damping 17.6.  
For the sheet default (response 0.344, ratio 1): stiffness 333.6, damping 36.5.

The `--motion-ease-spring` linear() in Appendix A is a 24-sample critically damped spring curve.
The shape is fixed; the duration is set by the property using it (360ms for a sheet, 200ms for a
menu). It is an approximation for CSS; when Motion is available, use the `SPRING` constants because
they preserve velocity across interruption.

**Why no overshoot in CSS:** `linear()` can output values above 1, but an overshoot on opacity is
clamped and an overshoot on layout-adjacent transforms can look like a bounce. Tapify's interface
uses a critically damped curve; the only underdamped spring is the toast/snack settle, and its
overshoot is under 1%.

---

## Appendix C — Sources and evidence

**Apple**

- Human Interface Guidelines, Motion: <https://developer.apple.com/design/human-interface-guidelines/motion>
  — motion is purposeful, optional, brief, and generally avoided on frequent UI interactions.
- Human Interface Guidelines, Materials: <https://developer.apple.com/design/human-interface-guidelines/materials>
  — Liquid Glass is a functional layer for controls/navigation, not the content layer; regular vs
  clear; reduced transparency/motion.
- Human Interface Guidelines, Sheets: <https://developer.apple.com/design/human-interface-guidelines/sheets>
  — detents, grabber, swipe to dismiss, one sheet at a time, unsaved-changes confirmation.
- Human Interface Guidelines, Toolbars: <https://developer.apple.com/design/human-interface-guidelines/toolbars>
  — large title transitions to standard on scroll; concentric radii; avoid custom bar backgrounds.
- Adopting Liquid Glass: <https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass>
  — scroll edge effect, toolbar grouping, testing accessibility settings.
- WWDC25 “Get to know the new design system”: <https://developer.apple.com/videos/play/wwdc2025/356/>
  — scroll edge effects are not decorative; soft vs hard; one per view.
- WWDC25 “Meet Liquid Glass”: <https://developer.apple.com/videos/play/wwdc2025/219/>
  — lensing, materialize by modulating light, interactive flex, reduced motion disables elastic.
- WWDC23 “Animate with springs”: <https://developer.apple.com/videos/play/wwdc2023/10158/>
  — duration + bounce; `.smooth` 0 bounce, `.snappy` small bounce, `.bouncy` ~0.3; avoid >0.4.

**Web platform**

- MDN, `Document.startViewTransition()`: <https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition>
  — same-document transitions; callback; unique `view-transition-name`; options/types.
- MDN, Using the View Transition API: <https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using>
  — snapshot process; old/new pseudo-elements; `ready`/`finished`; duplicate names reject.
- web.dev, same-document view transitions Baseline: <https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available>
  — Baseline October 2025; Firefox 144; `view-transition-class`, `match-element`, types notes.
- Chrome for Developers, same-document view transitions: <https://developer.chrome.com/docs/web-platform/view-transitions/same-document>
  — `startViewTransition`; types and `:active-view-transition-type()`.
- MDN, `animation-timeline: scroll()`: <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timeline/scroll>
  — Baseline 2026; Chrome 115, Safari 26, Firefox 159.
- MDN, `prefers-reduced-transparency`: <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency>
  — Chrome/Edge 118+, Firefox behind a flag, Safari unsupported.
- Can I use, `prefers-reduced-transparency`: <https://caniuse.com/wf-prefers-reduced-transparency>
  — support table, late 2026.

**Third-party measurements (treated as evidence, not Apple tokens)**

- “The Apple Doesn't Fall Far From the Tree” (Raphael Salaja, 2026): measured SwiftUI/UIKit spring
  parameters, including the 0.344s sheet spring and the `.smooth`/`.snappy`/`.bouncy` ratios.
- “Liquid Glass accessibility: transparency and contrast” (Liquid Glass Design, 2026): web support
  for reduced transparency/contrast/forced colors and the Safari gap.
- “Liquid Glass on the web: support, performance, fallbacks” (Liquid Glass Design, 2026): tiered
  glass fallbacks and the cost of backdrop-filter.

**Installed skills**

- `design-taste-frontend/references/app-screens.md` — app-screen rules: no page-load entrance
  choreography, feedback-only motion, state coverage, tables/phone rules.
- `design-taste-frontend/references/motion.md` — tokens, easing families, “four questions before
  any animation”, reduced motion, generated-motion tells.
- `impeccable/reference/animate.md` and `polish.md` — motion thesis, material by meaning, timing
  table, interruption, accessibility.
- `60fps-animation` — transform/opacity only, FLIP, `will-change` discipline, profiling.
- `accessible-animation` — tiered reduced motion, 0.01ms vs 0s, live `matchMedia`.
- `page-transition-animation` — View Transitions architecture, shared elements, fallback guards.
- `micro-interaction` — 100–250ms UI feedback, asymmetric timing, `@starting-style`.
- `motion-art-direction` — one easing vocabulary, one timing scale, one transition family, restraint.

---

## Appendix D — Quick reference card

```
PAPER STAYS STILL. THE HAND ANSWERS. GLASS FLOATS.

Press        120ms down / 160ms up, scale .97
Hover        120ms color/border only
Focus        0ms, 2px ring, 2px offset
Toggle       180ms transform
Thumb/tab    240ms in-out
Menu/dialog  200ms, 8–12px rise, .98 scale
Sheet        360ms in / 240ms out, spring curve
Page         160ms out / 240ms in, crossfade
Shared QR    360ms, fixed name qr-preview
KPI          320ms odometer, 20ms digit stagger
Chart        400ms scaleY, 24ms bar stagger, max 14
List         40ms stagger, max 6, only new rows
Skeleton     160ms crossfade, no shimmer
Toast        200ms in / 160ms out
Scrim        0.32, no blur
Max moving   5 (8 absolute), 1 transform hero
Never        layout, shadow, blur radius, bounce, parallax, login page
```
