import type { QrBatchGroup, QrLink, QrStatus } from './types';

export type QrSortKey =
  | 'created_desc'
  | 'created_asc'
  | 'scans_desc'
  | 'scans_asc'
  | 'last_scan_desc'
  | 'client_asc'
  | 'destination_asc'
  | 'code_asc'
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
  label?: string;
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
 * Extracts the batch prefix from a legacy serial like "TPF-0005" -> "TPF".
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

/**
 * Returns the canonical batch key for a QR code: prefers its explicit `batch_id`,
 * falling back to legacy serial prefix only when no `batch_id` is recorded.
 */
export function extractBatchKey(link: Pick<QrLink, 'batch_id' | 'serial'>): string | null {
  const bid = link.batch_id?.trim();
  if (bid) return bid;
  return extractSerialPrefix(link.serial);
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

function toSortedFacets(
  counts: Map<string, number>,
  labels?: Map<string, string>
): CatalogFacetOption[] {
  return Array.from(counts.entries())
    .map(([value, count]) => {
      const label = labels?.get(value);
      return label ? { value, count, label } : { value, count };
    })
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/**
 * Computes client, destination domain, and batch facets from the full QR catalog.
 */
export function collectCatalogFacets(links: readonly QrLink[]): QrCatalogFacets {
  const clients = new Map<string, number>();
  const domains = new Map<string, number>();
  const batches = new Map<string, number>();
  const batchLabels = new Map<string, string>();

  for (const link of links) {
    const client = extractClientGroup(link);
    if (client) clients.set(client, (clients.get(client) ?? 0) + 1);

    const host = extractDestinationHost(link.destination_url);
    if (link.destination_type === 'profile') {
      domains.set('__profile__', (domains.get('__profile__') ?? 0) + 1);
    } else if (host) {
      domains.set(host, (domains.get(host) ?? 0) + 1);
    }

    const batchKey = extractBatchKey(link);
    if (batchKey) {
      batches.set(batchKey, (batches.get(batchKey) ?? 0) + 1);
      if (link.batch_id && link.batch_name && !batchLabels.has(batchKey)) {
        batchLabels.set(batchKey, `${link.batch_name} (${link.batch_id})`);
      }
    }
  }

  return {
    clients: toSortedFacets(clients),
    domains: toSortedFacets(domains),
    batches: toSortedFacets(batches, batchLabels),
  };
}

/**
 * Groups QR links into first-class bulk batches (by `batch_id`), plus an optional
 * "Single Cards" group for individually generated QRs. Batches are sorted newest first.
 */
export function groupQrsByBatch(links: readonly QrLink[]): QrBatchGroup[] {
  const byBatch = new Map<string, QrLink[]>();
  const singles: QrLink[] = [];

  for (const link of links) {
    const bid = link.batch_id?.trim();
    if (bid) {
      const bucket = byBatch.get(bid);
      if (bucket) bucket.push(link);
      else byBatch.set(bid, [link]);
    } else {
      singles.push(link);
    }
  }

  const buildGroup = (batchId: string | null, items: QrLink[]): QrBatchGroup => {
    let activeCount = 0;
    let unassignedCount = 0;
    let disabledCount = 0;
    let totalScans = 0;
    let newestCreatedAt = items[0]?.created_at ?? '';
    let firstName: string | null = null;
    const ownerIds = new Set<number | null>();
    let firstOwnerId: number | null = null;
    let firstOwnerName: string | null = null;

    for (const item of items) {
      if (item.status === 'active') activeCount += 1;
      else if (item.status === 'unassigned') unassignedCount += 1;
      else disabledCount += 1;
      totalScans += item.scan_count;
      if (item.created_at > newestCreatedAt) newestCreatedAt = item.created_at;
      if (!firstName && item.batch_name) firstName = item.batch_name;
      const oid = item.owner_client_id ?? null;
      ownerIds.add(oid);
      if (oid !== null && firstOwnerId === null) {
        firstOwnerId = oid;
        firstOwnerName = item.owner_client_name ?? null;
      }
    }

    const mixedOwners = ownerIds.size > 1;
    const ownerClientId = !mixedOwners ? firstOwnerId : null;
    const ownerClientName = !mixedOwners ? firstOwnerName : null;

    return {
      batchId,
      batchName:
        batchId === null
          ? 'Individual QR Cards'
          : (firstName ?? `Batch ${batchId}`),
      items,
      totalCount: items.length,
      activeCount,
      unassignedCount,
      disabledCount,
      totalScans,
      createdAt: newestCreatedAt,
      ownerClientId,
      ownerClientName,
      mixedOwners,
    };
  };

  const groups: QrBatchGroup[] = [];
  for (const [bid, items] of byBatch.entries()) {
    groups.push(buildGroup(bid, items));
  }
  groups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (singles.length > 0) {
    groups.push(buildGroup(null, singles));
  }

  return groups;
}

/**
 * Filters and sorts QR links across all searchable parameters:
 * QR ID (code), batch ID/name, card name (label), assigned client, destination URL/host, status, and legacy serial.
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
      if (domain === '__profile__') {
        if (link.destination_type !== 'profile') return false;
      } else if (domain === '__none__') {
        if (linkHost !== null || link.destination_type === 'profile') return false;
      } else if (linkHost !== domain) {
        return false;
      }
    }

    if (batch) {
      if (batch === '__single__') {
        if (link.batch_id) return false;
      } else {
        const linkBatch = extractBatchKey(link);
        if (linkBatch !== batch) return false;
      }
    }

    if (q) {
      const haystack = [
        String(link.id),
        link.code,
        link.serial ?? '',
        link.batch_id ?? '',
        link.batch_name ?? '',
        link.label ?? '',
        link.owner_client_name ?? '',
        link.destination_url ?? '',
        link.destination_type === 'profile' ? `profile page /p/${link.code}` : '',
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
        const destinationOf = (link: QrLink) =>
          link.destination_type === 'profile'
            ? `/p/${link.code}`
            : (link.destination_url ?? '\uffff');
        const aDest = destinationOf(a).toLowerCase();
        const bDest = destinationOf(b).toLowerCase();
        return aDest.localeCompare(bDest) || a.id - b.id;
      }
      case 'code_asc':
        return a.code.localeCompare(b.code) || a.id - b.id;
      case 'serial_asc': {
        const aSerial = (a.serial ?? a.code).toLowerCase();
        const bSerial = (b.serial ?? b.code).toLowerCase();
        return aSerial.localeCompare(bSerial) || a.code.localeCompare(b.code);
      }
      case 'created_desc':
      default:
        return b.created_at.localeCompare(a.created_at) || b.id - a.id;
    }
  });

  return sorted;
}
