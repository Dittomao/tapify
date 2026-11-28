import json
from pathlib import Path

root = Path(__file__).resolve().parent
data = json.loads((root / "transcript_large.json").read_text(encoding="utf-8"))
lines = []
for segment in data["segments"]:
    probabilities = [word["probability"] for word in segment["words"]]
    mean = sum(probabilities) / len(probabilities) if probabilities else 0
    lines.append(
        f"{segment['start']:7.2f}-{segment['end']:7.2f} mean_prob={mean:.3f} words={len(probabilities)} chars={len(segment['text'])}"
    )
(root / "speech_quality.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines[:20]))
print(f"...\n{len(lines)} segments")
