import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'direct' | 'legacy';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-neutral-bg text-ink-2',
  ok: 'bg-ok-bg text-ok',
  warn: 'bg-warn-bg text-warn',
  bad: 'bg-bad-bg text-bad',
  info: 'bg-info-bg text-info',
  direct: 'bg-direct-soft text-direct',
  legacy: 'bg-legacy-soft text-ink-2',
};

type BadgeProps = {
  /** The text label. Required: status is never color alone. */
  children: ReactNode;
  tone?: BadgeTone;
  /** Tooltip, for example the assumption an ID chip cites. */
  title?: string;
  mono?: boolean;
  className?: string;
};

export function Badge({ children, tone = 'neutral', title, mono, className }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        mono && 'font-mono',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
