import type {
  NormalizedProfile,
  NormalizedProfileLink,
  ProfileInput,
  ProfileLinkKind,
} from './types';
import { validateDestinationUrl } from './url';

export const PROFILE_LINK_KINDS: ProfileLinkKind[] = [
  'instagram',
  'youtube',
  'tiktok',
  'x',
  'facebook',
  'google_review',
  'whatsapp',
  'email',
  'website',
  'phone',
  'custom',
];

export const PROFILE_LINK_META: Record<
  ProfileLinkKind,
  { label: string; placeholder: string; social: boolean }
> = {
  instagram: {
    label: 'Instagram',
    placeholder: 'https://instagram.com/your-handle',
    social: true,
  },
  youtube: {
    label: 'YouTube',
    placeholder: 'https://youtube.com/@your-channel',
    social: true,
  },
  tiktok: {
    label: 'TikTok',
    placeholder: 'https://tiktok.com/@your-handle',
    social: true,
  },
  x: { label: 'X', placeholder: 'https://x.com/your-handle', social: true },
  facebook: {
    label: 'Facebook',
    placeholder: 'https://facebook.com/your-page',
    social: true,
  },
  google_review: {
    label: 'Google review',
    placeholder: 'https://g.page/r/your-business/review',
    social: false,
  },
  whatsapp: {
    label: 'WhatsApp',
    placeholder: '+1 555 123 4567 or https://wa.me/15551234567',
    social: false,
  },
  email: {
    label: 'Email',
    placeholder: 'you@business.com',
    social: false,
  },
  website: {
    label: 'Website',
    placeholder: 'https://your-business.com',
    social: false,
  },
  phone: {
    label: 'Phone',
    placeholder: '+1 555 123 4567',
    social: false,
  },
  custom: {
    label: 'Link',
    placeholder: 'https://example.com',
    social: false,
  },
};

export const MAX_PROFILE_LINKS = 12;

export interface ProfileValidationSuccess {
  valid: true;
  value: NormalizedProfile;
}

export interface ProfileValidationFailure {
  valid: false;
  errors: string[];
}

export type ProfileValidationResult = ProfileValidationSuccess | ProfileValidationFailure;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/^tel:/i, '').replace(/[^\d+]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return cleaned.startsWith('+') ? `+${digits}` : digits;
}

export function normalizeProfileLink(
  kind: ProfileLinkKind,
  raw: string
): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: 'Enter a link.' };

  if (kind === 'email') {
    const address = trimmed.replace(/^mailto:/i, '').trim();
    if (!emailPattern.test(address)) return { valid: false, error: 'Enter a valid email address.' };
    return { valid: true, url: `mailto:${address}` };
  }

  if (kind === 'phone') {
    const phone = normalizePhone(trimmed);
    if (!phone) return { valid: false, error: 'Enter a valid phone number.' };
    return { valid: true, url: `tel:${phone}` };
  }

  if (kind === 'whatsapp') {
    if (/^https?:\/\//i.test(trimmed)) {
      const check = validateDestinationUrl(trimmed);
      if (!check.valid || !check.normalizedUrl) {
        return { valid: false, error: check.error ?? 'Enter a valid WhatsApp link.' };
      }
      return { valid: true, url: check.normalizedUrl };
    }
    const phone = normalizePhone(trimmed);
    if (!phone) return { valid: false, error: 'Enter a valid WhatsApp number.' };
    return { valid: true, url: `https://wa.me/${phone.replace(/\D/g, '')}` };
  }

  const check = validateDestinationUrl(trimmed);
  if (!check.valid || !check.normalizedUrl) {
    return { valid: false, error: check.error ?? 'Enter a valid https:// link.' };
  }
  return { valid: true, url: check.normalizedUrl };
}

function imageMagicMatches(mime: string, data: string): boolean {
  try {
    const binary = atob(data);
    if (!binary) return false;
    const byte = (index: number) => binary.charCodeAt(index);
    if (mime === 'image/png') {
      return (
        byte(0) === 0x89 &&
        byte(1) === 0x50 &&
        byte(2) === 0x4e &&
        byte(3) === 0x47 &&
        byte(4) === 0x0d &&
        byte(5) === 0x0a &&
        byte(6) === 0x1a &&
        byte(7) === 0x0a
      );
    }
    if (mime === 'image/jpeg') {
      return byte(0) === 0xff && byte(1) === 0xd8 && byte(2) === 0xff;
    }
    return (
      binary.slice(0, 4) === 'RIFF' &&
      binary.slice(8, 12) === 'WEBP'
    );
  } catch {
    return false;
  }
}

export function validateProfileInput(input: ProfileInput): ProfileValidationResult {
  const errors: string[] = [];
  const displayName = (input.displayName ?? '').trim();
  if (!displayName) errors.push('Enter a display name.');
  if (displayName.length > 80) errors.push('Display name must be 80 characters or fewer.');

  const headline = (input.headline ?? '').trim() || null;
  if (headline && headline.length > 120) {
    errors.push('Headline must be 120 characters or fewer.');
  }

  const bio = (input.bio ?? '').trim() || null;
  if (bio && bio.length > 280) errors.push('Bio must be 280 characters or fewer.');

  const links = Array.isArray(input.links) ? input.links : [];
  if (links.length === 0) errors.push('Add at least one link.');
  if (links.length > MAX_PROFILE_LINKS) {
    errors.push(`Add ${MAX_PROFILE_LINKS} links or fewer.`);
  }

  const normalizedLinks: NormalizedProfileLink[] = [];
  links.forEach((link, index) => {
    if (!PROFILE_LINK_KINDS.includes(link.kind)) {
      errors.push(`Link ${index + 1}: choose a link type.`);
      return;
    }
    const result = normalizeProfileLink(link.kind, link.url ?? '');
    if (!result.valid) {
      errors.push(`Link ${index + 1}: ${result.error}`);
      return;
    }
    const label = (link.label ?? '').trim() || PROFILE_LINK_META[link.kind].label;
    if (label.length > 60) {
      errors.push(`Link ${index + 1}: label must be 60 characters or fewer.`);
      return;
    }
    normalizedLinks.push({
      kind: link.kind,
      label,
      url: result.url,
      position: index,
      visible: true,
    });
  });

  let avatar: NormalizedProfile['avatar'] = null;
  const removeAvatar = input.avatarDataUrl === null;
  const avatarDataUrl = input.avatarDataUrl?.trim();
  if (avatarDataUrl) {
    const match = avatarDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      errors.push('Profile picture must be a PNG, JPEG, or WebP image.');
    } else {
      const mime = match[1] ?? 'image/jpeg';
      const data = match[2] ?? '';
      const bytes = Math.floor((data.length * 3) / 4);
      if (bytes > 250_000) {
        errors.push('Profile picture must be 250 KB or smaller.');
      } else if (!imageMagicMatches(mime, data)) {
        errors.push('Profile picture must contain a valid PNG, JPEG, or WebP image.');
      } else {
        avatar = { mime, data };
      }
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    value: {
      displayName,
      headline,
      bio,
      avatar,
      removeAvatar,
      links: normalizedLinks,
    },
  };
}
