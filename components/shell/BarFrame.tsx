import Link from 'next/link';
import type { ReactNode } from 'react';
import { portal } from '@/lib/config';

/** The platform bar chrome: product name, concept chip, the 3 px accent rule.
    Signed-in pages put the persona switch and user menu in the right slot. The bar is pinned,
    so on a phone it stays short: name and user menu share the first row, then chip, then persona. */
export function BarFrame({ children }: { children?: ReactNode }) {
  return (
    <header className="on-bar no-print border-b-(length:--chrome-rule) border-accent bg-bar text-bar-ink">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 max-sm:gap-y-1.5">
        <Link
          href="/"
          className="rounded-sm font-display text-xl font-semibold tracking-wide whitespace-nowrap"
        >
          {portal.product}
        </Link>
        <span className="rounded-sm border border-bar-line px-2 py-0.5 text-xs text-bar-ink-2 max-sm:order-2">
          {portal.chip}
        </span>
        {children ? (
          <div className="ml-auto flex max-w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 max-sm:contents">{children}</div>
        ) : null}
      </div>
    </header>
  );
}
