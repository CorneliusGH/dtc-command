'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useId, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';

export type FilterField = { name: string; label: string; options: Array<{ value: string; label: string }> };
type FilterBarProps = {
  fields: FilterField[];
  search?: { name: string; label: string };
  /** Calendar-day filters (YYYY-MM-DD in the URL), for example a from and a to date. */
  dates?: Array<{ name: string; label: string }>;
  /** Parameters to drop whenever a filter changes, for example the page number. */
  resets?: string[];
  anchor?: string;
};

/** One row of filters above a table. The state lives in the URL, so a filtered view can be linked. */
export function FilterBar({ fields, search, dates = [], resets = [], anchor }: FilterBarProps) {
  const uid = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    for (const r of resets) next.delete(r);
    const qs = next.toString();
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ''}${anchor ? `#${anchor}` : ''}`, { scroll: false }));
  }
  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (search) set(search.name, String(new FormData(event.currentTarget).get(search.name) ?? '').trim());
  }
  const active = fields.some((f) => params.get(f.name)) || dates.some((d) => params.get(d.name)) || (search ? !!params.get(search.name) : false);
  const control = 'min-h-8 rounded-sm border border-line-strong bg-surface px-2 text-sm text-ink';

  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2" aria-busy={pending}>
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={`${uid}-${f.name}`} className="mb-0.5 block text-xs font-medium text-ink-2">
            {f.label}
          </label>
          <select id={`${uid}-${f.name}`} value={params.get(f.name) ?? ''} onChange={(e) => set(f.name, e.target.value)} className={control}>
            <option value="">All</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      {dates.map((d) => (
        <div key={d.name}>
          <label htmlFor={`${uid}-${d.name}`} className="mb-0.5 block text-xs font-medium text-ink-2">
            {d.label}
          </label>
          <input id={`${uid}-${d.name}`} type="date" value={params.get(d.name) ?? ''} onChange={(e) => set(d.name, e.target.value)} className={control} />
        </div>
      ))}
      {search ? (
        <form onSubmit={onSearch} role="search">
          <label htmlFor={`${uid}-q`} className="mb-0.5 block text-xs font-medium text-ink-2">
            {search.label}
          </label>
          <input id={`${uid}-q`} name={search.name} type="search" defaultValue={params.get(search.name) ?? ''} className={`${control} w-44`} />
        </form>
      ) : null}
      {active ? (
        <Button variant="ghost" size="sm" onClick={() => startTransition(() => router.replace(`${pathname}${anchor ? `#${anchor}` : ''}`, { scroll: false }))}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
