# Tapify — Design

**Direction: Liquid Glass ledger.** A calm iPadOS/iPhone workspace around a precise print-and-redirect
tool. The emerald sign-in page is the brand's front door; the workspace is the tool behind it.

Opaque grouped content, glass chrome. Cards, lists, forms and wells sit on solid system surfaces;
Liquid Glass is reserved for the sidebar, sticky toolbar, mobile tab bar, sheets, menus, toasts and a
floating primary action. Depth comes from a tone step, a hairline and a floating chrome shadow, never
from a raised white content sheet.

The reference is iOS/iPadOS 26 grouped layout, adapted to Tapify's print/card world and its permanent
route: `Card CODE → /q/CODE → destination`. The kit is a design reference, not shipped Apple assets:
no SF Pro, SF Symbols, device chrome or widgets.

## Stack

React + TypeScript + Vite + Tailwind CSS v4. No new UI framework, no component library migration.

- `apps/web/src/styles/index.css` holds the legacy paper/ledger tokens that the frozen auth screens use.
- `apps/web/src/styles/ios26.css` holds the iOS 26 tokens, typography, shell and material utilities.
  Every rule is scoped under `[data-ui="ios26"]`; the scope is the product skin.
- Fonts are self-hosted from `public/fonts/`: Satoshi Variable (300–900) and Tanker Regular, both under
  the Fontshare Free Font License (see `public/fonts/LICENSE-FFL.txt`). No third webfont, no SF Pro.

## Auth exception

`/login` and `/portal/login` are frozen. They keep the current emerald split-screen, paper ground,
Tanker headings and current behavior. Their `PublicShell variant="auth"` root never receives
`data-ui="ios26"`, and the root `:root` tokens are not changed. Do not restyle, retype or re-token the
auth pages while working on the app skin.

## Tokens

Defined in `ios26.css` on `[data-ui="ios26"]`. Use the Tailwind utilities generated from them
(`bg-canvas`, `text-ink`, `border-line`, …) or the CSS variables directly.

### Light

| Role | Variable | Value |
|---|---|---|
| Grouped ground | `--canvas` | `#F2F2F7` |
| Card / row / field | `--surface` | `#FFFFFF` |
| Inset well | `--raised` | `#F7F7FA` |
| Selected / pressed | `--active` | `#E5E5EA` |
| Separator | `--line` | `#D1D1D6` |
| Control border | `--line-strong` | `#C7C7CC` |
| Primary ink | `--ink` | `#000000` |
| Secondary ink | `--muted` | `#545456` |
| Meta / placeholder | `--faint` | `#6C6C70` |
| Signal / data | `--accent` | `#0F766E` |
| Selected tint | `--accent-soft` | `#D9F3EE` |
| Text on tint | `--accent-ink` | `#064E45` |
| Positive / tint / ink | `--positive` / `--positive-soft` / `--positive-ink` | `#1F7A36` / `#DFF5E5` / `#0B3D1C` |
| Negative / tint / ink | `--negative` / `--negative-soft` / `--negative-ink` | `#D70015` / `#FFE5E7` / `#5C0011` |
| Warning / tint / ink | `--warning` / `--warning-soft` / `--warning-ink` | `#C93400` / `#FFF1E0` / `#5C1A00` |
| Neutral / tint / ink | `--neutral-soft` / `--neutral-ink` | `#E9E9EE` / `#3A3A3C` |
| Filled primary | `--primary` / `--primary-ink` | `#0B0B0C` / `#FFFFFF` |
| Focus ring | `--focus` | `#0F766E` |
| Chart / grid | `--chart` / `--chart-grid` | `#0F766E` / `#E5E5EA` |
| Glass chrome | `--glass` / `--glass-strong` | `rgba(255,255,255,0.72)` / `rgba(255,255,255,0.88)` |
| Glass edge / shadow | `--glass-border` / `--glass-shadow` | `rgba(255,255,255,0.65)` / `rgba(0,0,0,0.10)` |

### Dark

