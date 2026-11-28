from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
frames = sorted((root / "frames").glob("frame_*.jpg"))
outdir = root / "contacts"
outdir.mkdir(parents=True, exist_ok=True)
font = ImageFont.truetype("C:/Windows/Fonts/consola.ttf", 22)
cell_w, cell_h = 480, 300
margin, gap = 10, 4
cols, rows = 4, 5
sheet_w = margin * 2 + cols * cell_w + (cols - 1) * gap
sheet_h = margin * 2 + rows * cell_h + (rows - 1) * gap

for sheet_index, start in enumerate(range(0, len(frames), cols * rows), 1):
    batch = frames[start:start + cols * rows]
    sheet = Image.new("RGB", (sheet_w, sheet_h), "#101010")
    draw = ImageDraw.Draw(sheet)
    for offset, frame_path in enumerate(batch):
        frame_number = start + offset
        seconds = frame_number  # 1 fps source
        col, row = offset % cols, offset // cols
        x = margin + col * (cell_w + gap)
        y = margin + row * (cell_h + gap)
        image = Image.open(frame_path).convert("RGB")
        image.thumbnail((cell_w, cell_h), Image.Resampling.LANCZOS)
        canvas = Image.new("RGB", (cell_w, cell_h), "#000000")
        canvas.paste(image, ((cell_w - image.width) // 2, (cell_h - image.height) // 2))
        sheet.paste(canvas, (x, y))
        label = f"{seconds // 60:02d}:{seconds % 60:02d}"
        box = draw.textbbox((0, 0), label, font=font)
        draw.rectangle((x + 4, y + 4, x + 14 + box[2], y + 12 + box[3]), fill="#000000")
        draw.text((x + 8, y + 6), label, font=font, fill="#FFFFFF")
    last = min(len(frames), start + cols * rows) - 1
    output = outdir / f"contact_{sheet_index:02d}_{start // 60:02d}m{start % 60:02d}s-{last // 60:02d}m{last % 60:02d}s.jpg"
    sheet.save(output, quality=92)
    print(output.name)
