import QRCode from 'qrcode';
import JSZip from 'jszip';
import { buildRedirectUrl, formatQrManifestCsv, type QrLink } from '@tapify/core';
import { generateQrSvg, type QrErrorCorrection } from '@tapify/qr';
import {
  buildCardFileName,
  computeTemplateQrPlacement,
  type CardTemplateSpec,
} from './cardTemplates';

export interface RenderCardOptions {
  redirectUrl: string;
  template: CardTemplateSpec;
  errorCorrectionLevel?: QrErrorCorrection;
  /** Optional manufacturer reference text stamped subtly in the bottom margin (e.g. "TPF-0008 · 7K2M9Q"). */
  stampText?: string | null;
  /** Target output width in pixels. Defaults to template natural resolution (print quality). */
  targetWidth?: number;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadTemplateImage(imageUrl: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(imageUrl);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(imageUrl);
      reject(new Error(`Could not load card template image: ${imageUrl}`));
    };
    img.src = imageUrl;
  });

  imageCache.set(imageUrl, promise);
  return promise;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws the physical card template onto an offscreen canvas, masks out the QR box
 * cleanly with solid white, and draws crisp vector-sharp QR modules directly from
 * the QR matrix so there is zero raster blur when printed.
 */
async function renderCardToCanvas(options: RenderCardOptions): Promise<HTMLCanvasElement> {
  const { template, redirectUrl, errorCorrectionLevel = 'Q', stampText, targetWidth } = options;
  const img = await loadTemplateImage(template.imageUrl);

  const outW = targetWidth
    ? Math.max(320, Math.round(targetWidth))
    : img.naturalWidth || template.naturalWidth;
  const aspect = (img.naturalHeight || template.naturalHeight) / (img.naturalWidth || template.naturalWidth);
  const outH = Math.round(outW * aspect);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas 2D context is unavailable.');
  }

  // 1. Draw the print template artwork at high quality
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, outW, outH);

  // 2. Compute exact scaled mask & square QR frame
  const placement = computeTemplateQrPlacement(template, outW, outH);

  // 3. Paint crisp solid white rounded mask inside the template's QR border
  //    (cleanly erases any sample QR baked into the template without touching borders)
  ctx.save();
  traceRoundedRect(
    ctx,
    placement.maskRect.x,
    placement.maskRect.y,
    placement.maskRect.width,
    placement.maskRect.height,
    placement.maskRect.radius
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // 4. Generate exact QR boolean matrix and render razor-sharp pixel-aligned modules
  const qrData = QRCode.create(redirectUrl, {
    errorCorrectionLevel: errorCorrectionLevel === 'H' ? 'H' : 'Q',
  });
  const moduleCount = qrData.modules.size;
  const cellSize = placement.qrRect.width / moduleCount;

  // Snap starting origin slightly to keep modules ultra crisp
  const startX = placement.qrRect.x;
  const startY = placement.qrRect.y;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qrData.modules.get(row, col)) {
        const x0 = Math.floor(startX + col * cellSize);
        const y0 = Math.floor(startY + row * cellSize);
        const x1 = Math.ceil(startX + (col + 1) * cellSize);
        const y1 = Math.ceil(startY + (row + 1) * cellSize);
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }
    }
  }
  ctx.restore();

  // 5. Optional subtle print reference stamp (e.g. TPF-0008 · 7K2M9Q) for manufacturer sorting
  if (stampText && stampText.trim()) {
    ctx.save();
    ctx.font = `600 ${placement.stampPos.fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = template.stampAnchor.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stampText.trim(), placement.stampPos.x, placement.stampPos.y);
    ctx.restore();
  }

  return canvas;
}

export async function renderCardTemplateDataUrl(options: RenderCardOptions): Promise<string> {
  const canvas = await renderCardToCanvas(options);
  return canvas.toDataURL('image/png');
}

export async function renderCardTemplatePngBlob(options: RenderCardOptions): Promise<Blob> {
  const canvas = await renderCardToCanvas(options);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode print card PNG.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function downloadSingleCardTemplate(params: {
  code: string;
  serial?: string | null;
  baseUrl: string;
  template: CardTemplateSpec;
  errorCorrectionLevel?: QrErrorCorrection;
  includeStamp?: boolean;
}): Promise<void> {
  const redirectUrl = buildRedirectUrl(params.baseUrl, params.code);
  const includeStamp = params.includeStamp ?? true;
  const stampText = includeStamp
    ? params.serial
      ? `${params.serial} · ${params.code}`
      : params.code
    : null;

  const blob = await renderCardTemplatePngBlob({
    redirectUrl,
    template: params.template,
    errorCorrectionLevel: params.errorCorrectionLevel ?? 'Q',
    stampText,
  });

  const filename = buildCardFileName(params.code, params.serial, params.template.id);
  triggerBlobDownload(blob, filename);
}

export interface BulkCardZipParams {
  links: readonly QrLink[];
  baseUrl: string;
  template: CardTemplateSpec;
  errorCorrectionLevel?: QrErrorCorrection;
  includeStamp?: boolean;
  includeRawSvg?: boolean;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Packages a batch of print-ready card PNGs (with each unique QR pre-applied onto
 * the selected physical template), optional raw SVGs, and manifest.csv into a ZIP
 * directly in the browser — works seamlessly on Cloudflare Workers without server canvas deps.
 */
export async function buildBulkCardTemplateZipBlob(params: BulkCardZipParams): Promise<Blob> {
  const {
    links,
    baseUrl,
    template,
    errorCorrectionLevel = 'Q',
    includeStamp = true,
    includeRawSvg = true,
    onProgress,
  } = params;

  const zip = new JSZip();
  const cardsFolder = zip.folder('cards');
  const svgFolder = includeRawSvg ? zip.folder('svg') : null;

  // Pre-warm template image once before iterating
  await loadTemplateImage(template.imageUrl);

  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    if (!link) continue;
    const redirectUrl = buildRedirectUrl(baseUrl, link.code);
    const stampText = includeStamp
      ? link.serial
        ? `${link.serial} · ${link.code}`
        : link.code
      : null;

    const pngBlob = await renderCardTemplatePngBlob({
      redirectUrl,
      template,
      errorCorrectionLevel,
      stampText,
    });

    const cardFileName = buildCardFileName(link.code, link.serial, template.id);
    cardsFolder?.file(cardFileName, pngBlob);

    if (svgFolder) {
      const safeSvgBase = `${link.serial ? `${link.serial}_` : ''}${link.code}`.replace(
        /[^A-Za-z0-9_-]/g,
        '-'
      );
      const svg = await generateQrSvg(redirectUrl, {
        errorCorrectionLevel,
        margin: 4,
        captionCode: link.code,
        captionSerial: link.serial,
      });
      svgFolder.file(`${safeSvgBase}.svg`, svg);
    }

    onProgress?.(i + 1, links.length);
  }

  const csv = formatQrManifestCsv(links, baseUrl);
  zip.file('manifest.csv', csv);

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function downloadBulkCardTemplateZip(params: BulkCardZipParams): Promise<void> {
  const blob = await buildBulkCardTemplateZipBlob(params);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `tapify-${params.template.id}-cards-${stamp}.zip`;
  triggerBlobDownload(blob, filename);
}
