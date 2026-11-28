# @tapify/web

The web application will contain:

- `src/dashboard/` — React admin UI.
- `src/edge/` — Cloudflare Worker: `/q/:code`, `/api/*`, auth, D1 access.
- `src/components/` — shared UI components.
- `src/lib/` — browser-side helpers.
- `src/styles/` — global styles.

Planned stack: React + TypeScript + Vite + Tailwind, deployed on Cloudflare Workers with D1.

This folder is a scaffold placeholder. The build agent will add the actual app.
