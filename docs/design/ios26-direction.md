# Tapify — iOS 26 direction

**Concept:** Liquid Glass ledger. A calm iPadOS/iPhone workspace around a precise print-and-redirect tool. The emerald sign-in page is the brand's front door; the workspace is the tool behind it.

This document locks the product decisions that sit on top of the Apple iOS/iPadOS 26 UI kit. The kit is a design reference, not a source of shipped Apple assets. Do not add SF Pro, Apple symbol SVGs, device chrome or widgets to the app.

## Direction

- **Ink-first controls with a teal signal.** Primary actions are near-black in light mode and white in dark mode. Teal is for live data, active states, the chart and at most one selected control per screen. Status uses the iOS semantic green/amber/red.
- **Opaque grouped content, glass chrome.** Grouped lists, forms and cards sit on opaque system surfaces. Liquid Glass is reserved for the sidebar, sticky toolbar, mobile tab bar, sheets, menus, toasts and floating primary action.
- **Desktop is iPadOS, not a blown-up phone.** Floating sidebar, sticky toolbar, large page title, grouped content.
- **Mobile is iPhone.** Large title, grouped lists, bottom tab bar, slide-up sheets, 44px touch targets.
- **No legacy paper/ledger skin.** The old warm-paper ground, Tanker page headings and hairline panel grid are replaced. Tanker remains only on the wordmark. Satoshi runs the interface.
- **Auth page is frozen.** `/login` and `/portal/login` keep their current visual and behavior. All new tokens are scoped under `[data-ui="ios26"]`; the auth page never receives that attribute.

## Type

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

No third face. No SF Pro. All numbers use `font-variant-numeric: tabular-nums`.

## Colour tokens

These are the product mapping. The kit's exact semantic values live in `docs/design/ios26-ui-kit.md`.

### Light

| Token | Value | Use |
|---|---|---|
| `--canvas` | `#F2F2F7` | grouped page ground |
| `--surface` | `#FFFFFF` | cards, rows, fields |
| `--raised` | `#F7F7FA` | inset wells, secondary surfaces |
| `--active` | `#E5E5EA` | selected nav, pressed row |
| `--line` | `#D1D1D6` | separators |
| `--line-strong` | `#C7C7CC` | control borders |
| `--ink` | `#000000` | primary text |
| `--muted` | `#545456` | secondary text |
| `--faint` | `#6C6C70` | meta, placeholders |
| `--accent` | `#0F766E` | links, data, active signal |
| `--accent-soft` | `#D9F3EE` | selected tint |
| `--accent-ink` | `#064E45` | text on accent-soft |
| `--positive` | `#1F7A36` | active/success text |
| `--positive-soft` | `#DFF5E5` | success tint |
| `--positive-ink` | `#0B3D1C` | success text on tint |
| `--negative` | `#D70015` | destructive/error text |
| `--negative-soft` | `#FFE5E7` | error tint |
| `--negative-ink` | `#5C0011` | error text on tint |
| `--warning` | `#C93400` | warning text |
| `--warning-soft` | `#FFF1E0` | warning tint |
| `--warning-ink` | `#5C1A00` | warning text on tint |
| `--neutral-soft` | `#E9E9EE` | neutral chip/tint |
| `--neutral-ink` | `#3A3A3C` | neutral text on tint |
| `--primary` | `#0B0B0C` | filled primary button |
| `--primary-ink` | `#FFFFFF` | primary button text |
| `--focus` | `#0F766E` | focus ring |
| `--chart` | `#0F766E` | scan bars |
| `--chart-grid` | `#E5E5EA` | chart grid |
| `--glass` | `rgba(255,255,255,0.72)` | chrome material |
| `--glass-strong` | `rgba(255,255,255,0.88)` | sheets/dialogs |
| `--glass-border` | `rgba(255,255,255,0.65)` | glass edge highlight |
| `--glass-shadow` | `rgba(0,0,0,0.10)` | floating chrome |

### Dark

| Token | Value |
|---|---|
| `--canvas` | `#000000` |
| `--surface` | `#1C1C1E` |
| `--raised` | `#2C2C2E` |
| `--active` | `#3A3A3C` |
| `--line` | `#38383A` |
| `--line-strong` | `#48484A` |
| `--ink` | `#FFFFFF` |
| `--muted` | `#B0B0B8` |
| `--faint` | `#99999F` |
| `--accent` | `#5EEAD4` |
| `--accent-soft` | `#133B36` |
| `--accent-ink` | `#A7F3E8` |
| `--positive` | `#30D158` |
| `--positive-soft` | `#12351F` |
| `--positive-ink` | `#B7F7C8` |
| `--negative` | `#FF453A` |
| `--negative-soft` | `#3A1212` |
| `--negative-ink` | `#FFD5D2` |
| `--warning` | `#FFB340` |
| `--warning-soft` | `#3A2A0A` |
| `--warning-ink` | `#FFE0A3` |
| `--neutral-soft` | `#2C2C2E` |
| `--neutral-ink` | `#D1D1D6` |
| `--primary` | `#FFFFFF` |
| `--primary-ink` | `#000000` |
| `--focus` | `#5EEAD4` |
| `--chart` | `#5EEAD4` |
| `--chart-grid` | `#2C2C2E` |
| `--glass` | `rgba(28,28,30,0.72)` |
| `--glass-strong` | `rgba(28,28,30,0.88)` |
| `--glass-border` | `rgba(255,255,255,0.12)` |
| `--glass-shadow` | `rgba(0,0,0,0.50)` |

