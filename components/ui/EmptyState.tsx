import type { ReactNode } from 'react';

/** One quiet line naming what is missing. Never an error dump. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="px-3 py-6 text-sm text-ink-3">{children}</p>;
}
