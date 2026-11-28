# Tests

Planned coverage:

- redirect returns 302, never 301,
- `Cache-Control: no-store` is present,
- unassigned code → activation page,
- active code → destination,
- disabled/unknown code → fallback,
- unsafe destination schemes are rejected,
- code uniqueness and normalization,
- QR content is the redirect URL, not the destination,
- first-scan activation cannot be replayed after activation,
- unauthorized users cannot edit.

Unit tests will live next to the packages; integration tests for the Worker will live here.
