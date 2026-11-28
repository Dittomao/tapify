import json
import sys
from pathlib import Path

from faster_whisper import WhisperModel

if len(sys.argv) != 3:
    raise SystemExit("Usage: transcribe.py <audio.wav> <output.json>")

audio = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
output.parent.mkdir(parents=True, exist_ok=True)

model = WhisperModel(
    "Systran/faster-distil-whisper-large-v3",
    device="cpu",
    compute_type="int8",
    cpu_threads=12,
    num_workers=1,
    download_root=str(output.parent / "models"),
)
segments, info = model.transcribe(
    str(audio),
    language="en",
    beam_size=5,
    vad_filter=True,
    vad_parameters={"min_silence_duration_ms": 500},
    word_timestamps=True,
    condition_on_previous_text=True,
    temperature=0.0,
)
records = []
words = []
with output.open("w", encoding="utf-8") as stream:
    stream.write("{\n")
    stream.write(f'  "language": {json.dumps(info.language)},\n')
    stream.write(f'  "duration": {info.duration},\n')
    stream.write('  "segments": [\n')
    first = True
    for segment in segments:
        record = {
            "id": segment.id,
            "start": round(segment.start, 3),
            "end": round(segment.end, 3),
            "text": segment.text.strip(),
            "words": [
                {
                    "start": round(word.start, 3),
                    "end": round(word.end, 3),
                    "word": word.word,
                    "probability": round(word.probability, 4),
                }
                for word in (segment.words or [])
            ],
        }
        records.append(record)
        words.extend(record["words"])
        if not first:
            stream.write(",\n")
        stream.write("    " + json.dumps(record, ensure_ascii=False))
        stream.flush()
        first = False
        print(f"[{segment.start:7.2f}-{segment.end:7.2f}] {segment.text.strip()}", flush=True)
    stream.write("\n  ],\n")
    stream.write(f'  "words": {json.dumps(words, ensure_ascii=False)}\n')
    stream.write("}\n")
print(f"\nWrote {len(records)} segments to {output}", flush=True)
