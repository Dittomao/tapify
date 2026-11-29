import type { QrLink, QrStatus } from './types';

export type QrSortKey =
  | 'created_desc'
  | 'created_asc'
  | 'scans_desc'
  | 'scans_asc'
  | 'last_scan_desc'
  | 'client_asc'
  | 'destination_asc'
  | 'serial_asc';

export interface QrCatalogQuery {
  q?: string;
  status?: QrStatus | 'all';
  client?: string;
  domain?: string;
  batch?: string;
  sortBy?: QrSortKey;
}

export interface CatalogFacetOption {
  value: string;
  count: number;
}

export interface QrCatalogFacets {
  clients: CatalogFacetOption[];
  domains: CatalogFacetOption[];
  batches: CatalogFacetOption[];
}

/**
 * Extracts the normalized destination domain (without leading "www.") from an https:// URL.
 */
export function extractDestinationHost(destinationUrl: string | null | undefined): string | null {
  if (!destinationUrl) return null;
  try {
    const host = new URL(destinationUrl).hostname.toLowerCase();
    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return null;
  }
}

/**
 * Extracts the batch prefix from a serial like "TPF-0005" -> "TPF".
 */
export function extractSerialPrefix(serial: string | null | undefined): string | null {
  if (!serial) return null;
  const trimmed = serial.trim();
  if (!trimmed) return null;
  const dashIdx = trimmed.indexOf('-');
  if (dashIdx > 0) {
    return trimmed.slice(0, dashIdx).toUpperCase();
  }
  const letters = trimmed.match(/^[A-Za-z]+/);
  return letters?.[0] ? letters[0].toUpperCase() : null;
}

const GENERIC_BATCH_LABEL = /^(batch|print batch)\s*#?\d*/i;

/**
 * Extracts a customer / assigned client name from the card label.
 * For example: "Sharma Dental — Front Desk" -> "Sharma Dental".
 */
export function extractClientGroup(link: Pick<QrLink, 'label'>): string | null {
  const raw = link.label?.trim();
  if (!raw) return null;
  const split = raw.split(/\s*(?:—|–|\||:| - )\s*/);
  const head = split[0]?.trim() ?? '';
  if (!head || GENERIC_BATCH_LABEL.test(head)) return null;
  return head;
}

function toSortedFacets(counts: Map<string, number>): CatalogFacetOption[] {
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/**
 * Computes client, destination domain, and serial batch facets from the full QR catalog.
 */
export function collectCatalogFacets(links: readonly QrLink[]): QrCatalogFacets {
  const clients = new Map<string, number>();
  const domains = new Map<string, number>();
  const batches = new Map<string, number>();

  for (const link of links) {
    const client = extractClientGroup(link);
    if (client) clients.set(client, (clients.get(client) ?? 0) + 1);

    const host = extractDestinationHost(link.destination_url);
    if (host) domains.set(host, (domains.get(host) ?? 0) + 1);

    const batch = extractSerialPrefix(link.serial);
    if (batch) batches.set(batch, (batches.get(batch) ?? 0) + 1);
  }

  return {
    clients: toSortedFacets(clients),
    domains: toSortedFacets(domains),
    batches: toSortedFacets(batches),
  };
}

/**
 * Filters and sorts QR links across all searchable parameters:
 * code, serial, customer/label, destination URL, destination host, status, and numeric ID.
 */
export function filterAndSortQrs(links: readonly QrLink[], query: QrCatalogQuery = {}): QrLink[] {
  const q = query.q?.trim().toLowerCase() ?? '';
  const status = query.status && query.status !== 'all' ? query.status : null;
  const client = query.client && query.client !== 'all' ? query.client : null;
  const domain = query.domain && query.domain !== 'all' ? query.domain : null;
  const batch = query.batch && query.batch !== 'all' ? query.batch : null;
  const sortBy: QrSortKey = query.sortBy ?? 'created_desc';

  const filtered = links.filter((link) => {
    if (status && link.status !== status) return false;

    if (client) {
      const linkClient = extractClientGroup(link);
      if (client === '__unlabeled__') {
        if (linkClient !== null) return false;
      } else if (linkClient !== client) {
        return false;
      }
    }

    if (domain) {
      const linkHost = extractDestinationHost(link.destination_url);
      if (domain === '__none__') {
        if (linkHost !== null) return false;
      } else if (linkHost !== domain) {
        return false;
      }
    }

    if (batch) {
      const linkBatch = extractSerialPrefix(link.serial);
      if (linkBatch !== batch) return false;
    }

    if (q) {
      const haystack = [
        String(link.id),
        link.code,
        link.serial ?? '',
        link.label ?? '',
        link.destination_url ?? '',
        extractDestinationHost(link.destination_url) ?? '',
        extractClientGroup(link) ?? '',
        link.status,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'created_asc':
        return a.created_at.localeCompare(b.created_at) || a.id - b.id;
      case 'scans_desc':
        return b.scan_count - a.scan_count || b.id - a.id;
      case 'scans_asc':
        return a.scan_count - b.scan_count || a.id - b.id;
      case 'last_scan_desc': {
        const aTime = a.last_scan_at ?? '';
        const bTime = b.last_scan_at ?? '';
        if (aTime === bTime) return b.scan_count - a.scan_count || b.id - a.id;
        return bTime.localeCompare(aTime);
      }
      case 'client_asc': {
        const aLabel = (a.label ?? '\uffff').toLowerCase();
        const bLabel = (b.label ?? '\uffff').toLowerCase();
        return aLabel.localeCompare(bLabel) || a.id - b.id;
      }
      case 'destination_asc': {
        const aDest = (a.destination_url ?? '\uffff').toLowerCase();
        const bDest = (b.destination_url ?? '\uffff').toLowerCase();
        return aDest.localeCompare(bDest) || a.id - b.id;
      }
      case 'serial_asc': {
        const aSerial = (a.serial ?? '\uffff').toLowerCase();
        const bSerial = (b.serial ?? '\uffff').toLowerCase();
        return aSerial.localeCompare(bSerial) || a.code.localeCompare(b.code);
      }
      case 'created_desc':
      default:
        return b.created_at.localeCompare(a.created_at) || b.id - a.id;
    }
  });

  return sorted;
}
