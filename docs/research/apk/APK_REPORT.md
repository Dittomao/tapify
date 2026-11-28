# Foxgent NFC 2.9.9 — Static Reverse-Engineering Report

**Target:** `Foxgent-NFC_2.9.9_apkcube.apks`

**Package:** `com.foxgent.nfcvcard`

**Analysis date:** 2026-11-26
**Method:** REA 6.7.0 archive and Android/JADX analysis, supplemented by full JADX 0.7.1 source/resource reconstruction and local signing-block parsing.

## 1. Scope and evidence standard

This report analyzes only the supplied artifact and its contents. The APK was **not installed or executed**, no NFC hardware was accessed, no backend endpoint was contacted, and no account, license, or payment flow was exercised. Consequently:

- Manifest declarations, class/method inventories, API URLs, SQL schemas, constants, and control flow are static observations.
- Descriptions of user journeys and server responsibilities are reconstructions from client code, not observations of production runtime behavior.
- Decompiled Java is not the original Kotlin source. R8 renamed most classes, methods, and fields; friendly module names in this report are analytical labels.
- The APK contains client code only. Backend implementation, authorization rules, database design, redirect logic, and operational ownership cannot be recovered from this file.
- REA does not verify Android APK signatures. Signing-block structures and certificates were parsed separately, but cryptographic signature and certificate-chain verification remain unperformed.

### Artifact identity

| Item | Value |
|---|---|
| Bundle bytes | 4,429,773 |
| Bundle SHA-256 | `dfa29ca5b53101830a2cb18c86899ff76df80aacfb1433d865b3687b1fec3c31` |
| Base APK bytes | 5,541,977 |
| Base APK SHA-256 | `e3ba3091b82d4d69d442f606dc203bda6d4756c3b2bbdaf0f035e157508f4e39` |
| Bundle source marker | `APKCube.txt`: `https://apkcube.com` |
| REA outer inventory Evidence | `ev_348c97dc80714eab7b7a128a2b5c210410856cbd34f998e5745839cdb73e1271` |
| REA base inventory Evidence | `ev_b736ef41890a525fd01d825bdf6474ce0551e8141d7729b8f139829ace1766f9` |
| REA Android package Evidence | `ev_b6cc628b0091bd04a543f4e6404aa488183268fcdeea4727cf97073dd44679ae` |

REA found no integrity contradictions in its ZIP-entry inventories. That does not replace APK signature verification.

## 2. Executive summary

Foxgent NFC is a native Kotlin/Android application built around Jetpack Compose. Its core purpose is to create and manage digital business-card profiles and Foxgent review cards, then interact with physical media through NFC and QR codes. The reconstructed feature set includes:

- local business profiles, NFC operation history, and leads;
- NDEF tag reading, writing, formatting, erasing, verification, and permanent locking;
- website, contact/vCard, phone, email, social, WhatsApp, Wi-Fi, and custom NDEF record modeling;
- live-card publishing and editing through a Foxgent-hosted web backend;
- short review-link creation and QR activation/search/management through `foxgent.in`;
- camera QR scanning, QR image import, embedded WebViews, external sharing/opening, and file exports;
- Play Billing and Play licensing/protection.

### 2.1 Reconstructed working model

1. **Create a local card:** onboarding and profile editor collect identity, contact, business, address, social, services, testimonials, photo, booking, review, and design fields. A validator checks required name/phone/email/URL/social formats before the profile is stored in Room.
2. **Use it offline:** the app renders previews and QR PNGs, shares a vCard, adds a contact through an Android insert intent, and composes NFC records for the selected public fields. NFC writes are size-checked and normally read back for verification.
3. **Publish a hosted card:** the user first saves locally, then the app sends the public profile and photos to the live-card service. The returned slug, public URL, and capability token are stored locally. Future saves use `PUT` with the edit token.
4. **Create/activate a review card:** printed Foxgent review QRs are generated on `foxgent.in`. The app can scan one, import an image of one, or accept its address; it opens an embedded activation form. On the exact card URL, bundled JavaScript can prefill a blank Google-review field. The app can also write the card’s `/r/...` URL to NFC.
5. **Manage/search QR cards:** a five-letter QR code or a Foxgent `/p/...` or `/r/...` URL is turned into a `foxgent.in/qr-search` query and shown in a restricted WebView.
6. **Use the local extras:** leads, NFC history, QR PNG export, JSON/CSV backup, offline deterministic “AI” suggestions, device-credential app lock, and Play Billing PRO are client-side features.
7. **Share:** exports and vCards leave through the Android share sheet with one-shot `FileProvider` read grants; no broad storage permission is required.

The application is not a standalone NFC-only utility. Important workflows depend on remote web services and embedded website flows. The main first-party network endpoints observed are:

1. `https://foxgent-live-cards.foxgentsales07.chatgpt.site` — live-card publishing/editing and related web content;
2. `https://foxgent.in/api/review-short-links` — review short-link creation;
3. `https://foxgent.in` — QR search, activation, review-QR generation, redirects, and embedded web workflows.

The security posture is mixed. Cleartext traffic and backup are disabled, WebView host checks are present, and dangerous platform permissions are limited. However, profiles contain extensive personal data, a live-card edit token is persisted in the local Room database and sent in a custom HTTP header, NFC permanent locking is irreversible, and significant web content is remote and can change independently of the APK. These points require the qualifications and detail below rather than a blanket “safe” or “malicious” label.

## 3. NFC and NDEF engine

The NFC subsystem is implemented in `x4.c` (REA `ev_62f1b76990824da7b543794fbf1dd687280909b12b13f65dc931c7a8f22af0e7`), backed by operation modes in `x4.a`, NDEF message construction in `t.u` (`ev_247b67706bc847000b700d91accb3eecabed827339f8be113eaabce56fdadd89`), vCard 3.0 serialization in `v4.k0`, and ViewModel dispatch in `s4.n` (`ev_08261c0c547cceb277d299683ae8866505423b3e648a5df8104b9f4ddfad5000`, `ev_ea5bb7d1e93bd36ed05c1a0c447412cb652e827a87ba90093b7c1f3f8d882f94`).

### 3.1 Reader mode lifecycle and hardware feedback

