# Operations

## Environments

| Environment | Purpose | Domain |
|---|---|---|
| Local | Development | `http://localhost:8787` |
| Test | Digital testing and one-card print pilot | e.g. `qr-test.yourdomain.com` |
| Production | Real printed cards | final short domain |

Use separate D1 databases for test and production. Never point production at the test database.

## Secrets

Local: `.dev.vars` (ignored).
Production: Cloudflare Worker secrets.

Required values:

- `AUTH_SECRET` — at least 32 random characters. The Worker refuses auth API traffic when it is absent, short, or a known placeholder.
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD_HASH` — PBKDF2 hash, never plaintext. Cloudflare Workers currently rejects PBKDF2 above 100,000 iterations, so the hash must use 100,000.
- `PUBLIC_BASE_URL` — the exact HTTPS origin printed in QR codes, with no path, query or fragment.
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_D1_DATABASE_ID`

`ADMIN_PASSWORD` is a local-only fallback and must not exist in production. First-run `/api/auth/setup` is disabled unless `ALLOW_ADMIN_SETUP=true` is set for a short, intentional bootstrap window.

Never commit real values. `.dev.vars.example` contains placeholders only.

## D1 migrations

```bash
# local
wrangler d1 migrations apply router-db --local

# production, after review
wrangler d1 migrations apply router-db --remote
```

Production deploys do **not** apply migrations automatically. The Workers Builds commands are:

```text
Build: npx pnpm@10.0.0 install --frozen-lockfile && npx pnpm@10.0.0 build
Deploy: npx wrangler@4.171.0 deploy
```

Apply migrations as a separate, reviewed step after a backup. A failed migration stops before the new worker version is released; a deploy never mutates the schema.

Rules:

- `migrations/` is append-only.
- Never edit an applied migration.
- Export and bookmark D1 before applying a migration.
- Test the migration on a copy before production.
- Keep the exact Wrangler version used by CI and Workers Builds.

## Backups

- `wrangler d1 export router-db --remote --output=<file>.sql` is the authoritative backup; it includes every table, client credential hashes, avatars and inactive profiles.
- Keep encrypted off-platform copies (not in the repo or CI artifacts). A daily export is enough for this scale; keep 30 days plus monthly copies.
- D1 Time Travel is the fast rollback tool (7 days on the current Free configuration), not a substitute for exports.
- Test a restore into a scratch D1 at least once before relying on it.
- The JSON backup endpoint is a convenience export; it omits client accounts and avatars and may hit D1 query limits on larger datasets. Do not use it as the disaster-recovery mechanism.
- Permanent QR deletions are recorded in `qr_deletions` and are included in the SQL export.

## Deploy

1. CI passes on `main`.
2. Apply pending D1 migrations.
3. Deploy the Worker.
4. Verify:
   - `/q/<known-active-code>` returns 302 + `no-store`.
   - `/q/<unassigned-code>` shows the activation page.
   - `/q/<disabled-code>` shows the inactive page.
   - `/admin` requires login.
5. Test from cellular data, not just office Wi-Fi.

## Domain rules

- The domain in `PUBLIC_BASE_URL` is printed on every card.
- Changing it later breaks every printed QR unless the old domain is kept alive and redirected.
- Choose the final domain before the first real print run.
- Test on a subdomain first.
- If test cards are printed, keep the test subdomain alive forever.
- Set auto-renew on the domain.

## Monitoring

- Watch Worker error rate, D1 errors, 429s, WAF blocks and auth failures.
- Keep Workers Logs and Issues enabled with PII redaction; do not log raw tokens, IPs or request bodies.
- Alert on a sudden drop in redirects (could mean the domain or Worker is down), on 5xx spikes, on D1 quota usage and on unexpected admin setup/delete bursts.
- Keep a status page or a simple uptime check on `/health`.
- Log destination changes in `qr_changes`.

## Security controls

- Cloudflare account 2FA is mandatory; keep recovery codes offline.
- `preview_urls` must remain disabled. Public Worker version URLs bypass edge controls.
- The Worker rejects malformed percent-encoding, cross-site writes, non-JSON bodies, oversized bodies and unknown API paths.
- Security headers and the SPA CSP are applied by the Worker and `public/_headers`.
- The dashboard session token is memory-only. Do not introduce cookie auth without CSRF protection.
- Before a custom domain: add WAF managed rules, Bot Fight Mode, path rate limits, DNSSEC, SPF/DKIM/DMARC and path-scoped Cloudflare Access for `/admin` and `/api/admin`.

## Rollback

- Worker: redeploy the previous version.
- D1: restore the last verified export.
- Never run a destructive migration without a backup.
