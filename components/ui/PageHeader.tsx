import type { ReactNode } from 'react';

type PageHeaderProps = {
  title: string;
  /** One-line state, for example "As of Dec 4, 2026". */
  state?: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ title, state, actions }: PageHeaderProps) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-3">
      <div className="min-w-0">
        <h1 className="font-display text-title font-semibold tracking-wide text-ink">{title}</h1>
        {state ? <p className="mt-0.5 text-sm text-ink-3">{state}</p> : null}
      </div>
      {actions ? <div className="no-print flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
