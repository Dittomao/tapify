import React, { useState } from 'react';
import { ArrowDownToLine, Check, UserPlus, Users } from 'lucide-react';
import type { ClientAccountSummary } from '@tapify/core';
import { Link } from '../lib/router';
import { buttonClass } from './ui/Button';

export const QR_DRAG_MIME = 'application/x-tapify-qr-batch';

export interface QrDragPayload {
  qrIds: number[];
  label: string;
}

export function serializeQrDrag(e: React.DragEvent, payload: QrDragPayload): void {
  const json = JSON.stringify(payload);
  e.dataTransfer.setData(QR_DRAG_MIME, json);
  e.dataTransfer.setData('text/plain', json);
  e.dataTransfer.effectAllowed = 'move';
}

export function readQrDrag(e: React.DragEvent): QrDragPayload | null {
  const raw = e.dataTransfer.getData(QR_DRAG_MIME) || e.dataTransfer.getData('text/plain');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<QrDragPayload>;
    if (!Array.isArray(parsed.qrIds)) return null;
    const ids = parsed.qrIds.filter((n): n is number => Number.isInteger(n) && n > 0);
    if (ids.length === 0) return null;
    return {
      qrIds: ids,
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label : `${ids.length} QR codes`,
    };
  } catch {
    return null;
  }
}

interface ClientDropDockProps {
  clients: ClientAccountSummary[];
  activeDrag: QrDragPayload | null;
  /** Default batch/selection available for one-click fallback assignment on touch/mobile */
  quickAssignPayload?: QrDragPayload | null;
  assigningClientId: number | null;
  recentlyAssignedClientId?: number | null;
  onAssignToClient: (client: ClientAccountSummary, payload: QrDragPayload) => void | Promise<void>;
  title?: string;
  subtitle?: string;
}

export function ClientDropDock({
  clients,
  activeDrag,
  quickAssignPayload,
  assigningClientId,
  recentlyAssignedClientId,
  onAssignToClient,
  title = 'Assign to client',
  subtitle = 'Drag a batch or card and drop it on a client below.',
}: ClientDropDockProps) {
  const [overClientId, setOverClientId] = useState<number | null>(null);

  const activeClients = clients.filter((c) => c.status === 'active');

  const handleDragOver = (e: React.DragEvent, clientId: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overClientId !== clientId) {
      setOverClientId(clientId);
    }
  };

  const handleDragLeave = (e: React.DragEvent, clientId: number) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (overClientId === clientId) {
      setOverClientId(null);
    }
  };

  const handleDrop = (e: React.DragEvent, client: ClientAccountSummary) => {
    e.preventDefault();
    setOverClientId(null);
    const payload = readQrDrag(e) ?? activeDrag;
    if (!payload || payload.qrIds.length === 0) return;
    void onAssignToClient(client, payload);
  };

  return (
    <section aria-label="Client credential drop targets" className="panel p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Users className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <p
            className={`mt-1 min-h-[2.25rem] text-[12px] leading-5 ${
              activeDrag ? 'font-medium text-accent' : 'text-muted'
            }`}
          >
            {activeDrag
              ? `Dragging ${activeDrag.label} (${activeDrag.qrIds.length} ${
                  activeDrag.qrIds.length === 1 ? 'QR' : 'QRs'
                }) — drop on a client below`
              : subtitle}
          </p>
        </div>
        <Link
          to="/admin/clients"
          className="shrink-0 text-[12px] font-medium text-accent hover:underline"
        >
          Manage
        </Link>
      </div>

      {activeClients.length === 0 ? (
        <div className="mt-3 space-y-2.5 rounded-card border border-dashed border-line-strong bg-raised p-4 text-center">
          <p className="text-[12px] leading-5 text-muted">
            No active client credentials yet. Create a client login to assign QR batches to their
            portal.
          </p>
          <Link to="/admin/clients" className={buttonClass({ variant: 'primary', size: 'sm' })}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Create client
          </Link>
        </div>
      ) : (
        <ul className="mt-3 space-y-2" role="list">
          {activeClients.map((client) => {
            const isOver = overClientId === client.id;
            const isBusy = assigningClientId === client.id;
            const isJustAssigned = recentlyAssignedClientId === client.id;
            const hasQuickAssign = Boolean(quickAssignPayload && quickAssignPayload.qrIds.length > 0);

            return (
              <li
                key={client.id}
                data-client-dropzone={client.id}
                onDragOver={(e) => handleDragOver(e, client.id)}
                onDragEnter={(e) => handleDragOver(e, client.id)}
                onDragLeave={(e) => handleDragLeave(e, client.id)}
                onDrop={(e) => handleDrop(e, client)}
                className={`rounded-control border p-3 transition-colors ${
                  isOver
                    ? 'border-dashed border-accent bg-accent-soft'
                    : activeDrag
                      ? 'border-dashed border-line-strong bg-raised hover:border-accent'
                      : isJustAssigned
                        ? 'border-positive/40 bg-positive-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">{client.name}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                      {client.email}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="whitespace-nowrap font-mono text-[11px] text-muted tabular-nums">
                      {client.qr_count} {client.qr_count === 1 ? 'QR' : 'QRs'}
                    </span>

                    {isOver ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-accent">
                        <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                        Drop here
                      </span>
                    ) : isJustAssigned ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-positive">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Assigned
                      </span>
                    ) : hasQuickAssign && quickAssignPayload ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onAssignToClient(client, quickAssignPayload)}
                        className={buttonClass({ variant: 'secondary', size: 'sm', className: 'min-h-11 sm:min-h-8' })}
                        aria-label={`Assign ${quickAssignPayload.label} to ${client.name}`}
                      >
                        {isBusy ? 'Assigning…' : 'Assign'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isOver && activeDrag && (
                  <p className="mt-2 border-t border-line pt-2 text-[11px] font-medium text-accent-ink">
                    Release to assign {activeDrag.qrIds.length}{' '}
                    {activeDrag.qrIds.length === 1 ? 'QR code' : 'QR codes'} to {client.name}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
