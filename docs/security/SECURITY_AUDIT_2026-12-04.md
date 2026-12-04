# Security audit - 2026-12-04

## Scope

- Production test deployment: `qr-test.neerubhavidittomao.workers.dev`
- Cloudflare account: Worker, D1, secrets, preview URLs, observability, account security
- GitHub repository: `Dittomao/tapify`
- Application: authentication, admin/client authorization, QR redirects, first-scan activation, hosted profiles, avatars, D1 access, exports, headers and frontend

Eight read-only audit agents reviewed separate feature areas. The lead verified critical/high findings against code and the live deployment, then fixed and retested them.

## Platform discoveries

- The test deployment is on **Workers Free**, `workers.dev` only, with no custom domain or zone.
- Cloudflare account 2FA was inactive.
- Runtime secrets were `ADMIN_EMAIL`, plaintext `ADMIN_PASSWORD`, `AUTH_SECRET`; no password hash.
- Worker preview/version URLs were public, logs were disabled, and the D1 backup was only a 7-day Time Travel window.
- GitHub repository is public; secret scanning, Dependabot, CodeQL and branch protection were off.
- Workers Builds deployed with `npm run build` and an automatic `wrangler d1 migrations apply --force && deploy` command.
- PBKDF2 above 100,000 iterations is rejected by Cloudflare Workers at runtime.

## Fixed controls

| Area | Change | Verification |
|---|---|---|
| Account | Cloudflare TOTP 2FA enabled; recovery codes saved; stale session removed | Cloudflare Authentication shows 2FA Active |
| Admin credential | 600k hash replaced with a Worker-compatible 100k PBKDF2 hash; plaintext `ADMIN_PASSWORD` deleted; `AUTH_SECRET` rotated | `wrangler secret list`; live login returned 200 |
| Sessions | Admin token TTL reduced to 8h; client token version added; password/email/status changes invalidate old client sessions | `security.test.ts` password-change test |
| First-run setup | Worker/Express setup disabled unless `ALLOW_ADMIN_SETUP=true`; missing `AUTH_SECRET` fails closed for auth APIs | `security.test.ts`; live setup returns 409 |
| Rate limits | Workers Rate Limiting bindings for auth/public/admin; per-email login bucket; removed the client-login reset of the admin bucket; Worker ignores spoofed `X-Forwarded-For` | live dummy login 401; bindings visible in Worker settings |
| Activation | Client tokens are anonymous on activation; public response no longer exposes serial/label/owner/batch; repeated activation 409; active/disabled activation URL redirects to `/q`; profile activation cannot overwrite an admin disable | activation tests; live malformed/unknown checks |
| Delete | Server requires the exact `confirmCode`, not only the UI | `security.test.ts`; delete test |
| D1 | Client session version migration `0006`; deleted codes are tombstoned against reuse; disabled profile avatars are no longer served | tests; D1 migration applied |
| Profile uploads | Invalid base64 and incorrect image magic bytes are rejected; explicit remove deletes avatar bytes | `profile.ts` validation; tests |
| Headers | CSP, HSTS, nosniff, frame-ancestors, referrer, permissions, COOP/CORP on Worker and Express responses; `public/_headers` for static assets | live `curl -I` on `/`, `/admin`, `/login`, `/guides/nfc`, API and malformed path |
| API hygiene | Malformed percent-encoding 404; unknown API JSON 404; 512 KB Worker JSON cap; content-type/origin checks; no stack traces in responses | live checks and `security.test.ts` |
| Preview URLs | `preview_urls=false` deployed | version URL returns 404 |
| Observability | Workers Logs/Traces enabled with persistence; `[observability]` in config | live `wrangler tail`; dashboard |
| Build/deploy | Build uses frozen pnpm install and build; deploy no longer applies migrations automatically; Wrangler pinned as a devDependency | Cloudflare Builds settings; `wrangler deploy --dry-run` |
| GitHub | Secret scanning + push protection, Dependabot alerts/security updates, CodeQL default setup, private vulnerability reporting, branch protection, SHA-pinned Actions, selected actions | GitHub API and CodeQL run success |