| Role | Variable | Value |
|---|---|---|
| Grouped ground | `--canvas` | `#000000` |
| Card / row / field | `--surface` | `#1C1C1E` |
| Inset well | `--raised` | `#2C2C2E` |
| Selected / pressed | `--active` | `#3A3A3C` |
| Separator | `--line` | `#38383A` |
| Control border | `--line-strong` | `#48484A` |
| Primary ink | `--ink` | `#FFFFFF` |
| Secondary ink | `--muted` | `#B0B0B8` |
| Meta / placeholder | `--faint` | `#99999F` |
| Signal / data | `--accent` | `#5EEAD4` |
| Selected tint | `--accent-soft` | `#133B36` |
| Text on tint | `--accent-ink` | `#A7F3E8` |
| Positive / tint / ink | `--positive` / `--positive-soft` / `--positive-ink` | `#30D158` / `#12351F` / `#B7F7C8` |
| Negative / tint / ink | `--negative` / `--negative-soft` / `--negative-ink` | `#FF453A` / `#3A1212` / `#FFD5D2` |
| Warning / tint / ink | `--warning` / `--warning-soft` / `--warning-ink` | `#FFB340` / `#3A2A0A` / `#FFE0A3` |
| Neutral / tint / ink | `--neutral-soft` / `--neutral-ink` | `#2C2C2E` / `#D1D1D6` |
| Filled primary | `--primary` / `--primary-ink` | `#FFFFFF` / `#000000` |
| Focus ring | `--focus` | `#5EEAD4` |
| Chart / grid | `--chart` / `--chart-grid` | `#5EEAD4` / `#2C2C2E` |
| Glass chrome | `--glass` / `--glass-strong` | `rgba(28,28,30,0.72)` / `rgba(28,28,30,0.88)` |
| Glass edge / shadow | `--glass-border` / `--glass-shadow` | `rgba(255,255,255,0.12)` / `rgba(0,0,0,0.50)` |

- All text tiers meet 4.5:1 on the surface they sit on. Control boundaries target 3:1.
- Primary actions are near-black in light mode and white in dark mode. Teal is for live data, active
  states, the chart and at most one selected control per screen.
- Status uses the iOS semantic green, amber and red: pale tint plus dark ink. Never a saturated fill
  with white text except a rare CTA.
- No gradients, glows, decorative blobs, zebra rows or header fill bands.

## Type

Satoshi runs the interface. Tanker survives on the wordmark only.

| Role | Face | Size / line | Weight | Notes |
|---|---|---|---|---|
| Page title | Satoshi | 30 / 34 desktop, 26 / 30 mobile | 700 | tracking -0.02em |
| Section title | Satoshi | 20 / 24 | 600 | tracking -0.01em |
| Body | Satoshi | 15 / 22 | 400 | 16px on mobile inputs to avoid zoom |
| Label | Satoshi | 13 / 18 | 500 | sentence case |
| Meta / footnote | Satoshi | 12 / 16 | 400 | never below 11 |
| KPI figure | Satoshi | 30 / 34 | 600 | tabular figures |
| Table / list primary | Satoshi | 14 / 20 | 500 | |
| Table header | Satoshi | 12 / 16 | 500 | muted, sentence case |
| Button | Satoshi | 15 / 20 | 600 | |
| Wordmark | Tanker | 16 | 400 | brand only |

All numeric roles use `font-variant-numeric: tabular-nums`: KPIs, counters, table figures, chart labels,
codes and times. `text-wrap: balance` on headings, `pretty` on paragraphs. Sentence case everywhere,
including table headers; no all-caps tracked labels.

## Geometry

| Token | Value |
|---|---|
| `--radius-xs` | 6px |
| `--radius-sm` | 10px |
| `--radius-md` | 14px |
| `--radius-lg` | 20px |
| `--radius-xl` | 26px |
| `--radius-pill` | 999px |
| Product card / control / sheet | 16px / 12px / 34px mobile · 20px desktop (`--radius-card`, `--radius-control`, `--radius-sheet`) |
| Control height | 36px desktop / 44px mobile; icon 36 / 44 |
| Large action | 44px desktop / 48px mobile |
| Field height | 44px desktop / 48px mobile |
| List row | 52px desktop / 56px mobile |
| Page padding | 24–32px desktop / 16–20px mobile |
| Section gap | 24–32px |
| Spacing base | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 |

## Shell

The shell owns the frame; pages own the grouped content. It is built in `AppShell.tsx`, `PublicShell.tsx`
and the `.ui-*` rules in `ios26.css`.

- **Desktop is iPadOS.** A 248px floating glass sidebar sits 12px from the edge with a 26px radius. The
  sticky toolbar is 56px and floats 12px in. Content is max 1280px on the grouped canvas. There is no
  giant white sheet wrapper.
- **Mobile is iPhone.** No sidebar. A 56px glass toolbar, a 64px glass bottom tab bar plus safe-area
  padding, and a navigation sheet with a grabber, 26px top radius, scrim, Escape and focus restoration.
- **Sidebar.** Brand at top; Workspace and Create groups; 44px nav rows; the active row uses
  `--accent-soft` with an accent icon and `--accent-ink` text; redirect-policy card; account and sign-out.
  The skip link, breadcrumb `aria-current` and existing New QR action are preserved.
- **Toolbar.** Breadcrumb left; primary action and theme toggle right. Glass with a subtle edge highlight.
  The scroll edge strengthens the glass and shadow after scrolling. No layout properties animate.
- **Page header.** One `h1`, one sentence of scope, actions. The large title scrolls; the toolbar stays.
- **Public shell.** Grouped canvas, a floating glass top bar with brand and theme toggle, centered
  content and a footer. `variant="auth"` is the frozen auth path and must keep its exact current output.
