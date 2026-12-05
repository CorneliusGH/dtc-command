import Link from 'next/link';
import { cn } from '@/lib/cn';

export type ViewTab = {
  id: string;
  label: string;
  href: string;
  /** Already formatted: how many rows the view holds. */
  count?: string;
};

/** Saved views of one table, as links: the view lives in the URL, so it can be shared. */
export function ViewTabs({ label, tabs, current }: { label: string; tabs: ViewTab[]; current: string }) {
  return (
    <nav aria-label={label}>
      <ul className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((tab) => {
          const selected = tab.id === current;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                scroll={false}
                aria-current={selected ? 'page' : undefined}
                className={cn(
                  '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap',
                  selected ? 'border-accent text-ink' : 'border-transparent text-ink-3 hover:text-ink',
                )}
              >
                {tab.label}
                {tab.count !== undefined ? <span className="rounded-sm bg-neutral-bg px-1.5 text-xs text-ink-2 tabular-nums">{tab.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
