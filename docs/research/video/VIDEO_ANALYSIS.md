# Tapify — Full Video Analysis and Build Specification

**Source recording:** `Screen Recording 2026-10-28 203758.mp4` (not committed; see `SOURCE.md`)
**Duration:** 9:38 (578.07 s) · 1918×1198 · 30 fps · AAC stereo
**Analysis date:** 2026-11-28
**Companion transcript:** [`TRANSCRIPT_EN.md`](TRANSCRIPT_EN.md)
**Raw evidence:** [`ocr_timeline.txt`](ocr_timeline.txt) · [`transcript_large_timeline.txt`](transcript_large_timeline.txt) · [`contact-sheets/`](contact-sheets/) · [`key-frames/`](key-frames/)

---

## 1. At a glance

| Item | Finding |
|---|---|
| Product being specified | **Tapify** — a dynamic QR + NFC card management and bulk manufacturing platform |
| Immediate commercial use | Print blank NFC/QR cards in bulk, then activate each card for a business customer |
| Core technical idea | The QR code and NFC tag contain **one permanent URL** per card; the destination profile is resolved from the database, so links can change without reprinting |
| Physical product | Square card, **4 × 4 inches**, 300 DPI, **288 × 288 PDF points**, **1200 × 1200 px** |
| Designs | **Exactly three** reusable card designs |
| Batch sizes | **10, 20, 30, 40, 50** plus a custom quantity |
| Exports | Print-ready PDF, individual PNGs, ZIP, CSV manifest |
| Public page | Mobile-first business profile with Instagram, Google Review, WhatsApp, website, Maps and optional social links |
| Admin sections | Overview, Design Studio, Bulk QR Generator, QR Inventory, Customer Profiles, Manufacturing Batches, Settings |
| Stack named in the video | React + TypeScript, responsive UI framework, Supabase (database/auth/storage), QR library, PDF library, browser canvas |
| Build status in the video | **Not built.** The recording shows a reference product (Tappy) and a ChatGPT-generated specification/mockup |
| Key unresolved decision | Whether activation is **admin-only** (written spec) or **self-service after scanning** (the user's own request) |

**One-sentence brief:** *Build Tapify, an admin web app that turns three reusable card designs into print-ready batches of unique, permanently addressed QR/NFC cards, then lets each card be activated into a mobile business profile without ever changing the printed QR or NFC URL.*

### Names used in this report

| Name | Meaning |
|---|---|
| **Tapify** | The product the user wants to build (also written `TAPFY` once in an AI-generated diagram) |
| **Tappy / gettappy.in** | The real reference seller shown in the Instagram reels; not the product being built |
| **Foxgent NFC 2.9.9** | The existing Android APK in this repository; a separate app with overlapping NFC/QR features |
| **TAP-001 / TAP-000001** | The permanent card ID pattern; the video uses both widths, so the build must choose one |
| **Permanent URL** | `https://<domain>/p/<cardId>` — the only thing encoded in the QR and NFC tag |

---

## 2. What this recording actually contains

The recording is a screen capture of a Windows desktop with three overlapping activities:

1. **Reference research (0:00–3:40).** WhatsApp links and Instagram reels for **Tappy / gettappy.in**, a real Indian NFC+QR card seller. The reels show the physical cards and the customer setup flow.
2. **Specification generation (3:40–6:42).** A long ChatGPT answer titled **“Tapify — Complete Website Development Prompt”**, which the presenter scrolls through and explains in Hindi.
3. **A second, simpler explanation (7:39–9:38).** A new ChatGPT thread, **“5. The Complete Tapify System”**, which recommends a dynamic-QR model, then answers the user's own prompt at 8:11 with a step-by-step admin flow and three concept images.

**Important distinction:** the dashboard and profile images in the ChatGPT answer are **AI-generated concept images**, not a running application. The only real, working product shown is **Tappy**, the reference seller. The APK in this repository (`Foxgent NFC 2.9.9`) is a separate existing Android app with overlapping NFC/QR features; it is not the Tapify build.

**Source hierarchy used in this report:** (1) the user's explicit prompt at 8:11, (2) the written ChatGPT specification, (3) the Tappy reference product, (4) ChatGPT's own recommendations. Where they conflict, the conflict is stated rather than silently resolved.

### Evidence and confidence

- 578 one-second frames; 29 contact sheets; OCR of every sampled frame.
- Several Whisper `large-v3` passes. The first full pass looped after ~3:40; later passes with `condition_on_previous_text=False` recovered real speech through 9:37. A beam-1/no-VAD pass resolved a second loop at 5:39–6:08. The earlier conclusion that the last six minutes were silent was **wrong** and is superseded.
- Speech runs **1:15.7–9:37.2**. The first 1:15 is silent.
- OCR is noisy around the ChatGPT sidebar and occasionally reads `TAPFY`, `TAP-601`, etc. Those are OCR errors; the visible brand is **Tapify** and the visible ID pattern is **TAP-001 / TAP-000001**.
- Timecodes below are approximate to ±2 s because the presenter speaks while scrolling.
- **Every sampled second** is recorded in `ocr_timeline.txt` (578 entries with timestamps). The timeline below is the event-level summary; no section of the recording is omitted.

---

## 3. Second-level timeline

| Time | Visual | Audio / meaning |
|---|---|---|
| 0:00–0:06 | Windows desktop; WhatsApp “AIML 8 SEM 3” chat; Google Drive link | Silence |
| 0:06–0:10 | WhatsApp self-chat with Tappy Instagram links and Google review URLs | Silence |
| 0:10–0:12 | White flash; browser/Instagram loading | Silence |
| 0:12–0:17 | Instagram opens; Tappy reel loads | Silence |
| 0:17–1:15 | Reel: “This is how our all-in-one NFC plus QR card works!” — card, phone, setup screen, public profile | Silence; captions carry the message |
| 1:15–1:17 | Reel continues | “I couldn't hear my voice earlier; now I'm speaking.” |
| 1:17–1:40 | Reel: scan → own website → fill links → go live → copy link → NFC | The core loop: QR opens a profile; the same URL goes on the NFC tag |
| 1:40–2:08 | Reel: card shows QR on the front; presenter points at the admin dashboard idea | “We have to make our own website”; the QR must not contain the customer's links directly |
| 2:08–2:25 | Reel: setup screen | Generate 10/20/50/100 QR codes from the dashboard |
| 2:25–2:56 | Reel: card code below QR | Every QR needs a “special number”; the number is the admin's handle to remove/deactivate it |
| 2:56–3:10 | Reel: Instagram card, Google card | Same logic for Instagram and Google |
| 3:10–3:37 | Reel: profile page; phone home screen | Scan → fill Instagram/Google/WhatsApp → profile URL → copy to NFC → tap opens profile |
| 3:37–3:40 | Switch to ChatGPT tab | Transition |
| 3:40–3:44 | ChatGPT answer at “7. My Final Recommendation” | Stage 1 manufacturing; Stage 2 activation |
| 3:44–3:56 | Scrolls up through the answer | Stage 1: three designs, 10–50 cards, unique QRs, compositing, PDF/PNG/ZIP/CSV; Stage 2: dashboard, inventory, activate/deactivate, links, profiles, NFC copy |
| 3:56–4:12 | Top of “Tapify — Complete Website Development Prompt” | Tech stack and admin dashboard sections |
| 4:12–5:04 | “4. Your Complete Website Workflow” diagram | Design → quantity → unique QRs → place QR → PDF → download → manufacturer → cards → activate as sold → customer scans/taps → profile |
| 5:04–5:16 | End of workflow diagram; “SEND TO MANUFACTURER”, “CARDS PRODUCED”, “ACTIVATE CARDS AS SOLD” | The manufacturing handoff is explicit |
| 5:16–5:22 | Generated concept image: “Manage your QR codes with clarity and control”; phone profile | Visual reference for the dashboard/profile |
| 5:22–5:58 | “3. DESIGN STUDIO” | Exactly three designs; upload/replace; preview; QR position/size/margin; crop/fit warning |
| 5:58–6:17 | “4. BULK QR GENERATOR” and “5. UNIQUE QR CODE GENERATION” | 10–50 + custom; unique TAP IDs; permanent URL; never encode customer links; high error correction |
| 6:17–6:42 | “6. QR PLACEMENT”, “7. PRINT-READY PDF”, “8. INDIVIDUAL CARD EXPORTS”, “9. BATCH MANAGEMENT”, “10. INVENTORY”, “11. ACTIVATION”, “12. PROFILE”, “13. NFC”, “14. DATABASE”, “15. UX”, “16. VALIDATION”, Final Requirement | The full written spec; presenter reads the headings and key constraints |
| 6:42–7:39 | WhatsApp media viewer: blank acrylic stack, Google-review card, Instagram card, black “Connect with us on all platforms” card | “This is the rest of the design… these are the cards… this is Instagram, this is Google… I'll send you the chat link.” ASR loops on the design names; the visual is the evidence here |
| 7:39–8:11 | New ChatGPT answer: “The best way to build this is with a dynamic QR system” | Generate 100 QRs; each has a permanent URL and starts inactive; QR must encode `https://tapify.in/p/TAP-001`; ChatGPT recommends keeping activation in the private admin dashboard; at 7:47 he reads “customer buys card → activate → enter business links → profile page created → scan/tap”; at 8:01 “show active/inactive” |
| 8:11–8:20 | User message appears | The user's exact request: empty QR → scan → put platform links → activate → profile → copy same link to NFC |
| 8:20–9:38 | ChatGPT answer: “1. How Your Tapify Website Will Work”; three concept images; Step 1 table (TAP-001…004); Step 2 “customer purchases a card” | The generated flow is admin-driven: open dashboard, click Activate, enter customer info. The page stays at Step 2; the rest is below the fold. From 8:50 the narration moves to the existing app's Google-review resolver, NFC write, QR search and NFC history/diagnostics, which are not shown on screen |
| 9:38 | End | — |

*The ChatGPT answer is scrolled up and down non-linearly. The rows from 3:40–6:42 group the content by section, not by strict reading order; the section numbers in the answer are the reliable order.*

---

## 4. The reference product: Tappy (gettappy.in)

This is the clearest picture of what the user wants the physical product and customer experience to feel like.

### 4.1 Physical card

- Square, rounded-corner card, appears to be a rigid acrylic/plastic card with a printed face (black on some designs, white on others).
- Front carries the design, an **NFC tap icon**, a **QR code**, and a short card code printed under the QR (visible examples: `3SUAK`, `TM0VVB`, `EPATWS`).
- Three recurring designs:
  1. **Google Review** — blue top, white body, Google “G”, “LEAVE US YOUR REVIEW ON GOOGLE”, “TAP YOUR PHONE OR SCAN QR”.
  2. **Instagram** — pink/purple gradient, “Follow Us On Instagram”, Instagram glyph, tap/scan instructions.
  3. **All platforms** — black top, white body, five gold stars, “CONNECT WITH US ON ALL PLATFORMS!”, Instagram/Google/WhatsApp icons, tap/scan instructions.
- The reference layout places the NFC tap icon on the lower left and the QR on the lower right, with the short card code under the QR. Treat this as a starting point, not a rule; the QR must be positioned per design.
- A stack of blank/white cards is shown; the seller prints/attaches the design and writes the NFC tag.
- Reel captions quote **₹180 per card in bulk, resale at ₹1,500+**, WhatsApp **7424837918**, delivery across India.

### 4.2 Customer setup flow (from the reel)

1. Scan the QR or tap the NFC tag.
2. The card opens **“Set up your card”** with the card code shown under the title.
3. Add a logo.
4. Enter the **setup PIN** printed on the slip that came with the card.
5. Enter **business name** and a **line under the name** (e.g., “Hauz Khas · Open 9 am to 11 pm”).
6. Add **Google review link**, **Instagram page**, **WhatsApp link**, **Facebook page**, **website**, and a **custom link**.
7. Optional: **Save contact button**, **Wi-Fi**, other links.
8. Tap **“Save and go live.”**
9. The public profile appears: monogram/logo, business name, line, and a stack of rounded action rows:
   - **Rate us on Google** (with stars)
   - **Follow us** — `Instagram · @gettappy.in`
   - **Chat with us** — WhatsApp
   - **Website** — `shop.gettappy.in`
   - **Save our contact** — “Add us to your phone”
10. Bottom brand: **TAPPY**.

### 4.3 What this reference proves

- A single permanent card URL can drive both QR and NFC.
- The customer-facing setup can be self-service with a **setup PIN**.
- The profile is a simple, mobile-first stack of link buttons, not a full website.
- The physical product is sold as a blank/printed card that is activated later.
- The visual language is clean, white, rounded, icon-led, with one accent colour per design.

**Do not copy Tappy's artwork, brand or exact layout without permission.** Use it as a UX/format reference and commission or design original card art.

---

## 5. The user's own request (the clearest statement of intent)

At **8:11**, the user types:

> “i want a website in which each qr will be empty and on scanning it i can put the links of platform and then Activate it and after the qr is activated now directly the profile page with the link will arrive and also now i can copy the same link for the nfc tag,”

**Critical clarification:** an “empty QR” cannot literally contain nothing. The QR and NFC tag must encode the **permanent card URL from the moment they are manufactured**. “Empty” means the profile behind that URL has no published content yet — scanning shows the inactive/claim page. If the QR were truly blank, there would be no way to scan it into a setup form, and if it encoded a customer link directly, the link could never be changed.

This is slightly different from the written ChatGPT spec:

| Written spec | User's spoken request |
|---|---|
| Admin opens the dashboard, clicks **Activate**, and fills the customer's details | The person **scanning the empty QR** fills the links and activates it |
| Activation is a private admin operation | Activation is a self-service onboarding flow |
| Customers cannot modify a card just by scanning it | Scanning is the entry point to setup |

ChatGPT itself flags the risk at 7:53: *“Customers shouldn't be able to activate or modify a card just by scanning its QR code.”*

### Recommended reconciliation

Do **both**, with one controlled flow:

1. Every card starts `INACTIVE`.
2. Scanning an inactive card opens a **claim screen**, not a blank edit form.
3. The claim screen asks for the **card code + setup PIN** (or a one-time claim token embedded in the QR/NFC URL, or both). If the scanner is already logged in as the admin/seller, skip the PIN and show the form directly; this covers the interpretation where “I” in the user's prompt means the seller, not the business owner.
4. On success, the owner sees the setup form, fills the profile, and taps **Activate**.
5. The card moves to `ACTIVE`; the same permanent URL now renders the profile.
6. The owner receives a private edit link / account magic link; the admin can still edit or deactivate from the dashboard.
7. A card that is already claimed cannot be claimed again without an admin reset.

This preserves the user's “scan → fill → activate” experience and the spec's security requirement. It also mirrors Tappy's setup-PIN model, which customers already understand.

---

## 6. The written specification, section by section

The ChatGPT answer is one long document. The section numbers below follow the visible headings; wording is condensed but the constraints are preserved.

### 6.1 Technology stack

- **React with TypeScript.**
- A modern responsive UI framework.
- **Supabase** for database, authentication and file storage.
- A reliable **QR code generation library**.
- A **PDF generation library** capable of exact physical page dimensions.
- **Browser-based canvas** or equivalent image compositing for preview and export.
- Real data persistence, unique identifiers, error handling, secure administrator access.
- **No fake buttons, placeholder analytics or simulated generation results.**

### 6.2 Admin dashboard

Seven sections:

1. Overview
2. Design Studio
3. Bulk QR Generator
4. QR Inventory
5. Customer Profiles
6. Manufacturing Batches
7. Settings

Dashboard metrics:

- Total cards generated
- Inactive cards
- Active cards
- Sold cards
- Manufacturing batches
- Recently generated batches

The interface should be clean, premium, easy to navigate, desktop-optimised but responsive on mobile.

### 6.3 Design Studio

- Manage **exactly three primary card designs**.
- Three slots: **Design 01, Design 02, Design 03**.
- Upload **PNG, JPEG** or suitable high-quality images.
- Preview each design.
- Upload, replace, preview.
- **Do not automatically centre the QR on every design.** Some designs have text, logos or faces in the centre; the safe QR area must be chosen per design.
- Set **QR position**, **QR size**, **safe margin**; save placement per design.
- Treat each uploaded design as a **reusable template**.
- Store the original artwork and settings in **Supabase Storage + database**.
- Never modify the original upload when generating a batch.
- Support portrait, landscape and square source images, but **warn** when the aspect ratio differs from the required square card.
- Show a preview of the final **square crop/fit** before generating.
- Preserve the design's intended appearance; do not stretch disproportionately.
- Warn if the source artwork has insufficient resolution.

### 6.4 Bulk QR Generator

Dedicated page:

1. Select Design 01, 02 or 03.
2. Preview the selected design.
3. Select physical card width.
4. Select physical card height.
5. Select number of cards.
6. Preview QR placement.
7. Generate the batch.
8. Download the manufacturing files.

Default card size:

- **Width: 4 inches**
- **Height: 4 inches**

Quantity options: **10, 20, 30, 40, 50**; custom quantity allowed.

Before generation show a summary:

- Selected design
- Card dimensions
- Quantity
- Number of new QR codes to create
- Expected number of PDF pages

Prominent **GENERATE QR BATCH** button; confirmation before committing a large batch.

### 6.5 Unique QR code generation

- Every card gets a unique, permanent **card ID**: `TAP-000001`, `TAP-000002`, `TAP-000003`, …
- Every QR encodes a permanent URL on the production domain:
  `https://YOUR-DOMAIN.com/p/TAP-000001`
- **Never encode the customer's Instagram, WhatsApp or Google Review URL directly in the QR.**
- The QR must point to the permanent Tapify profile route.
- Every generated card starts **INACTIVE**.
- Use real QR codes with **sufficient error correction** and **high contrast**.
- The QR must remain readable after printing at the intended physical size.
- Do not place decorative logos or graphics over the QR's critical data modules.
- Before creating a batch, verify card IDs and URLs are unique.
- Use a secure, atomic database operation to prevent duplicate IDs when multiple batches are generated concurrently.
- If generation fails, do not silently create duplicate or incomplete records.

### 6.6 QR placement on design

For each selected template:

- Load the original artwork.
- Apply the saved QR placement settings.
- Generate the QR image for the corresponding card URL.
- Composite the QR onto the design.
- Render the final image at the correct aspect ratio and resolution.

Configurable in Design Studio:

- Horizontal position
- Vertical position
- QR width and height
- Safe margins

- Use consistent saved placement for every card in a batch.
- Show a realistic preview before generation.
- Optional printed card ID outside the QR area.
- The QR must not cover important text, logos, contact information or artwork.
- If the QR cannot fit in the designated area, show a warning instead of generating a defective card (visible at 6:08).

### 6.7 Print-ready PDF export

- One card per PDF page.
- Default page size: **4 × 4 inches = 288 × 288 PDF points**.
- Each page contains:
  - the selected background design,
  - the unique QR for that page's card ID,
  - optional printed card ID.
- Artwork must fill the 4 × 4-inch page without accidental scaling or unwanted margins.
- Render at **300 DPI or better**; 4 × 4 inches at 300 DPI = **1200 × 1200 px**.
- Keep QR edges crisp and preserve contrast.
- Warn if the uploaded source artwork has insufficient resolution.
- Do not stretch artwork disproportionately.
- Support configurable **bleed and crop marks** where the manufacturer requires them, but keep the default artwork page at 4 × 4 inches.
- Explain the difference between artwork size and a larger production page that includes bleed.
- The exported PDF must be a **real generated file**, not a preview or screenshot of the dashboard.
- Allow direct download.

### 6.8 Individual card exports

After batch generation create:

- One print-ready PDF containing the entire batch.
- Individual high-resolution PNGs for every card.
- A ZIP archive containing the PDF and individual images.
- A CSV manifest.

Filenames:

```
TAP-000001.png
TAP-000002.png
TAP-000003.png
Tapify_Batch_0001.pdf
Tapify_Batch_0001.zip
Tapify_Batch_0001.csv
```

CSV fields:

- Batch ID
- Card ID
- Profile URL
- Design ID
- Activation status
- Creation date

Ensure every file corresponds to the correct database record.

### 6.9 Manufacturing batch management

After generation, create a manufacturing batch record. The batch page shows:

- Batch ID
- Selected design
- Total number of cards
- Creation date
- Download links
- Manufacturing status

Statuses:

1. **Generated**
2. **Ready for Manufacturing**
3. **Sent to Manufacturer**
4. **Manufacturing Completed**
5. **Delivered**

Downloading a previously generated batch must **not** create duplicate card records or change existing QR destinations. Allow re-downloading the same files without regenerating QR codes.

### 6.10 QR inventory

Searchable inventory of every card.

Columns:

- Card ID
- QR preview
- Profile URL
- Design
- Batch ID
- Activation status
- Manufacturing status
- Customer
- Creation date

Filters:

- Active
- Inactive
- Sold
- Manufacturing status
- Design
- Batch

Actions:

- Copy an individual card's permanent profile URL.
- Bulk export.

### 6.11 Card activation

- Every generated card starts **INACTIVE**.
- Provide an **Activate** button for each card.
- When activated, open a form containing:
  - Business name
  - Optional contact name / phone / email (for the admin's customer record)
  - Business logo
  - Cover image
  - Short business description
  - Instagram URL
  - Google Review URL
  - WhatsApp number
  - Website URL
  - Google Maps URL
  - Additional social links if required
  - Optional: tagline (“line under your name”), custom link, Save Contact/Wi-Fi buttons (from the Tappy reference; not required by the written spec)
- Validate URLs and WhatsApp numbers.
- Generate the profile page at the card's **existing permanent URL**.
- Example: `https://YOUR-DOMAIN.com/p/TAP-000001`
- **Activating a card must never change the URL encoded in its QR code.**
- The QR opens the inactive-card message until activation.
- Once activated, the same QR opens the custom business profile.
- Provide **Edit Profile** and **Deactivate** controls.
- Deactivation preserves the card's identity and stored configuration unless the administrator explicitly requests a separate reset operation.
- Inactive profile: friendly message, not a broken page.
- Not-found profile: proper 404.

### 6.12 Customer profile page

- Polished, **mobile-first**.
- Display:
  - Business logo
  - Business name
  - Cover image
  - Short description
  - Instagram button
  - Google Review button
  - WhatsApp button
  - Website button
  - Google Maps button
  - Optional social links
- Only show buttons for links that were configured.
- Appropriate icons and consistent styling.
- Works well on mobile because most visitors arrive by QR scan or NFC tap.

### 6.13 NFC link

- Provide a **COPY NFC LINK** button.
- Copy the **exact same URL** encoded in the QR code.
- Explain that the administrator must write this URL to a compatible NFC tag using an NFC-writing application.
- Do **not** claim the web app can automatically write a physical NFC chip without compatible hardware and a supported connection.
- Changing a customer's social links must **not** require rewriting the NFC tag.

### 6.14 Database design

Tables:

- Card designs
- QR cards
- Manufacturing batches
- Business profiles
- Optional customer accounts
- Administrator accounts

Store:

- Unique card IDs
- Permanent profile URLs
- Design references
- Activation status
- Batch references
- Creation timestamps

Requirements:

- Proper foreign keys and uniqueness constraints.
- Supabase **Row Level Security**.
- Only authorized administrators may generate batches, modify designs, activate cards or access the complete inventory.
- Public visitors may access only the published profile information intended to be public.
- Do not expose private customer data or administrative credentials.

### 6.15 Design and UX

The visible text is partly cut off, but the surrounding spec and mockups establish:

- Clean, premium, modern.
- Desktop-optimised admin, responsive on mobile.
- Strong hierarchy, generous spacing, clear status colours.
- Card previews and QR previews are first-class.
- No fake data; real empty states and errors.
- Consistent design tokens across dashboard and public profile.

### 6.16 Validation and testing

Automated or repeatable checks:

- Every generated card ID is unique.
- Every QR encodes the correct permanent profile URL.
- Each batch contains the requested number of cards.
- The PDF contains exactly one page per card.
- Every PDF page is exactly **288 × 288 points** by default.
- Each page uses the correct design and QR code.
- The QR remains readable after rendering.
- Inactive cards display the inactive message.
- Activating a card updates its existing profile URL.
- Editing a profile does **not** change the QR destination.
- Downloading an existing batch does **not** create duplicate cards.
- Unauthorized users cannot access administrative operations.
- Clear errors if a QR cannot be generated or an export fails.

### 6.17 Final requirement

> Build the actual functional application with a working database, secure authentication, real QR code generation, real image compositing, and downloadable manufacturing files.

Priority workflow:

```
SELECT DESIGN → SELECT QUANTITY → GENERATE UNIQUE QR CODES
→ COMPOSITE DESIGNS → EXPORT PRINT-READY PDF → DOWNLOAD
→ MANUFACTURE → ACTIVATE CARDS
```

> Do not replace these features with static mockups.

**ChatGPT's own staging recommendation (visible at 3:40–3:44):**

- **Stage 1 — Manufacturing system:** three saved designs, batch generation for 10–50 cards, unique QR codes, automatic design compositing, print-ready PDF/PNG/ZIP/CSV exports.
- **Stage 2 — Activation system:** admin dashboard, card inventory, activate/deactivate, Instagram/Google Review/WhatsApp links, customer profile pages, NFC link copying.

> “You can build both stages in the same application, but get the manufacturing workflow working first. It is the part that directly saves you time and helps you produce cards in bulk.”

---

## 7. Requirements that appear only in the speech

These are easy to miss because they are not in the written prompt or are only partly visible.

### 7.1 Three designs by purpose

The presenter names them at 4:15:

1. **Google** default design
2. **Instagram** default design
3. **Black** design

The reference cards match: blue Google review, gradient Instagram, black all-platforms. The spec says “exactly three” reusable templates, so these are the natural slots.

### 7.2 Manufacturer handoff is a first-class step

At 4:36–4:55 and 6:47:

- Choose design.
- Choose 10/20/30/40/50.
- The system produces a document with that many cards and unique QRs.
- Download/copy the document.
- Send it to the manufacturer.
- The manufacturer prints on acrylic sheet.
- Cards come back, then are activated as sold.

This is why the batch statuses and ZIP/PDF exports matter; they are the handoff artifact.

### 7.3 Dashboard must show active vs inactive at a glance

At 8:01–8:05: “I have to show in my dashboard whether it is active or inactive.” The inventory table and status chips are not optional.

### 7.4 Seller/reseller accounts

At 5:34–5:58 the presenter says:

- Keep a profile of the **seller**.
- The seller gets access by downloading the app or logging into the website.
- The seller gets **special access**.
- Whoever sells the most per month gets **5–10 free cards** as an extra gift.

This is a reseller/affiliate layer on top of the admin/customer model. It is not in the written spec; treat it as Phase 2 unless the business model requires it at launch. A beam-1 transcription pass confirmed this section after a beam-5 pass looped on it.

### 7.5 Google Maps → direct Google review link

At 8:11–8:33:

- A new business usually does not have a direct Google review URL.
- The presenter uses a third-party site (he calls it “Productmate”; name uncertain) that takes a **Google Maps link** and returns the **direct review page link**.
- He wants that capability **inside his own app**.
- “Their app is their own… they have not brought any such feature… but I have to bring it into my app.”

Implementation: resolve the place via Google Places API (Place Details / Text Search) to obtain `place_id`, then build:

```
https://search.google.com/local/writereview?placeid=PLACE_ID
```

The WhatsApp chat in the recording already contains examples of this exact URL shape. Store both `google_maps_url` and `google_review_url`; validate the domain allowlist; cache results; allow manual paste as fallback.

### 7.6 NFC write flow in the app

At 8:53–9:02 the presenter describes the existing app's flow:

- Paste/choose the Google review link.
- Tap **Write to NFC**.
- Approve.
- Tap the tag.
- The URL is written automatically.

For a web app, this is **Web NFC** on Android Chrome over HTTPS, or a companion Android app, or an external NFC writer. The written spec deliberately says the web app must not claim it can write tags without hardware. Design the UX as:

1. **Copy link** (works everywhere).
2. **Write with Web NFC** (progressive enhancement; Android Chrome).
3. **Open in NFC Tools** instructions (iOS/desktop fallback).
4. **Log the write result** (card ID, timestamp, success/failure, optional tag UID hash).

### 7.7 QR search and link removal

At 9:05–9:14:

- There is a QR search option.
- Search a card/QR and “appeal to remove this link.”
- In the existing app this opens `foxgent.in/qr-search`.

For Tapify: add an admin **Find card** search (by card ID, profile URL, business name, phone, batch) and a **Deactivate / Clear profile** action. A public “claim/remove” appeal form can create a support ticket, but must not let the public edit a live profile.

### 7.8 NFC history and diagnostics

At 9:15–9:28:

- Every NFC card has **NFC history** and **diagnostics**.

For Tapify: log admin NFC write operations (card, timestamp, URL written, result, app version, optional tag UID hash). Do not store raw tag UIDs unless necessary. For “diagnostics,” provide a read/verify screen in the companion app or a Web NFC read test; a web page cannot inspect a tag without a read operation initiated by the user.

### 7.9 Customer accounts are optional, but seller accounts are implied

The written spec says customer accounts are optional. The narration adds seller access. Decide whether “customer” and “seller” are the same role:

- **Business owner** — claims/edits one card.
- **Reseller** — buys batches, assigns cards to businesses, sees commissions/free cards.
- **Admin** — manufactures, activates, supports.

The data model should not collapse these into one `users` table without a role.

---

## 8. Consolidated functional requirements

Requirement IDs are for the build plan, not from the video.

### 8.1 Core manufacturing

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Admin authentication and role-protected dashboard | P0 |
| FR-02 | Exactly three reusable card design slots, upload/replace/preview | P0 |
| FR-03 | Per-design QR placement: x, y, width, height, safe margin, optional printed card ID | P0 |
| FR-04 | Square crop/fit preview with low-resolution and aspect-ratio warnings | P0 |
| FR-05 | Bulk generator: design, quantity 10/20/30/40/50 + custom, summary, confirmation | P0 |
| FR-06 | Atomic generation of unique card IDs and permanent profile URLs | P0 |
| FR-07 | QR generation with high error correction, quiet zone and contrast checks | P0 |
| FR-08 | Canvas compositing of design + QR + optional card ID | P0 |
| FR-09 | 1200×1200 PNG per card at 300 DPI | P0 |
| FR-10 | PDF, one card per page, 288×288 pt | P0 |
| FR-11 | ZIP containing PDF + PNGs + CSV manifest | P0 |
| FR-12 | Batch records with the five manufacturing statuses and re-download | P0 |

### 8.2 Inventory and activation

| ID | Requirement | Priority |
|---|---|---|
| FR-13 | Searchable inventory with status, design, batch and customer filters | P0 |
| FR-14 | Copy permanent profile URL and copy NFC link | P0 |
| FR-15 | Every card starts inactive; inactive message is friendly | P0 |
| FR-16 | Activation form with business details and link validation | P0 |
| FR-17 | Profile page at the permanent URL; only configured buttons | P0 |
| FR-18 | Edit profile without changing the QR destination | P0 |
| FR-19 | Deactivate without destroying identity/config; explicit reset is separate | P0 |
| FR-20 | Admin can activate on behalf of a customer | P1 |

### 8.3 Self-service and growth

| ID | Requirement | Priority |
|---|---|---|
| FR-21 | Scan-to-claim with setup PIN or one-time claim token | P1 |
| FR-22 | Owner magic link/account after claim | P1 |
| FR-23 | Google Maps → direct review link resolver with manual fallback | P1 |
| FR-24 | NFC write via Web NFC where supported; copy/instructions elsewhere | P1 |
| FR-25 | NFC write history and diagnostics | P2 |
| FR-26 | Reseller accounts, assigned inventory, top-seller 5–10 free cards | P2 |
| FR-27 | Profile analytics (views, link clicks) | P2 |
| FR-28 | Public removal/appeal workflow | P2 |

### 8.4 Non-functional

| ID | Requirement |
|---|---|
| NFR-01 | Exact print geometry: 4 in, 288 pt, 1200 px at 300 DPI |
| NFR-02 | QR must decode after printing on the chosen acrylic/print process |
| NFR-03 | Supabase RLS; service-role key never shipped to the browser |
| NFR-04 | Batch generation must not block the UI; use a Web Worker or server job |
| NFR-05 | Public profile usable at 360 px width, 44 px tap targets, safe areas |
| NFR-06 | Accessible contrast, focus states, alt text, reduced motion |
| NFR-07 | Unique constraints and transactional ID allocation |
| NFR-08 | No fake data, no placeholder analytics, real empty/error states |
| NFR-09 | Stable file naming and deterministic CSV ordering |
| NFR-10 | Domain/URL must be final before the first manufacturing batch |

---

## 9. Data model

A practical schema that satisfies the spec and the self-service option.

```sql
-- Roles are separate from auth.users.
create type user_role as enum ('admin', 'reseller', 'owner');
create type card_status as enum ('inactive', 'active', 'deactivated');
create type batch_status as enum (
  'generated',
  'ready_for_manufacturing',
  'sent_to_manufacturer',
  'manufacturing_completed',
  'delivered'
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'owner',
  display_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table card_designs (
  id uuid primary key default gen_random_uuid(),
  slot int not null check (slot between 1 and 3),
  name text not null,
  artwork_path text not null,          -- Supabase Storage object
  source_width int,
  source_height int,
  qr_x numeric not null,               -- fraction of card width, 0..1
  qr_y numeric not null,
  qr_width numeric not null,
  qr_height numeric not null,
  safe_margin numeric not null default 0.04,
  show_card_id boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slot)
);

create table manufacturing_batches (
  id uuid primary key default gen_random_uuid(),
  batch_code text not null unique,     -- Tapify_Batch_0001
  design_id uuid not null references card_designs(id),
  quantity int not null check (quantity > 0),
  card_width_pt int not null default 288,
  card_height_pt int not null default 288,
  status batch_status not null default 'generated',
  pdf_path text,
  zip_path text,
  csv_path text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table qr_cards (
  id uuid primary key default gen_random_uuid(),
  card_code text not null unique,      -- TAP-000001
  batch_id uuid not null references manufacturing_batches(id),
  design_id uuid not null references card_designs(id),
  profile_url text not null,           -- https://tapify.in/p/TAP-000001
  status card_status not null default 'inactive',
  manufacturing_status batch_status not null default 'generated',
  owner_id uuid references profiles(id), -- set when claimed/activated
  sold_at timestamptz,                 -- null = not sold; drives the “Sold” metric/filter
  claim_token_hash text,               -- optional one-time token
  setup_pin_hash text,                 -- optional PIN
  claimed_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table business_profiles (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null unique references qr_cards(id) on delete cascade,
  business_name text not null,
  contact_name text,
  contact_phone text,
  contact_email text,
  tagline text,
  description text,
  logo_path text,
  cover_path text,
  instagram_url text,
  google_review_url text,
  google_maps_url text,
  whatsapp_number text,
  website_url text,
  facebook_url text,
  linkedin_url text,
  youtube_url text,
  tiktok_url text,
  x_url text,
  custom_links jsonb not null default '[]', -- [{label, url}] for the reference-style custom link
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table nfc_write_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references qr_cards(id),
  written_url text not null,
  result text not null,                -- success | verify_failed | unsupported
  tag_uid_hash text,                   -- optional, hashed
  app_version text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
```

Optional growth tables:

```sql
create table resellers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id),
  referral_code text unique,
  free_cards_earned int not null default 0,
  created_at timestamptz not null default now()
);

create table scan_events (
  id bigint generated always as identity primary key,
  card_id uuid references qr_cards(id),
  source text,                         -- qr | nfc | direct
  user_agent text,
  created_at timestamptz not null default now()
);
```

### 9.1 Constraints and ID allocation

- `card_code` and `profile_url` must be unique.
- Generate the next code inside a transaction/sequence, not with `count(*) + 1`.
- Recommended format: `TAP-` + zero-padded 6-digit sequence (`TAP-000001`).
- If the UI wants `TAP-001`, store a separate display code or use a configurable pad width. Pick one canonical format before printing.
- `business_profiles.card_id` is unique: one profile per card.
- `card_designs.slot` is unique: exactly three designs.
- `batch_code` is unique and human-readable.
- `sold_at` is independent of `status`: a card can be sold but still inactive, or active but not marked sold. The dashboard should show both dimensions rather than collapsing them.
- “Inactive” means **not activated**, not “unsold.” A card can be sold and still inactive while the business owner prepares the profile.

### 9.2 Row Level Security

| Table | Public | Owner | Admin |
|---|---|---|---|
| `card_designs` | no | no | full |
| `manufacturing_batches` | no | no | full |
| `qr_cards` | no direct rows | own claimed card only | full |
| `business_profiles` | published fields for active cards via a view/RPC | own row update | full |
| `nfc_write_logs` | no | own logs | full |
| `resellers` | no | own row | full |

Public profile reads should go through a **security-definer RPC or a view** that joins `qr_cards` and `business_profiles`, filters `status = 'active'` and `is_published = true`, and exposes only public columns. Do not grant `select *` on the base tables to `anon`.

### 9.3 Claim flow

```
anon → POST /rpc/claim_card(card_code, setup_pin)
  → verify hash + rate limit + card inactive
  → create/find owner account
  → set claimed_at, status = inactive (still)
  → return short-lived edit session / magic link
owner → fill profile → POST /rpc/activate_card(card_id, profile)
  → validate + set is_published, status = active
public → GET /p/:cardCode → active profile or friendly inactive page
```

The claim token/PIN must be printed on the card or its packaging. A bare card code is not a secret; it is a lookup key.

---

## 10. Architecture and implementation plan

### 10.1 Recommended stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Next.js (App Router) + TypeScript + Tailwind + shadcn/ui** (or Vite + React Router if SEO is not needed) | Next gives server routes for OG images, PDF jobs and public profile SSR; React/TS matches the spec |
| Forms | `react-hook-form` + `zod` | Validation shared with server |
| Data | `@tanstack/react-query` + Supabase JS | Cache, optimistic updates |
| Database/Auth/Storage | **Supabase** | Matches the spec; Postgres, RLS, Storage, Edge Functions |
| QR | `qrcode` (npm) | Mature, error correction H, PNG/SVG output |
| PDF | `pdf-lib` | Exact page sizes, embed PNG/JPEG, no browser print dialog |
| Image compositing | `Canvas` / `OffscreenCanvas` in a Web Worker | Fast, deterministic; avoids blocking the UI |
| ZIP | `jszip` | Client-side bundle |
| CSV | `papaparse` | Correct escaping, deterministic columns |
| QR validation | `jsqr` or `@zxing/library` | Decode the rendered PNG and compare it to the expected URL before export |
| PNG DPI | `sharp` on the server, or `pngjs` pHYs chunk | Sets 300 DPI metadata correctly |
| Email | Supabase Auth magic links or Resend | Owner login/claim |
| Hosting | Vercel + Supabase | Simple; supports serverless PDF jobs |

Storage buckets:

| Bucket | Access | Contents |
|---|---|---|
| `designs` | private (admin) | original card artwork and thumbnails |
| `profile-media` | public read | logos, cover images used on public profiles |
| `exports` | private (signed URLs) | batch PDF/ZIP/CSV and PNGs |
| `claim-assets` | private | optional setup-PIN slips or claim cards |

If the build must stay purely client-side (Lovable-style), use Vite + React + Supabase and generate PDFs/ZIPs in the browser. That is viable for 10–50 cards; use a Web Worker and cap custom quantities.

### 10.2 Routes

```
/                         marketing/landing (optional)
/login                    admin/owner login
/admin                    overview
/admin/designs            Design Studio
/admin/generate           Bulk QR Generator
/admin/inventory          QR Inventory
/admin/profiles           Customer Profiles
/admin/batches            Manufacturing Batches
/admin/batches/:id        batch detail + downloads
/admin/settings           settings
/p/:cardCode              public profile or inactive page
/activate/:cardCode       claim + setup form
/nfc/:cardCode            optional NFC instructions page
/api/qr/:cardCode         QR PNG (for preview/download)
/api/export/:batchId      PDF/ZIP/CSV generation
```

### 10.3 Generation pipeline

```
1. Validate batch (design, quantity, dimensions, entitlement)
2. Allocate N card codes atomically
3. Insert N qr_cards (status=inactive)
4. For each card:
   a. build permanent URL
   b. render QR at 1200×1200 with quiet zone
   c. load design artwork; crop/fit to square
   d. composite design + QR + optional card ID
   e. export PNG (1200×1200, 300 DPI metadata)
5. Build PDF: one 288×288 pt page per PNG
6. Build CSV manifest
7. Zip PDF + PNGs (+ CSV inside for convenience; CSV is also a separate download)
8. Upload artifacts to Supabase Storage
9. Update batch status/paths
10. Validate: page count, dimensions, QR decode, count, checksum
```

Do steps 4–7 in a **Web Worker** or a background job. For 50 cards at 1200×1200, the uncompressed pixel work is 72 MB; PNG encoding and PDF assembly can take tens of seconds. Show progress and allow resume.

### 10.4 QR and print rules

- Error correction: **H** (30% recovery) unless physical testing shows a reason to use Q.
- Quiet zone: at least **4 modules**; put the QR on a white tile if the design is dark.
- Minimum QR size on the card: target **≥ 1.1 in (28 mm)**; test with the actual printer/acrylic.
- Do not put gradients, logos or foil over the QR modules.
- Keep the QR square; never stretch it.
- Print test cards on the real material, at the real size, with the real finish. Scan with iOS and Android, in bright and dim light.
- If the card is glossy acrylic, add a matte laminate or a matte QR area to reduce reflection.
- Include the human-readable card code outside the QR for support.

### 10.5 PDF details

- Default page: `[288, 288]` points.
- Draw the 1200×1200 PNG at `(0, 0)` with width/height 288.
- Optional bleed: page `[306, 306]` (4.25 in) with the artwork centered and crop marks; **do not** make this the default.
- Optional CMYK conversion: `pdf-lib` outputs RGB; use a prepress tool or ask the manufacturer. Do not pretend RGB PDF is CMYK.
- Embed fonts only if text is drawn in the PDF; the current design is raster, so no font issue.
- Flatten transparency onto the intended background (usually white) unless the manufacturer explicitly wants transparent areas; confirm before exporting.
- Flatten transparency; avoid live effects.

### 10.6 Security

- Admin routes require a `profiles.role = 'admin'` check, not just authentication.
- RLS on every table; test with anon and owner JWTs.
- Never expose the Supabase service-role key to the client.
- Rate-limit claim attempts (e.g., 5 per card per hour, IP + card).
- Hash setup PINs/tokens with a slow hash; never store plaintext.
- Signed URLs for exports; expire them.
- Validate all URLs (http/https only), WhatsApp numbers, and image MIME/size.
- Sanitize business names/descriptions on the public page.
- Add audit logs for activation, deactivation, design changes, batch downloads.
- Back up the database before the first production batch.

### 10.7 Performance and UX

- Admin tables: server-side pagination, search debounce, status chips.
- Design Studio: show the QR safe area and a live phone preview.
- Generator: summary card before the destructive action; progress bar; cancel.
- Inventory: bulk select, copy URL, export selected.
- Profile: skeleton, image CDN, `loading="lazy"`, no layout shift.
- Mobile: 360 px minimum, 44 px buttons, `env(safe-area-inset-*)`.
- Accessibility: 4.5:1 text contrast, visible focus, `prefers-reduced-motion`.

---

## 11. Decisions, contradictions and risks

| # | Issue | What the video says | Recommendation |
|---|---|---|---|
| 1 | Brand | `Tapify` in the spec; `TAPFY` in one diagram; `Tappy` reference; `tapify.in` examples | Use **Tapify** everywhere; fix the diagram typo; check trademark and domain availability |
| 2 | Card ID format | `TAP-001` in the simple flow; `TAP-000001` in the spec/filenames | Pick **TAP-000001** as canonical; make pad width configurable. Never mix |
| 3 | Activation ownership | Spec: admin activates. User: scanner fills links and activates | Hybrid: scan → **setup PIN/claim token** → owner form → activate; admin can also activate |
| 4 | Domain | Examples use `tapify.in`, `YOUR-DOMAIN.com`, `tapify.in/p/TAP-001` | Finalize the domain **before** printing. QR codes are permanent |
| 5 | Three designs | Spec says exactly three; reference has Google, Instagram, black/all-platforms | Use those three slots, but create **original artwork**; do not copy Tappy's files |
| 6 | Physical size | Spec: 4×4 in; reference cards look smaller/varied | Follow the spec; confirm with the manufacturer and the acrylic blank |
| 7 | NFC writing | Web spec: copy link + external NFC app. Narration: in-app “Write to NFC” | Copy-first; Web NFC progressive enhancement; companion app if true tag diagnostics are required |
| 8 | Google review link | Narration: resolve Maps link → direct review link | Google Places API + `placeid`; manual paste fallback; cache |
| 9 | Seller vs customer | Spec: customer accounts optional. Narration: seller access, top-seller rewards | Separate roles: owner, reseller, admin. Reseller layer is Phase 2 |
| 10 | Scan analytics | Narration: NFC history/diagnostics | Log writes server-side; taps are harder. Use `?src=nfc` only if the “same URL” rule can bend |
| 11 | Print colour | Spec: mention bleed/crop/colour profile | Ask the manufacturer for CMYK/bleed/crop requirements before the first batch |
| 12 | Quantity | 10–50 + custom | Cap custom at a sane number (e.g., 500) and confirm large batches |
| 13 | Deactivation | Preserve identity/config unless explicit reset | Implement `deactivated` as a status, not a delete. Add a separate “Reset card” danger action |
| 14 | Profile scope | Basic link stack | Start with the spec's fields; add Save Contact/Wi-Fi only if the reference UX is required |
| 15 | Reference art | Tappy cards are a real seller's product | License or redesign; do not ship copied artwork |

### Biggest risk: the permanent URL

Every printed QR and every NFC tag encodes the domain. If the domain changes, **all manufactured cards break**. Before the first batch:

- Buy/confirm the domain.
- Decide `https://tapify.in/p/...` vs a fallback.
- Set up 301 redirects from any old domain.
- Test the URL from a phone on cellular data, not just office Wi-Fi.
- Put the domain in a single config constant and in the QR generation tests.

### Second risk: QR scannability on acrylic

The video's cards are glossy and reflective. A QR that looks fine on screen can fail on a black, curved, reflective card. Print a physical proof with:

- the exact acrylic/print process,
- the exact QR size,
- matte vs gloss,
- indoor and outdoor lighting,
- iPhone and Android,
- the final QR error correction and quiet zone.

Do not approve a full batch before this test.

### Third risk: open self-activation

The user's “scan and fill” flow is convenient but dangerous if the card code is the only secret. Anyone who photographs an unactivated card could claim it. Use a setup PIN printed inside the packaging, a one-time claim token, or both. The reference Tappy uses a setup PIN; follow that pattern.

---

## 12. What is genuinely new versus the existing Foxgent APK

The repository also contains a reverse-engineering report for **Foxgent NFC 2.9.9** (`docs/research/apk/APK_REPORT.md`). It is a useful reference, but it is **not** the Tapify build.

| Capability | Foxgent APK | Tapify spec |
|---|---|---|
| Native Android NFC read/write/format/lock | Yes | Web/NFC copy link; optional companion |
| Local profiles, vCard, Wi-Fi, leads | Yes | Simplified business profile |
| Live hosted card publishing | Yes | Permanent profile URL |
| Google review short links / activation | Yes | Google Maps → review resolver |
| QR search / removal | Yes | Inventory search + deactivate |
| NFC history / diagnostics | Yes | Phase 2 |
| Bulk card design/compositing | No | **Core** |
| Print-ready 4×4 PDF/PNG/ZIP/CSV | No | **Core** |
| Three reusable design templates | No | **Core** |
| Manufacturing batch statuses | No | **Core** |

**Reuse ideas, not code:** the Foxgent report's NFC write/read-back verification, URL allowlist for Google review links, no-UID history policy, and QR-search UX are all sound patterns. The bulk manufacturing pipeline is the new product.

---

## 13. Recommended build order

### Phase 0 — Lock the business decisions (before any code)

- Confirm brand/domain and whether `tapify.in` is owned.
- Choose ID format.
- Choose activation model (admin-only vs PIN claim).
- Confirm manufacturer: material, size, bleed, colour profile, corner radius, NFC chip type.
- Decide whether reference artwork is licensed or needs redesign.
- Create Supabase project, storage buckets, auth, RLS skeleton.

### Phase 1 — Manufacturing core (the part that saves money)

- Design Studio with three slots and QR placement.
- Bulk generator with quantity and summary.
- Atomic ID/URL generation.
- Canvas compositing + preview.
- PNG, PDF, ZIP, CSV exports.
- Batch records and re-download.
- Validation: page count, dimensions, QR decode, filenames.

**Exit test:** generate a 10-card batch, print one card, scan it, and confirm the QR opens the correct inactive URL.

### Phase 2 — Activation and profile

- Inventory table and filters.
- Activation form + profile page.
- Edit/deactivate.
- Copy profile URL / copy NFC link.
- Inactive/not-found pages.
- Mobile profile polish.

**Exit test:** activate a card, open it on a phone, tap every configured link, deactivate it, confirm the friendly inactive page.

### Phase 3 — Self-service and review resolver

- Claim screen with PIN/token.
- Owner magic link/account.
- Google Maps → review link resolver.
- Web NFC write (Android) + fallback instructions.
- Rate limits and audit logs.

**Exit test:** a stranger cannot claim an activated card; the legitimate owner can claim with the PIN; a Maps link resolves to a working review page.

### Phase 4 — Reseller and operations

- Reseller accounts, assigned inventory, top-seller rewards.
- NFC write history/diagnostics.
- Profile analytics.
- Removal/appeal workflow.
- Bulk import/export, backups.

### Phase 5 — Print pilot and launch

- Print 10 physical cards on the real material.
- Scan with 5 phones; test NFC with 3 phones.
- Measure QR decode distance/angle/light.
- Adjust QR size/contrast/material.
- Print the first real batch.
- Run the full order → manufacture → activate → customer scan cycle.

---

## 14. Acceptance checklist

Use this as the definition of done for the MVP.

### Data and generation

- [ ] Exactly three designs can be uploaded, replaced and previewed.
- [ ] Each design stores x, y, width, height and safe margin.
- [ ] A batch of 10, 20, 30, 40 and 50 generates exactly that many cards.
- [ ] Custom quantity works and is confirmed above a threshold.
- [ ] Every card ID is unique, including concurrent batches.
- [ ] Every profile URL is unique and matches `/p/<cardCode>`.
- [ ] No QR encodes a customer's Instagram/WhatsApp/Google link directly.
- [ ] Failed generation does not leave partial/duplicate records.

### Files

- [ ] PDF has one page per card.
- [ ] Every PDF page is 288×288 pt.
- [ ] Every PNG is 1200×1200 px with 300 DPI metadata.
- [ ] QR is crisp, square and has a quiet zone.
- [ ] File names match `TAP-000001.png` and `Tapify_Batch_0001.*`.
- [ ] CSV has batch ID, card ID, profile URL, design ID, status, creation date.
- [ ] CSV rows match the PDF/PNG set.
- [ ] Re-downloading a batch does not create new cards.

### Activation and profile

- [ ] Inactive card shows a friendly message.
- [ ] Activation validates URLs and WhatsApp numbers.
- [ ] Activation never changes the QR destination.
- [ ] Profile shows only configured buttons.
- [ ] Profile works at 360 px width with no horizontal scroll.
- [ ] Edit profile changes content, not the URL.
- [ ] Deactivate preserves data; reset is a separate explicit action.
- [ ] Unknown card shows a proper not-found page.

### Security

- [ ] Anon cannot read admin tables.
- [ ] Owner can edit only their card.
- [ ] Admin routes reject non-admins.
- [ ] Claim attempts are rate-limited.
- [ ] PINs/tokens are hashed, never logged.
- [ ] Exports use signed URLs.
- [ ] Service-role key is server-only.

### Physical

- [ ] QR scans on the real acrylic card, indoors and outdoors.
- [ ] QR scans from both iOS and Android.
- [ ] NFC tag opens the same URL as the QR.
- [ ] Updating the profile does not require rewriting the tag.
- [ ] Card code is readable for support.
- [ ] Manufacturer approves the PDF (size, bleed, colour).

---

## 15. Open questions for the user

1. **Domain:** Do you own `tapify.in`? If not, what domain will be permanent? This must be decided before printing.
2. **ID format:** `TAP-001` or `TAP-000001`? Pick one and freeze it.
3. **Activation:** Should a customer be able to claim a card by scanning it with a setup PIN, or should only the admin activate? (Recommendation: PIN claim + admin override.)
4. **Artwork:** Do you own the three reference designs, or should we design original Google/Instagram/black cards?
5. **Manufacturer:** What material, thickness, corner radius, print method, bleed, colour profile and NFC chip (NTAG215/216/424) are required?
6. **NFC:** Is a web app enough (copy link + Web NFC on Android), or do you need a companion Android app for write/read/diagnostics?
7. **Google review resolver:** Do you have a Google Places API key, or should the first version accept a pasted direct review URL?
8. **Resellers:** Is the seller/reseller program in the first launch, or Phase 2? What are the commission and free-card rules?
9. **Customer accounts:** Do business owners need a login, or is a private edit link enough?
10. **Analytics:** Do you need scan/tap counts per card, and do you accept a `?src=nfc` variant to distinguish NFC from QR?
11. **Payments:** The video does not specify online ordering/payment. Is the sale offline (WhatsApp/manual), or should Tapify take orders?
12. **Launch quantity:** What is the first real batch size? This determines whether browser-side or server-side generation is sufficient.

---

## 16. Evidence index

| Evidence | Path |
|---|---|
| Full cleaned transcript | [`TRANSCRIPT_EN.md`](TRANSCRIPT_EN.md) |
| Hindi transcript with timestamps | [`transcript_large_timeline.txt`](transcript_large_timeline.txt) |
| English spoken section (first 3:37) | [`transcript_spoken_en.txt`](transcript_spoken_en.txt) |
| Recovered tail translation | [`transcript_tail_en.txt`](transcript_tail_en.txt) |
| OCR of all 578 frames | [`ocr_timeline.txt`](ocr_timeline.txt) |
| Machine-readable OCR | [`ocr.jsonl`](ocr.jsonl) |
| 29 contact sheets | [`contact-sheets/`](contact-sheets/) |
| Selected key frames | [`key-frames/`](key-frames/) |
| Full 578-frame set | Not committed; regenerate from source (see `SOURCE.md`) |
| Audio | Not committed; regenerate from source (see `SOURCE.md`) |
| Key frames: ChatGPT spec | `key-frames/frame_0245.jpg`, `frame_0320.jpg`, `frame_0365.jpg`, `frame_0378.jpg`, `frame_0396.jpg` |
| Key frame: user request | `key-frames/frame_0492.jpg` |
| Key frame: dynamic QR answer | `key-frames/frame_0470.jpg`, `frame_0478.jpg` |
| Key frame: generated Step 1/2 | `key-frames/frame_0500.jpg` |
| Key frames: reference cards | `key-frames/frame_0135.jpg`, `frame_0175.jpg`, `frame_0435.jpg` |
| Key frame: Tappy setup | `key-frames/frame_0076.jpg` |
| Key frame: Tappy profile | `key-frames/frame_0118.jpg` |
| Related APK report | [`../apk/APK_REPORT.md`](../apk/APK_REPORT.md) |

---

## 17. Bottom line

The recording specifies a real, buildable product with a clear commercial core: **print unique QR/NFC cards in bulk, keep one permanent URL per card, and activate the profile later.** The manufacturing pipeline is the differentiator and should be built first. The public profile and activation flow are straightforward once the card URL model is correct.

The two things that must be decided before code are **the permanent domain** and **who is allowed to activate a card**. Everything else — three designs, 4×4 inches, 288 pt, 1200 px, 10–50 cards, PDF/PNG/ZIP/CSV, inventory, statuses, profile fields — is already specified in enough detail to implement.