- **Client portal.** Reuses `AppShell` with client nav (`My cards`, `Request cards`), the portal brand
  href and `role="client"`; no admin-only actions. AppShell accepts `navGroups`, `brandHref`, `role`,
  `accountEmail`, `navLabel` and `policyCard` without a component change.
- The product's mark and name are always visible in the sidebar, the mobile sheet and public screens.

## Materials

Use the existing utilities instead of inventing new ones:

- `.ui-glass` — chrome material with 28px blur, a 1px edge highlight and a floating shadow.
- `.ui-glass-strong` — sheets, menus and dialogs, 40px blur.
- `.ui-group` — opaque grouped surface, 1px line, 16px radius.
- `.ui-inset` — raised well, 12px radius.
- `.ui-scroll-edge` — sticky chrome; `data-scrolled="true"` strengthens the material.
- `.ui-wordmark` — the only Tanker use in the app.
- Focus: 2px `--focus` outline at 2px offset. Selection uses the accent tint.
- Do not add a resting shadow to a content card. Only floating chrome, sheets, menus and toasts lift.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast` and
  `forced-colors`. Backdrop blur falls back to an opaque surface; motion falls back to the final state.

## Shared components

Use these instead of inventing new ones. Foundation 2/3 own the control and data components.

- `components/BrandMark.tsx` — QR module + tap ripple. Never replace with a generic icon.
- `components/ThemeToggle.tsx` — light/dark toggle; `ThemeProvider` in `main.tsx`.
- `components/ui/Button.tsx` — `Button` and `buttonClass({ variant, size })`.
- `components/ui/Badge.tsx` — neutral/positive/warning/negative/accent.
- `components/ui/PageHeader.tsx` — h1 + one sentence + actions; the shell's large title.
- `components/StatusText.tsx` — the one status mark for a QR.
- `components/RedirectRoute.tsx` — the signature Card → /q/CODE → destination strip.
- `components/ScanChart.tsx` — the one chart. Do not add a second chart library.
- `components/Generate.tsx` — the Bencho QR-reveal preview (MIT); pass the real QR data URL.
- `components/RollingCounter.tsx` — the quantity control (bulk runs, client batches, portal requests).
- `components/ui/IosSheet.tsx` — shared sheet/dialog primitive (Foundation 3).
- CSS classes: `.ui-group`, `.ui-inset`, `.ui-glass`, `.ui-glass-strong`, `.panel`, `.panel-header`,
  `.panel-title`, `.panel-body`, `.kpi-strip`, `.kpi-cell`, `.kpi-label`, `.kpi-value`, `.kpi-note`,
  `.btn*`, `.input`, `.select`, `.label`, `.hint`, `.badge*`, `.data-table`, `.table-wrap`, `.num`,
  `.mono-id`, `.empty-state`, `.segmented`.

## Page rules

- Every page has exactly one `h1`. It is a noun, not a greeting.
- Title row: h1, one sentence naming the finding or scope, then actions. Nothing else.
- The first block is the answer to the page's question; it is the largest block on the page.
- All blocks share the same left/right edges. Cards in one row share a bottom edge.
- Cards use 16px radius, a tone step or 1px line, and no resting shadow. Grouped lists use opaque
  `surface` rows on the grouped canvas.
- Tables: 12px grey sentence-case header, 52px rows, 1px row rules, identity column widest, numbers
  right-aligned and tabular, one action at the far right. On mobile, rows become two-line list items;
  never make the page scroll sideways.
- Forms: label above field, 13/500; fields 44px desktop / 48px mobile, 12px radius, 1.5px boundary at
  3:1; helper text under the field. On mobile, inputs are 16px to avoid iOS zoom.
- Empty states: neutral symbol in a 48px circle, title, one sentence, one action.
- Loading uses `.skeleton` at the final size. No shimmer gradients, no layout shift.
- Every control has hover, focus-visible, disabled and (if it submits) loading feedback.
- Touch targets are at least 44px on mobile. Focus rings are 2px `focus` with 2px offset.
- Motion is feedback only for content: transforms and opacity, 120–260ms feedback, 420ms maximum;
  no page or block entrance choreography. Route transitions and floating-chrome motion follow
  `docs/design/ios26-motion.md`; the auth pages are excluded.
- Dark mode is not an inversion afterthought: check every page in both themes.
- The auth pages are the exception to this section; see the auth exception above.

## Copy rules

- Use the product's words: card, code, destination, scan, batch, client.
- No marketing language, no invented claims, no vanity metrics.
- Use typographic punctuation: curly quotes, em dash, ellipsis. Code keeps straight quotes.
- Label actions by what they do: "Save destination", "Download card (PNG)", "Assign to client".
- Errors say what failed and what to do next. Do not blame the user.