- `x4.c` implements `NfcAdapter.ReaderCallback` and holds a single `AtomicReference` (`f10461e`) representing the active `x4.a` mode: `IDLE`, `READ`, `WRITE`, `ERASE`, `FORMAT`, or `LOCK`.
- `x4.c.b(Activity)` calls `NfcAdapter.enableReaderMode(activity, this, flags, new Bundle())`, where `flags = (soundEnabled ? 0 : 256) | 31` (`FLAG_READER_NFC_A | FLAG_READER_NFC_B | FLAG_READER_NFC_F | FLAG_READER_NFC_V | FLAG_READER_NFC_BARCODE`, plus `FLAG_READER_NO_PLATFORM_SOUNDS` when `f10459c` is `false`) (`x4/c.java:514-521`).
- `MainActivity.onPause` cancels active waiting states (`v4.x`, `v4.y`, `v4.w`) by calling `s4.n.g(this)`, which resets the state to `IDLE`, clears staged `f10463g`, and calls `NfcAdapter.disableReaderMode` (`MainActivity.java:90-107`, `s4/n.java:223-238`).
- After tag discovery, `x4.c.onTagDiscovered` disables reader mode on the UI thread and invokes `VibrationEffect.createOneShot(45L, -1)` via `Vibrator` / `VibratorManager` (API 31+) (`x4/c.java:691-712`). Optional Compose `TextToSpeech` announcements mirror NFC state transitions when `nfc_voice` is enabled (`z4/t2.java:54450-54563`, `z4/e5.java`).

### 3.2 NDEF encoding, vCard 3.0 serialization, and validation

- **Record encoding (`t.u.f`, `t/u.java:248-344`):** Converts a list of `v4.n` records into an `NdefMessage` across `v4.g0` types:
  - `Website` / `Social`: normalized via `v4.m0.c` (`http://` or `https://`) and encoded with `NdefRecord.createUri`.
  - `Text`: encoded as UTF-8 `"en"` RTD_TEXT via `NdefRecord.createTextRecord`.
  - `vCard`: encoded as `NdefRecord.createMime("text/vcard", bytes)`.
  - `Phone` / `Email` / `Location`: encoded as `tel:`, `mailto:`, or trimmed URI records.
  - `WhatsApp`: digits are extracted and formatted as `https://wa.me/<digits>`.
  - `Wi-Fi`: encoded as MIME `application/vnd.wfa.wsc`.
  - `MIME`: uses the supplied MIME type or defaults to `text/plain`.
  - `Unknown`: rejected and returns `null`.
- **vCard 3.0 builder (`v4.k0.b`, `v4/k0.java:18-185`):** Escapes backslashes, semicolons, commas, and newlines (`k0.a`) and emits `BEGIN:VCARD` / `VERSION:3.0` with `N`, `FN`, `ORG`, `TITLE`, `TEL`, `EMAIL`, `URL`, `X-BOOKING-URL`, `ADR`, `NOTE`, `X-SOCIALPROFILE`, and optional base64-encoded `PHOTO;ENCODING=b;TYPE=JPEG:` (capped at 500,000 bytes, 75-char line folding). A compact variant (`z8 = true`) omits address, note, booking URL, social links, and photo to fit smaller NFC tags.
- **Pre-write approval gate (`s4.n.e`, `s4/n.java:159-208`):** Before entering `WRITE` mode, `s4.n.e` requires `oVar.f9904f == true` (`requiresConfirmation`), rejects `oVar.f9905g == true` (`permanentLock`) on the standard write path, re-encodes the `NdefMessage` via `t.u.f`, verifies that the re-encoded byte length matches `oVar.f9903e`, stages `cVar.f10463g`, and enables reader mode.
- **Content/secret guard (`v4.m0.b`, `v4/m0.java:70-85`):** Rejects blank text, text over 8,000 characters, and strings matching `(?i)(password|otp|pin)\s*[:=]` in the text editor.

### 3.3 Tag operations in `x4.c.onTagDiscovered`

Observed in `x4/c.java:541-970` (REA `ev_a8a9d5e346c5f73ac4d47352491f6bbd3217c15e4f19c6f9157355bef3405578`):

| Mode | Tag technologies used | Behavior and verification |
|---|---|---|
| `READ` | `Ndef` (or raw `Tag` if unformatted) | Connects, calls `getNdefMessage()` (with `getCachedNdefMessage()` fallback), and parses UID hex, tech list, NDEF type, `maxSize`, payload byte length, and `isWritable` into `v4.d0`. Flags non-`http`/`https` schemes, cleartext `http`, known shorteners (`bit.ly`, `tinyurl.com`, `t.co`, `goo.gl`, `ow.ly`, `is.gd`), raw IPv4 hosts, and mixed-script IDN domains (`t.u.j`). *(Note: JADX lost the `text/vcard` branch assignment inside a MIME hash check around `x4/c.java:128-131,239-247`.)* |
| `WRITE` | `Ndef`, fallback `NdefFormatable` | For `Ndef`: verifies `isWritable()` and `getMaxSize() >= messageBytes`, calls `writeNdefMessage()`, re-reads the tag, and checks `Arrays.equals(written, readBack)` to emit verified (`v4.s`), mismatch (`v4.b0`), or unreadable (`v4.a0`). For `NdefFormatable`: calls `format(ndefMessage2)` and reports `v4.a0` because Android cannot open a new `Ndef` verification handle in the same discovery callback. |
| `ERASE` / `FORMAT` | `Ndef`, `NdefFormatable` | `x4.c.d(tag, z7)` writes a single empty NDEF record (`TNF_EMPTY`, 0-byte type/id/payload) to writable `Ndef` tags with read-back verification, or formats blank `NdefFormatable` tags with the empty record. |
| `LOCK` | `Ndef` | Triggered from `z4/p.java:82` (`m5.f11369h`). Checks `isWritable()` and `canMakeReadOnly()`, then calls `ndef.makeReadOnly()` and re-reads. This lock is **physically irreversible**. |

*(Note: `z4.m5` also defines enum constants `COPY`, `COPY_INFINITY`, `READ_MEMORY`, `SET_PASSWORD`, `REMOVE_PASSWORD`, `ADVANCED`, and `WRITE_DUMP` for the "Other NFC tools" UI; `x4.c` itself implements only `READ`, `WRITE`, `ERASE`, `FORMAT`, and `LOCK`.)*

