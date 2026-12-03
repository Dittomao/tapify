# iOS 26 UI Kit audit for Tapify

**Status:** design-system reference and mapping. No application code, tokens or components were changed.
**Branch:** `feat/ios26-ui-kit`
**Date:** 2026-12-03
**Source:** `UI Kit.zip` (Apple Design Resources, “iOS and iPadOS 26 (Community)”)
**Audience:** the design and implementation agents working on the Tapify iOS 26 redesign.
**Scope note:** the audit is against the source kit and the baseline app read at the start of the audit. Concurrent redesign work in the same checkout is not evaluated here.

---

## 1. Source and licensing

The source archive is Apple Design Resources’ **iOS and iPadOS 26 UI Kit**. It is a design reference for layout, component states, materials and metrics. It is **not** a source of shippable assets.

The .fig contains Apple’s own license text. The relevant restriction is explicit:

> “THE APPLE DESIGN RESOURCES LICENSED HEREUNDER ARE TO BE USED SOLELY FOR CREATING MOCK-UPS OF USER INTERFACES DESIGNED FOR USE IN SOFTWARE PRODUCTS THAT RUN ONLY ON APPLE’S macOS, iOS, watchOS, tvOS, AND/OR visionOS OPERATING SYSTEM SOFTWARE.”
>
> “You may not embed the Apple Design Resources in any software programs or other products.”

Tapify is a web application that runs on non-Apple operating systems. Therefore:

- **Do not ship** SF Pro, SF Compact, SF Symbols, Apple app icons, device bezels, wallpapers, status-bar glyphs, home indicators, keyboard artwork, notification-center chrome, or any exported SVG/PNG from this kit.
- **Do not copy** the Liquid Glass bitmap/noise/refraction assets into the product.
- Treat the kit as a **comparative reference**: measurements, hierarchy, state logic, material behaviour and component anatomy may inform original work; the assets themselves may not be redistributed.
- Apple’s San Francisco font is under a separate license. Tapify already ships Satoshi and Tanker under the Fontshare Free Font License; keep those.
- The license question (“may a web product even use this kit as a mock-up reference?”) is flagged in §15 for legal review. This audit records what the file contains; it does not grant rights.

**Recommendation:** use the kit to extract numbers and patterns, then redraw every visual in Tapify’s own type, colour and icon system.

---

## 2. File inventory: every entry in the archive

`UI Kit.zip` has six entries: one directory and five files.

| Entry | Size | What it is | What it contributed |
|---|---:|---|---|
| `UI Kit/` | 0 B | Archive directory | Container only. |
| `UI Kit/colors.json` | 17,885 B | Figma plugin export of colour usage | 321 used hex values, 147 variable references, the semantic `vars` names. It is a **usage census**, not a token definition file: `tokens.colors` is empty. |
| `UI Kit/fonts.json` | 11,655 B | Figma plugin export of font usage | 88 family/style/size combinations across SF Pro, SF Compact and SF Compact Rounded, with usage counts. `tokens.fonts` is empty. |
| `UI Kit/components.json` | 100,095 B | Component inventory | 97 component sets, 57 components, 604 variants, names, node IDs, sizes and variant properties. |
| `UI Kit/figma-icons.zip` | 20,953,887 B | SVG export bundle | 375 archive entries, 82 unique file paths, 66 unique basenames. Mostly duplicated layer exports, not an icon library. See Appendix B. |
| `UI Kit/iOS and iPadOS 26 (Community).fig` | 106,245,450 B | Figma design file | 46 pages, 29,847 scene nodes, 12 variable sets, 137 variables, 417 embedded images, 5,104 blobs, thumbnail, metadata. |

Inside the .fig container:

| Part | Size / count | Notes |
|---|---:|---|
| `canvas.fig` | 4,394,629 B | `fig-kiwi` binary, format version 106. |
| `thumbnail.png` | 151,387 B | 400×225 cover render; confirms the official Apple Design Resources cover. |
| `meta.json` | 333 B | File name, export timestamp `2026-12-03T10:22:59.497Z`, background `#f5f5f7`, 1920×1080 render coordinates. |
| `images/*` | 417 files | Embedded bitmaps for wallpapers, device finishes, avatars, app icons and examples. Listed, not visually audited. |

The figma-icons archive resolves to **82 real files** because 293 entries share paths with earlier entries (for example `icons/Frame.svg` appears 78 times and `icons/Battery_Icon.svg` 46 times). The ZIP is a layer-export dump, not a coherent symbol set.

---

## 3. Parsing method and coverage

### 3.1 Method

- Parser: **openfig-core 0.4.1** (MIT, `OpenFig-org/openfig-core`), installed in a temporary folder outside the repository. It was **not** added to `package.json`, `pnpm-lock.yaml` or any workspace package.
- Runtime: Node.js 24.13.0 on Windows.
- The parser read `canvas.fig` directly, including the kiwi schema and message, then reconstructed the node tree from `nodeChanges` and `parentIndex`.
- All conclusions below were cross-checked against `components.json` by node ID.
- The Figma MCP was not used, so the Starter quota was not consumed.

### 3.2 What was read successfully

- **46 pages** (`CANVAS`): 37 content/component/token pages, 4 meta pages, 1 internal canvas and 4 divider pages.
- **29,847 nodes**, including: 7,896 `FRAME`, 8,583 `INSTANCE`, 3,968 `SYMBOL`, 5,564 `TEXT`, 1,882 `ROUNDED_RECTANGLE`, 1,210 `VECTOR`, 284 `BOOLEAN_OPERATION`, 188 `ELLIPSE`, 50 `SECTION`, 137 `VARIABLE`, 12 `VARIABLE_SET`.
- **All 97 component-set frames and all 57 top-level components** in `components.json`.
- **604 component variants**, including their names, property axes, sizes and node IDs.
- Per-node: type, name, size, transform, visibility, opacity, stack layout (direction, gap, padding, alignment), corner radii, fills, strokes, effects, text characters, font family/style/size, line height, letter spacing and text alignment.
- **12 variable sets / 137 variables**: 109 colour, 21 float, 7 string. Colour variables have four modes: Light, Dark, IC - Light, IC - Dark. Float variables include Liquid Glass parameters, sheet radii and scroll-edge blur.
- **Materials**: all five glass styles in light and dark, their fills, background-blur radii and the GLASS effect parameters.
- **Effects**: background blur, progressive blur, drop shadows and glass effects.
- **Component states**: enabled/disabled, destructive, tinted, selected, on/off, placeholder/value/typing/focused, regular/tall, swipe left/right, 2–5 segments, 0–100% slider, and others.
- **Text styles**: the “Text Styles and Dynamic Type” page supplied the canonical scale, including tight and loose leading variants; the 88 font combinations in `fonts.json` corroborated the usage.

### 3.3 Verification against `components.json`

Every inventory entry was looked up by node ID in the parsed document and compared on type, name and size.

| Check | Result |
|---|---|
| Component-set IDs found | 97 / 97 |
| Component IDs found | 57 / 57 |
| Name mismatches | 0 |
| Size mismatches (>0.51 px) | 0 |
| Node types | 97 `FRAME` (sets), 57 `SYMBOL` (components) |
| Variants accounted for | 604 / 604 |

This is the strongest verification available offline: the inventory and the .fig describe the same nodes, with no name or size drift.

### 3.4 What was **not** read, and why

| Gap | Consequence |
|---|---|
| Figma **style definitions** (`styleIdForText`, `styleIdForFill`, effects) are referenced but the style table is not present in `nodeChanges`. | Typography was reconstructed from the text-style specimen page and literal text nodes, not from named style objects. Names are trustworthy; the style graph is not reconstructed. |
| **5,104 blobs** were not decoded. | Vector geometry, some image masks and plugin payloads are opaque. No geometry was rendered. |
| **417 images** were listed but not visually classified. | Wallpapers, bezels, avatars and app icons are known by node usage, not by opening every bitmap. |
| **Plugin data** and prototype interactions were not interpreted. | No animation or prototype timing tokens were extracted. The kit documents states, not motion. |
| Some variables are **external-library references** without values in this file (for example a duplicate `Labels/Secondary`, `Subcomponents/*`, `Accents/Blue` from another library). | Those duplicates were excluded from the token tables. Local `Colors` variables were used instead. |
| `components.json` contains only the **published** 97 sets / 57 components. The .fig has 3,968 `SYMBOL` nodes. | Local, unpublished variant groups (Tab Bar, Segmented Control, Text Field, Toggle, Stepper, Slider, Progress, Search, Sidebar rows, Toolbar buttons) were measured directly and are listed in Appendix C. They are **not** counted in the 154 inventory mappings. |
| `GLASS` effects and `PROGRESSIVE` blur are Figma-specific. | Web recipes in §5.6 are approximations, clearly labelled. Exact refraction/noise cannot be reproduced with CSS. |
| The file contains **no motion tokens**. | The audit does not invent iOS durations. Tapify’s existing 120–200 ms feedback rule stands until a motion decision is made. |

### 3.5 Conflicting values found in the source

These are real inconsistencies in the file, not parser errors:

1. **Sheet radius.** Variables declare `Sheet/iPhone/Top Radius = 34`, `Sheet/iPhone/Bottom Radius = 58`, `Sheet/iPad/Radius = 38`. The actual sheet frames in this build use a **38 px top radius** (and 38 all round on iPad). The change log says the bottom radius was increased, which may explain the variable-only 58.
2. **Caption 1 emphasized weight.** The change log (26.3.3) says Caption 1 emphasized changed from medium to semibold. The specimen still shows **Medium** for tight-leading Caption 1.
3. **Accessible colour modes.** Several IC background values look inconsistent (for example `Backgrounds/Primary - Elevated` is `#1c1c1e` in IC - Light). Only label/foreground accessible values are recommended below.
4. **Tab bar inset.** The change log says 21 pt left/right/bottom. The symbol’s stack padding is 25, but its glass background is 360 wide on a 402 screen, which yields the documented 21 pt inset. Use 21.

Everything else in the token tables is a direct value from a variable or a measured node.

---

## 4. Executive summary

1. **iOS 26 is a glass-and-pill system.** The recurring geometry is: 28/34/50 px text buttons, 52 px fields with 26 px radius, 52/68 px list rows, 32 px segmented controls, 64×28 px switches, 34 px alert radius, 38 px sheet radius, a floating 360×62 tab bar inset 21 px, and 44 px minimum hit targets.
2. **The kit’s material language is Liquid Glass**, not flat translucency: refraction, specular edge, frost, depth, splay and dispersion. CSS can only approximate the blur, tint, saturation and 1 px highlight. Full refraction is out of scope for the web.
3. **Most of the kit is not a Tapify control.** Of the 154 published items, only **5 are direct USE**, **43 are ADAPT** and **106 are EXCLUDE**. The exclusions are device chrome, system UI, app icons, keyboards, share sheets and kit helpers.
4. **Tapify’s current direction is the opposite of iOS 26’s material direction.** `DESIGN.md` says “No gradients, glows, glass, backdrop blur on surfaces”, 8 px cards, 6 px controls, 40 px inputs. A redesign that adopts iOS 26 glass would overturn that rule. This audit does not make that decision; it records the conflict.
5. **Several Tapify surfaces have no iOS 26 counterpart**: data tables, charts, checkboxes, toasts, QR previews and the dashboard KPI strip. These must remain original web components informed by type, spacing and state logic, not copied from the kit.
6. **The best fit is structural, not decorative**: the mobile tab bar, sheet/dialog anatomy, list-row metrics, button size/state matrix, field metrics and the sidebar row model can improve Tapify without turning the product into an iOS clone.

---

## 5. Design tokens

### 5.1 How the colour tokens were recovered

`colors.json` does not define tokens. It reports colours actually used in the file:

- 321 distinct hex values.
- 147 references to named variables.
- The `vars` object maps usage back to Figma variable names such as `Labels/Primary`, `Backgrounds/Primary` and `Fills/Tertiary`.
- The .fig’s `Colors` variable set then supplies the authoritative values in four modes.

The table below uses the .fig variable values. Alpha is shown as a percentage after the hex. `#3c3c43 60%` means `rgba(60,60,67,0.60)`.

### 5.2 Core semantic colours

