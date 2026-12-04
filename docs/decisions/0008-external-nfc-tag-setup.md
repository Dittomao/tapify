# 0008 - NFC tags are programmed outside Tapify

**Status:** accepted
**Date:** 2026-12-04

## Context

Tapify cards can include an NTAG213 chip and a printed NFC mark. The owner wants a tap to open the card's Google review page directly, without adding NFC infrastructure to the product. Web NFC is also limited to Android Chrome over HTTPS; iOS and desktop browsers cannot write tags from the site.

Building tag provisioning into Tapify would add device support, tag state, error handling and a second destination model that bypasses the `/q/<code>` redirect. The owner instead wants customers and manufacturers to use the existing third-party **NFC Tools** app by wakdev.

## Decision

NFC is documentation-only. Tapify does not read, write, track, lock or manage tags.

- A tag contains exactly one **NDEF URI record**: the final destination URL, normally the Google review page.
- The tag does **not** contain a Tapify `/q/<code>` URL. Tapping the NFC part of the card opens the destination directly.
- The QR code keeps its existing `/q/<code>` redirect and Tapify analytics. QR behaviour is unchanged.
- Customers program tags with **NFC Tools** on Android or iPhone, following the public guide at `/guides/nfc`.
- The guide is linked from first-scan setup, card creation, card detail, bulk generation, the dashboard sidebar and the public footer.
- The guide covers NTAG213 capacity, one-record writes, read-back verification, platform differences, permanent locking and troubleshooting.
- Links to the guide open in a new tab where leaving the current admin/activation flow would lose unsaved state.
- There is no migration, API, Web NFC code, tag UID storage, settings field or analytics integration.

## Consequences

- NFC taps bypass Tapify entirely, so they are not counted, disabled or redirected by the product.
- Changing a destination requires rewriting every physical tag; Tapify cannot update NFC tags remotely.
- An NFC tag can still open its URL when the matching QR card is disabled, because the tag is independent.
- Direct tags must be treated as printed material: verify the URL before writing and lock only after final approval.
- NTAG213 has 144 bytes of user memory (about a 137-byte NDEF message), which is enough for one normal review URL and not much else.
- iPhone shows a tappable NFC banner; Android usually opens the URL directly. This is platform behaviour, not a Tapify setting.
- Support must explain the QR/NFC difference rather than promise one shared destination.