Additional qualifications:

- **Lock authentication:** The lock confirmation is a warning dialog; the observed `LOCK` button path does not require the device credential. The Keyguard prompt elsewhere belongs to the app-lock screen. The user can therefore lock a tag after one confirmation without a second authenticator.
- **Lock failure ambiguity:** Any exception after `makeReadOnly()` is reported as “Permanent lock failed.” The UI therefore cannot distinguish “not locked” from “locked, but read-back failed.”
- **Write/copy semantics:** “Copy” decodes supported records and re-encodes them. It is semantic copying, not a raw tag image. Unknown records are rejected.
- **Error handling:** The outermost `onTagDiscovered` swallows `Throwable` in some paths. Combined with the JADX control-flow warnings, a rare unexpected failure can leave a progress state without a structured error.
- **Manifest entry point:** The `NDEF_DISCOVERED` `text/vcard` filter can launch `MainActivity`, but no intent/NDEF-message handling was observed in the decompiled activity. Reader mode is the demonstrated NFC workflow.

## 4. Network endpoints and backend integration

First-party networking uses `java.net.HttpURLConnection` and `org.json` directly rather than Retrofit or OkHttp (`b5/e.java:18-324`, `u4/p.java:9-178`). All observed first-party endpoints use HTTPS.

### 4.1 Live-card publishing API (`a4.b`, `b5.e`, `s4.l`, `s4.m`)

Observed in `a4/b.java:991-995`, `a4/b.java:406-452`, and `b5/e.java:170-324` (REA `ev_940a31edc6ff82171e45e585e9a33325d083003bc22355a3f270f28b072e0441`):

- **Base URL:** `https://foxgent-live-cards.foxgentsales07.chatgpt.site` (privacy policy link at `<base>/privacy`, `z4/q5.java:38`).
- **Create vs. update:**
  - If `liveCardSlug` or `liveEditToken` is blank: `POST /api/cards`.
  - If both are present: `PUT /api/cards/{slug}` with request header `X-Foxgent-Edit-Token: <liveEditToken>`.
- **Timeouts and headers:** 20 s connect timeout, 45 s read timeout, `useCaches = false`, `Content-Type: application/json; charset=utf-8`, `Accept: application/json`.
- **Request payload:** Serializes all profile text fields (`name`, `prefix`, `jobTitle`, `company`, `department`, `phone`, `alternatePhone`, `email`, `alternateEmail`, `website`, `address`, `streetAddress`, `city`, `state`, `postalCode`, `country`, `bio`, `category`, `services`, `testimonials`, `bookingUrl`, `whatsappMessage`, `reviewUrl`, `templateId`, `accentColor`), a `socialLinks` JSON object, and either `profilePhotoBase64` / `coverPhotoBase64` (`image/jpeg`, validated within `files/profile_media/` and `1..700,000` bytes) or `clearProfilePhoto: true` / `clearCoverPhoto: true`.
- **Response handling:** Parses `card.slug`, `card.liveUrl` (must begin with `https://`), and optional `editToken`, then saves them into the local `profiles` table (`s4/l.java:141-151`, `s4/m.java:222-236`). The response URL is **not** constrained to a Foxgent host, so a compromised or substituted backend can return any HTTPS destination that the app may later write to a tag.
- **Authorization model:** Creation carries no user credential or bearer token in the observed request. Update is a capability-token operation using `X-Foxgent-Edit-Token`; server-side validation, rate limiting, ownership, and deletion policy are not present in the client artifact.
- **Deletion:** No `DELETE`, unpublish, or live-card deactivation API call was found. Deleting a local profile does not prove that its hosted live card or its short links were deleted remotely.

### 4.2 Review short-link API (`u4.p`, `v4.h0`, `s4.n`)

Observed in `u4/p.java:91-178` (REA `ev_685c4ef8f0e37b672e27d4a6d4438b03259dc72e612a822e9dc12321ccf5585d`), `v4/h0.java:17-301`, and `s4/n.java:243-325`:

- **Endpoint:** `POST https://foxgent.in/api/review-short-links` (12 s connect timeout, 18 s read timeout).
- **Allowlisted Google URLs (`v4.h0.d`):** Restricts input to HTTPS URLs (port `-1` or `443`, no userinfo) on `search.google.com` (`/local/writereview?placeid=...`), `google.com`, `www.google.com`, `google.co.in`, `www.google.co.in` (`/maps...` or `/search?lrd=...`), `maps.google.com`, `g.page` (`/r/.../review`), `goo.gl` (`/maps/...`), and `maps.app.goo.gl`.
- **Shortening threshold:** URLs `<= 89` UTF-8 bytes are written directly to NDEF without a network call (`v4/h0.java:74-79`). URLs `> 89` bytes trigger `POST` with `{"reviewUrl": "<url>"}`.
- **Response validation:** Requires `shortUrl` to match `https://foxgent\.in/n/[A-Za-z0-9_-]{22}` and `<= 89` UTF-8 bytes (`v4/h0.java:17,28-31`).

### 4.3 Foxgent web workflows and bundled telemetry

- **Web endpoints (`v4.f0`, `z4.f3`, `z4.s5`, `z4.q5`):**
  - `https://foxgent.in/qr-search` (plus `?code=<5_LETTERS>&lookup=1` or `?scan=<url_encoded_qr>`),
  - `https://foxgent.in/review-qr` (and `?qr=<card_id>`),
  - `https://foxgent.in/r/<id>` and `https://foxgent.in/p/<id>` (`/[pr]/[A-Za-z0-9_-]{8,160}/?`).
- **External support link:** `https://support.google.com/business/answer/16816815` (`z4/q5.java:35`).
- **Bundled Google DataTransport (`f5.r`, `b.s`, `u4.h:60-78`):** Google Play Billing (`com.android.billingclient`) initializes `TransportBackendDiscovery` (`cct`) for Play Billing internal telemetry (`BillingLogger`). No first-party Firebase Analytics or Crashlytics service is declared in the manifest.

### 4.4 Inferred backend responsibilities

No server source, API specification, database schema, or deployment configuration is included in the APK. From the client contract, the services appear to perform the following roles:

| Service | Inferred responsibility | Client-visible contract |
|---|---|---|
| `foxgent-live-cards.foxgentsales07.chatgpt.site` | Store public live-card profiles and photos; allocate slugs; issue/validate edit capability tokens; serve public live-card pages and privacy content | `POST /api/cards`, `PUT /api/cards/{slug}`, `X-Foxgent-Edit-Token`; returns `card.slug`, `card.liveUrl`, optional `editToken` |
| `foxgent.in/api/review-short-links` | Validate a Google review URL, allocate a short `/n/<22>` URL, and later redirect it to Google | `POST {"reviewUrl": "..."}`; returns `{"shortUrl": "https://foxgent.in/n/<22>"}` |
| `foxgent.in` web app | QR inventory/search, `/p/...` and `/r/...` QR pages, review-QR generation, account/owner flows, review-link activation/prefill form | WebView pages plus `?code=...&lookup=1` and `?scan=...` search forms |
| Google Play | Billing product details, purchase state, purchase acknowledgement, licensing, APK signing/stamping | Play Billing 8.0 and PairIP licensing contracts |

The live-card HTTP code has no explicit redirect policy, retry policy, or certificate pinning in `b5.e`. It relies on platform `HttpsURLConnection` TLS verification. The review-short-link client similarly relies on system TLS. All observed first-party transport is HTTPS.

## 5. Local persistence and file exports

### 5.1 Room SQLite database (`foxgent-nfc.db`)

Declared in `com.foxgent.nfcvcard.data.FoxgentDatabase` (REA `ev_2d76617cd41da6ffcf0a5665382870544c4fe4073453efa43ef11a46d5c9e497`), implemented in `FoxgentDatabase_Impl` (`ev_c51c522d1e767971e4c24f82a37e8f0dbb6f3ff987ab0e6c8c88811f9480cafd`), with schema DDL and validation in `u4.b` (`ev_3ea8a7cd3a0409949dcbe320488f0ad52ce87a62fcd42de94e34d130bbd6e29b`):

- **Database file:** `foxgent-nfc.db`, Room schema version **9**, Room identity hash `3def899787f111bc82f8863cdd073c0d`.
- **Tables:**
  1. `profiles` (42 columns): `id`, `prefix`, `name`, `company`, `department`, `designation`, `phone`, `email`, `website`, `address`, `streetAddress`, `city`, `state`, `postalCode`, `country`, `bio`, social handles (`whatsapp`, `linkedin`, `instagram`, `facebook`, `twitter`, `youtube`, `telegram`, `tiktok`, `github`), `category`, `templateId`, `designSpec`, `profilePhotoPath`, `coverPhotoPath`, `liveCardSlug`, `liveCardUrl`, `liveEditToken`, `liveUpdatedAt`, `alternatePhone`, `alternateEmail`, `services`, `testimonials`, `bookingUrl`, `whatsappMessage`, `reviewUrl` (default `''`), `updatedAt`.
  2. `nfc_history` (9 columns): `id`, `operation`, `result`, `technology`, `profileName`, `messageBytes`, `verified`, `timestamp`, `note`. Tag UIDs are **not** stored in this table (matching the UI notice `"Local entries only. UID is not stored."`, `z4/e.java:128`).
  3. `leads` (8 columns): `id`, `name`, `phone`, `email`, `notes`, `followUpAt`, `createdAt`, `updatedAt`.
- **Schema evolution:** Eight explicit migrations (`1->2` through `8->9`) are implemented in `v8/e.java:413-463`, incrementally adding template/design columns, photo paths, live-card slug/URL/edit-token columns, social columns, extended business fields, the `leads` table (`6->7`), structured address/bio (`7->8`), and `reviewUrl` (`8->9`).

### 5.2 Preferences DataStore (`foxgent_preferences`)

Implemented in `u4.r`, `u4.n`, `u4.o`, `u4.p`, `u4.w`, and `b0/w0.java:140`:

- **File path:** `<filesDir>/datastore/foxgent_preferences.preferences_pb`; this is unencrypted Proto DataStore.
- **Persisted keys (12):** `onboarding_complete`, `dark_mode`, `history_enabled`, `nfc_sound`, `nfc_voice`, `nfc_vibration`, `ai_enabled`, `app_lock`, `pro_unlocked`, `reviewer_pro_unlocked`, `language`, and `colour_theme` (`u4/n.java:10-43`; REA `ev_4677fc626d34b62a8133e65042c8de17f38d9cb85597f2c9b7010dd2a6813f58`).
- **Observed defaults:** onboarding false, dark mode false, history enabled, NFC sound/voice/vibration enabled, local AI enabled, app lock disabled, PRO false, language `English`, theme `liquid_blue` (`j3/s.java:126-165`).

### 5.3 Internal media and FileProvider exports

- **Profile images (`b5.h`, `b5/h.java:126-204`):** Stored in `<filesDir>/profile_media/`. `b5.h.g` canonicalizes target paths and verifies they reside inside `<filesDir>/profile_media/` before reading or deleting. An in-memory `LruCache` (`b5.d`, size `12288`) caches decoded bitmaps.
- **Exports (`q4.b0`, `q4/b0.java:339-428`, `z4/y3.java:90-165`):** Writes export artifacts into `<cacheDir>/exports/` and shares them via `FileProvider` (`com.foxgent.nfcvcard.files`, `res/xml/file_paths.xml` exposing only `cache-path name="exports" path="exports/"`) with `FLAG_GRANT_READ_URI_PERMISSION` (`1`). The URI grant is scoped correctly, but the underlying cache files are plaintext and remain until overwritten/cleared:
  - `nfclink-profile-backup.json` (`format: "NFCLink-profile-backup"`, `version: 1`) — intentionally excludes `profilePhotoPath`, `coverPhotoPath`, `liveCardSlug`, and `liveEditToken` (`z4/y3.java:83,98-145`);
  - `nfclink-profiles.csv` (`z4/y3.java:148-158`);
  - `foxgent-qr.png` (100% PNG, `q4/b0.java:365-388`);
  - `<sanitized_name>.vcf` (vCard 3.0 with optional JPEG photo, `q4/b0.java:390-428`).

## 6. UI architecture, WebViews, QR workflows, and billing

### 6.1 Navigation shell and screen inventory

