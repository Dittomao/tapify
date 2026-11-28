from pathlib import Path

from PIL import Image, ImageChops, ImageStat

root = Path(__file__).resolve().parent
frames = sorted((root / "frames").glob("frame_*.jpg"))
previous = None
rows = []
for index, path in enumerate(frames):
    image = Image.open(path).convert("L").resize((64, 36), Image.Resampling.BILINEAR)
    if previous is None:
        diff = 0.0
    else:
        diff = ImageStat.Stat(ImageChops.difference(previous, image)).mean[0]
    rows.append((index, diff))
    previous = image

with (root / "frame_diff.csv").open("w", encoding="utf-8") as stream:
    stream.write("second,diff\n")
    for index, diff in rows:
        stream.write(f"{index},{diff:.4f}\n")

# Static spans at 1 fps, allowing tiny compression noise.
spans = []
start = 0
for index in range(1, len(rows)):
    if rows[index][1] >= 1.0:
        if index - start >= 3:
            spans.append((start, index - 1))
        start = index
if len(rows) - start >= 3:
    spans.append((start, len(rows) - 1))

print("Static spans >=3 seconds (small pixel movement permitted):")
for start, end in spans:
    print(f"{start // 60:02d}:{start % 60:02d}-{end // 60:02d}:{end % 60:02d} ({end - start + 1}s)")

print("\nLargest visual changes:")
for index, diff in sorted(rows, key=lambda item: item[1], reverse=True)[:40]:
    print(f"{index // 60:02d}:{index % 60:02d} diff={diff:.2f}")
