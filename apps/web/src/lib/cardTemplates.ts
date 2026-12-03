export type CardTemplateId = 'google-review' | 'connect-all' | 'instagram-follow' | 'none';

export interface TemplateRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateMaskBox extends TemplateRect {
  radius: number;
}

export interface CardTemplateSpec {
  id: Exclude<CardTemplateId, 'none'>;
  name: string;
  shortName: string;
  subtitle: string;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Solid white rounded mask placed strictly inside the printed border frame (erases any sample QR). */
  maskBox: TemplateMaskBox;
  /** Inner quiet-zone padding (in source template pixels) between maskBox edge and QR modules. */
  qrPadding: number;
  /** Bottom-right coordinates (normalized 0–1) for optional manufacturer serial/code stamp. */
  stampAnchor: {
    xRatio: number;
    yRatio: number;
    color: string;
  };
  /**
   * `qr-frame-bottom` reserves a strip inside the QR's enclosing frame and
   * centers the stamp beneath the QR modules. `bottom-right` keeps the
   * template's normalized stamp anchor.
   */
  stampPlacement?: 'bottom-right' | 'qr-frame-bottom';
  /** Font size as a fraction of target width for the stamp. */
  stampFontScale?: number;
  /** Reserved stamp strip as a fraction of the mask height. */
  stampSpaceRatio?: number;
}

export const DEFAULT_CARD_TEMPLATE_ID: CardTemplateId = 'google-review';

const STORAGE_KEY = 'tapify:selectedCardTemplate';

export const CARD_TEMPLATES: readonly CardTemplateSpec[] = [
  {
    id: 'google-review',
    name: 'Google Review Card',
    shortName: 'Google Review',
    subtitle: 'Blue 5-star review standee',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-30_at_12.51.21_PM_48af99ae.jpeg',
    naturalWidth: 1161,
    naturalHeight: 1159,
    // Measured inner white box: x=694..1001 (307px), y=791..1089 (298px)
    maskBox: {
      x: 697,
      y: 794,
      width: 301,
      height: 292,
      radius: 14,
    },
    qrPadding: 15,
    stampAnchor: {
      xRatio: 0.73,
      yRatio: 0.968,
      color: '#475569',
    },
  },
  {
    id: 'connect-all',
    name: 'All Platforms Card',
    shortName: 'All Platforms',
    subtitle: 'Instagram · Google · WhatsApp',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-30_at_12.51.21_PM__1__ac9fdb98.jpeg',
    naturalWidth: 1200,
    naturalHeight: 1200,
    // Measured thin rounded frame inner box: x=735..1048 (313px), y=742..1036 (294px)
    maskBox: {
      x: 737,
      y: 744,
      width: 309,
      height: 290,
      radius: 12,
    },
    qrPadding: 15,
    // Keep the ID inside the QR frame, beneath the modules and above the border.
    stampPlacement: 'qr-frame-bottom',
    stampAnchor: {
      xRatio: 0.88,
      yRatio: 0.91,
      color: '#475569',
    },
  },
  {
    id: 'instagram-follow',
    name: 'Instagram Follow Card',
    shortName: 'Instagram',
    subtitle: 'Gradient follow standee',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-30_at_12.51.20_PM_d241c88d.jpeg',
    naturalWidth: 1254,
    naturalHeight: 1254,
    // Measured inner white box: x=808..1076 (268px), y=784..1042 (258px)
    maskBox: {
      x: 811,
      y: 787,
      width: 262,
      height: 252,
      radius: 24,
    },
    qrPadding: 12,
    // Keep the ID inside the gradient QR frame, beneath the modules.
    stampPlacement: 'qr-frame-bottom',
    stampFontScale: 0.0135,
    stampSpaceRatio: 0.1,
    stampAnchor: {
      xRatio: 0.751,
      yRatio: 0.955,
      color: '#475569',
    },
  },
] as const;

export function getCardTemplateById(id: CardTemplateId): CardTemplateSpec | null {
  if (id === 'none') return null;
  return CARD_TEMPLATES.find((t) => t.id === id) ?? null;
}

export function isValidCardTemplateId(value: string | null | undefined): value is CardTemplateId {
  if (!value) return false;
  if (value === 'none') return true;
  return CARD_TEMPLATES.some((t) => t.id === value);
}

export function getSavedTemplateId(): CardTemplateId {
  if (typeof window === 'undefined') return DEFAULT_CARD_TEMPLATE_ID;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isValidCardTemplateId(stored)) return stored;
  } catch {
    // Ignore storage restriction
  }
  return DEFAULT_CARD_TEMPLATE_ID;
}

export function setSavedTemplateId(id: CardTemplateId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage restriction
  }
}

export interface ComputedQrPlacement {
  maskRect: TemplateMaskBox;
  qrRect: TemplateRect;
  stampPos: { x: number; y: number; fontSize: number };
}

/**
 * Pure placement calculator: maps a template's source maskBox and QR padding
 * onto an arbitrary target output canvas size while keeping the QR strictly
 * square, centered, and clear of rounded frame corners.
 */
export function computeTemplateQrPlacement(
  template: CardTemplateSpec,
  targetWidth: number,
  targetHeight: number
): ComputedQrPlacement {
  const scaleX = targetWidth / template.naturalWidth;
  const scaleY = targetHeight / template.naturalHeight;
  const avgScale = (scaleX + scaleY) / 2;

  const maskRect: TemplateMaskBox = {
    x: template.maskBox.x * scaleX,
    y: template.maskBox.y * scaleY,
    width: template.maskBox.width * scaleX,
    height: template.maskBox.height * scaleY,
    radius: template.maskBox.radius * avgScale,
  };

  const pad = template.qrPadding * avgScale;
  const fontSize = Math.max(
    12,
    Math.round(targetWidth * (template.stampFontScale ?? 0.0175))
  );
  const stampInsideFrame = template.stampPlacement === 'qr-frame-bottom';
  // Reserve one line plus breathing room inside the frame for the stamp.
  // Proportional to the mask so the QR keeps scaling linearly at any output size.
  const stampSpace = stampInsideFrame
    ? maskRect.height * (template.stampSpaceRatio ?? 0.117)
    : 0;
  const availableW = Math.max(16, maskRect.width - pad * 2);
  const availableH = Math.max(16, maskRect.height - pad * 2 - stampSpace);
  const qrSize = Math.min(availableW, availableH);
  const qrAreaHeight = maskRect.height - stampSpace;

  const qrRect: TemplateRect = {
    x: maskRect.x + (maskRect.width - qrSize) / 2,
    y: maskRect.y + (qrAreaHeight - qrSize) / 2,
    width: qrSize,
    height: qrSize,
  };

  return {
    maskRect,
    qrRect,
    stampPos: stampInsideFrame
      ? {
          x: maskRect.x + maskRect.width / 2,
          y: maskRect.y + maskRect.height - pad - stampSpace / 2,
          fontSize,
        }
      : {
          x: template.stampAnchor.xRatio * targetWidth,
          y: template.stampAnchor.yRatio * targetHeight,
          fontSize,
        },
  };
}

export function buildCardFileName(
  code: string,
  serial: string | null | undefined,
  templateId: Exclude<CardTemplateId, 'none'>
): string {
  const prefix = serial ? `${serial}_${code}` : code;
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '-');
  return `${safePrefix}_${templateId}_card.png`;
}
