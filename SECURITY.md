# Security policy

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability.

Use GitHub's **Private vulnerability reporting** form on this repository, or email the maintainer at the address published on the repository owner's profile. Include:

- the affected URL or endpoint
- the exact steps to reproduce
- what you expected and what happened
- any proof-of-concept request or payload
- whether the issue exposes data, changes data, or only affects availability

Do not test against third-party data, do not run denial-of-service tests against production, and do not access accounts or cards you do not own. If you need a test card or account, ask first.

## Scope

In scope:

- `qr-test.neerubhavidittomao.workers.dev` and future Tapify domains
- authentication, admin/client authorization and tenant isolation
- QR redirects, first-scan activation, hosted profiles and avatar handling
- D1 data, backups, exports and audit records
- Cloudflare Worker configuration, headers and rate limits
- GitHub Actions and deployment configuration

Out of scope:

- physical NFC tags and the third-party NFC Tools app
- Cloudflare's own infrastructure
- social engineering or phishing of the maintainer
- findings that require a compromised device or an already-stolen admin token without a privilege boundary

## Response target

We aim to acknowledge a report within 48 hours, reproduce it within 5 working days, and provide a remediation plan for confirmed high-impact issues within 10 working days. Timelines may change if the issue requires coordinated disclosure or a platform change.

## Safe harbour

We will not pursue legal action for good-faith research that stays within the scope above, avoids privacy violations and service disruption, and is reported privately with enough time to fix it. This is not a promise of immunity for unrelated illegal activity.
