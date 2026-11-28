# Source Recording

**File:** `Screen Recording 2026-10-28 203758.mp4`
**Duration:** 9:38 (578.07 s)
**Resolution:** 1918 × 1198
**Frame rate:** 30 fps
**Audio:** AAC stereo, 577.83 s
**Size:** 678.7 MB (711,660,000 bytes approximate)
**SHA-256:** `50EAEC617E1881E248FD2740450B3165E21C25FC3976ED3AB09EBCBF8C882DB0`

The original file is **not committed** to this repository. It lives in the owner's local Downloads folder.

## Why it is excluded

- It is 679 MB.
- GitHub is not a media archive; committing it would make every clone slow.
- The analysis, transcript, OCR and contact sheets preserve the useful context.
- If the raw file must be stored online, attach it to a GitHub Release or a private cloud drive — not the Git history.

## How to regenerate

```bash
# one frame per second
ffmpeg -i "Screen Recording 2026-10-28 203758.mp4" -vf fps=1 frames/frame_%04d.jpg

# audio
ffmpeg -i "Screen Recording 2026-10-28 203758.mp4" -vn -acodec pcm_s16le audio/audio.wav
```

Then use the scripts in `scripts/` with a local Python environment. They expect `faster-whisper`, `Pillow` and Tesseract OCR.
