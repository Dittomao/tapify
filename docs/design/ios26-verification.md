# Tapify iOS 26 — verification brief

This is the independent verification brief. Verifiers do not edit code. They report findings with evidence; the fixer resolves them.

## Routes

Admin:
- `/admin`
- `/admin/manage`
- `/admin/clients`
- `/admin/qr/new`
- `/admin/qr/bulk`
- `/admin/qr/1` (and a profile-card detail after creating one)
- `/admin/qr/:id` not-found path

Client:
- `/portal`
- `/portal/login` (auth regression only)

Public:
- `/q/B4C7F8` (disabled)
- `/q/UNKNOWN` (not found)
- `/activate/9M4P2X` (unassigned/setup)
- an activated card's `/activate/:code` state
- `/p/:code` (profile, after creating one)
- `/p/UNKNOWN` (not found)

Auth:
- `/login` admin
- `/portal/login` client
- first-run setup on a temporary server

## Viewports and media

- 1440×1000
- 1280×800
- 1024×768
- 768×900
- 430×932
- 390×844
- 390×667

For every primary route:
- light and dark
- `prefers-reduced-motion: reduce`
- `forced-colors: active`
- `contrast: more`
- 200% zoom / large text where feasible

## Functional checks

- Admin login → `/admin`; client login → `/portal`; sign-out destinations.
- First-run setup (fresh server) → `/admin`.
- Create single QR → detail.
- Create bulk batch → ZIP download and result list.
- Cards search, status/owner/customer/domain/batch filters, sort, pagination.
- Select one/all, batch assign client, enable, disable, assign customer/link, export CSV.
- Inspect drawer open/close, save, copy, download, delete typed-code confirmation.
- Clients create/edit, password reset, assign/unassign cards, request approve/decline.
- QR detail redirect/profile switch, save, disable/re-enable/reset, delete.
- Client portal cards, filters, inspect, download, request cards, request history, logout.
- Activation redirect and profile modes, validation, success, disabled/not-found/active states.
- Public status disabled/not-found/active states.
- Profile 12 links, long text, avatar fallback, safe links, OG metadata.

## Visual checks

- One h1 per page; sentence case; no greeting.
- Large title, grouped surfaces, 12/16/26 radii, 52px rows, 44px controls.
- Glass only on chrome; content surfaces opaque.
- No content overflow at any width.
- No stretched cards, no orphan grid cells, no dead columns.
- Charts: 3–5 grid lines, no y-axis line, teal bars, readable ticks, no legend for one series.
- Tables: 52px rows, 12px sentence-case headers, right-aligned tabular numbers, one status mark, no zebra.
- Forms: label above, 44/48px fields, hints/errors visible, disabled readable.
- Sheets: 34px mobile top radius, 20px desktop, grabber, scrim, focus trap, Escape, return focus, body scroll lock.
- Toasts: top banner, not covering the toolbar, stack, live regions.
- Empty/loading/error states keep the frame and offer a next action.

## Motion checks

- Route transitions: content crossfade/rise; shell persists; auth routes excluded.
- Shared QR preview if implemented; stable fallback if not.
- Sheets: spring slide, drag-to-dismiss if implemented, no jank.
- Scroll edge: toolbar blur/border after scroll; no scroll jank.
- Segmented thumb; switch; checkbox; button press; row selection.
- KPI count-up with no layout shift; chart bars reveal once; list stagger limited.
- Reduced motion: no travel, complete final state, no missing content. Route changes commit
  immediately with no crossfade or translate (motion spec §3.6).
- `getAnimations()`: no layout property animations; no duration over 420ms except explicit exceptions.
- PerformanceObserver: no long tasks from motion; no CLS from count-ups.
- Max three simultaneous backdrop-filter layers; no animated blur.
- Forced colors: no glass-dependent meaning; focus and borders visible.

## Contrast

- Body text ≥ 4.5:1.
- Large text ≥ 3:1.
- UI boundaries/focus ≥ 3:1.
- Placeholders ≥ 4.5:1.
- Status text on tint ≥ 4.5:1.
- Glass text: measure against the actual composited background, not the CSS fill alone.

## Auth isolation

- `/login` and `/portal/login` must not receive `data-ui="ios26"`.
- Button/LabelInput/ThemeToggle/BrandMark base styles must remain unchanged.
- Pixel compare the auth screenshot before/after. Small anti-aliasing differences are acceptable only if the layout, colours and type are unchanged.
- Login, first-run setup, notices/errors, password reveal, role redirects must work.

## Code quality

- `corepack pnpm check` — 34/34 tests.
- `corepack pnpm build`.
- No new dependencies.
- No backend/API changes.
- No `LoginPage.*` changes.
- No dead CSS, unused imports, console errors.
- No hydration/SSR errors on profile.
- No layout shifts on load.

## Reporting

Numbered findings:
- severity: blocker / high / medium / low
- exact file:line or screenshot
- what is wrong and why it matters
- exact expected behavior
- confirmed vs subjective

Verifiers do not fix anything. If there are no flaws, say so explicitly.
