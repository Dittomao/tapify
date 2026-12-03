import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, Check, UserPlus, Users } from 'lucide-react';
import type { ClientAccountSummary } from '@tapify/core';
import { Link } from '../lib/router';
import { buttonClass } from './ui/Button';
import { cn } from '../lib/cn';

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

  useEffect(() => {
    if (!activeDrag) setOverClientId(null);
  }, [activeDrag]);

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
      className={cn(
        'ios-drop-dock overflow-hidden rounded-card border',
        activeDrag
          ? 'ui-glass border-accent/45 outline outline-2 outline-accent/35'
          : 'ui-group'
      )}
      data-active-drag={activeDrag ? 'true' : undefined}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
            <Users className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <p
            className={cn(
              'mt-1 min-h-[2.25rem] text-[12px] leading-5',
              activeDrag ? 'font-medium text-accent' : 'text-muted'
            )}
            aria-live="polite"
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
          className="inline-flex min-h-11 shrink-0 items-center text-[12px] font-medium text-accent hover:underline"
        >
          Manage
        </Link>
      </div>

      {activeClients.length === 0 ? (
        <div className="mx-4 mb-4 mt-2 flex flex-col items-center gap-3 rounded-control border border-dashed border-line-strong bg-raised px-4 py-5 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-neutral-soft text-muted">
            <Users className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-ink">No client credentials yet</p>
            <p className="mx-auto mt-0.5 max-w-[36ch] text-[12px] leading-5 text-muted">
              Create a client login to assign QR batches to their portal.
            </p>
          </div>
          <Link
            to="/admin/clients"
            className={buttonClass({
              variant: 'primary',
              size: 'sm',
              className: 'min-h-11 px-4 sm:min-h-9',
            })}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Create client
          </Link>
        </div>
      ) : (
        <ul className="space-y-2 p-3 pt-2" role="list">
          {activeClients.map((client) => {
            const isOver = overClientId === client.id;
            const isBusy = assigningClientId === client.id;
            const isJustAssigned = recentlyAssignedClientId === client.id;
            const hasQuickAssign = Boolean(quickAssignPayload && quickAssignPayload.qrIds.length > 0);

            return (
              <li
                key={client.id}
                data-client-dropzone={client.id}
                data-over={isOver ? 'true' : undefined}
                data-active-drag={activeDrag ? 'true' : undefined}
                onDragOver={(e) => handleDragOver(e, client.id)}
                onDragEnter={(e) => handleDragOver(e, client.id)}
                onDragLeave={(e) => handleDragLeave(e, client.id)}
                onDrop={(e) => handleDrop(e, client)}
                className={cn(
                  'min-h-[64px] rounded-control border px-3 py-2.5 transition-colors duration-[var(--motion-hover,120ms)]',
                  isOver
                    ? 'border-accent bg-accent-soft'
                    : activeDrag
                      ? 'border-dashed border-line-strong bg-raised'
                      : isJustAssigned
                        ? 'border-positive/40 bg-positive-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                )}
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
                      <span className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-accent">
                        <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                        Drop here
                      </span>
                    ) : isJustAssigned ? (
                      <span className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-positive">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Assigned
                      </span>
                    ) : hasQuickAssign && quickAssignPayload ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onAssignToClient(client, quickAssignPayload)}
                        className={buttonClass({
                          variant: 'secondary',
                          size: 'sm',
                          className: 'min-h-11 px-3 sm:min-h-8',
                        })}
                        aria-label={`Assign ${quickAssignPayload.label} to ${client.name}`}
                      >
                        {isBusy ? 'Assigning…' : 'Assign'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isOver && activeDrag ? (
                  <p className="mt-2 border-t border-accent/25 pt-2 text-[11px] font-medium text-accent-ink">
                    Release to assign {activeDrag.qrIds.length}{' '}
                    {activeDrag.qrIds.length === 1 ? 'QR code' : 'QR codes'} to {client.name}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
