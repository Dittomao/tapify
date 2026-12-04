import type { ClientAccountSummary, ClientStatus, QrLink, QrRequestRecord } from '@tapify/core';
import {
  AdminAuthManager,
  hashPasswordPbkdf2,
  verifyPasswordPbkdf2,
} from './auth';
import type { QrRepository } from './repository';

export type UnifiedLoginResult =
  | {
      ok: true;
      role: 'admin';
      email: string;
      token: string;
    }
  | {
      ok: true;
      role: 'client';
      email: string;
      clientId: number;
      clientName: string;
      token: string;
    }
  | {
      ok: false;
      suspended: boolean;
    };

export async function authenticateUnifiedLogin(
  repo: QrRepository,
  auth: AdminAuthManager,
  email: string,
  password: string
): Promise<UnifiedLoginResult> {
  // 1. Main administrator credentials always checked first
  const adminRes = await auth.verifyLogin(email, password);
  if (adminRes.ok && adminRes.token && adminRes.email) {
    return {
      ok: true,
      role: 'admin',
      email: adminRes.email,
      token: adminRes.token,
    };
  }

  // 2. Client account credentials stored with PBKDF2-SHA256 in D1 / store
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    return { ok: false, suspended: false };
  }

  const client = await repo.getClientAuthByEmail(normalizedEmail);
  if (!client) {
    return { ok: false, suspended: false };
  }

  const matches = await verifyPasswordPbkdf2(password, client.password_hash);
  if (!matches) {
    return { ok: false, suspended: false };
  }

  if (client.status !== 'active') {
    return { ok: false, suspended: true };
  }

  const token = await auth.issueClientToken({
    id: client.id,
    email: client.email,
    name: client.name,
    sessionVersion: Number.isInteger(client.session_version) ? client.session_version : 1,
  });

  return {
    ok: true,
    role: 'client',
    email: client.email,
    clientId: client.id,
    clientName: client.name,
    token,
  };
}

export async function createClientAccountWithOptionalBatch(
  repo: QrRepository,
  body: Record<string, unknown>
): Promise<{ client: ClientAccountSummary; assignedQrs: QrLink[] }> {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const notes = typeof body.notes === 'string' ? body.notes : null;

  if (!name) {
    throw new Error('Enter a client or business name.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address for the client.');
  }
  if (password.length < 8) {
    throw new Error('Client password must be at least 8 characters long.');
  }

  const passwordHash = await hashPasswordPbkdf2(password);
  const client = await repo.createClient({ name, email, passwordHash, notes });

  let assignedQrs: QrLink[] = [];

  const initialQrIds = Array.isArray(body.initialQrIds)
    ? body.initialQrIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  const initialGenerateCount =
    body.initialGenerateCount !== undefined && body.initialGenerateCount !== ''
      ? Math.floor(Number(body.initialGenerateCount))
      : 0;

  if (initialQrIds.length > 0) {
    assignedQrs = await repo.assignQrsToClient(client.id, initialQrIds);
  } else if (initialGenerateCount > 0) {
    if (initialGenerateCount > 100) {
      throw new Error('Initial batch generation supports up to 100 QR codes at once.');
    }
    const serialPrefix =
      typeof body.serialPrefix === 'string' && body.serialPrefix.trim()
        ? body.serialPrefix.trim()
        : undefined;
    const labelPrefix =
      typeof body.labelPrefix === 'string' && body.labelPrefix.trim()
        ? body.labelPrefix.trim()
        : client.name;
    assignedQrs = await repo.createBulk({
      count: initialGenerateCount,
      serialPrefix,
      startSequence: 1,
      labelPrefix,
      ownerClientId: client.id,
    });
  }

  const refreshed = (await repo.getClientById(client.id)) ?? client;
  return { client: refreshed, assignedQrs };
}

