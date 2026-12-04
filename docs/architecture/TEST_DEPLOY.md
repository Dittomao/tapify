# Free Test Subdomain Setup Guide (`qr-test`)

This guide walks you through hosting Tapify for **$0/month** on a **separate Cloudflare account** so your existing Cloudflare project and subdomain are never touched.

When finished, Tapify will run at:

```text
https://qr-test.<your-new-subdomain>.workers.dev
```

---

## Step 1: Create your separate free Cloudflare account

1. Open an incognito/private browser window and sign up at **https://dash.cloudflare.com** with a separate email address (no credit card needed).
2. In the left menu, click **Workers & Pages**.
3. Cloudflare will ask you to choose a free `*.workers.dev` subdomain name for this new account. Pick a short name you like and save it.

---

## Step 2: Switch your terminal to the new Cloudflare account

If you ever used Cloudflare Wrangler on your computer for your other project, log out first so you don't deploy to the wrong account:

```bash
npx wrangler logout
npx wrangler login
```

Approve the browser login using your **new** Cloudflare account. You can verify which account is active with:

```bash
npx wrangler whoami
```

---

## Step 3: Create the free D1 database

Run:

```bash
npx wrangler d1 create router-db
```

Copy the `database_id` printed in the terminal, open `wrangler.toml`, and replace `REPLACE_WITH_YOUR_CLOUDFLARE_D1_DATABASE_ID` with your real ID.

Then create the database tables:

```bash
npx wrangler d1 migrations apply router-db --remote
```

---

## Step 4: Set your admin login secrets

Generate a hashed password (copy the `pbkdf2$...` line it prints):

```bash
node scripts/hash-password.mjs
```

Store the required secrets on Cloudflare (Wrangler prompts for each value). The hash must use 100,000 iterations because that is the current Cloudflare WebCrypto limit.

```bash
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD_HASH
npx wrangler secret put AUTH_SECRET
npx wrangler secret put PUBLIC_BASE_URL
```

*(For `AUTH_SECRET`, paste at least 32 random characters. For `PUBLIC_BASE_URL`, use the exact HTTPS origin with no path, query or fragment. Leave `ALLOW_ADMIN_SETUP` unset after bootstrap.)*

---

## Step 5: Build and deploy `qr-test`

```bash
npx pnpm@10.0.0 install --frozen-lockfile && npx pnpm@10.0.0 build
npx wrangler@4.171.0 deploy
```

Wrangler will print your live URL:

```text
https://qr-test.<your-new-subdomain>.workers.dev
```

Because `PUBLIC_BASE_URL` is commented out in `wrangler.toml`, Tapify automatically detects your live `qr-test.<your-new-subdomain>.workers.dev` address — every QR code you create will immediately work when scanned from your phone.

---

## Step 6: Test it from your phone

1. Visit `https://qr-test.<your-new-subdomain>.workers.dev/admin` and sign in with your `ADMIN_EMAIL` and password.
2. Create a QR code pointing to any `https://` link (such as a Google Review or Instagram page).
3. Scan the QR on your screen with your phone camera (try on mobile data too) — it will redirect immediately and increment the scan count in your dashboard.

---

## Later: Moving to a permanent domain before printing physical cards

Do **not** order physical printed cards while using a `.workers.dev` test URL. When you are ready to print:

1. Attach your permanent short domain (e.g. `qr.yourbrand.com`) to the `qr-test` Worker in **Cloudflare Dashboard → Workers & Pages → qr-test → Settings → Domains & Routes**.
2. Uncomment `PUBLIC_BASE_URL` in `wrangler.toml` and set it to `https://qr.yourbrand.com`.
3. Run the pinned pnpm build and `npx wrangler@4.171.0 deploy`.
4. Generate and export your print batch from `/admin/bulk` — the temporary test-domain notice will disappear automatically once your permanent domain is active.