All text tiers must meet 4.5:1 on the surface they sit on. Control boundaries must meet 3:1.

## Geometry

| Token | Value |
|---|---|
| `--radius-xs` | 6px |
| `--radius-sm` | 10px |
| `--radius-md` | 14px |
| `--radius-lg` | 20px |
| `--radius-xl` | 26px |
| `--radius-pill` | 999px |
| Sheet | 34px mobile / 20px desktop |
| Control height | 36px desktop / 44px mobile; icon 36 / 44 |
| Large action | 44px desktop / 48px mobile |
| Field height | 44px desktop / 48px mobile |
| List row | 52px desktop / 56px mobile |
| Page padding | 24–32px desktop / 16–20px mobile |
| Section gap | 24–32px |
| 4px spacing base | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 |

## Shell

- **Desktop:** 248px floating glass sidebar, 12px inset, 26px radius. Sticky 56px glass toolbar. Content max 1280px on the grouped canvas. No giant white sheet.
- **Mobile:** no sidebar; 56px glass toolbar, 64px glass bottom tab bar plus safe area, navigation sheet.
- **Sidebar:** brand at top; grouped nav rows 44px; active row uses accent-soft fill and accent icon; redirect policy card at the bottom; account/sign-out.
- **Toolbar:** breadcrumb left; primary action + theme toggle right; scroll-edge blur/border appears after scrolling.
- **Page header:** one `h1`, one sentence of scope, actions. Large title scrolls; toolbar stays.
- **Client portal:** same shell with client nav (`My cards`, `Request cards`), no admin-only actions.

## Components

- **Buttons:** filled (ink), tinted (accent-soft), gray (neutral-soft), plain (accent text), destructive (red text/fill), glass (floating chrome only). Sizes 32 / 36 / 44. Press scale 0.97.
- **Fields:** grouped form rows, label above, 12px radius, 1.5px boundary at 3:1, hint below, error inline. No floating-label notch in the new app skin; keep the auth page's notch untouched.
- **Search:** iOS search field with leading magnifier, clear button, 44px mobile height.
- **Segmented control:** track with sliding thumb, `aria-pressed`/`aria-current`, 2px inner padding, white thumb in light mode.
- **Switch:** iOS 51×31 track with 27px knob, teal on state. Keep the Uiverse credit in the source.
- **Checkbox:** 22px rounded square/circle with checkmark; keep the Uiverse credit.
- **Lists/tables:** grouped surface, 52px rows, 1px separators, 14px primary, 12px meta. No zebra. Numeric columns right-aligned and tabular.
- **Cards:** 16px radius, 1px line or tone step, no resting shadow. Shadows only on floating sheets/menus/toasts.
- **Sheets/dialogs:** 34px top radius mobile, 20px desktop; grabber; scrim; focus trap; Escape; safe-area padding. Context menus use 14px radius and a floating shadow.
- **Toasts:** top banner on mobile and desktop, glass, icon + title + action.
- **Empty states:** neutral symbol in a 48px circle, title, one sentence, one action.
- **Charts:** teal bars on a grouped surface, 4px top radius, 3–5 faint grid lines, no y-axis line, tooltip on hover/focus.
- **Icons:** Lucide only, 16/18/20px, 1.8px stroke. No Apple symbol exports.

## Motion

See `docs/design/ios26-motion.md` for exact values. Non-negotiables:

- transform/opacity only; no animated layout properties
- 420ms maximum; most feedback 120–260ms
- route content crossfade/rise; shell persists
- shared QR preview from card list to inspector/detail where stable
- sheets slide with a spring and support drag-to-dismiss
- reduced motion, reduced transparency and forced-colors fallbacks
- no looping motion except spinners/skeletons

## Exclusions

- `/login`, `/portal/login` and `LoginPage.*`
- printed card artwork and templates
- iOS-only keyboard, Face ID, home indicator, lock screen, Control Center, widgets, device frames
- Apple SF Pro, SF Symbols and exported Apple icon SVGs
