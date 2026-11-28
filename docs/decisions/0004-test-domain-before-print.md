# 0004 — Choose the final domain before printing

**Status:** accepted
**Date:** 2026-11-28

## Context

Every printed QR contains the redirect origin:

```
https://<domain>/q/<code>
```

If the domain changes after cards are printed, those cards break unless the old domain remains active and redirects to the new one.

The owner plans to test on a subdomain first.

## Decision

- Test digitally on a subdomain.
- Do not print a full batch until the final short domain is chosen.
- If test cards are printed, keep the test subdomain alive forever and redirect it to production.
- Set the domain to auto-renew.
- Put the origin in one configuration value (`PUBLIC_BASE_URL`); never hard-code it in multiple places.

## Consequences

- Printing is blocked on the domain decision.
- A domain migration requires a permanent redirect from the old origin.
- The final domain should be short; shorter URLs produce less dense QR codes.
