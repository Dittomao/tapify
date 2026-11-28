import json
import os
import sys
from pathlib import Path

from faster_whisper import WhisperModel

audio = sys.argv[1]
output = Path(sys.argv[2])
start_offset = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
beam = int(sys.argv[4]) if len(sys.argv) > 4 else 5
use_vad = (sys.argv[5].lower() != "false") if len(sys.argv) > 5 else True

root = Path(__file__).resolve().parent
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
model = WhisperModel(
    "Systran/faster-whisper-large-v3",
    device="cpu",
    compute_type="int8",
    cpu_threads=12,
    num_workers=1,
    download_root=str(root / "models"),
)
segments, info = model.transcribe(
    audio,
    language=None,
    task="translate",
    beam_size=beam,
    vad_filter=use_vad,
    vad_parameters={"min_silence_duration_ms": 400},
    word_timestamps=False,
    condition_on_previous_text=False,
    no_speech_threshold=0.9,
    log_prob_threshold=-1.0,
    compression_ratio_threshold=2.2,
    temperature=0.0,
)
lines = []
for segment in segments:
    lines.append(f"[{segment.start + start_offset:7.2f}-{segment.end + start_offset:7.2f}] {segment.text.strip()}")
    print(lines[-1], flush=True)
output.write_text("\n".join(lines) + "\n", encoding="utf-8")
