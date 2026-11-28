from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent
out = root / "crops"
out.mkdir(exist_ok=True)

# Generated UI concept shown under the ChatGPT answer.
image = Image.open(root / "frames" / "frame_0490.jpg")
crop = image.crop((655, 220, 1545, 480))
crop = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
crop.save(out / "generated_tapify_ui_concept.jpg", quality=95)

# Tappy setup screen from the reference reel.
image = Image.open(root / "frames" / "frame_0076.jpg")
crop = image.crop((680, 120, 1230, 1090))
crop = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
crop.save(out / "tappy_setup_screen.jpg", quality=95)

# Tappy platform/social-card reference.
image = Image.open(root / "frames" / "frame_0112.jpg")
crop = image.crop((680, 120, 1230, 1090))
crop = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
crop.save(out / "tappy_all_in_one_card.jpg", quality=95)

print("wrote crops")
