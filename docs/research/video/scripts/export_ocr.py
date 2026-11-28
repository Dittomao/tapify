import json
from pathlib import Path

root = Path(__file__).resolve().parent
records = []
with (root / "ocr.jsonl").open(encoding="utf-8") as stream:
    for line in stream:
        if line.strip():
            records.append(json.loads(line))
records.sort(key=lambda item: item["second"])
with (root / "ocr_timeline.txt").open("w", encoding="utf-8") as stream:
    for item in records:
        stream.write(f"\n===== {item['time']} (frame {item['frame']}, confidence {item['confidence']:.1f}) =====\n")
        stream.write(item["text"] + "\n")
print(f"{len(records)} OCR frames")
