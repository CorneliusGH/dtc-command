import { cn } from '@/lib/cn';

type SparklineProps = {
  /** Read by screen readers: what the line is and where it started and stands. */
  label: string;
  /** Oldest first. A null is a week with nothing to measure: the line breaks there. */
  values: (number | null)[];
  tone: 'legacy' | 'direct';
  /** Index of a week to mark with a vertical rule, for example the announcement. */
  mark?: number;
  className?: string;
};

const W = 240;
const H = 36;
const PAD = 3;
const stroke = { legacy: 'stroke-legacy', direct: 'stroke-direct' };

/** A small trend line for a table cell or a metric panel. The figures sit beside it as text. */
export function Sparkline({ label, values, tone, mark, className }: SparklineProps) {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const max = present.length ? Math.max(...present) : 0;
  const min = present.length ? Math.min(...present) : 0;
  // Start the scale at zero unless the series sits in a narrow band well above it.
  const lo = min > 0 && min / max > 0.6 ? min : Math.min(0, min);
  const span = max - lo || 1;
  const n = values.length;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * W : W / 2);
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
  let d = '';
  let open = false;
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) {
      open = false;
      return;
    }
    d += `${open ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    open = true;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className={cn('block h-9 w-full', className)}>
      <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} className="stroke-line" vectorEffect="non-scaling-stroke" />
      {mark !== undefined && mark >= 0 ? (
        <line x1={x(mark)} x2={x(mark)} y1={0} y2={H} className="stroke-line-strong" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
      ) : null}
      {d ? <path d={d} fill="none" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={stroke[tone]} /> : null}
    </svg>
  );
}
