import json
from pathlib import Path

root = Path(__file__).resolve().parent
data = json.loads((root / "transcript.json").read_text(encoding="utf-8"))
lines = []
for segment in data["segments"]:
    lines.append(f"[{segment['start']:7.2f}-{segment['end']:7.2f}] {segment['text']}")
(root / "transcript_timeline.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")

srt_lines = []
for index, segment in enumerate(data["segments"], 1):
    def stamp(value):
        hours = int(value // 3600)
        minutes = int((value % 3600) // 60)
        seconds = int(value % 60)
        millis = int(round((value - int(value)) * 1000))
        return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"

    srt_lines.extend([
        str(index),
        f"{stamp(segment['start'])} --> {stamp(segment['end'])}",
        segment["text"],
        "",
    ])
(root / "transcript.srt").write_text("\n".join(srt_lines), encoding="utf-8")

paragraph = " ".join(segment["text"] for segment in data["segments"])
(root / "transcript_plain.txt").write_text(paragraph + "\n", encoding="utf-8")
print(f"{len(data['segments'])} segments, {len(data['words'])} words")