export async function updateClientAccount(
  repo: QrRepository,
  clientId: number,
  body: Record<string, unknown>
): Promise<ClientAccountSummary> {
  let passwordHash: string | undefined;
  if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
    if (body.newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    passwordHash = await hashPasswordPbkdf2(body.newPassword);
  }

  let status: ClientStatus | undefined;
  if (body.status !== undefined) {
    if (body.status !== 'active' && body.status !== 'disabled') {
      throw new Error('Client status must be active or disabled.');
    }
    status = body.status;
  }

  return repo.updateClient(clientId, {
    ...(body.name !== undefined ? { name: String(body.name ?? '') } : {}),
    ...(body.email !== undefined ? { email: String(body.email ?? '') } : {}),
    ...(body.notes !== undefined ? { notes: body.notes === null ? null : String(body.notes) } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(passwordHash !== undefined ? { passwordHash } : {}),
  });
}

export async function assignClientQrsAction(
  repo: QrRepository,
  clientId: number,
  body: Record<string, unknown>
): Promise<{ client: ClientAccountSummary; assignedQrs: QrLink[] }> {
  const client = await repo.getClientById(clientId);
  if (!client) {
    throw new Error('Client account not found.');
  }

  const mode = typeof body.mode === 'string' ? body.mode : 'ids';
  let assignedQrs: QrLink[] = [];

  if (mode === 'generate') {
    const count = Math.floor(Number(body.count));
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error('Generate count must be between 1 and 100.');
    }
    const serialPrefix =
      typeof body.serialPrefix === 'string' && body.serialPrefix.trim()
        ? body.serialPrefix.trim()
        : undefined;
    const labelPrefix =
      typeof body.labelPrefix === 'string' && body.labelPrefix.trim()
        ? body.labelPrefix.trim()
        : client.name;
    assignedQrs = await repo.createBulk({
      count,
      serialPrefix,
      startSequence: 1,
      labelPrefix,
      ownerClientId: clientId,
    });
  } else if (mode === 'auto_inventory') {
    const count = Math.floor(Number(body.count));
    if (!Number.isInteger(count) || count < 1 || count > 200) {
      throw new Error('Select a quantity between 1 and 200.');
    }
    const available = await repo.listLinks({ status: 'unassigned', ownerClientId: 'unowned' });
    if (available.length < count) {
      throw new Error(
        `Only ${available.length} unowned unassigned QR code${available.length === 1 ? '' : 's'} available in inventory.`
      );
    }
    const ids = available.slice(0, count).map((l) => l.id);
    assignedQrs = await repo.assignQrsToClient(clientId, ids);
  } else {
    const rawIds = Array.isArray(body.qrIds) ? body.qrIds : [];
    const ids = rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) {
      throw new Error('Select at least one QR code to assign.');
    }
    assignedQrs = await repo.assignQrsToClient(clientId, ids);
  }

  const refreshed = (await repo.getClientById(clientId)) ?? client;
  return { client: refreshed, assignedQrs };
}

export async function reviewQrRequestAction(
  repo: QrRepository,
  requestId: number,
  body: Record<string, unknown>,
  reviewedBy: string
): Promise<{ request: QrRequestRecord; assignedQrs: QrLink[] }> {
  const action = body.action;
  if (action !== 'approve' && action !== 'reject') {
    throw new Error('Action must be approve or reject.');
  }

  const approvedCount =
    body.approvedCount !== undefined && body.approvedCount !== '' && body.approvedCount !== null
      ? Math.floor(Number(body.approvedCount))
      : undefined;
  const fulfillMode = body.fulfillMode === 'existing' ? 'existing' : 'generate';

  return repo.reviewQrRequest(
    requestId,
    {
      action,
      approvedCount,
      fulfillMode,
      serialPrefix: typeof body.serialPrefix === 'string' ? body.serialPrefix : undefined,
      labelPrefix: typeof body.labelPrefix === 'string' ? body.labelPrefix : undefined,
      adminNote: typeof body.adminNote === 'string' ? body.adminNote : null,
    },
    reviewedBy
  );
}
