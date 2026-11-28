# @tapify/qr

QR image generation.

- Input: a redirect URL, e.g. `https://qr.example.com/q/7K2M9Q`.
- Output: SVG for print, PNG for preview.
- Error correction: Q or H.
- Quiet zone: at least 4 modules.
- Optional caption with the short code and serial.

Never encode the final destination in the QR.