| Role | Light | Dark | Notes |
|---|---|---|---|
| Labels/Primary | `#000000` | `#ffffff` | Text and icons. |
| Labels/Secondary | `#3c3c43 60%` | `#ebebf5 70%` | Descriptions, subtitles. |
| Labels/Tertiary | `#3c3c43 30%` | `#ebebf5 30%` | Placeholder, disabled-ish text. |
| Labels/Quaternary | `#3c3c43 18%` | `#ebebf5 16%` | Faint separators/labels. |
| Backgrounds/Primary | `#ffffff` | `#000000` | Base surface. |
| Backgrounds/Primary - Elevated | `#ffffff` | `#1c1c1e` | Cards, popovers. |
| Backgrounds/Secondary | `#f2f2f7` | `#1c1c1e` | Grouped page ground. |
| Backgrounds/Secondary - Elevated | `#f2f2f7` | `#2c2c2e` | Raised ground. |
| Backgrounds/Tertiary | `#ffffff` | `#2c2c2e` | Third-level surface. |
| Backgrounds/Tertiary - Elevated | `#ffffff` | `#3a3a3c` | Third-level raised. |
| Backgrounds (Grouped)/Primary | `#f2f2f7` | `#000000` | Grouped list ground. |
| Backgrounds (Grouped)/Primary - Elevated | `#f2f2f7` | `#1c1c1e` | Grouped card. |
| Backgrounds (Grouped)/Secondary | `#ffffff` | `#1c1c1e` | Grouped row. |
| Backgrounds (Grouped)/Secondary - Elevated | `#ffffff` | `#2c2c2e` | Grouped raised row. |
| Backgrounds (Grouped)/Tertiary | `#f2f2f7` | `#2c2c2e` | Grouped inset. |
| Backgrounds (Grouped)/Tertiary - Elevated | `#f2f2f7` | `#3a3a3c` | Grouped inset raised. |
| Fills/Primary | `#787878 20%` | `#787880 36%` | Strong fill. |
| Fills/Secondary | `#787880 16%` | `#787880 32%` | Field/segment fill. |
| Fills/Tertiary | `#767680 12%` | `#767680 24%` | Bordered button fill. |
| Fills/Quaternary | `#747480 8%` | `#767680 18%` | Faint fill. |
| Separators/Opaque | `#c6c6c8` | `#38383a` | Hairline. |
| Separators/Non-opaque | `#000000 12%` | `#ffffff 17%` | Default separator. |
| Separators/Vibrant | `#e6e6e6` | `#1a1a1a` | On vibrant/glass. |
| Overlays/Default | `#000000 20%` | `#000000 48%` | Scrim. |
| Overlays/Activity View Controller | `#000000 20%` | `#000000 29%` | Share-sheet scrim. |
| Miscellaneous/Bar border | `#000000 30%` | `#ffffff 15%` | Toolbar/tab-bar edge. |

### 5.3 Accent palette

| Accent | Light | Dark | Accessible Light | Accessible Dark |
|---|---|---|---|---|
| Blue | `#0088ff` | `#0091ff` | `#1e6ef4` | `#5cb8ff` |
| Red | `#ff383c` | `#ff4245` | `#e9152d` | `#ff6165` |
| Orange | `#ff8d28` | `#ff9230` | `#c55300` | `#ffa056` |
| Yellow | `#ffcc00` | `#ffd600` | `#a16a00` | `#fedf43` |
| Green | `#34c759` | `#30d158` | `#008932` | `#4ae968` |
| Mint | `#00c8b3` | `#00dac3` | `#008575` | `#54dfcb` |
| Teal | `#00c3d0` | `#00d2e0` | `#008198` | `#3bddec` |
| Cyan | `#00c0e8` | `#3cd3fe` | `#007eae` | `#6dd9ff` |
| Indigo | `#6155f5` | `#6d7cff` | `#564ade` | `#a7aaff` |
| Purple | `#cb30e0` | `#db34f2` | `#b02fc2` | `#ea8dff` |
| Pink | `#ff2d55` | `#ff375f` | `#e7124d` | `#ff8ac4` |
| Brown | `#ac7f5e` | `#b78a66` | `#956d51` | `#dba679` |

The kit’s blue is **`#0088ff`**, not the older iOS `#007aff`. The file still contains `#007aff` in legacy button art; the variable is authoritative.

### 5.4 Neutrals and component-specific colours

| Token | Light | Dark |
|---|---|---|
| Grays/Black | `#000000` | `#000000` |
| Grays/White | `#ffffff` | `#ffffff` |
| Grays/Gray | `#8e8e93` | `#8e8e93` |
| Grays/Gray 2 | `#aeaeb2` | `#636366` |
| Grays/Gray 3 | `#c7c7cc` | `#48484a` |
| Grays/Gray 4 | `#d1d1d6` | `#3a3a3c` |
| Grays/Gray 5 | `#e5e5ea` | `#2c2c2e` |
| Grays/Gray 6 | `#f2f2f7` | `#1c1c1e` |
| Text Field/BG | `#ffffff` | `#000000` |
| Text Field/Outline | `#3c3c43 29%` | `#ebebf5 30%` |
| Segmented Control — Selected Fill | `#ffffff` | `#ffffff 27%` |
| Tab Bar Selection | `#0088ff` | `#ffffff` |
| Tab — Unselected | `#999999` | `#7e7e7e` |
| Sidebar/Fill — Selected | `#ffffff` | `#8e8e93 25%` |
| Sidebar/Text — Selected | `#0088ff` | `#ffffff` |
| Sidebar/Shadow — Drag Over | `#000000 20%` | `#000000 90%` |
| Alert — Overlay | `#29293a 23%` | `#121212 56%` |
| Floating Tab — Pill Fill | `#ffffff` | `#ffffff 7%` |
| Floating Tab — Pill Shadow | `#000000 8%` | `#000000 0%` |
| Floating Tab — Text Selected | `#0088ff` | `#ffffff` |
| Floating Tab — Text Unselected | `#090909` | `#ababb1 93%` |
| Buttons/BG — Destructive | `#ff383c 14%` | `#ff4245 14%` |
| Buttons/BG — Destructive — Prominent | `#ff383c 20%` | `#ff4245 20%` |
| Buttons/Label — Destructive — Disabled | `#ff383c 50%` | `#ff4245 50%` |
| Window Grabber | `#000000` | `#ffffff` |

### 5.5 Accessible-mode deltas that matter

The `IC - Light` / `IC - Dark` modes mostly strengthen labels and separators. The useful, internally consistent values:

| Role | Light | Dark | IC - Light | IC - Dark |
|---|---|---|---|---|
| Labels/Secondary | `#3c3c43 60%` | `#ebebf5 70%` | `#3c3c43 80%` | `#ebebf5 70%` |
| Labels/Tertiary | `#3c3c43 30%` | `#ebebf5 30%` | `#3c3c43 70%` | `#ebebf5 55%` |
| Labels/Quaternary | `#3c3c43 18%` | `#ebebf5 16%` | `#3c3c43 55%` | `#ebebf5 40%` |
| Fills/Primary | `#787878 20%` | `#787880 36%` | `#787878 28%` | `#787880 44%` |
| Fills/Tertiary | `#767680 12%` | `#767680 24%` | `#767680 20%` | `#767680 32%` |
| Separators/Non-opaque | `#000000 12%` | `#ffffff 17%` | `#000000 12%` | `#ffffff 17%` |

Do not use the accessible background values blindly; they contain apparent inconsistencies (see §3.5).

### 5.6 Materials and glass

#### Standard materials

These are the five material styles shown on the Materials page. “Fill” is the Figma fill stack; `opacity` is the fill alpha. All use a 100 px Figma background blur except Chrome, which uses 50 px in the sample.

| Style | Light fill stack | Dark fill stack |
|---|---|---|
| Ultrathin | white 7% + white 3% | black 2% |
| Thin | white 5% + white 40% | black 26% |
| Regular | white 25% + white 60% | black 41% |
| Thick | white 34% + white 84% | black 60% |
| Chrome | white 75% | `#1c1c1c` 90% + `#7c7c7c` 100% |

The second fill in the light stack is the “vibrant” layer; the first is the background wash. On the web, one translucent fill plus `backdrop-filter` is enough; stacking two semi-transparent fills usually muddies the result.

#### Liquid Glass parameters

These are exact float variables and GLASS effect values from the file:

| Parameter | Value |
|---|---:|
| Light angle | −45° |
| Refraction | 100 |
| Dispersion | 0 |
| Splay (regular) | 6 |
| Splay (medium/large) | 6 |
| Depth (regular) | 16 |
| Depth (medium/large) | 16 |
| Frost — Regular | 7 |
| Frost — Medium | 12 |
| Frost — Large | 14 |
| Glass opacity | 60 |
| Shadow blur — background | 80 |
| Shadow blur — layer | 40 |
| GLASS effect refraction radius | 16 |
| GLASS specular angle | 315° |
| GLASS specular intensity | 0.6 |
| GLASS bevel size | 1 |
| GLASS chromatic aberration | 0 |
| GLASS reflection distance | 0.06 |
| GLASS noise seed / density | 3600 / 1.65 |

Measured material examples:

- Regular glass card: `backdrop blur 100`, two white fills at 25% + 60% (light) or black 41% (dark), plus a drop shadow `y=8, blur=40, black 12%`.
- Large glass card: `blur 14` frost, `refraction 16`, `depth 16`, shadow as above.
- Small glass button: `blur 7` frost, 48×48, pill radius, same shadow.
- Alert / action-sheet background: an instance of **Liquid Glass — Regular — Medium**, overridden to 300×327 (alert) or 300×542 (action sheet), with a 34 px radius.
- Clear glass over media: `blur 5`, white 7%, white border highlight, 20% black shadow, 24 px radius on a 160×160 sample.

#### Web translation (inference)

Do **not** write `backdrop-filter: blur(100px)` because Figma’s blur radius is not CSS px. A workable, accessible approximation:

| Web tier | Background | Blur | Border | Use |
|---|---|---|---|---|
| `glass-chrome` | light `rgba(255,255,255,.72)`, dark `rgba(28,28,30,.72)` | `blur(20px) saturate(180%)` | 1 px white 55% / white 12% | Sticky toolbar, floating tab bar |
| `glass-panel` | light `rgba(255,255,255,.82)`, dark `rgba(28,28,30,.82)` | `blur(16px) saturate(160%)` | 1 px line | Menus, popovers, toasts |
| `glass-clear` | `rgba(255,255,255,.10)` / `rgba(0,0,0,.16)` | `blur(8px) saturate(140%)` | 1 px white 40% | Over media/QR preview only |

Fallbacks:

- `@supports not (backdrop-filter: blur(1px))` → solid `--surface` with the same border.
- `prefers-reduced-transparency: reduce` → solid surface.
- Never put body text directly on `glass-clear`; use a scrim.

#### Scroll-edge effect

- Soft: progressive background blur with a gradient mask; source blur radius variable is **10**.
- Hard: normal background blur plus a 1 px border at **12% black** (light) / white 12% (dark).
- Source uses a 200×200 sample and a gradient mask; on the web, apply a `mask-image: linear-gradient(...)` to a sticky bar’s pseudo-element, not to the whole page.

#### Shadows

| Context | Value |
|---|---|
| Glass card / sheet | `0 8px 40px rgba(0,0,0,.12)` |
| Menu | blur 32; context menu content also uses a 30 px radius |
| Context-menu dimming | `#000000 23%` + background blur 30 |
| Alert scrim | `#29293a 23%` / `#121212 56%` |
| Standard alert overlay | `#000000 20%` / `48%` |

---

## 6. Typography

### 6.1 What the source uses

`fonts.json` has **88 combinations**, all in three families:

- **SF Pro** — UI text.
- **SF Compact** — status bar, time, compact labels.
- **SF Compact Rounded** — one icon-sized use.

The most-used combinations are SF Pro Regular 17 (997 uses), SF Pro Medium 17 (973), SF Pro Medium 12 (644), SF Pro Regular 15 (623), SF Pro Regular 13 (596), SF Pro Regular 16 (518), SF Pro Semibold 17 (150), SF Pro Bold 15 (138). Seventeen-point Regular/Medium is the workhorse; 12–13 pt is the metadata layer.

**None of these fonts may ship in Tapify.** Tapify uses Satoshi (body) and Tanker (display). The iOS sizes are reference values for hierarchy, not a font substitution.

### 6.2 Canonical text styles

From the “Text Styles and Dynamic Type” page, at the default (Large) size. “Emphasized” uses the bold/semibold weight shown.

