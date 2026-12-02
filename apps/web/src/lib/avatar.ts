const MAX_BYTES = 250_000;
const MAX_EDGE = 512;

type ProgressCallback = (progress: number) => void;

function readAsDataUrl(file: File, onProgress?: ProgressCallback): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      onProgress?.(0.05 + (event.loaded / event.total) * 0.4);
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not open that image.'));
    image.src = src;
  });
}

/**
 * Compresses an uploaded profile picture to a small square data URL.
 * D1 stores the base64 string; the public avatar endpoint serves the bytes.
 */
export async function fileToAvatarDataUrl(
  file: File,
  onProgress?: ProgressCallback,
): Promise<string> {
  const looksLikeImage = file.type
    ? file.type.startsWith('image/')
    : /\.(png|jpe?g|webp|heic|heif|avif)$/i.test(file.name);
  if (!looksLikeImage || file.type === 'image/svg+xml') {
    throw new Error('Choose an image file (PNG, JPEG, WebP or HEIC).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Choose an image smaller than 8 MB.');
  }

  onProgress?.(0.05);
  const original = await readAsDataUrl(file, onProgress);
  onProgress?.(0.48);
  const image = await loadImage(original);
  onProgress?.(0.7);
  const side = Math.min(image.width, image.height);
  const sx = Math.max(0, (image.width - side) / 2);
  const sy = Math.max(0, (image.height - side) / 2);
  const target = Math.min(MAX_EDGE, side);

  const canvas = document.createElement('canvas');
  canvas.width = target;
  canvas.height = target;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare that image.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, target, target);
  context.drawImage(image, sx, sy, side, side, 0, 0, target, target);

  onProgress?.(0.85);
  let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  if (dataUrl.length > MAX_BYTES) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.68);
  }
  if (dataUrl.length > MAX_BYTES) {
    throw new Error('That image is still too large. Choose a simpler photo.');
  }
  onProgress?.(0.98);
  return dataUrl;
}
