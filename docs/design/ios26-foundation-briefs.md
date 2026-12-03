# Tapify iOS 26 — foundation briefs

These are the implementation briefs for Foundations 2–4. Foundation 1 owns the shell and tokens.

## Global rules

- All new visual styles are scoped under `[data-ui="ios26"]` (or a `.ui-ios` root inside a portal). The auth page must not receive the attribute.
- Do not change the root `:root` tokens. The auth page uses them.
- No new dependencies. `framer-motion` is already a dependency of `apps/web`.
- Use Satoshi; no SF Pro. Use Lucide; no Apple symbol exports.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency` and forced-colors.
- No animated layout properties.
- HMR is off. Reload after edits.
- Do not commit.

## Foundation 2 — controls and forms

Owned files:

- `components/ui/Button.tsx`
- `components/ui/Badge.tsx`
- `components/ui/LabelInput.tsx` + `LabelInput.css`
- `components/ui/Search.tsx` + `Search.css`
- `components/ui/Checkbox.tsx` + `Checkbox.css`
- `components/ui/Switch.tsx` + `Switch.css`
- `components/ui/ExpandButton.tsx` + `ExpandButton.css`
- `components/ui/CodeConfirmInput.tsx` + `CodeConfirmInput.css`
- `components/StatusText.tsx`
- `components/ui/ToastStack.tsx` + `ToastStack.css`
- `components/ui/CardMixBar.tsx` + `CardMixBar.css`
- `components/ui/RollingStat.tsx` + `RollingStat.css`
- new `components/ui/SegmentedControl.tsx` + `.css`

Requirements:

1. Button:
   - keep the existing `Button`/`buttonClass` API and variants
   - map primary to ink fill/white ink, secondary to gray tint, ghost to plain, danger to destructive, accent to teal tint
   - sizes: sm 32, md 36, lg 44 desktop; 44 minimum on mobile
   - 12px radius (pill allowed for icon/glass variants)
   - press scale 0.97, 120ms; focus ring 2px + 2px offset; disabled readable
   - optional `glass` variant for floating chrome, used sparingly
2. Badge:
   - pale iOS tint + dark ink for positive/warning/negative/accent; 20–24px tall; 11–12px text; no saturated fill with white text
3. LabelInput:
   - add `variant?: 'notch' | 'ios'` (default `notch`)
   - `ios`: label above field, 44/48px field, 12px radius, 1.5px boundary at 3:1, hint/error, 16px mobile text
   - default `notch` must keep the auth page pixel-identical
   - preserve password reveal, keyboard access, aria attributes, maxLength, disabled
4. Search:
   - static iOS search field with leading magnifier and clear button; 44px mobile, 36–40 desktop; keep props compatible
5. Checkbox:
   - 22px rounded check; keep Uiverse credit; scoped to `[data-ui="ios26"]`; keep API.
6. Switch:
   - iOS 51×31 track with 27px knob, teal on state, spring movement; keep Uiverse credit and API; scoped.
7. ExpandButton:
   - keep the expandable action API and Uiverse credit; restyle as an iOS tinted circular action / glass action; ensure it never breaks row layout; 44px mobile.
8. CodeConfirmInput:
   - iOS grouped field, monospace code, error state; preserve typed-code confirmation and API.
9. StatusText:
   - use Badge; active positive, unassigned warning, disabled neutral; one mark per row.
10. ToastStack:
   - move to top-center/top-right iOS banner with glass; stack, auto-dismiss, pause on hover/focus, action; portal root gets `data-ui="ios26"` so tokens apply; preserve live regions and reduced motion.
11. CardMixBar:
   - iOS segmented progress strip, teal/positive/neutral; no gradient.
12. RollingStat:
   - count-up with tabular numbers, no layout shift; reduced motion instant.
13. New SegmentedControl:
   - options, value, onChange, ariaLabel, fullWidth, count; sliding thumb; controlled; keyboard/ARIA; use for view switches, status filters, tabs and ECC where appropriate.
14. Verify:
   - `corepack pnpm typecheck`
   - `/login` unchanged (screenshot + computed styles)
   - a page with buttons/fields/switch/checkbox at 1440 and 390, light/dark
   - 44px targets, focus, disabled, loading
   - no console errors

## Foundation 3 — shared content and overlays

Owned files:

- `components/ScanChart.tsx`
- `components/QrPreviewCard.tsx`
- `components/Generate.tsx`
- `components/RollingCounter.tsx`
- new `components/ui/IosSheet.tsx` + `.css`
- `components/QrInspectorDrawer.tsx`
- `components/DeleteQrDialog.tsx`
- `components/TemplateDownloadModal.tsx`
- `components/ProfileEditor.tsx`
- `components/CardTemplatePicker.tsx`
- `components/ClientDropDock.tsx`
- `components/RedirectRoute.tsx`

Requirements:

1. IosSheet:
   - one shared primitive for mobile bottom sheets, desktop side sheets and centered dialogs/alerts
   - props: open/onClose/title/children/footer/variant (`sheet` | `side` | `alert`), size, labelledBy
   - portal root with `data-ui="ios26"`; scrim; 26px mobile top radius; 20px desktop; grabber on mobile
   - focus trap, initial focus, return focus, Escape, body scroll lock, safe-area padding
   - CSS enter/exit; Foundation 4 adds drag-to-dismiss
2. QrInspectorDrawer:
   - refactor to IosSheet side variant on desktop and bottom sheet on mobile; preserve every field/action
3. DeleteQrDialog:
   - use IosSheet alert variant; destructive hierarchy; typed code; consequence copy
4. TemplateDownloadModal:
   - use IosSheet; grouped options; progress/error/result
5. ScanChart:
   - grouped surface, teal bars, 3–5 grid lines, no y-axis line, 4px top radius, hover/focus tooltip; keep sr-only table; accept `bare`/`className` if useful
6. QrPreviewCard / Generate:
   - iOS framed preview; preserve real QR rendering and all props; no crop; subtle reveal
7. RollingCounter:
   - iOS stepper, 44px targets, rolling number; preserve value/min/max/onChange
8. ProfileEditor:
   - grouped iOS form, avatar dropzone, link rows with reorder/remove, 12-link limit; preserve all logic and `DitherUpload`
9. CardTemplatePicker:
   - iOS selection cards with ring/check; preserve selected value and images
10. ClientDropDock:
   - grouped/glass drop panel, 44px targets, drag states, empty state
11. RedirectRoute:
   - grouped route strip, mono code, chevrons, status dot; preserve compact/status
12. Verify:
   - typecheck; inspect drawer/dialog/download modal at 1440 and 390; keyboard, focus trap, Escape, scroll lock
   - reduced motion; no overflow; no console errors

## Foundation 4 — motion

Owned files:

- `apps/web/src/lib/router.tsx`
- new `apps/web/src/lib/useReducedMotion.ts`
- new `apps/web/src/styles/ios26-motion.css`
- `docs/design/ios26-motion.md`
- `apps/web/src/dashboard/App.tsx` — refactor the admin branches into one persistent AppShell layout so the sidebar/toolbar/tab bar are not remounted on route changes
- motion edits to shared shell/sheet/toast/chart/counter files after Foundation 1–3 finish

Requirements:

- native View Transitions for route changes; fallback CSS; skip auth routes
- focus management and route announcement; scroll to top
- persistent shell; named content transition
- stable shared QR preview if possible; fallback
- sheet drag-to-dismiss, velocity threshold, spring return
- scroll-edge glass toolbar, passive/scroll-driven; no jank
- segmented thumb, switch/checkbox, button press, row selection
- toast banner motion, chart reveal, count-up, list stagger
- exact tokens and reduced-motion final states
- verification with `browse.emulate({reducedMotion:'reduce', forcedColors:'active'})`, `getAnimations()`, PerformanceObserver
- no motion over 420ms; no layout properties
