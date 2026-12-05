'use client';

import { useId, useTransition } from 'react';

type PersonaOption = { id: string; name: string; label: string };

type PersonaSwitcherProps = {
  personas: PersonaOption[];
  current: string;
  /** Server action: sets the cookie, writes the AuditEvent, goes to the persona's home. */
  onSwitch: (id: string) => Promise<void>;
};

export function PersonaSwitcher({ personas, current, onSwitch }: PersonaSwitcherProps) {
  const id = useId();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex max-w-full min-w-0 items-center gap-2 max-sm:order-3 max-sm:w-full">
      <label htmlFor={id} className="text-xs whitespace-nowrap text-bar-ink-2">
        Acting as
      </label>
      <select
        id={id}
        value={current}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value;
          startTransition(() => onSwitch(next));
        }}
        className="min-h-8 w-full max-w-full min-w-0 rounded-sm border border-bar-line bg-bar-2 px-2 text-sm text-bar-ink disabled:opacity-60"
      >
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {p.label}
          </option>
        ))}
      </select>
    </div>
  );
}
