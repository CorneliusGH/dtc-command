import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';

type StatTileProps = {
  label: string;
  /** Already formatted by lib/format.ts or lib/dates.ts. Never a literal typed into a screen. */
  value: string;
  /** One quiet line under the figure: the comparison, the target, the period. */
  sub?: ReactNode;
  /** Register ID this figure rests on (ASM-11), shown as a chip with the entry as its tooltip. */
  cite?: { id: string; title: string };
};

export function StatTile({ label, value, sub, cite }: StatTileProps) {
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">{label}</p>
        {cite ? (
          <Badge mono title={cite.title}>
            {cite.id}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 font-display text-figure font-semibold text-ink tabular-nums">{value}</p>
      {sub ? <p className="mt-0.5 text-sm text-ink-2">{sub}</p> : null}
    </div>
  );
}
