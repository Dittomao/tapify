# Edge Worker

Cloudflare Worker code.

Responsibilities:

- `GET /q/:code` — look up the code and return 302 + `no-store`.
- `GET/POST /api/*` — admin API.
- `/activate/:code` — first-scan activation page.
- Auth session handling.
- D1 queries.
- Scan counters and daily aggregates.

Keep the redirect path minimal: one indexed query, validate, redirect.
