# Contributing

## Setup

```bash
corepack pnpm install
corepack pnpm check
```

If `corepack enable` works on your machine, plain `pnpm install` and `pnpm check` are equivalent.

Copy `.dev.vars.example` to `.dev.vars` and fill it with local values. Never commit `.dev.vars`.

## Branches

- `feat/<slug>` — new behavior
- `fix/<slug>` — bug fix
- `docs/<slug>` — documentation only
- `chore/<slug>` — tooling, dependencies, CI

One branch = one concern.

## Commits

Use clear, conventional-ish messages:

```
feat: add redirect route
fix: keep 302 response uncached
docs: record Cloudflare decision
chore: add D1 migration
```

Small commits are easier to review and revert.

## Pull requests

Every PR should answer:

- What changed?
- Why?
- How was it tested?
- Any migration?
- Did `CONTEXT.md` or a decision record change?
- Screenshots/GIFs for UI changes.

CI must pass. Do not merge your own PR without reviewing the diff.

## Migrations

- `migrations/` is append-only.
- Never edit a migration that has already been applied.
- Add `0002_...sql`, `0003_...sql`, etc.
- Test locally with `wrangler d1 migrations apply <db> --local`.
- Production migrations are applied deliberately, after review.

## Secrets

Never commit:

- `.dev.vars`
- Cloudflare API tokens
- admin passwords or hashes
- D1 database IDs if they are sensitive
- any customer data

Use GitHub Actions secrets for deployment and `.dev.vars` for local development.

## Multiple machines

1. Clone the repo.
2. Read `CONTEXT.md` and `AGENTS.md`.
3. `corepack enable` and `pnpm install`.
4. Copy `.dev.vars.example` to `.dev.vars`; obtain secrets through a secure channel.
5. Run local migrations.
6. Pull `main` before starting a new branch.
7. Push your branch and open a PR.
8. Never rely on uncommitted local state.

## Context updates

If you make a product decision, update `CONTEXT.md` and add a short record under `docs/decisions/`. The next machine should not have to rediscover why something is the way it is.
