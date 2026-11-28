import type { QrStatus } from '@tapify/core';

const STATUS_META: Record<QrStatus, { label: string; className: string }> = {
  active: {
    label: 'Active',
    className: 'text-emerald-700 font-medium',
  },
  unassigned: {
    label: 'Unassigned',
    className: 'text-amber-700 font-medium',
  },
  disabled: {
    label: 'Disabled',
    className: 'text-slate-500 font-medium',
  },
};

export function StatusText({ status }: { status: QrStatus }) {
  const meta = STATUS_META[status];
  return <span className={`text-xs whitespace-nowrap ${meta.className}`}>{meta.label}</span>;
}
