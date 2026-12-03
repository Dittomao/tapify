# Tapify iOS 26 — page briefs

These are the page-agent briefs. Read this with `ios26-direction.md`, `ios26-page-map.md`, the kit audit and the motion spec.

Shared rules:

- Work only on your owned page files plus a new page-scoped CSS file.
- Never edit `LoginPage.*`, shared components, backend/API code or another page.
- Use the shared tokens, shell and components. If something is missing, report it; do not fork it.
- Use `[data-ui="ios26"]` tokens already provided by the shell.
- Every app form field must pass `variant="ios"` to `LabelInput`; the default notch variant is for the frozen auth page only.
- Use the shared `SegmentedControl` for segmented filters/tabs/ECC; do not keep the legacy `.segmented` markup unless the page genuinely needs a different control.
- Use the shared `IosSheet` for dialogs, drawers and mobile sheets; do not create another modal chrome.
- HMR is off. After edits, reload the page and log in again; or use SPA `history.pushState` + `popstate`.
- Use port 3000 for read-only visual checks. For mutation tests, start `$env:PORT=32xx; corepack pnpm dev` and stop it afterwards. Never mutate the shared 3000 data.
- Test 1440×1000, 1024×768, 768×900, 430×932, 390×844, light/dark/reduced-motion.
- Use `browse` screenshots, console capture and keyboard checks. Report screenshot paths.
- Run `corepack pnpm typecheck` and targeted tests. Do not run a full build.

## 1. Overview (`/admin`)

**Job:** answer "what is happening with my cards right now" at a glance.

Structure:
- Large `Overview` title and one finding sentence.
- KPI group: total cards, scans today, last 7 days, lifetime scans. One grouped surface with dividers, 30px figures, tabular. No icons, no tinted tiles, no sparklines.
- Scan activity card: grouped surface, one teal bar chart, 3–5 grid lines, total in the header, hover/focus tooltip. Bars reveal once.
- Cards section: grouped list with search + status segmented filter; first 5 rows; status chip, scans, destination, one trailing chevron/action. Link "View all" to Cards.
- Needs attention: grouped list of unassigned cards; each row has code, name, Activate action. Empty state if none.
- Recent changes: grouped list, relative date right-aligned, destination/name left.
- Top cards: ranked list with a thin teal bar or count; no icon chips.

Motion: follow ios26-motion.md §9.2 — KPI odometer, chart reveal, attention/recent first-data row stagger. No section fades or page-load choreography.

Preserve: filters/search, Backup JSON, Export CSV, bulk generate link, data loading/empty/error, row inspect.

## 2. Cards (`/admin/manage`)

**Job:** find, filter, select and act on cards; switch between list and batches.

Structure:
- Large `Cards` title + counts.
- Toolbar group on one grouped surface: iOS search field, status segmented control, sort select, Filters button opening a sheet on mobile. View switch `List / Batches` as segmented control.
- Batch action bar: floating glass bar at the bottom when selection exists; pinned above mobile tab bar; slide-up. Buttons: Download cards, Assign to client, Re-enable, Assign customer/link, Export CSV, Disable. Destructive action separated.
- List: grouped surface, 52px rows. Columns: select, QR ID, card/owner, destination, status, scans, last scan, actions. On mobile, two-line rows with identity/status on line 1 and destination/figures on line 2; one trailing action. No horizontal page scroll.
- Batches view: grouped batch cards with count/active/unassigned/disabled/scans, owner, select/download/show cards; expanded rows. Drag handle remains.
- Row actions: Inspect, Copy, Delete. Use the shared context menu if available; otherwise keep one trailing menu with those actions. Do not lose any action.
- Inspect opens the shared inspector sheet. Delete uses the typed-code dialog.

Motion: follow ios26-motion.md §9.3 — segmented thumb, row selection, batch bar rise, filter sheet, context menu, drag/drop, shared QR lift.

Preserve: search, status/owner/customer/domain/batch filters, sorting, pagination, select all filtered, batch actions, drag-to-client, inspect, delete, export, empty/loading/error.

## 3. Clients (`/admin/clients`)

**Job:** manage client accounts and their card requests.

Structure:
- Large `Clients` title + summary.
- KPI group: client accounts, cards with clients, pending requests, admin inventory.
- Segmented tabs: Client accounts / QR requests.
- Client accounts: search field, grouped list/table with client, status, assigned cards, scans, requests, created, Manage. Mobile two-line rows.
- Requests: grouped list of requests with client, count, note, status, date, Review/Approve/Decline. Preserve review flow.
- Add client: sheet with name, email, password, notes, card assignment. Edit client: sheet with status/password/notes.
- Destructive actions: disable client / remove access in a separate danger section with confirmation.

Motion: follow ios26-motion.md §9.4 — tab indicator, first-data row stagger, sheet transitions, status-chip crossfade. No page-load section entrance.

Preserve: search, tabs, create/edit client, password reset, assign/unassign cards, request review, statuses, loading/empty/error, all API behavior.

## 4. New QR (`/admin/qr/new`)

**Job:** create one permanent /q/CODE card.

Structure:
- Large `New QR code` title + explanation.
- Two-column desktop: left grouped form (card name, "destination is set after creation" note, what happens next), right sticky preview card (template picker, QR preview, permanent address, ECC segmented, stamp switch, copy).
- Mobile: form first, preview second, sticky bottom Create action.
- Template picker: four cards with selected state ring/ticks; use the shared picker.
- Preview uses the shared Generate/QR preview; keep the real sample code.
- Create action: primary, loading state, success navigates to detail with a route transition.

