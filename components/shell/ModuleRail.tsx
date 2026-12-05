'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

type ModuleRailProps = { items: Array<{ href: string; label: string }> };

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Left rail at desktop widths, scrolling on its own when it is taller than the window;
    a strip under the bar on narrow screens. */
export function ModuleRail({ items }: ModuleRailProps) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Modules"
      className="no-print shrink-0 border-b border-line bg-surface lg:w-(--rail-w) lg:overflow-y-auto lg:border-r lg:border-b-0"
    >
      <ul className="flex overflow-x-auto lg:flex-col lg:overflow-visible lg:py-2">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'block border-b-2 px-3 py-2.5 text-sm whitespace-nowrap -outline-offset-2',
                  'lg:border-b-0 lg:border-l-(length:--chrome-rule) lg:px-4 lg:py-2',
                  active
                    ? 'border-accent bg-surface-2 font-semibold text-ink'
                    : 'border-transparent text-ink-2 hover:bg-surface-2 hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
