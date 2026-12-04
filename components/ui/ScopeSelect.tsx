'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useId, useTransition } from 'react';

type ScopeSelectProps = {
  /** The search parameter this select writes. */
  name: string;
  label: string;
  /** The scope in force, resolved on the server (a default counts). */
  value: string;
  options: Array<{ value: string; label: string }>;
  /** Other parameters to drop when this one changes, for example a person when the region changes. */
  resets?: string[];
};

/** A scope selector for a page: region, person. The choice lives in the URL, so a view can be linked. */
export function ScopeSelect({ name, label, value, options, resets = [] }: ScopeSelectProps) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs font-medium whitespace-nowrap text-ink-2">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={pending}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          next.set(name, event.target.value);
          for (const r of resets) next.delete(r);
          startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
        }}
        className="min-h-8 max-w-56 min-w-0 rounded-sm border border-line-strong bg-surface px-2 text-sm text-ink disabled:opacity-60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
