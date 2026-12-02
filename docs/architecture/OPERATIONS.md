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

- `AUTH_SECRET` — long random string used to sign sessions.
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD_HASH` — slow hash, never plaintext.
- `PUBLIC_BASE_URL` — the exact origin printed in QR codes.
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_D1_DATABASE_ID`

Never commit real values. `.dev.vars.example` contains placeholders only.

## D1 migrations

```bash
# local
wrangler d1 migrations apply router-db --local

# production, after review
wrangler d1 migrations apply router-db --remote
```

Production deploys run pending migrations automatically. The Workers Builds deploy command is:

```bash
npx wrangler d1 migrations apply router-db --remote --force && npx wrangler deploy
```

Keep that deploy command configured in the Worker's dashboard build settings. A failed migration stops the deploy before the new Worker version is released.

Rules:

- `migrations/` is append-only.
- Never edit an applied migration.
- Back up production before applying a migration.
- Test the migration on a copy before production.

## Backups

- Export D1 to SQL regularly.
- Keep at least one off-platform copy.
- A daily export is enough for this scale.
- Test restoring an export before relying on it.
- The JSON backup endpoint contains profile summaries and links but not avatar image bytes. Use a full D1 export when profile pictures must be preserved.
- Permanent QR deletions are recorded in `qr_deletions` and are included in the JSON backup.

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

- Watch Worker error rate and D1 errors.
- Alert on a sudden drop in redirects (could mean the domain or Worker is down).
- Keep a status page or a simple uptime check on `/health`.
- Log destination changes in `qr_changes`.

## Rollback

- Worker: redeploy the previous version.
- D1: restore the last verified export.
- Never run a destructive migration without a backup.