The entire UI is written in Jetpack Compose (`MainActivity` installs `t2.k`, `d2/a.java:290-300`), using `s4.n` as the shared `AndroidViewModel` (`ev_08261c0c547cceb277d299683ae8866505423b3e648a5df8104b9f4ddfad5000`).

- **App lock and onboarding gates (`z4/x4.java:58-124`, `z4/t2.java:53022-53109`):** When `app_lock` is enabled, `t2.f` blocks entry until the user authenticates via `KeyguardManager.createConfirmDeviceCredentialIntent` (device PIN/pattern/biometric lock). New installs then pass through an onboarding screen (`onboarding_complete`) before reaching the main app shell.
- **Primary destinations (`z4.a`, `z4/a.java:86-170`):** Five bottom-navigation tabs (`HOME`, `READ`, `WRITE`, `QR_SEARCH`, `TOOLS`) plus secondary routes (`CARDS` / vCards, `GOOGLE_CARDS` / Google vCards, `REVIEWS` / Review link, `REVIEW_WRITE` / Dynamic Review QR).
- **Tools hub (`z4/j4.java`, `z4/e.java`):** Exposes `Design Studio`, `Template Gallery`, `QR Generator`, `Backup, CSV & Wallet`, `Appearance & Privacy`, `NFC Diagnostics`, `Other NFC tools`, `Foxgent NFC AI`, `Offline Lead CRM`, and `NFC History`.
- **“AI” implementation:** No LLM/model/runtime or AI endpoint was found. The assistant is deterministic local keyword matching plus the existing vCard/website proposal validators; it rejects credential-cloning/bypass language. The `ai_enabled` preference disables this local path only (`i0/m.java:148-334`).

### 6.2 QR code generation, scanning, and image import

- **Local QR PNG generator (`y4.b.a`, `y4/b.java:50-773`):** Generates high-contrast QR bitmaps (128–2048 px, UTF-8, `#121212` foreground on white background) locally via ZXing without network calls.
- **Gallery QR image decoder (`b5.e`, `b5/e.java:336-412`):** Decodes selected images via `ContentResolver` (bounding decode dimensions to <= 2048 px via `inSampleSize`) and ZXing `QRCodeReader` (`g7.a`) with `DecodeHintType.TRY_HARDER`.
- **Camera scanner (`ReviewQrCaptureActivity`):** Subclasses ZXing Embedded `CaptureActivity` (`k7.g`) as a non-exported activity (`AndroidManifest.decoded.xml:72-76`). Scanned payloads are validated by `z4/f3.java:50-108` against `https://foxgent.in/r/<id>`, `https://foxgent.in/p/<id>`, or 5-letter codes `[A-Za-z]{5}`.

### 6.3 Hardened WebViews and prefill JavaScript injection

Two embedded WebView workflows exist in `z4`:

1. **QR Search (`z4/t2.java:51079-51101`, `z4.g6` `ev_ac76033033b3419a730cf6f09bd5e706b7511ee9fe797728b9ef963ac038927b`, `z4.f6`):**
   - Loads `https://foxgent.in/qr-search` (or search query URLs).
   - Configures `setJavaScriptEnabled(true)`, `setDomStorageEnabled(true)`, `setAllowFileAccess(false)`, `setAllowContentAccess(false)`, `setMixedContentMode(1)` (`MIXED_CONTENT_COMPATIBILITY_MODE`), `setSafeBrowsingEnabled(true)`, `setGeolocationEnabled(false)`, `setJavaScriptCanOpenWindowsAutomatically(false)`, `setSupportMultipleWindows(false)`, and `CookieManager.setAcceptThirdPartyCookies(..., false)`. Mixed-content mode is not the strictest WebView setting, but the separate HTTPS-only resource interceptor suppresses non-HTTPS subresources in these flows.
   - `g6.shouldInterceptRequest` blocks every subresource request not on `https://foxgent.in` (ports `-1`/`443`, no userinfo) with HTTP 403 `"Blocked"`; `onReceivedSslError` calls `sslErrorHandler.cancel()`.
   - `f6.onPermissionRequest` calls `permissionRequest.deny()`; `onShowFileChooser` only opens the file picker when `webView.getUrl()` matches `v4.f0.b` (`https://foxgent.in/qr-search` or `/[pr]/...`).
2. **Review QR Activation (`z4/h6.java:239-277`, `z4.k6` `ev_7a617ff4f3632400897497548dedb56c6584378828472c44080417d0b8fdd6bc`, `assets/review-link-prefill.js`):**
   - Loads `https://foxgent.in/r/<id>` with `setDomStorageEnabled(false)` and `setCacheMode(2)` (`LOAD_NO_CACHE`), plus the same file/cookie/SSL/host-allowlist restrictions (`k6.shouldInterceptRequest`, `k6.onReceivedSslError`).
   - On `onPageFinished`, reads `assets/review-link-prefill.js` and executes `evaluateJavascript` passing `(cardPath, reviewUrl)` encoded with `s7.f.l` (`\uXXXX` escaping, `s7/f.java:334-344`).
   - `review-link-prefill.js` verifies `window.top === window.self`, `location.origin === "https://foxgent.in"`, exact pathname match, and empty search/hash, then fills `#reviewLink` inside `#claimForm` / `#detailsStep` **only if empty** (`if (input.value.trim()) return "kept-existing"`), leaving final submission to the user.

### 6.4 Google Play Billing (`e0.w`, `t4.b`)

`s4.n` initializes `BillingClient` (Play Billing 8.0.0) via `e0.w` (`e0/w.java:241-349`, `s4/n.java:91-124`):
- Queries and purchases one-time `inapp` product **`nfclink_pro_lifetime`**. The initial fallback display string is `"₹299"`; one help string elsewhere says `"₹69 Lifetime PRO"`, so those local strings are inconsistent. The price actually shown/charged must come from the Play `ProductDetails` response, not the APK string.
- Handles `PurchaseState.PENDING` (`4`), acknowledges unacknowledged purchases, restores purchases, and syncs entitlement state into the `pro_unlocked` DataStore preference (`s4/f.java`, `s4/k.java`; REA `ev_b30ceaac6c5cb3c9593e63bd4dbb36d7174d2ac6cd4114f1aa186504969ef060`).
- A separate Play-reviewer access screen accepts an input whose SHA-256 hash is compared with a hard-coded value before setting `reviewer_pro_unlocked` (`i0/m.java:351-372`). The plaintext code was not recovered or exercised. Both PRO flags are local client-side gates; no first-party server entitlement check was found.
- No Google Maps/Places location client calls were found despite the bundled location/place-report libraries and absence of location permissions. The decompiled app does not appear to collect device location.

