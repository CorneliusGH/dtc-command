import { cn } from '@/lib/cn';

type MeterProps = {
  /** 0-100. */
  value: number;
  /** A threshold drawn as a tick, for example a gate or a target. */
  gate?: number;
  /** Already formatted: the reading and what it is read against. Status is never the bar alone. */
  text: string;
  label: string;
  className?: string;
};

/** A reading against a threshold: a thin bar with a gate tick and the figures as text. */
export function Meter({ value, gate, text, label, className }: MeterProps) {
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const met = gate === undefined || value >= gate;
  return (
    <div className={cn('min-w-28', className)}>
      <p className="text-sm whitespace-nowrap text-ink tabular-nums">{text}</p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamp(value))}
        aria-valuetext={text}
        className="relative mt-1 h-1.5 rounded-sm bg-neutral-bg"
      >
        <div className={cn('h-full rounded-sm', met ? 'bg-direct' : 'bg-legacy')} style={{ width: `${clamp(value)}%` }} />
        {gate !== undefined ? <div aria-hidden="true" className="absolute -top-1 h-3.5 w-0.5 bg-ink" style={{ left: `${clamp(gate)}%` }} /> : null}
      </div>
    </div>
  );
}
