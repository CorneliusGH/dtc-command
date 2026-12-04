import { Badge } from '@/components/ui/Badge';
import type { TalentRow } from '@/lib/data/talent';
import { trackStatus } from '@/lib/labels';

/** Rising, falling or steady against the previous monthly review, as words with an arrow. */
export function momentumText(change: number | null): string {
  if (change === null) return 'First review';
  if (change > 0) return '↑ Rising';
  if (change < 0) return '↓ Falling';
  return '→ Steady';
}

/** A person's track status from the latest monthly review: the status, the grid cell and the direction of momentum. */
export function TrackStatus({ talent, momentumChange }: { talent: TalentRow; momentumChange: number | null }) {
  const now = talent.current;
  if (!now) return <span className="text-ink-3">Not yet reviewed</span>;
  const st = trackStatus(now.status);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge tone={st.tone}>{st.label}</Badge>
      <span className="text-xs whitespace-nowrap text-ink-3">{`${now.cell === st.label ? '' : `${now.cell} · `}${momentumText(momentumChange)}`}</span>
    </span>
  );
}