## 7. Application and package structure

### 7.1 Bundle topology

The outer `.apks` file is a ZIP containing 33 files:

- `base.apk`;
- `split_config.arm64_v8a.apk`;
- six density splits: `ldpi`, `mdpi`, `tvdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`;
- 24 locale splits: `ar`, `de`, `en`, `es`, `et`, `fi`, `fr`, `hi`, `hu`, `in`, `it`, `ja`, `ko`, `ms`, `nl`, `pl`, `pt`, `ru`, `sv`, `th`, `tr`, `uk`, `vi`, `zh`;
- `APKCube.txt`.

The manifest declares `requiredSplitTypes="base__abi,base__density"`. This supplied set is therefore not an all-device package: no ARM32/x86/x86-64 ABI split is present, no `hdpi` split is present, and the base resource table names more locale splits than APKCube included. Device installation behavior depends on Android’s split selection and any additional splits supplied by the installer/store.

The base APK has one `classes.dex`, 3,692 top-level classes, 136 reported resources, and 137 ZIP entries. The full reconstruction emitted 3,690 Java files and 142 resource files. Only six classes retain the `com.foxgent.nfcvcard` name; the rest of the first-party code is intermingled with libraries under R8-obfuscated package names.

### 7.2 Startup and dependency graph

Observed startup sequence:

1. The manifest names `com.pairip.application.Application` as the application class.
2. That class extends `FoxgentApplication` and calls `LicenseClient.checkLicense(context)` before the superclass `attachBaseContext` (`com/pairip/application/Application.java:8-13`; REA `ev_307b2848865dc90089c46d09ee9f2cec9875544b047370774a4f3664fdb6b97f`).
3. `FoxgentApplication.onCreate` builds `foxgent-nfc.db` with Room, registers eight migration objects, obtains the profile/history/lead DAOs, and constructs the repository/container graph (`method-FoxgentApplication-onCreate.java`; REA `ev_72d88ee1…` in the preserved method JSON).
4. `MainActivity.onCreate` obtains the `s4.n` ViewModel through a factory using the application container and installs the Compose root (`method-MainActivity-onCreate.java:12-50`; REA `ev_75b80b08…` class record and method JSON).
5. Compose screens and callbacks live largely in `z4` and `d2`; state/proposal models are in `v4`; NFC reader operations are in `x4`; persistence/DAOs/migrations are in `u4`; repositories are in `f5`; HTTP and URL helpers are distributed across `a4`, `b5`, `s7`, and `u4`.

### 7.3 Reconstructed module map

| Obfuscated area | Analytical role | Confidence / basis |
|---|---|---|
| `com.foxgent.nfcvcard` | application, main activity, Room database declarations, QR capture activity | direct manifest/class observation |
| `s4.n` and related `s4` | main ViewModel and asynchronous actions | MainActivity field/factory and method bodies |
| `x4.c` | NFC adapter reader callback and tag-operation engine | implements `NfcAdapter.ReaderCallback` |
| `t.u` | NDEF message builder | creates URI, text, MIME/vCard, Wi-Fi records |
| `v4` | immutable UI state, NFC proposals, records, enums, validation results | model `toString` names and call sites |
| `u4` | entities, Room DAO implementations, migrations, review-link client | SQL and Room relationships |
| `f5` | repository/container abstractions | DAO fields and application construction |
| `z4`, `d2` | Compose screens, callbacks, AndroidView/WebView wrappers | composable signatures and UI constants |
| `a4.b`, `b5.e` | live-card orchestration and HTTP API | hardcoded live-card base URL and request code |
| `s7.f` | Foxgent/QR URL parsing and normalization | URI scheme/host/path checks |
| `com.pairip` | Play licensing wrapper | license service binder and response verification |

These are not recovered original package names; they are navigation aids for the reconstructed tree.

## 8. Manifest, components, and permissions

### 8.1 Platform identity

| Declaration | Value |
|---|---|
| App label | Foxgent NFC |
| Version | `2.9.9` (`versionCode 52`) |
| Minimum SDK | 29 / Android 10 |
| Target and compile SDK | 36 / Android 16 |
| Main launcher | `com.foxgent.nfcvcard.MainActivity` |
| Application wrapper | `com.pairip.application.Application` |
| Backup | `allowBackup="false"` plus comprehensive data-extraction exclusions |
| Cleartext | `usesCleartextTraffic="false"` |
| Native library extraction | `extractNativeLibs="false"` |

The complete decoded manifest is preserved at `evidence/AndroidManifest.decoded.xml`.

### 8.2 Permissions and features