| Style | Size / default line height | Weight (regular → emphasized) | Tight leading | Loose leading |
|---|---|---:|---:|---:|
| Large Title | 34 / 41 | Regular 400 → Bold 700 | 39 | 43 |
| Title 1 | 28 / 34 | Regular 400 → Bold 700 | 32 | 36 |
| Title 2 | 22 / 28 | Regular 400 → Bold 700 | 26 | 30 |
| Title 3 | 20 / 25 | Regular 400 → Semibold 600 | 23 | 27 |
| Headline | 17 / 22 | Semibold 600 (no regular headline) | 20 | 24 |
| Body | 17 / 22 | Regular 400 → Semibold 600 | 20 | 24 |
| Callout | 16 / 21 | Regular 400 → Semibold 600 | 19 | 23 |
| Subheadline | 15 / 20 | Regular 400 → Semibold 600 | 18 | 22 |
| Footnote | 13 / 18 | Regular 400 → Semibold 600 | 16 | 20 |
| Caption 1 | 12 / 16 | Regular 400 → Medium 500* | 14 | 18 |
| Caption 2 | 11 / 13 | Regular 400 → Semibold 600 | 11 | 15 |

\* The 26.3.3 change log says Caption 1 emphasized moved from Medium to Semibold; the specimen still shows Medium. Treat Semibold as the newer intent and verify against the HIG if exactness matters.

Italic variants exist for Body, Callout, Subheadline, Footnote, Caption 1 and Caption 2. There are no separate “Display” styles; Large Title is the display size.

### 6.3 Dynamic Type

The kit includes all seven standard sizes plus five accessibility sizes (AX1–AX5). Sizes scale independently; line heights scale with them. Representative values:

| Style | Default (Large) | xxxLarge | AX5 |
|---|---:|---:|---:|
| Large Title | 34 / 41 | 40 / 48 | 60 / 70 |
| Title 1 | 28 / 34 | 34 / 41 | 58 / 68 |
| Title 2 | 22 / 28 | 28 / 34 | 56 / 66 |
| Title 3 | 20 / 25 | 26 / 32 | 55 / 65 |
| Headline | 17 / 22 | 23 / 29 | 53 / 62 |
| Body | 17 / 22 | 23 / 29 | 53 / 62 |
| Callout | 16 / 21 | 22 / 28 | 51 / 60 |
| Subheadline | 15 / 20 | 21 / 28 | 49 / 58 |
| Footnote | 13 / 18 | 19 / 24 | 44 / 52 |
| Caption 1 | 12 / 16 | 18 / 23 | 43 / 51 |
| Caption 2 | 11 / 13 | 17 / 22 | 40 / 48 |

For Tapify, supporting the full AX range is a mobile-web requirement only if the product claims Dynamic Type parity. A simpler, defensible target is: body text never below 16 px on mobile, all containers grow with text, and `rem` sizing everywhere.

### 6.4 Web type adaptation (inference, not a source value)

| iOS style | Tapify role | Recommended web treatment |
|---|---|---|
| Large Title 34/41 | Public/profile h1, auth h1 | Tanker 32–34 / 1.15; page h1 in admin 28 |
| Title 1 28/34 | Page h1 | Tanker 28 / 1.15 |
| Title 2 22/28 | Section/dialog title | Tanker 22 / 1.2 |
| Title 3 20/25 | Card title | Tanker 20 / 1.25 |
| Headline 17/22 | Emphasized row/lead | Satoshi 600 16–17 / 1.3 |
| Body 17/22 | Body | Satoshi 15–16 / 1.5 (web body needs more leading) |
| Callout 16/21 | Body small | Satoshi 15 / 1.5 |
| Subheadline 15/20 | Secondary row/title | Satoshi 15 / 1.45 |
| Footnote 13/18 | Meta/label | Satoshi 13 / 1.4 |
| Caption 1 12/16 | Table header/meta | Satoshi 12 / 1.35 |
| Caption 2 11/13 | Micro/ID | Satoshi 11 / 1.3, never smaller |

Do not load a third face. Do not use Tanker for body text; it is a display face.

---

## 7. Metrics and spacing

### 7.1 Controls

All values are measured from the .fig. “Web” is a recommendation, not a source value.

| Control | iOS measurement | Web recommendation |
|---|---|---|
| Button — small | 28 px high; padding 10 × 4; label 15/20 | 32 px visual, 44 px hit area |
| Button — medium | 34 px high; padding 14 × 7; label 15/20 | 36 px visual, 44 px hit area |
| Button — large | 50 px high; padding 20 × 14; label 17/22 | 48–50 px; 44 px minimum |
| Button radius | pill (height/2), except large borderless 12 | `999px` for pill; 12 if rectangular |
| Icon button | 28×28, 34×34, 50×50; radius pill | 32/36/48; hit 44 |
| Liquid Glass text button | 85×48; padding 20 × 6 | 48 px high |
| Liquid Glass icon button | 48×48 | 44–48 |
| Text field | 52 px high; 16 px horizontal padding; radius 26; grouped 3 rows = 156 | 44–48 px high; 12–22 px radius; 16 px font on mobile |
| Search field — top | 44 px high; radius 100; fill 16%; 17/22 | 44 px; 12–22 px radius |
| Search field — bottom | 48 px high | 44–48 |
| Segmented control | 32 px high; 2 px padding; 4 px gap; 28 px segment; radius 100 / 20; label 13.33 Medium | 32 px visual (44 mobile hit); 13–14 px label |
| Switch | 64×28; knob 39×24; 2 px padding | 51×31 or 44×24; 44 px hit |
| Stepper | 92×32 (two 46×32 halves) | 44 px hit per half |
| Slider row | 52 px high; track 6 px | 44 px hit |
| Progress indicator | 30×30 | 32 |
| Progress bar | 370×36 container | 4–6 px track |
| Badge | 34×24; padding 7 × 2.5; 16/19 | 20–24 px high; 11–12 px label |
| Picker button | 28×28 / 36×36 | 32/40; 44 hit |
| Toolbar icon button | 36×36 (visual) / 44×44 (top bar) | 40–44 |
| List row | 52 regular / 68 tall; 16 px padding; 1 px separator inset 16 | 48–56 regular; 64–72 tall |
| Sidebar row | 44 px high; 320 px sidebar | 40–44; keep Tapify 228 px sidebar width |
| Tab bar | 360×62 glass bar; 21 px inset; items 54 high; icon 18, label 10 semibold | 360×62 max; 54 item; 21 inset |
| Tab bar (iPad) | 44 px high | 44–48 |
| Toolbar top | 54 px; large-title variant 125 px | 52–54 |
| Toolbar bottom | 84 px including bottom safe area | 56 + safe area |
| Sheet toolbar | 70 px | 64 |
| Alert | 300 wide; radius 34; padding 14; action 48; gap 10 | 320–420 wide; radius 20–34; action 44–48 |
| Action sheet | 300 wide; radius 34; actions 48 | 320–420; bottom sheet on mobile |
| Menu | radius 30; shadow blur 32 | radius 12–16 web; 8–12 px blur |
| Sheet | top radius 38 measured; variables 34/58 | 24–38 top radius on mobile; 16–20 desktop |
| Notification banner | radius 32 | toast radius 16–24 |
| Empty state symbol | 41 pt icon; 50 px circle variant; message 22 Semibold; description 22 Medium; CTA 52 | 32–40 icon; 17–22 title; 13–15 description |

#### Button style matrix (measured)

| Style | Enabled | Disabled | Label |
|---|---|---|---|
| Bordered — Prominent | fill `Accents/Blue` (`#0088ff` / `#0091ff`) | fill `Fills/Tertiary` | white; disabled `Labels/Tertiary` 30% |
| Bordered | fill `Fills/Tertiary` | same fill | blue for primary, black/white for secondary; disabled 30% |
| Bordered — Secondary | fill `Fills/Tertiary` | same fill | `Labels/Primary`; disabled 30% |
| Borderless | transparent | transparent | blue for primary, primary label for secondary; disabled 30% |
| Destructive — Prominent | fill `Accents/Red` | fill `Buttons/BG — Destructive — Prominent` 20% | white; disabled red 50% |
| Destructive — Bordered | fill `Buttons/BG — Destructive` 14% | same fill | red; disabled red 50% |
| Destructive — Borderless | transparent | transparent | red; disabled red 50% |

Sizes: small 28, medium 34, large 50. The label is 15/20 for small and medium, 17/22 for large. The large button is the only one with a 12 px radius when borderless; all others are pills.

#### Text-field states (measured)

| State | Visual |
|---|---|
| Placeholder | value text `Labels/Tertiary` 30%; 17/20 Medium; 16 px inset |
| Value entered | `Labels/Primary`; 17/20 Medium |
| Typing | 2×22 blue cursor before the value; clear glyph at 30% |
| Focused | 2×22 blue cursor; no separate border — the field is a filled 16% block, not an outlined input |
| Separator | 1 px `#e6e6e6`, inset 16 |
| Error | Not modelled in the kit; Tapify must define it (red text + red border/ring) |

### 7.2 Radii

| Radius | Used by |
|---:|---|
| 2–4 px | Small internal chips, cursors |
| 6 px | Current Tapify controls; iOS does not use this for main controls |
| 8 px | Current Tapify cards |
| 10 px | Swatches, small thumbnails |
| 12 px | Borderless large button, link icon |
| 16 px | Current Tapify sheet; web dialogs |
| 18 px | Profile link card |
| 20 px | Selected segment inside 32 px control |
| 26 px | Text field / grouped field block |
| 30 px | Menu / context menu |
| 32 px | Notification banner |
| 34 px | Alert / action sheet |
| 38 px | Sheet (measured); iPad sheet |
| 44 px | Screen corner clips, tab-bar content clip |
| 100 / 999 px | Pill controls, switch, badge |

### 7.3 Spacing conventions

Recurring values, with where they were observed:

| Value | Observed in |
|---:|---|
| 2 px | Segmented control inner padding; switch inner padding |
| 4 px | Segmented gap; button icon/label gap |
| 6 px | Liquid Glass button vertical padding; sheet outer padding |
| 8 px | Sidebar icon/label gap; general stack gap |
| 10 px | Alert title/body gap; alert button gap; tab item gap |
| 14 px | Alert padding; medium button horizontal padding |
| 16 px | List/field horizontal padding; sheet/table inset |
| 20 px | Large button horizontal padding; content padding |
| 21 px | Floating tab bar screen inset |
| 25 px | Tab bar symbol stack padding (outer) |
| 34 px | Sheet/page edge padding; dialog radius |
| 38 / 58 px | Sheet top/bottom radius variables |

This is not a strict 4/8 grid. Apple’s system uses 2, 6, 10 and 14 as real values. Do not “snap” them to 4/8 if the goal is fidelity; do snap them if the goal is a coherent Tapify scale. Pick one and document it.

### 7.4 State matrix

| Family | States present in the kit |
|---|---|
| Button | Enabled, disabled; bordered, bordered-secondary, bordered-prominent, borderless; text, symbol, symbol+text; destructive; tinted (glass) |
| Segmented | 2–5 segments; selected 1..n |
| Text field | Placeholder, value entered, typing, focused |
| Switch | On, off |
| Stepper | Default, pressed, disabled (per half) |
| Slider | 0, 25, 50, 75, 100% |
| List row | Regular/tall; button default/destructive/disabled; swipe left/right |
| Alert | Side-by-side, stacked |
| Action sheet | Title/description/show-description props; destructive actions |
| Context menu | Vertical/horizontal alignment; leading/trailing |
| Sheet | Inspector, full screen, full-screen stack |
| Sidebar row | Default/selected; image hidden/symbol/bitmap/collection; trailing detail/disclosure/info/toggle/checkmark/symbol |
| Toolbar | Default, compact large, title 2-line, title 2-line left, large title; light/dark; sheet variants |
| Tab bar | 2–5 tabs; separate search; minimized |
| Empty state | Large symbol, symbol in circle, title+subtitle |
| Picker button | Small/large; selected/unselected |
| Badge | Count (red fill, white text) |

**Not present:** checkbox, radio, table, chart, toast, QR preview, data-grid sort/pagination. Those are Tapify originals.

---

## 8. Component inventory summary

`components.json` is a perfect subset of the .fig:

| Inventory | Count |
|---|---:|
| Component sets (`FRAME` nodes) | 97 |
| Components (`SYMBOL` nodes) | 57 |
| Total published items | 154 |
| Variants inside sets | 604 |
| Pages in the .fig | 46 |
| Nodes in the .fig | 29,847 |
| Colour variables | 109 |
| Float variables | 21 |
| String variables | 7 |

The mapping verdict counts:

| Verdict | Sets | Components | Total |
|---|---:|---:|---:|
| **USE** | 4 | 1 | **5** |
| **ADAPT** | 26 | 17 | **43** |
| **EXCLUDE** | 67 | 39 | **106** |
| Total | 97 | 57 | **154** |

“USE” means a direct Tapify surface or control. “ADAPT” means a useful pattern translated to web. “EXCLUDE” means iOS-only, Apple-owned, an internal helper, or not applicable; the reason is in the table.

---

## 9. Component inventory and mapping table

### 9.1 Component sets (97)

Variant axes are shown as `Property: value/value`; `n=` is the number of variants in that set. Sizes are in the reference frame’s pixels. Node IDs are the Figma IDs from `components.json`; they matched the .fig exactly.

| # | Component set (node id) | Variants | Size(s) | Verdict | Tapify surface / note |
|---:|---|---|---|---|---|
| 1 | Examples/Notifications<br>`770:21905` | Expanded: True/False (n=2) | 402×874 | **ADAPT** | Toasts/inline notices — Banner anatomy (icon, title, body, rounded 32) translates to a toast; system notification chrome excluded. |
| 2 | Examples/Home Screen Widgets<br>`775:13152` | Size: Large/Medium/Small (n=3) | 402×874 | **EXCLUDE** | Home-screen widget composite; iOS-only. |
| 3 | Examples/Toolbars - Top<br>`5661:41970` | Type: Title 2 Line Left/Title 2 Line/Large Title/Compact Large Title/Default (n=5) | 402×874 | **ADAPT** | AppShell toolbar — Top toolbar anatomy: leading, title, trailing, large-title collapse. |
| 4 | Examples/Toolbars - Bottom<br>`2517:14528` | Type: Search/Symbols/Text (n=3) | 402×874 | **ADAPT** | Mobile bulk-action bar — Bottom accessory bar for search/selection actions. |
| 5 | Examples/Tab Bar<br>`5660:57680` | Split Search: False/True (n=2) | 402×874 | **ADAPT** | Mobile tab bar — Floating tab bar geometry and 5-item layout. |
| 6 | Examples/Sheets (Modals)<br>`770:21908` | Type: Inspector/Fullscreen Stack/Fullscreen (n=3) | 402×874 | **ADAPT** | Sheets/dialogs — Sheet presentations: inspector, full screen, stacked. |
| 7 | Examples/Picker<br>`5661:46038` | Type: Inline/Compact (n=2) | 402×874 | **ADAPT** | Forms/select — Compact vs inline picker pattern for date/select controls. |
| 8 | Examples/Menus<br>`770:21901` | Type: Menu/Edit Medium (n=2) | 402×874 | **ADAPT** | Context menus/dropdowns — Menu and edit-menu anatomy; web equivalent is a popover menu. |
| 9 | Examples/List<br>`781:15374` | Type: Full Width + Section Headers/Full Width/Inset (n=3) | 402×874 | **ADAPT** | Lists/tables — Inset, full-width and grouped list layouts. |
| 10 | Examples/Keyboard<br>`770:21899` | Type: Find and Replace/Find/Emoji/Numeric/Text (n=5) | 402×874 | **EXCLUDE** | iOS keyboard composite; no web surface. |
| 11 | Examples/Face ID<br>`770:21898` | State: Success/Authenticating (n=2) | 402×874 | **EXCLUDE** | Face ID authentication; no web surface. |
| 12 | Examples/Empty States<br>`5581:40610` | Config: Large Symbol/Symbol in Circle/Title and Subtitle (n=3) | 402×874 | **ADAPT** | Empty states — All three empty-state compositions. |
| 13 | Examples/Alert<br>`770:21495` | Type: Stacked/Side-by-side (n=2) | 402×874 | **ADAPT** | Confirm dialogs — Alert anatomy over an iPhone screen; use the Alert control set. |
| 14 | Examples/Notifications<br>`770:21906` | Expanded: True/False (n=2) | 1210×834 | **ADAPT** | Toasts/inline notices — iPad banner anatomy; system chrome excluded. |
| 15 | Examples/Home Screen Widgets<br>`775:13153` | Size: Extra Large/Large/Medium/Small (n=4) | 1210×834 | **EXCLUDE** | iPad widget composite; iOS-only. |
| 16 | Examples/Toolbars - Top<br>`5732:63624` | Type: 2 Line - Large Title/2 Line - Large Title Inline/2 Line - Center Aligned/2 Line - Left Aligned (n=4) | 1210×834 | **ADAPT** | AppShell toolbar — iPad toolbar arrangements; desktop header reference. |
| 17 | Examples/Tab Bars<br>`5735:66270` | Type: With Search/Without Search (n=2) | 1210×834 | **ADAPT** | Mobile/tablet tab bar — iPad tab bar with/without search; informs responsive nav. |
| 18 | Examples/Sidebar<br>`5726:29555` | Type: List/List (Multi-level) (n=2) | 1210×834 | **ADAPT** | AppShell/sidebar — Sidebar list and multi-level hierarchy. |
| 19 | Examples/Menus<br>`5719:26500` | Type: Menu and Submenu/Edit Menu (n=2) | 1210×834 | **ADAPT** | Context menus/dropdowns — Menu and submenu composition for desktop popovers. |
| 20 | Examples/Keyboard<br>`770:21900` | Type: Text (Upper Case)/Text (Lower Case) (n=2) | 1210×834 | **EXCLUDE** | iPad keyboard composite; no web surface. |
| 21 | Examples/Alert<br>`770:21750` | Keyboard: True/False (n=2) | 1210×834 | **EXCLUDE** | Alert-with-keyboard state; iOS-only. Use Alert. |
| 22 | _Swatch<br>`509:77730` | Type: Label/Color; Mode: Dark/Light (n=4) | 100×100 | **EXCLUDE** | Token swatch helper, not a product component. |
| 23 | _Materials/Mode Options<br>`510:78330` | Mode: Dark/IC - Dark/Light/IC - Light; Style: Chrome/Thick/Regular/Thin/Ultrathin (n=20) | 100×100 | **EXCLUDE** | Material swatch helper, not a product component. |
| 24 | _Materials<br>`510:79105` | Style: Chrome/Thick/Regular/Thin/Ultrathin (n=5) | 100×100 | **EXCLUDE** | Material swatch helper, not a product component. |
| 25 | Scroll Edge Effect - Soft<br>`5661:26943` | Edge: Leading/Trailing/Bottom/Top (n=4) | 200×200 | **ADAPT** | Sticky bars/scroll edges — Progressive blur behind top bar and bottom nav. |
| 26 | Scroll Edge Effect - Hard<br>`5661:26978` | Edge: Bottom/Top (n=2) | 200×200 | **ADAPT** | Sticky bars/scroll edges — Hard edge divider under a sticky toolbar. |
| 27 | Liquid Glass - Regular - Large<br>`5584:32504` | Mode: Dark/Light (n=2) | 160×160 | **ADAPT** | Dialogs/sheets material — Large glass surface; approximate with backdrop-filter. |
| 28 | Liquid Glass - Regular - Medium<br>`5584:32503` | Mode: Dark/Light (n=2) | 160×160 | **ADAPT** | Popovers/menus material — Medium glass surface; approximate with backdrop-filter. |
| 29 | Liquid Glass - Regular - Small<br>`5584:32505` | Mode: Dark/Light; State: Primary/Default (n=4) | 48×48 | **ADAPT** | Floating icon buttons — Small glass button states. |
| 30 | iPad Pro M4 13"<br>`6316:14232` | Color: Silver/Space Gray (n=2) | 1376×1034 | **EXCLUDE** | Apple device bezel; not shippable. |
| 31 | iPad Pro M4 11"<br>`6316:14229` | Color: Silver/Space Gray (n=2) | 1210×834 | **EXCLUDE** | Apple device bezel; not shippable. |
| 32 | iPhone 17 Pro<br>`6316:14140` | Color: Cosmic Orange/Deep Blue/Silver (n=3) | 402×874 | **EXCLUDE** | Apple device bezel; not shippable. |
| 33 | iPhone 17<br>`6316:14198` | Color: Black/Lavendar/Mist Blue/Sage/White (n=5) | 402×874 | **EXCLUDE** | Apple device bezel; not shippable. |
| 34 | iPhone Air<br>`6316:14172` | Color: Cloud White/Light Gold/Sky Blue/Space Black (n=4) | 420×912 | **EXCLUDE** | Apple device bezel; not shippable. |
| 35 | iPhone 17 Pro Max<br>`6316:14155` | Color: Cosmic Orange/Deep Blue/Silver (n=3) | 440×956 | **EXCLUDE** | Apple device bezel; not shippable. |
| 36 | _HSQA - Widget - Light<br>`5619:49861` | State: Selected/Default (n=2) | 38×38 | **EXCLUDE** | Home Screen quick-action control; iOS-only. |
| 37 | _HSQA - Widget - Dark<br>`5624:50402` | State: Selected/Default (n=2) | 38×38 | **EXCLUDE** | Home Screen quick-action control; iOS-only. |
| 38 | _HSQA - App Icon - Light<br>`5624:50419` | State: Selected/Default (n=2) | 38×38 | **EXCLUDE** | App-icon selection control; iOS-only. |
| 39 | _HSQA - App Icon - Dark<br>`5624:50424` | State: Selected/Default (n=2) | 38×38 | **EXCLUDE** | App-icon selection control; iOS-only. |
| 40 | _HSQA - Actions<br>`5622:50172` | Mode: Dark/Light; State: Destructive/Default (n=4) | 200×42 | **EXCLUDE** | Quick-action menu row; iOS-only. |
| 41 | _HSQA - Widget Row<br>`5622:50366` | Mode: Dark/Light (n=2) | 250×38 | **EXCLUDE** | Widget row; iOS-only. |
| 42 | _Controls - BG - iPad<br>`5626:53721` | On: True/False (n=2) | 66×66 | **EXCLUDE** | Control Center background; iOS-only. |
| 43 | _Controls - iPad - 2x2<br>`2606:21979` | On: False/True (n=2) | 142×142 | **EXCLUDE** | Control Center tile; iOS-only. |
| 44 | _Controls - iPad - 2x1<br>`2606:21954` | On: False/True; Type: Menu/Toggle (n=4) | 142×66 | **EXCLUDE** | Control Center tile; iOS-only. |
| 45 | _Controls - iPad - 1x1<br>`2606:21949` | On: True/False (n=2) | 66×66 | **EXCLUDE** | Control Center tile; iOS-only. |
| 46 | _Controls - BG - iPhone<br>`5626:54577` | On: True/False (n=2) | 66×66 | **EXCLUDE** | Control Center background; iOS-only. |
| 47 | _Controls - iPhone - 2x2<br>`2547:2629` | On: False/True (n=2) | 155×155 | **EXCLUDE** | Control Center tile; iOS-only. |
| 48 | _Controls - iPhone - 2x1<br>`2543:2523` | On: False/True; Type: Menu/Toggle (n=4) | 155×70 | **EXCLUDE** | Control Center tile; iOS-only. |
| 49 | _Controls - iPhone - 1x1<br>`2524:24525` | On: True/False (n=2) | 70×70 | **EXCLUDE** | Control Center tile; iOS-only. |
| 50 | Home Screen - iPad<br>`595:43249` | Widgets: Small/Medium/Large/Extra Large/None (n=5) | 1210×834 | **EXCLUDE** | Home screen composite; iOS-only. |
| 51 | _Launch Pad<br>`5593:38567` | Mode: Dark/Light (n=2) | 60×61 | **EXCLUDE** | Launchpad glyph; iOS-only. |
| 52 | Home Screen - iPhone<br>`561:5800` | Widgets: Small/Medium/Large/None (n=4) | 402×874 | **EXCLUDE** | Home screen composite; iOS-only. |
| 53 | Home Indicator<br>`106:60033` | Device: iPhone/iPad; Orientation: Portrait/Landscape (n=4) | 400×34, 400×21, 400×20 | **EXCLUDE** | Device home indicator; Apple chrome. |
| 54 | Wallpapers - iPhone<br>`5707:9420` | Mode: Light/Dark (n=2) | 402×874 | **EXCLUDE** | Wallpaper; not a UI component. |
| 55 | Wallpapers - iPad<br>`5707:11471` | Mode: Light/Dark (n=2) | 1210×834 | **EXCLUDE** | Wallpaper; not a UI component. |
| 56 | _Contact<br>`127:58423` | People: 2/1 (n=2) | 78×104 | **EXCLUDE** | Share-sheet contact row; iOS-only. |
| 57 | _Header<br>`127:59083` | Mode: Dark/Light (n=2) | 402×161 | **EXCLUDE** | Kit page header; documentation chrome. |
| 58 | Activity View - iPad<br>`5908:1783` | Mode: Dark/Light (n=2) | 402×992 | **EXCLUDE** | Share sheet (Activity View); iOS-only. |
| 59 | Activity View - iPhone<br>`5908:2105` | Mode: Dark/Light (n=2) | 402×992 | **EXCLUDE** | Share sheet (Activity View); iOS-only. |
| 60 | _Close Button<br>`5591:28787` | Mode: Light/Dark (n=2) | 44×44 | **ADAPT** | Dialog close button — 44x44 round close affordance. |
| 61 | _Action<br>`5591:32475` | Mode: Dark/Light (n=2) | 78×107 | **EXCLUDE** | Share-sheet action; iOS-only. |
| 62 | _Button - Liquid Glass<br>`5591:67812` | Mode: Dark/Light (n=2) | 108×34 | **ADAPT** | Floating icon action — Small glass icon button. |
| 63 | _Actions<br>`5591:68347` | Mode: Dark/Light (n=2) | 200×52 | **EXCLUDE** | Share-sheet action list; iOS-only. |
| 64 | Alert<br>`63:57121` | Type: Side-by-Side/Stacked (n=2) | 300×327, 300×443 | **USE** | Dialogs/confirmations — Alert dialog: 300px, r34, 48px actions, 17px text. |
| 65 | _Buttons<br>`5446:6653` | Mode: Dark/Light; Type: Destructive/Secondary/Primary (n=6) | 83×48 | **ADAPT** | Dialog actions — Alert button variants (primary/secondary/destructive) in light/dark. |
| 66 | _Text Field Background<br>`5469:8384` | Mode: Dark/Light (n=2) | 160×52 | **EXCLUDE** | Internal field background; Text Field covers it. |
| 67 | _System Icons<br>`2402:669` | Icon: Weather/Airdrop/Watch/Wallet/Voice Memos/TV… (44); Mode: Default/Dark/Clear Light (n=132) | 66×66 | **EXCLUDE** | Apple app icons (44 apps x 3 modes). |
| 68 | _Custom Icon<br>`2402:976` | Mode: Clear Light/Dark/Default (n=3) | 66×66 | **EXCLUDE** | Generic app-icon template; iOS-only. |
| 69 | App Icon/iPhone<br>`2402:17543` | Type: Custom/System (n=2) | 64×83 | **EXCLUDE** | App icon template; iOS-only. |
| 70 | App Icon/iPad<br>`5592:63202` | Type: Custom/System (n=2) | 68×91 | **EXCLUDE** | App icon template; iOS-only. |
| 71 | Button - Content Area<br>`40:58696` | Size: Large/Medium/Small; Style: Borderless/Bordered - Secondary/Bordered/Bordered - Prominent; Label Type: Symbol/Text/Symbol + Text; Enabled: False/True; Destructive: True/False (n=144) | 50×50, 34×34, 28×28, … (9) | **USE** | Buttons — Full button matrix: 3 sizes, 4 styles, 3 label types, enabled/disabled, destructive. |
| 72 | _Label - Symbol - Preferred<br>`5522:11886` | Mode: Dark/Light; State: Disabled/Default (n=4) | 28×36 | **EXCLUDE** | Internal label primitive. |
| 73 | _Label - Symbol - Default<br>`5522:11873` | Mode: Dark/Light; State: Disabled/Default (n=4) | 28×36 | **EXCLUDE** | Internal label primitive. |
| 74 | _Label - Text - Preferred<br>`5522:11895` | Mode: Dark/Light; State: Disabled/Default (n=4) | 45×36 | **EXCLUDE** | Internal label primitive. |
| 75 | _Label - Text - Default<br>`5522:11813` | Mode: Dark/Light; State: Disabled/Default (n=4) | 45×36 | **EXCLUDE** | Internal label primitive. |
| 76 | Button - Liquid Glass - Text<br>`5473:21667` | Tinted: True/False (n=2) | 85×48 | **ADAPT** | Public-page CTA — 48px glass text button for low-chrome CTAs. |
| 77 | Button - Liquid Glass - Symbol<br>`5522:11866` | Tinted: True/False (n=2) | 48×48 | **ADAPT** | Floating icon action — 48x48 glass icon button. |
| 78 | _Button<br>`5704:26179` | Mode: Dark/Light (n=2) | 44×44 | **EXCLUDE** | Internal toolbar button primitive. |
| 79 | Picker Button<br>`5739:34128` | Size: Large/Small; Selected: True/False (n=4) | 36×36, 28×28 | **ADAPT** | Select/segmented picker — Small/large checkable picker button. |
| 80 | _Title<br>`5831:1408` | Mode: Dark/Light (n=2) | 52×22 | **EXCLUDE** | Internal title primitive. |
| 81 | Context Menu<br>`125:58750` | Alignment: Horizontal (iPad only)/Vertical; Side: Trailing/Leading (n=4) | 351×160 | **USE** | Context menus/row actions — 4-way alignment context menu, r30, 23% dim + blur. |
| 82 | Empty States<br>`5583:24408` | Type: Large Symbol/Symbol in Circle/Title and Subtitle (n=3) | 402×874 | **USE** | Empty states — Three empty-state layouts with icon, message, description, action. |
| 83 | Face ID<br>`123:58236` | State: Success/Authenticating (n=2) | 402×190 | **EXCLUDE** | Face ID authentication; no web surface. |
| 84 | _Autocorrection<br>`107:60726` | Mode: Dark/Light (n=2) | 300×52 | **EXCLUDE** | Keyboard autocorrect bar; iOS-only. |
| 85 | _Suggestion<br>`6334:14398` | Mode: Dark/Light (n=2) | 402×52 | **EXCLUDE** | Keyboard suggestion bar; iOS-only. |
| 86 | _Keys - iPhone - Space<br>`118:66310` | Mode: Dark/Light; Config: URL/Email/Default (n=6) | 199×43 | **EXCLUDE** | Keyboard key; iOS-only. |
| 87 | _Keys - iPhone - Numeric<br>`106:59724` | Mode: Dark/Light; Type: Math/Number/Number + ABC (n=6) | 125×47 | **EXCLUDE** | Keyboard key; iOS-only. |
| 88 | _Keys - iPhone<br>`107:59926` | Mode: Dark/Light; Type: Space/123 Small/#+/ABC/123/Return-Prominent… (14) (n=28) | 32×43 | **EXCLUDE** | Keyboard keys; iOS-only. |
| 89 | _Keyboard - iPhone Layouts<br>`118:55120` | Mode: Dark/Light; Type: Characters/Numbers/Letters - Uppercase/Letters - Lowercase (n=8) | 402×207 | **EXCLUDE** | Keyboard layouts; iOS-only. |
| 90 | _Background - iPhone<br>`537:133478` | Mode: Dark/Light (n=2) | 200×200 | **EXCLUDE** | Keyboard background; iOS-only. |
| 91 | _Previous<br>`117:72001` | Mode: Light/Dark; Enabled: False/True (n=4) | 24×22 | **EXCLUDE** | Find-bar navigation; iOS-only. |
| 92 | _Next<br>`117:72004` | Mode: Light/Dark; Enabled: False/True (n=4) | 24×22 | **EXCLUDE** | Find-bar navigation; iOS-only. |
| 93 | _Symbol<br>`5522:15639` | Mode: Light/Dark (n=2) | 28×22 | **EXCLUDE** | Internal symbol primitive. |
| 94 | _Field - BG<br>`5522:15881` | Mode: Dark/Light (n=2) | 233×36 | **EXCLUDE** | Internal field background. |
| 95 | _Field - Find<br>`5522:14987` | Mode: Light/Dark; State: Text Entered/Typing/Focused/Default (n=8) | 200×22, 200×23 | **EXCLUDE** | Find/replace field; no web surface. |
| 96 | _Field - Replace<br>`5522:15558` | Mode: Light/Dark; State: Text Entered/Typing/Focused/Default (n=8) | 200×22, 200×23 | **EXCLUDE** | Find/replace field; no web surface. |
| 97 | _Replace Button<br>`5522:17108` | Mode: Light/Dark; State: Disabled/Default (n=4) | 62×22 | **EXCLUDE** | Find/replace button; no web surface. |

