# Tapify iOS 26 — page map and ownership

One dedicated agent owns each page. Shared components are frozen after the foundation phase. A page agent may only edit the files listed for its page plus a new page-scoped CSS file. It must not edit shared components, `LoginPage.*`, backend/API code, or another page.

## Shared ownership

Foundation 1 owns:

- `apps/web/src/styles/ios26.css`
- `apps/web/src/styles/index.css` (only to import the new sheet)
- `apps/web/src/components/AppShell.tsx`
- `apps/web/src/components/PublicShell.tsx`
- `apps/web/src/components/ui/PageHeader.tsx`
- `apps/web/src/components/BrandMark.tsx` (only if the new shell needs a local cutout token)
- `DESIGN.md`

Foundation 2 owns:

- `components/ui/Button.tsx`
- `components/ui/Badge.tsx`
- `components/ui/LabelInput.tsx` + `.css`
- `components/ui/Search.tsx` + `.css`
- `components/ui/Checkbox.tsx` + `.css`
- `components/ui/Switch.tsx` + `.css`
- `components/ui/ExpandButton.tsx` + `.css`
- `components/ui/CodeConfirmInput.tsx` + `.css`
- `components/StatusText.tsx`
- `components/ui/ToastStack.tsx` + `.css`
- `components/ui/CardMixBar.tsx` + `.css`
- `components/ui/RollingStat.tsx` + `.css`

Foundation 3 owns:

- `components/ScanChart.tsx`
- `components/QrPreviewCard.tsx`
- `components/Generate.tsx`
- `components/RollingCounter.tsx`
- `components/ui/IosSheet.tsx` + `.css` (new shared sheet/dialog primitive)
- `components/QrInspectorDrawer.tsx`
- `components/DeleteQrDialog.tsx`
- `components/TemplateDownloadModal.tsx`
- `components/ProfileEditor.tsx`
- `components/CardTemplatePicker.tsx`
- `components/ClientDropDock.tsx`
- `components/RedirectRoute.tsx`

Foundation 4 owns:

- `apps/web/src/lib/router.tsx`
- `apps/web/src/lib/useReducedMotion.ts` (new)
- `apps/web/src/styles/ios26-motion.css` (new)
- `docs/design/ios26-motion.md`
- `apps/web/src/dashboard/App.tsx` — persistent admin layout refactor for reliable route transitions
- motion hooks used by shared components

## Page ownership

| Page | Agent | Files it may edit | Must preserve |
|---|---|---|---|
| Overview | Page 1 | `dashboard/OverviewPage.tsx`, `dashboard/OverviewPage.css` | filters/search, export, KPI data, chart, cards table, attention/recent/top lists, loading/empty/error |
| Cards | Page 2 | `dashboard/ManageQrsPage.tsx`, `dashboard/ManageQrsPage.css` | search/filter/sort, list/batches, selection, drag assign, batch actions, inspect, delete, pagination |
| Clients | Page 3 | `dashboard/ClientsPage.tsx`, `dashboard/ClientsPage.css` | client list, requests, add/edit sheets, credential reset, status changes |
| New QR | Page 4 | `dashboard/NewQrPage.tsx`, `dashboard/NewQrPage.css` | name validation, template picker, QR preview, create + redirect |
| Bulk | Page 5 | `dashboard/BulkQrPage.tsx`, `dashboard/BulkQrPage.css` | batch name, quantity, template, ECC, ZIP download, results |
| QR detail | Page 6 | `dashboard/QrDetailPage.tsx`, `dashboard/QrDetailPage.css` | redirect/profile editing, save, status, chart, history, delete |
| Client portal | Page 7 | `dashboard/ClientPortalPage.tsx`, `dashboard/ClientPortalPage.css` | client isolation, cards, requests, inspector, downloads, logout |
| Activation | Page 8 | `dashboard/ActivatePage.tsx`, `dashboard/ActivatePage.css` | loading/not-found/disabled/active/setup/success, redirect/profile choice, toast |
| Public status | Page 9 | `dashboard/PublicStatusPage.tsx`, `dashboard/PublicStatusPage.css` | public fetch, not-found/disabled/active states, test redirect |
| Profile | Page 10 | `edge/profile-page.ts`, `edge/profile-page.test.ts` | escaping, OG metadata, 12-link limit, avatar, socials, safe links |

## Page-specific motion

- **Overview:** KPI count-up, chart bar reveal, attention/recent list stagger, no re-animation on filter changes.
- **Cards:** segmented thumb, row selection, shared QR preview to inspector, batch bar slide-up, filter sheet, drag/drop ring.
- **Clients:** tab thumb, grouped list reveal, add/edit sheet transitions, request status chip.
- **New QR:** template card spring selection, QR preview reveal, sticky action, success transition.
- **Bulk:** quantity roll, summary value transitions, download progress, success toast.
- **QR detail:** redirect/profile segmented control, shared QR preview, chart/history reveal, danger-zone confirmation.
- **Client portal:** section transition, request validation, inspector sheet, download sheet.
- **Activation:** choice-card selection, step transition, success check draw.
- **Public status:** card entrance, status icon transition, action press.
- **Profile:** avatar fade, link row stagger, press feedback, system dark mode.

## Per-page acceptance checklist

- One `h1`, sentence case, no greeting.
- No horizontal overflow at 1440, 1024, 768, 430 and 390.
- Light and dark.
- Reduced motion final state is complete; no missing content.
- Keyboard tab order and focus rings.
- Loading/empty/error/long-content states.
- No new dependencies.
- No shared-component edits.
- No `LoginPage.*` edits.
- `pnpm typecheck` and relevant tests.
- Screenshots saved and reported.
- Any shared-component request reported instead of forked.