| Declaration | Reconstructed purpose / qualification |
|---|---|
| `android.permission.NFC` | reader mode and NDEF operations; normal platform permission |
| `android.permission.CAMERA` | QR scanning; runtime consent still required |
| `android.permission.INTERNET` | Foxgent APIs, WebViews, Google components |
| `android.permission.ACCESS_NETWORK_STATE` | connectivity/state handling |
| `android.permission.VIBRATE` | scan/NFC feedback |
| `com.android.vending.BILLING` | Play Billing |
| `com.android.vending.CHECK_LICENSE` | Play licensing wrapper |
| custom `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | signature-level AndroidX dynamic-receiver guard |

NFC and camera hardware features are all `required="false"`, so the store does not hard-require them. The manifest requests **no** contacts, SMS, microphone, precise/coarse location, broad external-storage, notification, accessibility, device-admin, VPN, or background-location permission. This is a manifest observation, not proof that every bundled library path is inactive.

### 8.3 Externally reachable components

- `MainActivity` is exported for the launcher and for `android.nfc.action.NDEF_DISCOVERED` with MIME type `text/vcard`. External NFC/vCard intents therefore reach an app entry point.
- `ReviewQrCaptureActivity` is not exported.
- The AndroidX `FileProvider` (`com.foxgent.nfcvcard.files`) is not exported but grants URI permissions. Its configured root is only `cache-path name="exports" path="exports/"`.
- The profile-installer receiver is exported but guarded by `android.permission.DUMP`.
- Billing, Room, DataTransport, startup, and licensing components are non-exported or platform-guarded as declared in the manifest.
- There is no exported first-party NFC service, host-card-emulation service, accessibility service, or custom backend IPC service.

## 9. Build, libraries, native code, and signing

### 9.1 Build and major dependencies

Embedded version metadata identifies Android Gradle Plugin **9.0.1** and no supported VCS metadata (`NO_SUPPORTED_VCS_FOUND`). Major libraries include:

| Component | Embedded version |
|---|---:|
| Compose runtime/UI | 1.9.2 |
| Compose foundation | 1.7.5 |
| Compose Material 3 | 1.3.1 |
| Activity | 1.12.4 |
| Lifecycle | 2.9.4 |
| Room | 2.7.2 |
| DataStore | 1.1.1 |
| Core / Core KTX | 1.16.0 |
| Kotlin coroutines | 1.9.0 |
| Play Billing | 8.0.0 |
| Play Services Location | 19.0.0 |
| Places place-report library | 17.0.0 |

ZXing camera/scanner code and resources are present. Networking is primarily `HttpURLConnection` plus `org.json`, not Retrofit. Google DataTransport/Firebase encoder components are bundled; the manifest does not show a conventional Firebase Analytics service stack.

### 9.2 Native code

The ARM64 split contains only:

- `lib/arm64-v8a/libandroidx.graphics.path.so`, 10,096 bytes, SHA-256 `41e9a793c43a0f4fddb19e33f346bace464f30f888ba7b9eaf96294ea115bfb6`;
- `lib/arm64-v8a/libdatastore_shared_counter.so`, 7,112 bytes, SHA-256 `d3e48717c9aa147e0ab21063ba0e8e0211cabf8bf40b222640829519edbf58e1`.

No Foxgent-specific native library, Flutter engine, React Native runtime, or custom native NFC implementation is present. The ARM64 split inventory Evidence is `ev_de190608d55f22866fec4a56a3ff623d6c9a8cc8884e0c897801d2b7bb71b696`.

### 9.3 Signing-block observations

Both base and ARM64 split contain v2, v3, and hybrid v3.2 signing blocks. The base also carries Play frosting metadata, and both carry a source stamp and zero-filled verity padding.

| Structure | Observation |
|---|---|
| v2/v3 classical signer certificate | Subject `CN=Android, OU=Android, O=Google Inc., L=Mountain View, ST=California, C=US`; 4096-bit RSA; SHA-256 `e179b856abe9c6b1bc10a17974c25cdfaa0fa7722234edeae5bc49c886e775e8` |
| v3.2 classical signer | Separate 4096-bit RSA certificate, SHA-256 `a8b1d12c4ce549f799fd0c16d53a3273e464e05e76a7b103eef7c1b80091bfec` |
| v3.2 post-quantum signer | ML-DSA-65 certificate, SHA-256 `43ddbed6bb799216985d8435b63fc3f7b7a74beb7cb3ebb1e6baf83264d26b6c` |
| Base `stamp-cert-sha256` | `3257d599a49d2c961a471ca9843f59d341a405884583fc087df4237b733bbd6d` |
| Cross-split consistency | The same four signer-first-certificate hashes were extracted from base and ARM64 split |
| Verification status | **Not cryptographically verified**; structures/certificates only |

The source-stamp digest is distinct from the application signer certificate and should not itself be treated as a mismatch or tamper signal. Detailed parser output is in `evidence/signing-base.json` and `evidence/signing-arm64.json`.

## 10. Play licensing and protection

`LicenseClient` checks install source and binds to Play’s `ILicensingService` or `IBackgroundLicensingService`. The local installer check requires a system app or installer package `com.android.vending` on API 30+, with exceptions causing failure rather than automatic success (`LicenseClient.java:241-277`; REA `ev_eb7599ba533d8587b7cebbe3be4b8796f99f1a61456cccd6b838c80c7808e057`). The full service path validates signed responses using the embedded RSA public key, supports repeated checks and retries, launches a supplied paywall intent for `NOT_LICENSED`, and can close the app after errors (`LicenseClient.java:279-684`). The embedded value at line 55 is a public verification key, not private key material.

This helps explain why a third-party APKCube copy may behave differently from a Play-installed copy. Static analysis cannot predict which local/background licensing path a particular device and Play Store state will take.

## 11. Security and privacy review

### 11.1 Hardening and positive controls observed

1. **Transport and platform boundaries:** `usesCleartextTraffic="false"`, `allowBackup="false"`, and `data_extraction_rules.xml` excludes `root`, `file`, `database`, `sharedpref`, and `external` domains from both cloud backup and device-to-device transfer.
2. **Minimal permissions:** No contacts, SMS, microphone, location, notification, accessibility, or external-storage permissions are declared (`AndroidManifest.decoded.xml:15-59`).
3. **WebView isolation:** Both WebViews (`z4.g6`, `z4.k6`, `z4.f6`) disable file/content access, popups, geolocation, and third-party cookies; deny `WebChromeClient.onPermissionRequest`; cancel SSL errors (`sslErrorHandler.cancel()`); expose no JavaScript bridge; and block subresource loads outside `https://foxgent.in` (rejecting userinfo and non-443 ports) in `shouldInterceptRequest`. They use `MIXED_CONTENT_COMPATIBILITY_MODE`, so the HTTPS-only interceptor, not the mixed-content setting alone, is the effective boundary.
4. **Path traversal and export hygiene:** `b5.h.g` canonicalizes paths to `<filesDir>/profile_media/` before reading or deleting photos; `FileProvider` is non-exported and exposes only `<cacheDir>/exports/`; JSON/CSV backups exclude `profilePhotoPath`, `coverPhotoPath`, `liveCardSlug`, and `liveEditToken`; `nfc_history` does not store NFC tag UIDs.
5. **Write confirmation and secret screening:** `s4.n.e` requires human-approved proposals (`requiresConfirmation == true`), blocks `permanentLock` on standard writes, re-verifies encoded NDEF byte length, and performs read-back verification. `v4.m0.b` rejects text containing `password`/`otp`/`pin` assignments.

### 11.2 Security, privacy, and operational risks

These are static risk assessments, not proven exploits. Severity reflects impact and practical preconditions in the observed design.