### 9.2 Components (57)

These are single components, not variant sets. Node IDs and sizes are exact.

| # | Component (node id) | Size | Verdict | Tapify surface / note |
|---:|---|---|---|---|
| 1 | Examples/Lock Screen<br>`754:64083` | 402×874 | **EXCLUDE** | Lock-screen composite; iOS-only. |
| 2 | Examples/Home Screen Quick Actions<br>`754:62883` | 402×874 | **EXCLUDE** | Home-screen quick actions; iOS-only. |
| 3 | Examples/Home Screen<br>`754:62878` | 402×874 | **EXCLUDE** | Home-screen composite; iOS-only. |
| 4 | Examples/Control Center<br>`2570:20912` | 402×874 | **EXCLUDE** | Control Center composite; iOS-only. |
| 5 | Examples/Steppers<br>`5661:34264` | 402×874 | **ADAPT** | Quantity controls — Stepper example; maps to RollingCounter. |
| 6 | Examples/Text Fields<br>`5661:33949` | 402×874 | **ADAPT** | Forms — Text-field example screen; maps to LabelInput/forms. |
| 7 | Examples/Steppers<br>`5661:43368` | 402×874 | **ADAPT** | Quantity controls — Duplicate stepper example; same mapping. |
| 8 | Examples/Slider<br>`5661:43611` | 402×874 | **EXCLUDE** | No slider surface in Tapify. |
| 9 | Examples/Context Menu<br>`754:62668` | 402×874 | **ADAPT** | Context menus — Context-menu example; use Context Menu control. |
| 10 | Examples/Color Picker<br>`3147:15989` | 402×874 | **EXCLUDE** | Color picker; no Tapify surface. |
| 11 | Examples/Action Sheet<br>`754:62559` | 402×874 | **ADAPT** | Mobile action sheet — Action-sheet example; use for destructive/bulk mobile actions. |
| 12 | Examples/Activity View<br>`754:26934` | 402×874 | **EXCLUDE** | Share sheet; iOS-only. |
| 13 | Examples/Window<br>`5589:4058` | 1210×834 | **EXCLUDE** | iPad window chrome; not applicable. |
| 14 | Examples/Lock Screen<br>`754:64084` | 1210×834 | **EXCLUDE** | Lock-screen composite; iOS-only. |
| 15 | Examples/Home Screen Quick Actions<br>`754:62926` | 1210×834 | **EXCLUDE** | Home-screen quick actions; iOS-only. |
| 16 | Examples/Home Screen<br>`754:62918` | 1210×834 | **EXCLUDE** | Home-screen composite; iOS-only. |
| 17 | Examples/Control Center<br>`2607:22514` | 1210×834 | **EXCLUDE** | Control Center composite; iOS-only. |
| 18 | Examples/Sheets (Modals)<br>`754:64609` | 1210×834 | **ADAPT** | Sheets/dialogs — iPad sheet examples. |
| 19 | Examples/Popover<br>`754:64525` | 1210×834 | **ADAPT** | Popovers/dropdowns — iPad popover example. |
| 20 | Examples/List<br>`754:63935` | 1210×834 | **ADAPT** | Lists/tables — iPad list example. |
| 21 | Examples/Context Menu<br>`754:62748` | 1210×834 | **ADAPT** | Context menus — iPad context-menu example. |
| 22 | Examples/Color Picker<br>`754:62648` | 1210×834 | **EXCLUDE** | Color picker; no Tapify surface. |
| 23 | Examples/Action Sheet<br>`754:62590` | 1210×834 | **ADAPT** | Mobile action sheet — iPad action-sheet example. |
| 24 | Examples/Activity View<br>`754:26926` | 1210×834 | **EXCLUDE** | Share sheet; iOS-only. |
| 25 | _Swatch Grid<br>`5532:7800` | 659×370 | **EXCLUDE** | Swatch helper. |
| 26 | _Swatch - Light and Dark<br>`0:4299` | 160×160 | **EXCLUDE** | Swatch helper. |
| 27 | _Colors/Dark<br>`5584:32149` | 600×20 | **EXCLUDE** | Color strip helper. |
| 28 | _Colors/Light<br>`5584:32148` | 600×20 | **EXCLUDE** | Color strip helper. |
| 29 | Liquid Glass - Clear/Light<br>`5914:23547` | 160×160 | **ADAPT** | Media/QR overlay — Clear glass over imagery; optional for QR preview. |
| 30 | iPad mini<br>`5456:18828` | 1133×744 | **EXCLUDE** | Device bezel; not shippable. |
| 31 | iPhone 16 Pro Max<br>`5456:18568` | 440×956 | **EXCLUDE** | Device bezel; not shippable. |
| 32 | iPhone 16 Pro<br>`523:41868` | 402×874 | **EXCLUDE** | Device bezel; not shippable. |
| 33 | iPhone 16 Plus<br>`5456:18567` | 430×932 | **EXCLUDE** | Device bezel; not shippable. |
| 34 | iPhone 16<br>`5456:18566` | 393×852 | **EXCLUDE** | Device bezel; not shippable. |
| 35 | Home Screen Quick Actions - iPad<br>`2607:25388` | 1210×834 | **EXCLUDE** | Quick Actions composite; iOS-only. |
| 36 | _Home Screen Quick Actions<br>`2607:26472` | 250×368 | **EXCLUDE** | Quick Actions composite; iOS-only. |
| 37 | Home Screen Quick Actions - iPhone<br>`2607:25374` | 402×874 | **EXCLUDE** | Quick Actions composite; iOS-only. |
| 38 | Control Center - iPad<br>`2606:21776` | 1210×834 | **EXCLUDE** | Control Center; iOS-only. |
| 39 | Control Center - iPhone<br>`2524:24489` | 402×874 | **EXCLUDE** | Control Center; iOS-only. |
| 40 | Lock Screen - iPad<br>`557:20781` | 1210×834 | **EXCLUDE** | Lock screen; iOS-only. |
| 41 | _Controls - Lock Screen<br>`5592:28123` | 58×58 | **EXCLUDE** | Lock-screen control; iOS-only. |
| 42 | Lock Screen - iPhone<br>`557:20840` | 402×874 | **EXCLUDE** | Lock screen; iOS-only. |
| 43 | _Dock - iPad<br>`558:50382` | 683×139 | **EXCLUDE** | Dock; iOS-only. |
| 44 | _Launch Pad Icon<br>`5593:41203` | 21×21 | **EXCLUDE** | Launchpad glyph; iOS-only. |
| 45 | _Dock Material<br>`558:44490` | 100×100 | **EXCLUDE** | Dock material; iOS-only. |
| 46 | _Dock - iPhone<br>`558:50551` | 402×140 | **EXCLUDE** | Dock; iOS-only. |
| 47 | Action Sheet<br>`5446:10266` | 300×542 | **ADAPT** | Mobile action sheet — 300px action sheet, r34, 48px actions. |
| 48 | _Activity View<br>`3176:15162` | 402×992 | **EXCLUDE** | Share sheet; iOS-only. |
| 49 | Overlay<br>`5846:3358` | 100×100 | **ADAPT** | Dialog scrim — 20% black scrim. |
| 50 | Overlay - Alerts<br>`5446:7633` | 160×160 | **ADAPT** | Dialog scrim — Alert scrim #29293a at 23%. |
| 51 | _Icon Grid<br>`2402:653` | 256×256 | **EXCLUDE** | Icon grid helper. |
| 52 | _Badge<br>`5592:39416` | 34×24 | **USE** | Badges/status — 34x24 pill badge, red fill, white count. |
| 53 | _Toolbar - iPhone<br>`5584:57400` | 402×62 | **ADAPT** | AppShell toolbar material — 62px toolbar glass background. |
| 54 | _Toolbar - iPad<br>`5584:61664` | 402×72 | **ADAPT** | AppShell toolbar material — 72px iPad toolbar glass background. |
| 55 | Color Picker - iPad<br>`515:56319` | 402×691 | **EXCLUDE** | Color picker; no Tapify surface. |
| 56 | Color Picker - iPhone<br>`0:5275` | 402×706 | **EXCLUDE** | Color picker; no Tapify surface. |
| 57 | Context Menu - Dimming Overlay<br>`128:76929` | 200×200 | **ADAPT** | Context menu scrim — 23% black + 30px blur behind menus. |

