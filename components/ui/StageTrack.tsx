import { cn } from '@/lib/cn';
import { STAGES, stage } from '@/lib/labels';

/** The four mindset stages in order, with the person's current one named. Position is carried by text, not color. */
export function StageTrack({ current }: { current: string }) {
  const at = STAGES.indexOf(current);
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label={`Stage: ${stage(current).label}, step ${at + 1} of ${STAGES.length}`}>
      {STAGES.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className="min-w-0">
          <div className={cn('h-1.5 rounded-sm', i <= at ? 'bg-direct' : 'bg-neutral-bg')} />
          <p className={cn('mt-1 truncate text-xs', i === at ? 'font-semibold text-ink' : 'text-ink-3')}>
            {stage(s).label}
            {i === at ? <span className="sr-only"> (current)</span> : null}
          </p>
        </li>
      ))}
    </ol>
  );
}
