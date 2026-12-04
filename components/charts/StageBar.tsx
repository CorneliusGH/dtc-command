import { STAGES, stage } from '@/lib/labels';

const fills: Record<string, string> = { resisting: 'fill-bad', learning: 'fill-warn', practicing: 'fill-info', champion: 'fill-ok' };

/** One stacked bar of mindset stages. The counts sit in the table beside it, so color is never the only carrier. */
export function StageBar({ counts }: { counts: Record<string, number> }) {
  const total = STAGES.reduce((t, s) => t + (counts[s] ?? 0), 0);
  const label = STAGES.map((s) => `${stage(s).label} ${counts[s] ?? 0}`).join(', ');
  let x = 0;
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-2.5 w-full min-w-24" role="img" aria-label={label}>
      {STAGES.map((s) => {
        const w = total ? ((counts[s] ?? 0) / total) * 100 : 0;
        const rect = w > 0 ? <rect key={s} x={x + 0.5} y={0} width={Math.max(0, w - 1)} height={10} className={fills[s]} /> : null;
        x += w;
        return rect;
      })}
    </svg>
  );
}