---

## 10. Page-by-page mapping

Reference frames are 402×874 (iPhone 17 class) and 1210×834 (iPad Pro 11"). Tapify is fluid; the numbers are anchors, not fixed widths. “Current” means the print-room baseline that was in the tree when this audit began (228 px sidebar, 48 px top bar, 56 px mobile nav, 16 px sheet, 40 px inputs). A concurrent redesign may already supersede those values; the audit’s iOS measurements are independent of that work.

### 10.1 `/admin` — Overview

**Page anatomy:** PageHeader (counts summary + Backup/Export/Bulk actions), 4-cell KPI strip, scan chart, cards panel (status segmented control + search + table + checkboxes + bulk bar), right rail (Needs attention, Recent changes, Top cards), toasts/errors, empty states.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Shell / sidebar | Sidebar (320 wide, 44 rows), toolbar (54) | ADAPT | Keep Tapify’s 228 px sidebar. Adopt 44 px rows, 13–15 px labels, selected fill, 16 px icon gap. Do not widen to 320 on desktop. |
| Top bar | Toolbar — Top, default/compact/large title | ADAPT | Keep 48 px or move to 52–54. Large-title collapse is optional; the admin already has a breadcrumb. |
| Mobile navigation | Floating tab bar 360×62, 21 inset, 54 items | ADAPT | Strong fit for the existing 5-item bottom nav. Adopt 54 px item height, 18 px icon, 10 px semibold label, 21 px inset, pill glass if the design accepts glass. |
| PageHeader | Large Title 34/41 or Title 1 28/34 | ADAPT | One `h1` (“Overview”), one 13–14 px finding, actions right. Tanker 28 in admin; 32–34 only on public/profile. |
| KPI strip | No dashboard KPI component | ADAPT | Use Title 2/3 numbers (22–28), Footnote/Caption labels (12–13), tabular figures. Do not make 4 glass cards; the kit has no KPI pattern. |
| Scan activity chart | No chart component | EXCLUDE | Keep the existing chart. Restyle axis labels to Caption 1 (12/16), grid to Separators/Non-opaque. Do not invent an iOS chart. |
| Cards panel header | Section header + toolbar | ADAPT | 13 px semibold title, 12 px description; no iOS chevron. |
| Status filter | Segmented control 32 high, 2 px pad, 4 px gap | USE | 32 px visual on desktop, 44 px hit on mobile; selected pill radius 20; 13–14 px medium label. |
| Search | Search field 44, 16% fill, pill | ADAPT | 44 px high; 16 px font on mobile; 12–22 px radius depending on whether Tapify keeps the pill look. |
| Table / list | List rows 52 regular / 68 tall; 16 px inset separator | ADAPT | Keep the table on desktop; use 52/68 row rhythm, 16 px cell padding, hairline separators. On mobile, two-line list items. |
| Checkboxes / bulk | No checkbox in the kit | EXCLUDE | Web-native 20 px box, 6 px radius, accent fill, 44 px row target. Do not copy the iOS checkmark as a checkbox. |
| Bulk selection bar | Bottom toolbar 84 / action sheet | ADAPT | Fixed mobile bar above the tab bar; 44 px actions; destructive action in red. |
| Right-rail panels | List + sidebar row + section header | ADAPT | 44–52 px rows, 12 px meta, one trailing value; no card shadows. |
| Toasts / notices | Notification banner (r32) | ADAPT | Title 15 semibold, body 13, 16–24 radius, glass only if the design accepts it. |
| Empty states | Empty States (3 types) | USE | 32–40 px icon, 17–22 px title, 13–15 px description, one 44–50 px action. |

**Not from the kit:** KPI strip, chart, data table, checkbox, pagination, QR preview. Keep them original.

### 10.2 `/admin/manage` — Cards catalogue

**Page anatomy:** PageHeader (“Cards”, counts, Export CSV, Bulk generate), filter panel (List/Batches segmented, search, status segmented, sort select, Filters), table/list, batch groups, bulk selection bar, row menus, empty state.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Header actions | Toolbar buttons 44/36 | ADAPT | 44 px on mobile, 36–40 desktop; secondary style for export, prominent for create. |
| View switch (List/Batches) | Segmented control 32 | USE | 32 px visual; 44 px mobile target; keep the count badges at 11 px tabular. |
| Filter panel | Inset grouped list, r26 | ADAPT | Keep the panel; use 16 px inner padding and 12–13 px labels. It is not a form sheet on desktop. |
| Search | Search field 44 | ADAPT | Same as Overview. |
| Status filter | Segmented control 32 | USE | Horizontally scrollable on mobile, 44 px targets. |
| Sort | Picker button 28/36 | ADAPT | Keep the native `<select>` on desktop; style it to 40–44 px. On mobile, a bottom sheet picker is acceptable. |
| Table | List rows 52/68, section title 39 | ADAPT | 52 px rows, 16 px padding, right-aligned numbers, one overflow action. Do not copy iOS list inset grouping into a data table. |
| Row menu | Context menu r30, 23% dim + blur | USE | Right-click / overflow menu; 30 px radius if floating, 12–16 px is more web-native. Destructive item in red. |
| Batches | Grouped list + section header | ADAPT | Batch cards with 44 px header, 52 px rows, 12 px meta. |
| Bulk bar | Bottom toolbar / action sheet | ADAPT | Sticky above mobile tab bar; count, clear, download, delete. |
| Pagination | No iOS equivalent | EXCLUDE | Keep web pagination/infinite list. |
| Empty state | Empty States | USE | “No cards yet” / “No cards match” with one action. |

### 10.3 `/admin/clients` — Clients and requests

**Page anatomy:** PageHeader, 4 KPI cells, underline tabs (Client accounts / QR requests), search, client table, create-client dialog, client-detail dialog, assign-cards dialog, request review, danger zone.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| KPI strip | No direct | ADAPT | 22–28 px figures, 12 px labels; keep the 4-cell strip. |
| Section tabs | Segmented control 32 (or underline tabs) | ADAPT | Use segmented only for filters. Keep underline tabs for page sections; iOS segmented would hide the “requests” count badly. |
| Client table | List rows 52 | ADAPT | 52 px rows, 16 px padding, avatar/initials 32–40, 13 px email. |
| Search | Search field 44 | ADAPT | 44 px; 16 px mobile font. |
| Create client dialog | Alert 300/r34 + form fields | USE (Alert) | 320–480 px wide, r20–34, 14–24 px padding, 48 px actions. On mobile, bottom sheet with r24 top. |
| Client detail dialog | Sheet r38 | ADAPT | 38 px top radius on mobile; desktop centered r16–20. |
| Assign cards dialog | List + checkbox + search | ADAPT | 44 px rows, sticky search, 20 px checkboxes, 44 px targets. |
| Notices | Notification banner r32 | ADAPT | Inline status/alert; no system notification chrome. |
| Danger zone | Alert destructive + action sheet | USE (Alert) | Red destructive action, typed confirmation, 48 px action. |
| Empty states | Empty States | USE | One sentence + next action. |

### 10.4 `/admin/qr/new` — New QR code

**Page anatomy:** PageHeader, form panel (Card name, info callout, “What happens next” steps, Create/Cancel), sticky QR preview card.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Form panel | Inset grouped list r26 | ADAPT | 16–20 px panel padding; 12–13 px labels; 52 px field rhythm. |
| Card name field | Text field 52/r26/16 | USE (pattern) | 44–52 px high; 16 px font on mobile; label 13/500; hint 12. |
| Info callout | Grouped list footer / secondary label | ADAPT | 12–13 px, 16% fill or raised well; no iOS “footer” chrome. |
| Steps | List rows / section header | ADAPT | 44 px rows, 12 px body, numbered markers. |
| Primary action | Button large 50 | USE | 50 px on desktop, 44 minimum on mobile; full width on mobile. |
| Cancel | Button bordered large | USE | Secondary style; 44 px. |
| QR preview | No QR component | EXCLUDE | Keep `QrPreviewCard`. If it must float, use one 16–20 px card radius and a single hairline; do not wrap it in phone chrome. |

### 10.5 `/admin/qr/bulk` — Bulk generate

**Page anatomy:** PageHeader, batch setup form (batch name, quantity counter, card template picker, ECC segmented, switches, summary), progress/download state, generated-cards table, ZIP actions.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Batch name | Text field 52 | USE (pattern) | 44–52 px; 16 px mobile. |
| Quantity | Stepper 92×32 | ADAPT | Keep `RollingCounter`; give each half a 44 px hit area; 32 px visual. |
| Template picker | Picker button 28/36, segmented | ADAPT | Segmented control for 2–4 options; otherwise a select. 44 px mobile. |
| ECC choice | Segmented control 32 | USE | 32 px visual, 44 px hit; 13 px medium label. |
| Switches | Switch 64×28, green on, 30% off | USE (pattern) | 44–51 px wide, 24–31 px high; 44 px row target; label 15. |
| Summary | List footer / Caption | ADAPT | 12–13 px muted; one line. |
| Progress | Progress bar / indicator | ADAPT | 4–6 px track; 32 px spinner; no glass. |
| Results table | List rows 52 | ADAPT | 52 px rows; checkbox 20; code in mono/tabular. |
| Download / create | Button large 50 | USE | Full width on mobile; 44–50 px. |
| Test-origin warning | Alert / warning banner | ADAPT | Warning tint, 13 px, one action. |

### 10.6 `/admin/qr/:id` — Card detail

**Page anatomy:** PageHeader (card name/code/context, Copy, Test, Back), RedirectRoute strip, destination panel (redirect/profile radio cards, label/URL, profile editor), QR preview, chart, change history, delete panel.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Header actions | Toolbar buttons 44/36 | ADAPT | 44 mobile / 36–40 desktop; secondary for copy/test. |
| RedirectRoute strip | List row / navigation row | ADAPT | 44–52 px, mono code, chevron only if it navigates; it is not an iOS disclosure row by default. |
| Destination type cards | Picker button / selection | ADAPT | Two choice cards, 12–16 px radius, accent border when selected; 44 px target. |
| Label / URL fields | Text field 52/r26 | USE (pattern) | 44–52 px; 16 px mobile; error text 12–13. |
| Profile editor | List rows + text fields + avatar | ADAPT | Avatar 64–104; 44 px link rows; move/remove via 32–44 px icon buttons. |
| QR preview | No QR component | EXCLUDE | Keep. Use a 16–20 px card, not device chrome. |
| Scan chart | No chart | EXCLUDE | Keep. |
| Change history | List rows 52/68 | ADAPT | 52 px rows, 12 px meta, mono URL, 1 px separators. |
| Delete dialog | Alert r34, destructive action | USE | 300–460 px wide, r20–34, 48 px destructive action; typed code confirmation. |
| Code confirmation | Text field + alert | ADAPT | 6 slots, 44 px; error 12–13 red; do not use iOS keyboard. |

### 10.7 `/portal` — Client portal

**Page anatomy:** Portal shell (228 px sidebar on desktop, 48 px top bar, 288 px mobile slide-over), PageHeader (My cards / Request cards), KPI strip, cards panel (status segmented + search + table + selection/download), request form (counter + textarea), request history.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Portal shell | Sidebar + toolbar + tab bar | ADAPT | Same shell metrics as admin. Portal has only 2 sections; keep the slide-over rather than forcing a tab bar. |
| PageHeader | Title 1 28 | ADAPT | Tanker 28; one finding line. |
| KPI strip | No direct | ADAPT | 22–28 figures, 12 labels; read-only tone. |
| Cards table | List rows 52 | ADAPT | 52 px rows; no edit affordances; download action only. |
| Status filter | Segmented 32 | USE | 32 visual / 44 hit. |
| Search | Search field 44 | ADAPT | 44; 16 px mobile. |
| Selection / download | Bottom toolbar | ADAPT | Sticky mobile bar; 44 px actions. |
| Request form | Text field + stepper + textarea | ADAPT | 44–52 fields; 16 px mobile; counter with 44 px halves. |
| Request history | List rows + Badge | ADAPT | 52–68 rows; status badge 20–24 high; 12 px dates. |
| Empty states | Empty States | USE | “No cards assigned yet” + request action. |

### 10.8 `/activate/:code` — First-scan setup

**Page anatomy:** PublicShell, centered max-w-lg panel, status badge, RedirectRoute strip, h1 (28), explanatory sentence, destination choice cards, card name, URL or profile editor, error, primary CTA, optional dashboard link.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Centered panel | Alert r34 / sheet | USE (Alert) | 320–512 px; r20–34; no phone chrome. |
| Status badge | Badge | USE | 20–24 px high; dot + label. |
| Route strip | List row | ADAPT | 44–52 px; mono code. |
| h1 | Title 1 28/34 | ADAPT | 28 px Tanker; one line if possible. |
| Choice cards | Picker button / selection | ADAPT | 2-up on ≥640 px, stacked on mobile; 12–16 radius; selected accent border. |
| Text fields | Text field 52 | USE (pattern) | 44–52; 16 px mobile; URL input `inputmode=url`. |
| Profile editor | List + fields + avatar | ADAPT | 64–96 avatar; 44 px link rows; add/remove 44. |
| Primary CTA | Button large 50 | USE | Full width; 44–50; loading state. |
| Error | Alert inline | ADAPT | 13 px, red tint, one instruction. |

**Critical:** public first-scan inputs must be 16 px on mobile to avoid iOS Safari zoom, even though the reference field is 17 pt.

### 10.9 `/q/:code` — Public status

**Page anatomy:** PublicShell, panel with “Card status” header + status pill, h1 (28), sentence, code row, footer action.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Panel | Alert r34 | USE | 320–512 px; r20–34; no glass required. |
| Status pill | Badge | USE | 20–24 px; neutral/warning/positive. |
| h1 | Title 1 28 | ADAPT | 28 Tanker; sentence case. |
| Code row | List row 52 | ADAPT | 44–52 px; mono code; `/q/` faint, code accent. |
| Footer action | Button large 50 | USE | Full width; 44–50. |

### 10.10 `/p/:code` — Hosted profile

**Page anatomy:** server-rendered HTML, max 520 px, avatar 104, h1 28, headline 15, bio 13, link cards 62 high with 18 radius, icon 38 with 12 radius, social circles 44, dashed empty state 18, footer.

| Block | iOS 26 reference | Verdict | Mapping |
|---|---|---|---|
| Avatar | Contact / profile imagery | ADAPT | 104 circle, 4 px surface ring; no Apple contact chrome. |
| Name | Large Title 34/41 | ADAPT | 28 px Satoshi 700 is the current web value; 32–34 Tanker/Satoshi is acceptable for a public page. |
| Headline / bio | Subheadline 15 / Footnote 13 | ADAPT | 15/13 px, 1.5 line height, max 360–380 px. |
| Link cards | List rows 52/68 | ADAPT | 62 px high, 18 radius, 12 gap; icon 38/12; label 15 semibold; chevron 18. |
| Social circles | Toolbar icon buttons 44 | ADAPT | 44 circle; 18 icon; 1 px border. |
| Empty state | Empty States | USE | Dashed 18 radius; one sentence; no CTA unless the owner can add links. |
| Footer | No iOS equivalent | EXCLUDE | Keep “Powered by Tapify”. |

**Inconsistency to fix:** the profile page has its own inline palette: `--paper #f3efe4`, `--muted #62655e`, `--line #e4ded0`, while the app uses `--canvas #f2f0e9`, `--muted #5f635b`, `--line #e6e2d7`. The page is server-rendered and cannot import the CSS variables, but the redesign should align the values or expose a shared token source.

---

## 11. Cross-cutting surface map

| Tapify surface | Best iOS 26 reference | Verdict | Core values to carry over |
|---|---|---|---|
| AppShell / sidebar | Sidebar + Examples/Sidebar | ADAPT | 320 reference; keep 228 width; 44 rows; 16 px icon gap; selected fill + accent text |
| Toolbar | Toolbars — Top / `_Toolbar` | ADAPT | 54 high; 44 buttons; large-title 125; hairline edge; optional glass |
| Mobile tab bar | Examples/Tab Bar | ADAPT | 360×62 bar; 21 inset; 54 items; 18 icon; 10 semibold label |
| Buttons | Button — Content Area | USE | 28/34/50; 4 styles; destructive; disabled 12% fill + 30% label |
| Forms | Text Fields / Text Field | USE (pattern) | 52 field; 26 radius; 16 padding; placeholder 30%; 16 px mobile |
| Lists / tables | Lists / Examples/List | ADAPT | 52/68 rows; 16 padding; 1 px separators; section title 39 |
| Search | Search field (top/bottom) | ADAPT | 44/48; 16% fill; 17 pt reference; 16 px web mobile |
| Segmented controls | Segmented control (local group) | USE | 32 high; 2 pad; 4 gap; pill; 13.33 medium |
| Switches | Toggle — Switch (local group) | USE (pattern) | 64×28; 39×24 knob; 2 pad; green on / 30% off |
| Checkboxes | No checkbox; Picker Button / edit marks | EXCLUDE | Web-native 20 px, 6 radius, 44 target |
| Sheets / dialogs | Alert / Action Sheet / Sheets | USE / ADAPT | Alert r34; sheet r38; 48 actions; 14 padding |
| Context menus | Context Menu | USE | r30; 23% dim + blur 30; destructive red; keyboard/right-click |
| Toasts | Notification banner | ADAPT | r32; icon + title/body; 15/13 text |
| Empty states | Empty States | USE | 3 layouts; 41 icon; 22 title; 22 description in specimen (use 17/15 web) |
| Charts | None | EXCLUDE | Keep original; only axis/label type from Caption 1 |
| QR preview | None | EXCLUDE | Keep original; card radius only |
| Client portal | Same shell + lists/forms | ADAPT | Read-only table; 44 targets; 16 px inputs |
| Public pages | Alert card + forms | USE / ADAPT | 320–512 panel; 28 h1; 44–50 CTA |
| Profile page | Contact + list rows + Large Title | ADAPT | 104 avatar; 62 link rows; 18 radius; 44 social |

---

## 12. What is intentionally excluded, and why

| Excluded family | Examples | Reason |
|---|---|---|
| Apple device chrome | iPhone 17/16 bezels, iPad Pro/mini, wallpapers, home indicator, dock, launchpad, window chrome | Apple-owned hardware art; cannot ship in a web product. |
| Apple system UI | Lock screen, Home screen, Control Center, notifications centre, status bar, menu bar, Face ID, keyboards, Activity View/share sheet, color picker | iOS-only surfaces with no Tapify equivalent; also Apple-owned. |
| Apple app icons / SF Symbols | `_System Icons` (44 apps × 3 modes), `_Custom Icon`, App Icon templates, all exported SVGs | Apple icon designs and SF Symbols; licensing and brand conflict. |
| SF Pro / SF Compact | All text styles | Separate Apple font licence; Tapify ships Satoshi/Tanker. |
| Kit helpers | `_Swatch`, `_Materials*`, `_Colors/*`, `_Swatch Grid`, `_Icon Grid`, `_Header`, `_Contact`, `_Action(s)` | Documentation/export helpers, not product components. |
| Internal primitives | `_Label*`, `_Title`, `_Button`, `_Field*`, `_Keys*`, `_Keyboard*`, `_Text Field Background` | Subcomponents already represented by their parent controls; not independent Tapify components. |
| iOS-only interactions | Swipe actions, long-press context menus, wheel pickers, Face ID, keyboard avoidance, share sheet, system notification centre | Web needs explicit buttons/menus and keyboard/focus handling; gestures cannot be the only path. |
| Liquid Glass exact rendering | Refraction, dispersion, noise, specular edge bitmaps | CSS cannot reproduce them faithfully; shipping the bitmaps would use Apple assets. Approximate with blur/tint/border. |
| Login page | `/login`, `/portal/login` | Explicitly out of scope for this audit; do not modify. |

The kit’s **materials and measurements** are not in the exclusion list. Values such as 52 px fields, 44 px targets, 34 px dialog radii and 38 px sheets can inform original CSS.

---

## 13. Web adaptation rules

### 13.1 Type

- Use **Satoshi** for body, controls, tables, IDs and URLs; **Tanker** for h1–h4 and display statements.
- Do not load SF Pro, SF Compact or a third face.
- Keep 11 px as the floor; 12 px for metadata, 13–15 for body, 16 for mobile inputs.
- Use `rem`, `text-wrap: balance` on headings, `pretty` on paragraphs; `tabular-nums` on every number.
- If the redesign wants iOS hierarchy, raise page h1 to 28 and section titles to 20–22; do not simply scale the whole UI up.

### 13.2 Inputs and targets

- **16 px minimum font size on mobile inputs** to prevent iOS Safari zoom.
- **44×44 px minimum hit area** on mobile. Visual controls may be 28/32/34 high, but the tappable row must be 44.
- Field heights: 44–48 px web; 52 px only if the design deliberately adopts the iOS field rhythm.
- Labels above fields, 13/500; hints 12; errors 12–13 red.
- Focus ring: 2 px accent with 2 px offset; never remove focus visibility.
- Checkboxes: 20 px box, 6 px radius, 44 px row; use a real `<input type="checkbox">` or an accessible equivalent.

### 13.3 Icons

- Use **Lucide** (already installed) at 16/18/20/24, stroke 2.
- Do not use SF Symbols, Apple app icons or exported kit SVGs.
- `_System Icons`, `Genmoji`, `Hands_and_Ticks`, `Battery`, `Bluetooth`, `AirDrop`, `Speaker`, `Sun` and similar are Apple assets even when the concept is generic. Redraw from Lucide if needed.

### 13.4 Materials

- Glass is optional. If adopted, use only the three web tiers in §5.6 and never on data tables or long text.
- Provide solid fallbacks for `@supports not (backdrop-filter)`, `prefers-reduced-transparency`, and print.
- Do not stack multiple translucent fills; one tint + blur + 1 px border is enough.
- Do not put glass behind form fields; contrast and focus rings suffer.
- Keep Tapify’s “no shadows at rest” rule unless the redesign explicitly replaces it. If glass floats, one shadow recipe only.

### 13.5 Platform behaviour

- Replace swipe-only actions with an explicit overflow menu; keep swipe as an enhancement if implemented.
- Context menus: right-click on desktop, long-press or overflow button on mobile; always provide a visible button.
- Sheets: bottom sheet on mobile (top radius 24–38), centered dialog on desktop (radius 16–20). Do not use a 300 px iOS alert width on desktop forms.
- Toasts: top-right desktop, bottom above tab bar on mobile; 4–6 s; pause on hover/focus.
- Do not add iOS home indicators, status bars, device frames or “Dynamic Island” decoration.

### 13.6 Motion and accessibility

- The kit has no motion tokens. Keep 120–200 ms feedback; no entrance animations for pages or blocks.
- `prefers-reduced-motion` disables transforms and non-essential transitions.
- Contrast: Apple’s 30% tertiary labels are for decorative/secondary text only. Do not use them for essential labels on white; use Tapify’s `--muted` or darker.
- Glass text must meet 4.5:1 against the worst-case backdrop; add a scrim when it does not.
- Dark mode must be checked on every page; glass needs a different tint, not an inversion.

---

## 14. Token proposal for implementation (not applied)

Only if the redesign adopts the iOS 26 geometry. Names are suggestions; the existing Tapify tokens remain the source of truth until a decision record changes them.

| Proposed token | Value | Maps to / replaces |
|---|---|---|
| `--control-h-sm` | `28px` visual, `44px` hit | current `btn-sm` 32 |
| `--control-h-md` | `34px` visual, `44px` hit | current `btn` 36 |
| `--control-h-lg` | `50px` | current `btn-lg` 40 |
| `--field-h` | `52px` (or `44px` web) | current `input` 40 |
| `--row-h` | `52px`; `--row-h-tall: 68px` | current table 48–56 |
| `--radius-pill` | `999px` | buttons/switch/badge |
| `--radius-field` | `26px` (or `12px` web) | current `radius-control` 6 |
| `--radius-dialog` | `34px` (web `20px`) | current card 8 |
| `--radius-sheet` | `38px` mobile top (web `24px`) | current `radius-sheet` 16 |
| `--glass-blur` | `20px` | new |
| `--glass-bg` | light `rgba(255,255,255,.72)`, dark `rgba(28,28,30,.72)` | new |
| `--glass-border` | light `rgba(255,255,255,.55)`, dark `rgba(255,255,255,.14)` | new |
| `--glass-shadow` | `0 8px 40px rgba(0,0,0,.12)` | new |
| `--tabbar-h` | `62px` | current 56 |
| `--tabbar-inset` | `21px` | new |
| `--sidebar-w` | `228px` (keep) | current 228 |
| `--toolbar-h` | `52–54px` | current 48 |

Do not overwrite `--radius-card`, `--radius-control` or `--radius-sheet` globally before the redesign is approved; the current print-room system uses 8/6/16 and every page depends on it.

---

## 15. Unresolved questions and parser gaps

### 15.1 Product/design questions

1. **Direction:** Does the redesign replace the print-room “paper, ink, one teal signal” language with iOS 26 glass, or only borrow geometry/states? `DESIGN.md` currently forbids glass, gradients and shadows at rest. This audit cannot decide that; it needs a decision record.
2. **Glass scope:** If adopted, is glass limited to the mobile tab bar, toolbar, menus and dialogs, or does it extend to cards and tables? The latter would hurt data legibility and contradict the current system.
3. **Type scale:** iOS Body is 17; Tapify body is 14. Do we move to 15–16 body and 13 meta, or keep 14/12 and only adopt iOS headings? A mixed scale needs a written rule.
4. **Field shape:** pill fields (26 radius) or Tapify’s 6–12 px controls? A 52 px pill field is a strong iOS signal; it may look out of place in the print-room shell.
5. **Sidebar width:** iOS iPad sidebar is 320; Tapify is 228. Keep 228 for density, or widen to 240–260 for 44 px rows and longer labels?
6. **Mobile nav:** adopt the floating 360×62 glass tab bar, or keep the full-width 56 px bar? The floating bar is the most distinctive iOS 26 pattern and the biggest visual change.
7. **Checkbox/table/chart/toast:** no kit counterparts. Who owns their visual definition? They should not be forced into iOS patterns.
8. **Profile page palette:** align `#f3efe4/#62655e/#e4ded0` with app tokens, or keep a separate public-page palette? If separate, document it.
9. **Legal:** the Apple Design Resources licence restricts mock-ups to Apple-only software. Confirm with legal that a web redesign may use the kit as a reference; do not ship assets regardless.

### 15.2 Source inconsistencies

- Sheet radius: variables 34/58 vs measured 38. Pick one; do not mix.
- Caption 1 emphasized: Medium in specimen vs Semibold in change log.
- Accessible background values: IC - Light elevated backgrounds appear dark; do not use without review.
- Tab bar padding: 25 in the stack vs 21 documented/derived inset. Use 21 for the bar; 25 is the symbol’s internal padding.
- `components.json` duplicates names across iPhone/iPad (`Examples/Notifications`, `Examples/Toolbars - Top`, `Examples/Steppers`, etc.). Always join by node ID.

### 15.3 Parser coverage limits

- The Figma **style table** was not decoded. Text styles are reconstructed from specimens; named style objects (e.g. “Large Title Emphasized”) are not available as a machine-readable list.
- **5,104 blobs** and **417 images** were not rendered or visually audited. No claim is made about image content beyond node usage.
- **Vector geometry** was not rendered; corner shapes, custom symbols and boolean operations are not visually verified.
- **Plugin data** and prototype interactions were not read; no motion or prototype tokens.
- Only the **published inventory** (97 + 57) was exhaustively mapped. The .fig contains 3,968 symbols; local variant groups were measured selectively (Appendix C), not all mapped.
- Exact **Liquid Glass** refraction/noise cannot be reproduced in CSS; the recipes are approximations.
- **No screenshots** from the kit are included in this document, by design: Apple assets should not be republished in the repo.

---

## Appendix A — Pages in the .fig (46)

**Content pages (37):** Colors; Text Styles and Dynamic Type; Examples; Materials; Alerts; Action Sheets; Activity Views; App Icons; Product Bezels; Buttons; Keyboards; Lists; Menus; Notifications; Page Controls; Pickers; Popovers; Progress Indicators; Segmented Controls; Sheets; Sliders; Status Bars and Menu Bars; Steppers; System; Tab Bars; Toggles; Toolbars; Contextual Menus; Pop-up Buttons; Color Pickers; Face ID; Sidebars; Widgets; Text Fields; Windows; Empty States; `_Kit Helpers`.

**Meta pages (4):** Cover; Getting Started; License; Change log.

**Internal canvas (1):** Internal Only Canvas.

**Divider pages (4):** two `——————` and two `---`.

The **Internal Only Canvas** alone contains 2,364 child nodes, including most local variant symbols. That is why the published inventory is much smaller than the raw symbol count.

---

## Appendix B — Icon bundle

`figma-icons.zip`:

- **375 archive entries**
- **82 unique file paths**
- **66 unique basenames**
- **293 duplicate entries**, mostly `Frame.svg` (78), `Battery_Icon.svg` (46), `Tab.svg` (32), `Separator.svg` (28)
- **0 license-safe product icons**

| Family | Files | Use |
|---|---|---|
| Device art | `iPhone_16`, `iPhone_16_Plus`, `iPhone_16_Pro`, `iPhone_16_Pro_Max`, `iPad_mini` | Apple bezels; exclude. |
| Device finishes | `Color_Black`, `Color_White`, `Color_Silver`, `Color_Space_Gray`, `Color_Deep_Blue`, `Color_Cosmic_Orange`, `Color_Sky_Blue`, `Color_Light_Gold`, `Color_Cloud_White`, `Color_Lavendar`, `Color_Mist_Blue`, `Color_Sage` | Marketing/product art; exclude. |
| Status/system chrome | `Status_Bar`, `Battery`, `Battery_Icon`, `Page_Control`, `Separator`, `Row_1`–`Row_10`, `Tab`, `App_Icon_Grid`, `Overlay`, `_Window_Resize`, `_Dock*` | iOS chrome; exclude. |
| Hardware/SF Symbols | `AirDrop`, `Bluetooth`, `Speaker`, `Sun`, `Spinner`, `Genmoji_Symbol`, `Hands_and_Ticks`, `Text_Input`, `Delete`, `Add_Button`, `Date`, `Levels`, `State_Default`, `State_Inactive`, `State_Selected` | Apple symbols; exclude. Redraw with Lucide if the concept is needed. |
| Component fragments | `_Knob`, `_Track`, `_Ticks`, `_Fill`, `_Colors_*`, `Mode_*`, `Background_Blur`, `Bar`, `Stack`, `Dot_7`, `Lollipop_*`, `Size_*`, `Type_Rounded`, `Cursor_and_Value`, `Image`, `Bitmap` | Kit internals; exclude. |
| Cover | `Cover_image` | Apple marketing art; exclude. |

**Conclusion:** the bundle is a layer export, not an icon library. Its only value is evidence of how the kit draws controls; it does not provide a single icon that Tapify may ship. Use Lucide.

---

## Appendix C — Local variant groups measured outside the 97/57 inventory

These are real component groups in the .fig but not in `components.json`. They supplied the core control metrics and should be treated as first-class references.

| Group | Variants | Size / metrics |
|---|---|---|
| Tab Bar — iPhone | 16 (2–5 tabs, separate search, minimized) | 402×95 frame; 360×62 glass bar; 21 inset; 54 items; 18 icon; 10 label |
| Tab Bar — iPad | 1 | 641×44 |
| Segmented control | 14 (2–5 segments × selected) | 370×32; 2 pad; 4 gap; 28 segment; r100 / r20; 13.33 Medium |
| Text Field | 4 states | 402×52; 26 radius; 16 padding; 17/20 Medium value |
| Toggle — Switch | On/off | 64×28; 39×24 knob; 2 pad; green on; 30% off |
| Stepper | Default/pressed/disabled per half | 92×32 (46×32 halves) |
| Slider | 0/25/50/75/100% | 400×52 row; 6 px track |
| Progress | Bar / indicator | 370×36 bar; 30×30 indicator |
| Search | Top/bottom, placeholder/typing/value | 44 top; 48 bottom; r100; 16% fill |
| Sidebar rows | Default/selected; image types; trailing types | 44 high; 320 sidebar; 34 section header |
| Toolbar buttons | Default/selected/tinted/disabled; text/symbol/back | 44×44 / 36×36; 57×36 text; 78–80×36 back |
| Page control | 1–8+ dots | 8 px dots; 4–8 px sizes; 48 px row |

These groups are why the audit can state “32 px segmented control”, “52 px field” and “64×28 switch” even though those names do not appear in the 154-item inventory.

---

## Appendix D — Evidence index

- `components.json` node IDs are preserved in every mapping row; they are the join key back to the .fig.
- `colors.json` semantic names and `fonts.json` usage counts were cross-checked against the .fig Variables and Text Styles pages.
- The .fig header is `fig-kiwi` version 106; the parser read all 46 pages and 29,847 nodes without a schema error.
- The thumbnail is the official Apple Design Resources cover; it was used only to confirm provenance.
- No application code, test, migration or dependency was modified by this audit.
