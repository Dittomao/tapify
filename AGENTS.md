# AGENTS.md — Rules for Coding Agents

Read this file and `CONTEXT.md` before changing anything. These rules apply to every coding agent and every machine.

## Product rules

1. **One QR = one active destination.** A destination is either a redirect URL or a hosted profile page (ADR 0006). Do not add another destination mode or activation form beyond first-scan setup without a decision record.
2. **The QR encodes the redirect URL, never the destination.** The QR must stay `https://<domain>/q/<code>`.
3. **Use 302, never 301.** Add `Cache-Control: no-store` to redirect responses.
4. **After activation, editing happens only in `/admin`.** The public scan route must never expose an edit form, and client portal logins are read-only.
5. **Cards are manufactured inactive.** A new QR is `unassigned` until first-scan setup or an admin activates it.
6. **Prefer disabling a QR over deleting it.** A printed card exists in the physical world. A permanent delete is admin-only, requires typed code confirmation, and must write a `qr_deletions` audit snapshot before removing the record.
7. **Do not build card design, PDF, inventory, NFC or reseller features** in this phase. They are explicitly out of scope in `CONTEXT.md`.

## Technical rules

- Stack: React + TypeScript + Vite on **Cloudflare Workers** with **D1**. Do not introduce Supabase, Postgres, Firebase or another database.
- Use the schema in `migrations/`. Migrations are append-only; never edit an applied migration.
- Keep the redirect route fast: one indexed D1 lookup, then `Response.redirect(url, 302)`. Profile mode does one lookup plus the profile read.
- Validate destinations: `https://` only (allow `http://` only if a decision record explicitly permits it). Reject `javascript:`, `data:`, `file:` and other schemes.
- Keep hosted profile pages on `/p/<code>` and server-render their Open Graph/Twitter metadata. Route `/p/*` through the Worker before static assets.
- Never build an open redirect (`?url=...`). Destinations come only from the admin-managed database.
- Never commit secrets. `.dev.vars` is ignored; use `.dev.vars.example` for placeholders.
- Use `pnpm`. Commit `pnpm-lock.yaml`. Do not mix package managers.
- Pin Node in `.nvmrc` and `package.json`.
- Keep line endings LF; `.gitattributes` handles this.

## Code quality

- Run `pnpm check` before opening a PR.
- Add tests for redirect status, `no-store`, unassigned/disabled behavior, and URL validation.
- Keep PRs small: one concern per PR.
- Update `CONTEXT.md` when a product decision changes.
- Add a decision record in `docs/decisions/` for architectural changes.
- Do not commit generated files (`node_modules`, `dist`, `.wrangler`, QR ZIPs, coverage).

## Multi-agent / multi-machine workflow

1. `git pull` before starting.
2. Create a branch: `feat/<slug>`, `fix/<slug>`, `docs/<slug>`.
3. Commit often with clear messages.
4. Push and open a PR. CI must pass.
5. Rebase on `main` before merging.
6. Do not push directly to `main`.

## What to read first

- `CONTEXT.md`
- `docs/product/SCOPE.md`
- `docs/architecture/SYSTEM.md`
- `docs/architecture/DATA_MODEL.md`
- relevant `docs/decisions/*.md`
