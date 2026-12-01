# Tapify — Design

**Direction:** Print-room ledger. Warm paper chrome, a white sheet, ink, and one teal signal for data.
The shell is a tinted L-frame (sidebar + top bar); the work sits on an inset white sheet. Depth comes
from a tone step and 1px lines, never shadows.

The reference is the Efferd `dashboard-2` density: a quiet sidebar, compact type, hairline-divided
panels, and no chrome competing with the data. Tapify's own identity comes from the print/card world
and from the permanent route: `Card CODE → /q/CODE → destination`.

## Stack

React + TypeScript + Vite + Tailwind CSS v4. No new UI framework, no component library migration.
All styling uses the tokens and component classes in `apps/web/src/styles/index.css`.

Fonts are self-hosted from `public/fonts/`: Satoshi Variable (300–900) and Tanker Regular, both under
the Fontshare Free Font License (see `public/fonts/LICENSE-FFL.txt`). Do not add a third webfont.

## Tokens

Defined in `apps/web/src/styles/index.css`. Use the Tailwind utilities generated from them:

| Role | Utility | Light | Dark |
|---|---|---|---|
| Chrome / page ground | `bg-canvas` | `#f2f0e9` | `#0a0b0a` |
| Sheet / panel | `bg-surface` | `#ffffff` | `#121412` |
| Raised well | `bg-raised` | `#f8f6f0` | `#191c18` |
| Active nav | `bg-active` | `#ebe8df` | `#242820` |
| Primary ink | `text-ink` | `#171916` | `#f1f2ed` |
| Secondary ink | `text-muted` | `#5f635b` | `#a8aca2` |
| Tertiary ink | `text-faint` | `#6c7067` | `#94988e` |
| Line | `border-line` | `#e6e2d7` | `#282c27` |
| Strong line / control | `border-line-strong` | `#d6d1c4` | `#3a3f38` |
| Signal / data | `text-accent`, `bg-accent` | `#0f6b5c` | `#63d3b6` |
| Accent tint | `bg-accent-soft` | `#e2f1ec` | `#12312a` |
| Primary button | `bg-primary` | `#1b1d19` | `#f1f2ed` |
| Positive | `text-positive` | `#247b50` | `#6fd6a4` |
| Warning | `text-warning` | `#92400e` | `#f0c26b` |
| Negative | `text-negative` | `#b4232b` | `#f08a90` |

- Accent is for **data** and at most **one control per screen**. It is not for every button, tab, or link.
- Primary buttons are near-black (light) / near-white (dark). Secondary buttons are white with a line.
- Radius: 8px cards, 6px controls, 16px sheet. No 12px default.
- Type: **Satoshi** 300–900 for body, controls, tables, IDs and URLs (with tabular figures).
  **Tanker** Regular for every `h1`–`h4`, the brand wordmark and display statements. Tanker is an
  all-caps display face; write headings in sentence case in the markup and let the face set the caps.
  No third loaded face.
- Sizes: page title 24–28 / 400 Tanker; section 16 / 400 Tanker; body 14 Satoshi; labels/meta 12;
  KPI 28/500 Satoshi. Nothing below 11.
- Numbers: `tabular-nums` on every KPI, table figure, counter, and chart label.
- Line-height: 1.2 titles, 1.5 body. `text-wrap: balance` on headings; `pretty` on paragraphs.
- No all-caps tracked labels. Sentence case, including table headers.
- No gradients, glows, glass, backdrop blur on surfaces, or decorative blobs.
- No shadows at rest. Only menus, dialogs and drawers may float.
- No icon in a tinted circle/square on a KPI or every card. Icons are 16px, grey, outline.
- No KPI sparklines. The trend lives in the one chart.
- No zebra rows, no header fill bands. Rules and space only.
- One status mark per row. Pale tint + dark ink. Never saturated fill with white text except a rare CTA.

## Shell

- Sidebar 228px, fixed, `bg-canvas`, no rule between it and the top bar.
- Top bar 48px on the chrome ground, no rule. Breadcrumb left; page primary action + theme toggle right.
- White sheet inset 8px from the right and bottom; 16px radius; 1px `line`; no shadow.
- Content: max 1240px, 24–28px padding; one gap value (24px) between major blocks.
- Mobile: sidebar becomes a 288px slide-over; a 5-item bottom nav stays; top bar keeps menu, title, action.
- The product's mark and name are always visible in the sidebar and in auth screens.

## Shared components

Use these instead of inventing new ones:

- `components/BrandMark.tsx` — QR module + tap ripple. Never replace with a generic icon.
- `components/ThemeToggle.tsx` — light/dark toggle; `ThemeProvider` in `main.tsx`.
- `components/ui/Button.tsx` — `Button` and `buttonClass({ variant, size })`.
- `components/ui/Badge.tsx` — neutral/positive/warning/negative/accent.
- `components/ui/PageHeader.tsx` — h1 + one-line finding + actions.
- `components/StatusText.tsx` — the one status pill for a QR.
- `components/RedirectRoute.tsx` — the signature Card → /q/CODE → destination strip.
- `components/ScanChart.tsx` — the one chart. Do not add a second chart library.
- `components/Generate.tsx` — the Bencho QR-reveal preview (MIT); pass the real QR data URL.
- `components/RollingCounter.tsx` — the quantity control (bulk runs, client batches, portal requests).
- CSS classes: `.sheet`, `.panel`, `.panel-header`, `.panel-title`, `.panel-desc`, `.panel-body`,
  `.kpi-strip`, `.kpi-cell`, `.kpi-label`, `.kpi-value`, `.kpi-note`, `.btn*`, `.input`, `.select`,
  `.label`, `.hint`, `.badge*`, `.data-table`, `.table-wrap`, `.num`, `.mono-id`, `.empty-state`,
  `.segmented`.

## Page rules

- Every page has exactly one `h1`. It is a noun, not a greeting.
- Title row: h1, one 13–14px sentence naming the finding or scope, then actions. Nothing else.
- The first block is the answer to the page's question; it is the largest block on the page.
- All blocks share the same left/right edges. Cards in one row share a bottom edge.
- Tables: 12px grey sentence-case header, 48–56px rows, 1px row rules, identity column widest,
  numbers right-aligned/tabular, one action at the far right. On mobile, rows become two-line list
  items; never make the page scroll sideways.
- Forms: label above field, 13/500; inputs 40px, 1px border, 6px radius; helper text under the field.
  On mobile, inputs are 16px to avoid iOS zoom.
- Empty states keep the frame, say one sentence, and offer the next action.
- Loading uses `.skeleton` at the final size. No shimmer gradients, no layout shift.
- Every control has hover, focus-visible, disabled, and (if it submits) loading feedback.
- Touch targets are at least 44px on mobile. Focus rings are 2px `focus` with 2px offset.
- Motion is feedback only: 120–200ms color/border/transform; no page or block entrance animations.
  `prefers-reduced-motion` disables it.
- Dark mode is not an inversion afterthought: check every page in both themes.

## Copy rules

- Use the product's words: card, code, destination, scan, batch, client.
- No marketing language, no invented claims, no vanity metrics.
- Use typographic punctuation: curly quotes, em dash, ellipsis. Code keeps straight quotes.
- Label actions by what they do: "Save destination", "Download card (PNG)", "Assign to client".
- Errors say what failed and what to do next. Do not blame the user.