| Risk | Severity | Finding | Recommendation |
|---|---|---|---|
| Live-card capability token at rest | Medium | `profiles.liveEditToken` is plaintext in the app-private Room DB and sent as `X-Foxgent-Edit-Token` (`u4/b.java:26`, `u4/v.java:147`, `b5/e.java:242`). Backup is disabled and app sandboxing helps, but root, debug/backup bypass, malware with app-private access, or device compromise exposes card-edit capability. No Keystore wrapping was found. | Encrypt capability tokens with Android Keystore or avoid persisting them; scope and expire tokens server-side. |
| Remote backend is trusted for live URL | Medium | The app accepts any HTTPS `card.liveUrl` returned by the live-card service and may write it to NFC. The base host is a non-`foxgent.in` domain (`foxgent-live-cards.foxgentsales07.chatgpt.site`), and no certificate pinning is used. A server compromise or changed deployment can redirect future tags to another HTTPS site. | Constrain returned URLs to an expected host/path, pin or pin-set the service key, and publish a clear domain-ownership statement. |
| Irreversible tag lock has no second authenticator | Medium | `makeReadOnly()` permanently changes compatible tags (`x4/c.java:870-943`). The UI warns, but the observed lock action does not invoke the device-credential flow. Failures after locking are reported ambiguously as “lock failed.” | Require device-credential/biometric confirmation immediately before lock, and distinguish “locked, verification unavailable” from “not locked.” |
| Hosted-card deletion not represented | Medium privacy/compliance | No client delete/unpublish operation was found. Local profile deletion does not demonstrate deletion of the hosted live card or short links. | Provide and document a server-side deletion/retention path; verify it independently. |
| Cached export PII | Medium | `.vcf`, `.json`, and `.csv` exports in `<cacheDir>/exports/` contain unencrypted contact and business PII. The share URI is scoped correctly by FileProvider, but cached copies persist until overwritten/cleared. | Delete exports after use, minimize fields, or add an explicit “clear exports” action. |
| NFC result integrity/error gaps | Medium | Blank-tag formatting and some erase paths cannot read back and therefore report verification unavailable; an outer `Throwable` catch can suppress an error. Users cannot always prove the final tag bytes. | Re-open/verify in a later discovery, persist an “unverified” state distinctly, and surface all exceptions. |
| Client-side PRO entitlement | Low | `pro_unlocked` and `reviewer_pro_unlocked` are unencrypted DataStore flags; the reviewer code is checked by a hard-coded SHA-256 gate. Play state is refreshed, but no first-party server validates entitlement. This is a business-control weakness, not a remote compromise. | Move valuable server-side features behind authenticated entitlements; treat local flags as UX only. |
| App-lock presentation protections | Low | Device-credential unlock UI exists, but no `FLAG_SECURE` usage was found and automatic relock behavior was not established in static analysis. Sensitive UI may still appear in screenshots/recents. | Add `FLAG_SECURE` to sensitive screens and verify relock on background/resume. |
| Unhandled exported NFC intent | Low | The exported `NDEF_DISCOVERED` `text/vcard` filter can launch `MainActivity`, but no `EXTRA_NDEF_MESSAGES` handling was observed. External NFC dispatches can start the app without importing the payload. | Remove the filter or implement a validated import flow. |
| Distribution and provenance | Informational | The artifact is an APKCube-distributed `.apks`, while the binary contains Play licensing, Play signing structures, a source stamp, and a modern v3.2 PQC signature block. Structural consistency is not cryptographic provenance. | Verify the APK set with `apksigner`/Play App Signing lineage and obtain it from an authoritative distribution channel. |
| Telemetry | Informational | No first-party analytics/crash reporting or conventional Firebase Analytics stack was observed. Google DataTransport is bundled and used by Play Billing internals. Remote live-card/WebView services necessarily receive normal request metadata. | Disclose service-side logging and retention in the privacy policy. |

No evidence of broad spyware behavior was found in the declared permissions or first-party control flow: there is no contacts, SMS, microphone, location, accessibility, or all-files access, and no custom native payload. This is a bounded static conclusion, not a malware certification; server behavior and dynamically loaded WebView content were not observed.

## 12. Decompilation coverage and limitations

- REA/JADX loaded 3,692 classes and 136 resources with full resource processing.
- Full JADX output: 3,690 Java files, 18,345,405 bytes, and 142 resource files.
- Full JADX pass reported **98 errors and 131 warnings**. Some large Compose methods, especially in `z4`, contain failed type inference, missing blocks, or code-generation failures. Those regions are not treated as complete proof.
- Important startup, manifest, database-table creation, licensing, and selected method inspections have complete REA records. Constructor inspections for both activities required smali fallback; their bodies were not central to the conclusions.
- URL validators `v4.m0.c`, `s8.a.f`, and parts of `v4.h0.d`/`s7.f.h` contain lost switch blocks or contradictory assignments in the JADX reconstruction. Their evident intent is HTTPS Google/Foxgent allow-listing, but the exact edge-case acceptance matrix is below full confidence.
- The large Compose function `t2.G` explicitly failed code generation at its WebView assembly tail; the WebView settings were recovered from the preceding visible block and corroborated by REA method/class Evidence, but the whole function is not a complete reconstruction.
- Static reference searches cannot resolve reflection, all dynamic behavior, server changes, WebView JavaScript downloaded at runtime, or server-enforced authorization.
- No runtime claim is made about NFC compatibility with a particular chip, remote endpoint availability, purchased entitlements, current UI appearance, or production data handling.

## 13. Preserved artifacts

| Path | Contents |
|---|---|
| `analysis/REPORT.md` | this report |
| `analysis/bundle/` | extracted APK set and extracted signing certificates |
| `analysis/jadx-out/` | complete JADX source/resource reconstruction |
| `analysis/decompiled/` | selected REA method bodies |
| `analysis/evidence/` | REA JSON Evidence, decoded manifest, signing reports, and evidence index |
| `analysis/evidence/INDEX.md` | index of preserved REA CLI Evidence IDs |
| `analysis/evidence/rea-session-evidence.json` | exported live REA archive-inventory Evidence bundle |
| `analysis/native/` | extracted ARM64 libraries |
| `analysis/tools/` | verified JADX engine and local analysis helpers |

The original attached bundle was not modified.
