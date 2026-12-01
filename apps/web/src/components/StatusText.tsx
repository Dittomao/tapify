import type { QrStatus } from '@tapify/core';
import { Badge, type BadgeTone } from './ui/Badge';

const STATUS_META: Record<QrStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'positive' },
  unassigned: { label: 'Unassigned', tone: 'warning' },
  disabled: { label: 'Disabled', tone: 'neutral' },
};

export function StatusText({ status }: { status: QrStatus }) {
  const meta = STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}