Motion: follow ios26-motion.md §9.5 — existing Generate preview motion, 160ms template selection, standard success navigation. No extra preview animation.

Preserve: name optional, template selection persistence, ECC, stamp, copy, create API, validation, loading/error.

## 5. Bulk generate (`/admin/qr/bulk`)

**Job:** create a print run of inactive cards and download one ZIP.

Structure:
- Large `Bulk generate` title + test-address notice (warning tint).
- Two-column: left grouped setup (batch name, quantity stepper, template picker, ECC segmented, stamp switch), right summary (preview, cards count, batch automatic, template, ECC, downloads, inactive note).
- Mobile: setup first, summary second, sticky Generate action.
- Results: grouped result list with codes, status, copy/download; success toast; progress while generating.
- Quantity: shared rolling counter, 1–100; summary updates.

Motion: follow ios26-motion.md §9.6 — RollingCounter, 240ms segmented thumb, 160ms selection, determinate progress, result fade. No row stagger for a large run.

Preserve: batch name, quantity, template, ECC, stamp, ZIP generation/download, results, errors, inactive note.

## 6. QR detail (`/admin/qr/:id`)

**Job:** manage one card's destination, status, history and print preview.

Structure:
- Large title: card label (or code), one meta line; actions Copy redirect URL, Test redirect, Back to cards.
- RedirectRoute strip at top.
- Two-column desktop: left destination editor (segmented Redirect / Profile, card name, URL or ProfileEditor, Save; status row with Disable/Re-enable/Reset), right sticky print preview (template picker, QR, address, ECC, stamp, download).
- KPI group: today, last 7, last 30, lifetime.
- Scan activity chart.
- Change history grouped list.
- Danger zone: permanent delete, separate, negative surface, typed-code confirmation.
- Mobile: stacked; sticky save/action; delete reachable through the page.

Motion: follow ios26-motion.md §9.7 — shared QR preview, 160ms form crossfade, chart reveal once, inline save confirmation, typed-code sheet. No page-load choreography.

Preserve: redirect/profile switching, profile editing, save, label, status transitions, reset, delete, copy/test/back, chart, history, loading/error/not-found.

## 7. Client portal (`/portal`)

**Job:** let a client manage their own cards and request more.

Structure:
- Use the shared AppShell with client nav: My cards, Request cards. Client brand/email in sidebar; no admin-only actions.
- Large title + summary; KPI group (assigned, active, scans today, lifetime).
- My cards: search, status filter, grouped card list/table; select/download/disable where allowed; inspect sheet; download sheet. Read-only isolation from other clients.
- Request cards: request form (count, note), submit; request history grouped list with status.
- Mobile bottom tab bar; sheet forms; no horizontal scroll.

Motion: follow ios26-motion.md §9.8 — local section crossfade, KPI odometer, shared QR inspector, request validation, sheet transitions. No page-load stagger.

Preserve: client isolation, data, selection, filters, inspect, downloads, request count/note, pending/approved/declined, logout.

## 8. Activation (`/activate/:code`)

**Job:** first-scan public setup, or explain why setup is unavailable.

Structure:
- PublicShell centered card, max ~520.
- States: loading, not found, disabled, active/no setup, unassigned/setup, success.
- Unassigned: status badge, RedirectRoute, title, explanation, two choice cards (Redirect to a link / Create a profile page), label, URL or ProfileEditor, primary activate action, error. Choice cards use radio semantics.
- Success: status badge, destination/profile link, title, explanation, test/open action, manage action if authenticated, "later edits in dashboard" note.
- Disabled/not found/active: one clear explanation and action; no dead ends.
- Use the shared ProfileEditor.

Motion: follow ios26-motion.md §9.9 — 140ms choice selection, 160ms form crossfade, one route trace on success, 240ms check draw, no confetti.

Preserve: all states, validation, activate redirect/profile, label, copy profile link, toast, authenticated manage link, no edit form after activation.

## 9. Public status (`/q/:code`)

**Job:** explain a card that is not redirecting.

Structure:
- PublicShell, centered glass/grouped card, max ~480.
- Header: Card status + status chip.
- Not found: title, sentence, code route, "Go to Tapify home".
- Disabled: title, sentence, code, "Scans do not redirect while disabled"; no test redirect.
- Active: title, sentence, code, "Test the redirect".
- Loading skeleton at final size.
- Keep `aria-live` and status semantics.

Motion: follow ios26-motion.md §9.10 — one 200ms card fade/8px and a 160ms status-icon crossfade. No stagger. Reduced motion removes the fade.

Preserve: public fetch, status mapping, route, links, no unauthorized data.

## 10. Profile (`/p/:code`)

**Job:** a fast, polished public link-in-bio page.

Structure:
- Self-contained inline CSS, max ~520, grouped canvas.
- Avatar, name, headline, bio; grouped link rows with icon tile, label, chevron; social circles; footer wordmark.
- Dark mode via prefers-color-scheme; safe areas; 12 links.
- Avatar fade, row stagger, press feedback, reduced motion.
- Keep tests, metadata, escaping, safeHref.

Motion: follow ios26-motion.md §9.11 — the one public-page entrance: avatar fade, link rows rise 8px with 40ms stagger, press scale. No loop.

Preserve: all metadata, escaping, link limit, avatar URL, external link behavior, CSP.
