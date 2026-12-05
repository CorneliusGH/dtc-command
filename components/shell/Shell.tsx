import type { ReactNode } from 'react';
import { Footer } from '@/components/shell/Footer';

type ShellProps = {
  /** The platform bar: pinned to the top at every width. */
  bar: ReactNode;
  /** The module rail: pinned on the left at desktop widths, scrolling on its own when it is taller than the window. */
  rail: ReactNode;
  children: ReactNode;
};

/**
 * The signed-in frame. The window itself never scrolls: the bar keeps its place and the content
 * scrolls in its own pane, so nothing in a page can slide under the bar. At desktop widths the
 * rail and the content are two panes side by side; on narrow screens the rail is the strip at
 * the top of the one scrolling pane. The disclaimer closes the content. Printing lets it all flow.
 * Each pane is `relative` so visually hidden text inside it cannot stretch the window.
 */
export function Shell({ bar, rail, children }: ShellProps) {
  return (
    <div className="flex h-dvh flex-col print:block print:h-auto">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-40 focus:bg-surface focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <div className="relative z-30 shrink-0">{bar}</div>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden print:block print:overflow-visible">
        {rail}
        <div className="flex min-w-0 flex-1 flex-col lg:relative lg:overflow-y-auto print:block print:overflow-visible">
          <main id="main" className="min-w-0 flex-1 px-4 py-4 lg:px-6">
            {children}
          </main>
          <Footer />
        </div>
      </div>
    </div>
  );
}
