import type { ReactNode } from 'react';

/** A dense label and value grid for a record's profile. */
export function KeyValues({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-ink-3">{item.label}</dt>
          <dd className="text-sm text-ink tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
