import type { QrLink } from './types';
import { buildRedirectUrl } from './url';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatQrManifestCsv(links: readonly QrLink[], baseUrl: string): string {
  const headers = [
    'qr_id',
    'batch_id',
    'batch_name',
    'name',
    'redirect_url',
    'destination_url',
    'status',
    'assigned_client',
    'scan_count',
    'last_scan_at',
    'created_at',
    'activated_at',
    'destination_type',
  ];

  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const rows = links.map((link) =>
    [
      link.code,
      link.batch_id ?? '',
      link.batch_name ?? '',
      link.label ?? '',
      buildRedirectUrl(baseUrl, link.code),
      link.destination_type === 'profile'
        ? `${cleanBase}/p/${encodeURIComponent(link.code)}`
        : (link.destination_url ?? ''),
      link.status,
      link.owner_client_name ?? '',
      link.scan_count,
      link.last_scan_at ?? '',
      link.created_at,
      link.activated_at ?? '',
      link.destination_type,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n') + '\n';
}
