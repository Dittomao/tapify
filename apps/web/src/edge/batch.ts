import { validateDestinationUrl, type QrLink } from '@tapify/core';
import type { QrRepository } from './repository';

export type BatchQrAction = 'disable' | 'enable' | 'assign' | 'assign_client';

export interface BatchQrRequest {
  ids: number[];
  action: BatchQrAction;
  destinationUrl?: string;
  label?: string;
  appendSerialToLabel?: boolean;
  clientId?: number | null;
}

export interface BatchQrResult {
  action: BatchQrAction;
  updatedIds: number[];
  skippedIds: number[];
  items: QrLink[];
}

export async function executeBatchQrAction(
  repo: QrRepository,
  rawBody: Record<string, unknown>,
  changedBy: string
): Promise<BatchQrResult> {
  const rawIds = Array.isArray(rawBody.ids) ? rawBody.ids : [];
  const ids = Array.from(
    new Set(
      rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );

  if (ids.length === 0) {
    throw new Error('Select at least one QR code.');
  }
  if (ids.length > 200) {
    throw new Error('Batch actions support up to 200 QR codes at a time.');
  }

  const action = rawBody.action;
  if (
    action !== 'disable' &&
    action !== 'enable' &&
    action !== 'assign' &&
    action !== 'assign_client'
  ) {
    throw new Error('Action must be disable, enable, assign, or assign_client.');
  }

  if (action === 'assign_client') {
    const rawClientId = rawBody.clientId;
    const clientId =
      rawClientId === null || rawClientId === '' || rawClientId === undefined
        ? null
        : Number(rawClientId);
    if (clientId !== null && (!Number.isInteger(clientId) || clientId <= 0)) {
      throw new Error('Select a valid client account.');
    }
    const items = await repo.assignQrsToClient(clientId, ids);
    const updatedSet = new Set(items.map((i) => i.id));
    return {
      action,
      updatedIds: items.map((i) => i.id),
      skippedIds: ids.filter((id) => !updatedSet.has(id)),
      items,
    };
  }

  let validatedUrl: string | undefined;
  let cleanLabel: string | undefined;
  const appendSerial = rawBody.appendSerialToLabel === true;

  if (action === 'assign') {
    const rawUrl = typeof rawBody.destinationUrl === 'string' ? rawBody.destinationUrl.trim() : '';
    const rawLabel = typeof rawBody.label === 'string' ? rawBody.label.trim() : '';

    if (!rawUrl && !rawLabel) {
      throw new Error('Provide a destination URL, a customer label, or both.');
    }

    if (rawUrl) {
      const check = validateDestinationUrl(rawUrl);
      if (!check.valid || !check.normalizedUrl) {
        throw new Error(check.error ?? 'Destination URL must be a valid https:// address.');
      }
      validatedUrl = check.normalizedUrl;
    }

    if (rawLabel) {
      cleanLabel = rawLabel.slice(0, 100);
    }
  }

  const updatedIds: number[] = [];
  const skippedIds: number[] = [];
  const items: QrLink[] = [];

  for (const id of ids) {
    const existing = await repo.getById(id);
    if (!existing) {
      skippedIds.push(id);
      continue;
    }

    try {
      if (action === 'disable') {
        /* A blank card has no destination to disable. Turning it into a
           disabled card would consume unassigned inventory that can no
           longer be re-enabled; leave it unassigned instead. */
        if (existing.status === 'unassigned') {
          skippedIds.push(id);
          continue;
        }
        const updated =
          existing.status === 'disabled'
            ? existing
            : await repo.updateStatus(id, 'disabled', changedBy);
        updatedIds.push(id);
        items.push(updated);
      } else if (action === 'enable') {
        if (!existing.destination_url) {
          skippedIds.push(id);
          continue;
        }
        const updated =
          existing.status === 'active'
            ? existing
            : await repo.updateStatus(id, 'active', changedBy);
        updatedIds.push(id);
        items.push(updated);
      } else {
        const nextLabel =
          cleanLabel !== undefined
            ? appendSerial && existing.serial
              ? `${cleanLabel} — ${existing.serial}`
              : cleanLabel
            : undefined;
        const updated = await repo.updateQr(
          id,
          {
            ...(validatedUrl !== undefined ? { destinationUrl: validatedUrl } : {}),
            ...(nextLabel !== undefined ? { label: nextLabel } : {}),
          },
          changedBy
        );
        updatedIds.push(id);
        items.push(updated);
      }
    } catch {
      skippedIds.push(id);
    }
  }

  return {
    action,
    updatedIds,
    skippedIds,
    items,
  };
}
