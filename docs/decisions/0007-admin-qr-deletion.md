# 0007 — Admin-only permanent QR deletion

**Status:** accepted
**Date:** 2026-12-02

## Context

The product rule has always been “do not delete a QR code; disable it instead,” because printed cards exist in the physical world and the record is needed for scan history and support.

In practice the admin also creates test cards and mistaken cards that should not stay in the dashboard forever. Disabling those leaves clutter and still leaves their profile and analytics data in place. The owner asked for an explicit way to remove them.

## Decision

Add a deliberate, admin-only permanent-delete action.

- The default remains **Disable** or **Reset**; the UI warns that disabling is safer.
- Only an authenticated administrator can call `DELETE /api/admin/qr/:id`.
- The admin must type the exact QR code before the delete button enables.
- Before deleting, write a portable snapshot to `qr_deletions` (code, serial, label, full QR record, profile and a deletion timestamp).
- Delete the QR’s profile links, profile, daily stats, change history and QR row in one transaction.
- Client portal accounts have no delete route.
- The deletion is not reversible. The audit row remains even though the QR row is gone.

## Consequences

- Test and mistaken cards can be cleaned up without disabling them forever.
- Printed cards can still be broken by deletion; the confirmation text states this clearly.
- Backups include `qr_deletions`, so the fact of deletion survives an export.
- Future work may add a “Deleted cards” admin view backed by `qr_deletions`; not required for this version.
