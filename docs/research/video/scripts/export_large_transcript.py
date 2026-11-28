import json
from pathlib import Path

root = Path(__file__).resolve().parent
data = json.loads((root / "transcript_large.json").read_text(encoding="utf-8"))
lines = [f"language={data['language']} probability={data.get('language_probability')} task={data.get('task')}"]
for segment in data["segments"]:
    lines.append(f"[{segment['start']:7.2f}-{segment['end']:7.2f}] {segment['text']}")
(root / "transcript_large_timeline.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"{len(data['segments'])} segments, {len(data['words'])} words")
