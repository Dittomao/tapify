# 0003 — One destination per QR

**Status:** accepted; extended by ADR 0006 (the destination may now be a redirect URL or a hosted profile page); deletion exception in ADR 0007

**Date:** 2026-11-28

## Context

The earlier Tapify concept included a business profile page with multiple buttons (Instagram, Google, WhatsApp, website, Maps). The owner has now clarified the product:

> “It's just one link per QR code. It should directly redirect to that particular site after hitting our site.”

The dashboard should track which QR redirects to which site and allow editing that mapping.

## Decision

Each QR code maps to exactly **one** destination URL.

- The QR encodes `/q/<code>`.
- The server looks up one `destination_url`.
- If active, it returns 302 to that URL.
- There is no public profile page in this phase.

## Consequences

- A business that wants three links needs three QR codes (or a future “landing page” mode).
- The data model stays simple: one row, one destination.
- A future `redirect_mode = 'landing'` is reserved, but not implemented now.
- Do not add a multi-link profile without a new decision record.
