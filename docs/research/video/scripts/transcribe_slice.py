import argparse
import json
import os
from pathlib import Path

from faster_whisper import WhisperModel

parser = argparse.ArgumentParser()
parser.add_argument("audio")
parser.add_argument("output")
parser.add_argument("--task", default="translate")
parser.add_argument("--language", default=None)
parser.add_argument("--beam", type=int, default=5)
args = parser.parse_args()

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
    args.audio,
    language=args.language,
    task=args.task,
    beam_size=args.beam,
    vad_filter=True,
    vad_parameters={"min_silence_duration_ms": 500},
    word_timestamps=True,
    condition_on_previous_text=False,
    no_speech_threshold=0.85,
    log_prob_threshold=-1.0,
    compression_ratio_threshold=2.4,
    temperature=0.0,
)

records = []
with Path(args.output).open("w", encoding="utf-8") as stream:
    stream.write("{\n")
    stream.write(f'  "language": {json.dumps(info.language)},\n')
    stream.write(f'  "language_probability": {info.language_probability},\n')
    stream.write(f'  "duration": {info.duration},\n')
    stream.write(f'  "task": {json.dumps(args.task)},\n  "segments": [\n')
    first = True
    for segment in segments:
        probabilities = [word.probability for word in (segment.words or [])]
        record = {
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": segment.text.strip(),
            "mean_probability": round(sum(probabilities) / len(probabilities), 3) if probabilities else None,
        }
        records.append(record)
        if not first:
            stream.write(",\n")
        stream.write("    " + json.dumps(record, ensure_ascii=False))
        stream.flush()
        first = False
        print(f"[{segment.start:7.2f}-{segment.end:7.2f}] p={record['mean_probability']} {record['text']}", flush=True)
    stream.write("\n  ]\n}\n")
print(f"Wrote {len(records)} segments")
