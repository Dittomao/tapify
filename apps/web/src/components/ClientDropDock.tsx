import React, { useState } from 'react';
import { ArrowDownToLine, Check, UserPlus, Users } from 'lucide-react';
import type { ClientAccountSummary } from '@tapify/core';
import { Link } from '../lib/router';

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
  title = 'Assign to Client Credential',
  subtitle = 'Drag a batch or QR card and drop it directly onto a client below.',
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
    <section
      aria-label="Client credential drop targets"
      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-slate-500 shrink-0" />
            <span>{title}</span>
          </h3>
          <p
            className={`text-xs mt-0.5 leading-relaxed min-h-[2.25rem] ${
              activeDrag ? 'text-blue-700 font-medium' : 'text-slate-500'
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
          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
        >
          Manage
        </Link>
      </div>

      {activeClients.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-md p-4 text-center space-y-2.5 bg-slate-50/50">
          <p className="text-xs text-slate-600">
            No active client credentials yet. Create a client login to drag-and-drop QR batches
            directly to their portal.
          </p>
          <Link
            to="/admin/clients"
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[36px] text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Create Client Credential
          </Link>
        </div>
      ) : (
        <ul className="space-y-2" role="list">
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
                className={`rounded-md border p-3 transition-all ${
                  isOver
                    ? 'border-blue-600 border-dashed bg-blue-50/80 ring-2 ring-blue-600/20'
                    : activeDrag
                      ? 'border-dashed border-slate-300 bg-slate-50/60 hover:border-blue-400'
                      : isJustAssigned
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{client.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {client.email}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {client.qr_count} {client.qr_count === 1 ? 'QR' : 'QRs'}
                    </span>

                    {isOver ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 whitespace-nowrap">
                        <ArrowDownToLine className="w-3.5 h-3.5" />
                        Drop here
                      </span>
                    ) : isJustAssigned ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        Assigned
                      </span>
                    ) : hasQuickAssign && quickAssignPayload ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onAssignToClient(client, quickAssignPayload)}
                        className="px-2.5 min-h-[32px] text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                        aria-label={`Assign ${quickAssignPayload.label} to ${client.name}`}
                      >
                        {isBusy ? 'Assigning…' : 'Assign'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isOver && activeDrag && (
                  <p className="mt-2 pt-2 border-t border-blue-200/80 text-[11px] font-medium text-blue-800">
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
