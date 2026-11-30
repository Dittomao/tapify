import QRCode from 'qrcode';
import JSZip from 'jszip';
import { buildRedirectUrl, formatQrManifestCsv, type QrLink } from '@tapify/core';

export type QrErrorCorrection = 'Q' | 'H';

export interface QrRenderOptions {
  errorCorrectionLevel?: QrErrorCorrection;
  margin?: number;
  width?: number;
  captionCode?: string;
  captionSerial?: string | null;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveQuietZone(margin?: number): number {
  // Rule from packages/qr/README.md: quiet zone at least 4 modules
  return Math.max(4, Math.floor(margin ?? 4));
}

function resolveErrorCorrection(level?: QrErrorCorrection): QrErrorCorrection {
  return level === 'H' ? 'H' : 'Q';
}

/**
 * Generates a print-ready SVG encoding ONLY the permanent redirect URL (<baseUrl>/q/<code>).
 */
export async function generateQrSvg(
  redirectUrl: string,
  options: QrRenderOptions = {}
): Promise<string> {
  const ecLevel = resolveErrorCorrection(options.errorCorrectionLevel);
  const margin = resolveQuietZone(options.margin);
  const rawSvg = await QRCode.toString(redirectUrl, {
    type: 'svg',
    errorCorrectionLevel: ecLevel,
    margin,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });

  if (!options.captionCode) {
    return rawSvg;
  }

  const viewBoxMatch = rawSvg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const width = viewBoxMatch ? Number(viewBoxMatch[1]) : 41;
  const height = viewBoxMatch ? Number(viewBoxMatch[2]) : 41;
  const extraHeight = Math.round(height * 0.22);
  const totalHeight = height + extraHeight;

  const captionLine = options.captionSerial
    ? `${options.captionCode} · ${options.captionSerial}`
    : options.captionCode;

  const innerContent = rawSvg
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');

  const fontSize = Math.max(2.2, Number((width * 0.068).toFixed(2)));
  const textY = Number((height + extraHeight * 0.52).toFixed(2));

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" shape-rendering="crispEdges">`,
    `<rect width="${width}" height="${totalHeight}" fill="#FFFFFF"/>`,
    innerContent,
    `<text x="${(width / 2).toFixed(2)}" y="${textY}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${fontSize}" font-weight="600" fill="#0F172A" letter-spacing="0.06em">${escapeXml(captionLine)}</text>`,
    `</svg>`,
  ].join('');
}

/**
 * Generates a high-resolution PNG Data URL encoding ONLY the permanent redirect URL.
 */
export async function generateQrPngDataUrl(
  redirectUrl: string,
  options: QrRenderOptions = {}
): Promise<string> {
  const ecLevel = resolveErrorCorrection(options.errorCorrectionLevel);
  const margin = resolveQuietZone(options.margin);
  const width = Math.max(256, Math.min(2048, Math.floor(options.width ?? 1024)));

  return QRCode.toDataURL(redirectUrl, {
    errorCorrectionLevel: ecLevel,
    margin,
    width,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

/**
 * Generates a PNG Buffer (server-side) encoding ONLY the permanent redirect URL.
 */
export async function generateQrPngBuffer(
  redirectUrl: string,
  options: QrRenderOptions = {}
): Promise<Buffer> {
  const ecLevel = resolveErrorCorrection(options.errorCorrectionLevel);
  const margin = resolveQuietZone(options.margin);
  const width = Math.max(256, Math.min(2048, Math.floor(options.width ?? 1024)));

  return QRCode.toBuffer(redirectUrl, {
    errorCorrectionLevel: ecLevel,
    margin,
    width,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export interface BulkZipOptions {
  errorCorrectionLevel?: QrErrorCorrection;
  includeCaption?: boolean;
  includePng?: boolean;
}

/**
 * Packages a batch of QR codes into a ZIP archive containing SVGs, optional PNGs, and manifest.csv.
 */
export async function buildBulkQrZipBuffer(
  links: readonly QrLink[],
  baseUrl: string,
  options: BulkZipOptions = {}
): Promise<Buffer> {
  const zip = new JSZip();
  const svgFolder = zip.folder('svg');
  const pngFolder = options.includePng !== false ? zip.folder('png') : null;

  for (const link of links) {
    const redirectUrl = buildRedirectUrl(baseUrl, link.code);
    const baseName = link.serial ? `${link.serial}_${link.code}` : link.code;
    const safeFileName = baseName.replace(/[^A-Za-z0-9_-]/g, '-');

    const includeCaption = options.includeCaption !== false;
    const svg = await generateQrSvg(redirectUrl, {
      errorCorrectionLevel: options.errorCorrectionLevel ?? 'Q',
      margin: 4,
      captionCode: includeCaption ? link.code : undefined,
      captionSerial: includeCaption ? link.serial : undefined,
    });
    svgFolder?.file(`${safeFileName}.svg`, svg);

    if (pngFolder) {
      const pngBuffer = await generateQrPngBuffer(redirectUrl, {
        errorCorrectionLevel: options.errorCorrectionLevel ?? 'Q',
        margin: 4,
        width: 1024,
      });
      pngFolder.file(`${safeFileName}.png`, pngBuffer);
    }
  }

  const csv = formatQrManifestCsv(links, baseUrl);
  zip.file('manifest.csv', csv);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
