import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type CardProps = {
  title?: string;
  /** Right side of the card header: a count, a link, a small button. */
  aside?: ReactNode;
  /** Remove body padding, for a table that runs edge to edge. */
  flush?: boolean;
  className?: string;
  children: ReactNode;
};

export function Card({ title, aside, flush, className, children }: CardProps) {
  return (
    <section className={cn('rounded-md border border-line bg-surface shadow-sm', className)}>
      {title || aside ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
          {title ? <h2 className="text-sm font-semibold text-ink">{title}</h2> : <span />}
          {aside ? <div className="text-sm text-ink-3">{aside}</div> : null}
        </div>
      ) : null}
      <div className={flush ? undefined : 'p-3'}>{children}</div>
    </section>
  );
}
