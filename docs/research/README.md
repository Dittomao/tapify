# Research Context

This folder preserves the research that led to the Tapify scope. It is here so a new machine or coding agent can understand the product without replaying the original video.

## Contents

| Path | What it is |
|---|---|
| `video/VIDEO_ANALYSIS.md` | Full audiovisual analysis and original Tapify specification |
| `video/TRANSCRIPT_EN.md` | Cleaned English transcript of the Hindi/Hinglish narration |
| `video/transcript_large_timeline.txt` | Raw Hindi transcript with timestamps |
| `video/transcript_spoken_en.txt` | English translation of the clear spoken section |
| `video/transcript_tail_en.txt` | Recovered translation of the later narration |
| `video/ocr_timeline.txt` | OCR for all 578 sampled seconds |
| `video/ocr.jsonl` | Machine-readable OCR records |
| `video/contact-sheets/` | 29 contact sheets covering the full recording |
| `video/key-frames/` | Selected frames used in the analysis |
| `video/crops/` | Cropped reference UI/card details |
| `video/scripts/` | Scripts used for frames, OCR, transcription and analysis |
| `apk/APK_REPORT.md` | Static reverse-engineering report for the separate Foxgent NFC 2.9.9 APK |

## What is not committed

These are large or reproducible and are intentionally excluded:

- The original 679 MB screen recording
- Extracted WAV audio
- The full 578-frame JPEG set
- Whisper model cache (about 4.4 GB)
- Python virtual environment (about 328 MB)
- The third-party APK binary

See `video/SOURCE.md` for the exact source metadata and SHA-256.

## Reproducing the evidence

1. Place the original recording at a local path (do not commit it).
2. Extract frames and audio with `ffmpeg`.
3. Run the scripts in `video/scripts/` inside a Python virtual environment with `faster-whisper`, `Pillow` and `tesseract`.
4. The scripts contain local paths from the original machine; adjust them for your environment.

The cleaned transcript and analysis are the authoritative context. An earlier English-only Whisper pass was unreliable and is not included.

## Important distinction

The recording is **research**, not a demo of Tapify. It shows:

- the real reference seller **Tappy / gettappy.in**,
- a ChatGPT-generated specification and concept images for **Tapify**.

The current product scope has since been reduced to the QR redirect bridge described in `CONTEXT.md`.