## Open / accepted risks

| ID | Severity | Risk | Owner action |
|---|---|---|---|
| R-01 | High before launch | Workers Free has a 100k request/day ceiling and no WAF on `workers.dev`; a flood can exhaust the service. | Add a custom domain, WAF managed rules, Bot Fight Mode, rate-limit rules and a Workers Paid plan before printing cards. |
| R-02 | High before launch | No Cloudflare Access/Zero Trust in front of admin; app login is password-only. | When the custom domain exists, put `/admin*` and `/api/admin*` behind Access with MFA; keep `/q`, `/p`, `/activate` public. |
| R-03 | Medium | Workers Builds API token still has broad permissions. | Replace with a least-privilege token (Workers Scripts/D1 only, 90-day expiry) and delete the old token after a green build. |
| R-04 | Medium | D1 JSON backup endpoint is not a complete DR backup and can hit D1 query limits on larger profile counts. | Use `wrangler d1 export` for full backups; keep encrypted off-platform copies and test a restore. |
| R-05 | Medium | Scan counting writes two D1 rows per GET; analytics can be inflated and Free quotas exhausted. | Move counting to Analytics Engine/Queue or dedupe/batch it; add edge rate limits and alerts. |
| R-06 | Medium | First-scan activation is intentionally open; a 6-character code can be claimed by anyone who discovers it. | Keep it open as requested; rate limits and longer codes for new batches reduce remote enumeration. |
| R-07 | Low | Profile transfer can retain the previous owner's inactive profile/history for data visible in the client inspector. | Require an explicit transfer/reset workflow and scope client history by ownership epoch. |
| R-08 | Low | Avatar validation checks base64 and magic bytes but not dimensions or EXIF. | Add dimension caps and EXIF stripping if direct API uploads remain enabled. |
| R-09 | Low | Client login timing can distinguish a known email from an unknown one. | Add a dummy PBKDF2 verification for unknown emails if this becomes a concern. |
| R-10 | Low | SQL code tombstones, client session versions and rate limits are implemented but the D1 fake tests do not exercise real SQL concurrency. | Add Miniflare/D1 integration tests for activation races, tombstone reuse and apply limits. |
| R-11 | Low | Repository is public while the license says proprietary; docs now describe it accurately. | Decide long-term whether the repo stays public; enable validity checks if made private. |

## Verification commands

```text
npm run typecheck
npm test                         # 46 passing
npm run build
npx wrangler deploy --dry-run
```

Live checks used:

```text
curl -sI https://qr-test.neerubhavidittomao.workers.dev/
curl -sI https://qr-test.neerubhavidittomao.workers.dev/admin
curl -s  https://qr-test.neerubhavidittomao.workers.dev/api/nope
curl -s  https://qr-test.neerubhavidittomao.workers.dev/q/%E0%A4%A
```

A full D1 SQL export was taken before migration `0006` and stored outside the repository at:

`C:\Users\neeru\AppData\Local\Temp\opencode\tapify-d1-backup-2026-12-04.sql`

The current D1 Time Travel bookmark before migration was `00000042-00000000-00005137-db8f29b5c057aed14d1e053952468ff2`.

## Live verification matrix

| Check | Result |
|---|---|
| `/` and `/admin` | 200 with CSP, HSTS, frame/referrer/permissions headers |
| `/api/auth/status` | 200 JSON, no-store |
| `/api/auth/setup` | 409 configured |
| `/api/auth/login` with wrong credential | 401 JSON |
| `/api/nope` | 404 JSON |
| `/q/%E0%A4%A` | 404 HTML, no 500 |
| `/api/admin/overview` anonymous | 401 |
| Activation with `Origin: https://evil.example` | 403 |
| Activation with `Content-Type: text/plain` | 415 |
| Activation with 600 KB body | 413 |
| Worker version URL | 404 |
| Workers Builds production deploy | Success, version `2e9c488b` |

The Workers Builds **preview** check still fails because the repository has no `previews` block and preview URLs are intentionally disabled. It does not affect the production deployment. Fix the Preview Base command or disable preview builds before relying on PR preview checks.
