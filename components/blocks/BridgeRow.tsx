import Link from 'next/link';
import { Sparkline } from '@/components/charts/Sparkline';
import { Badge } from '@/components/ui/Badge';
import { Cite } from '@/components/ui/Cite';
import type { KpiSide } from '@/lib/data/kpi';
import { formatMeasure } from '@/lib/format';

export type BridgeMetric = {
  name: string;
  definition?: string;
  source?: string;
  /** Register entries (SYS-xx) the metric is read from. */
  systems?: string[];
  measured: KpiSide;
};

type BridgeRowProps = {
  id: string;
  legacy: BridgeMetric;
  direct: BridgeMetric;
  why?: string;
  owner?: string;
  /** Position of the announcement in the trends. */
  mark?: number;
  /** Recorded market signals that bear on this row: a link each, with the day it was recorded. */
  signals?: Array<{ href: string; label: string; recorded: string }>;
};

function Panel({ tone, metric, mark }: { tone: 'legacy' | 'direct'; metric: BridgeMetric; mark?: number }) {
  const m = metric.measured;
  const points = m.trend?.values.filter((v): v is number => v !== null && Number.isFinite(v)) ?? [];
  const range = m.trend && points.length ? `${formatMeasure(points[0], m.trend.format)} → ${formatMeasure(points[points.length - 1], m.trend.format)}` : null;
  return (
    <div className="min-w-0 px-3 py-2.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone={tone}>{tone === 'legacy' ? 'Legacy' : 'Direct'}</Badge>
        <span className="text-sm font-semibold text-ink">{metric.name}</span>
      </p>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-xl font-semibold text-ink tabular-nums">{formatMeasure(m.value, m.format)}</span>
        <span className="text-xs text-ink-3">{m.basis}</span>
      </p>
      {m.target || m.facts.length ? (
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          {[...(m.target ? [m.target] : []), ...m.facts].map((f) => (
            <div key={f.label} className="flex gap-1.5">
              <dt className="text-ink-3">{f.label}</dt>
              <dd className="text-ink tabular-nums">{formatMeasure(f.value, f.format)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {m.trend ? (
        <div className="mt-2">
          <Sparkline label={`${m.trend.label}${range ? `, ${range}` : ''}`} values={m.trend.values} tone={tone} mark={mark} />
          <p className="mt-0.5 text-xs text-ink-3">
            {m.trend.label}
            {range ? <span className="tabular-nums">{` · ${range}`}</span> : null}
          </p>
        </div>
      ) : null}
      {metric.definition ? <p className="mt-2 text-xs text-ink-2">{metric.definition}</p> : null}
      {metric.source || m.cites?.length ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
          {metric.source ? <span>{metric.source}</span> : null}
          {metric.systems?.map((id) => <Cite key={id} id={id} />)}
          {m.cites?.map((id) => <Cite key={id} id={id} />)}
        </p>
      ) : null}
    </div>
  );
}

/** One row of a KPI bridge: what was measured beside what replaces it, both with their figures and trend. */
export function BridgeRow({ id, legacy, direct, why, owner, mark, signals }: BridgeRowProps) {
  return (
    <li id={id} className="grid scroll-mt-4 grid-cols-1 border-b border-line last:border-b-0 md:grid-cols-2 xl:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)_15rem]">
      <p className="border-b border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-ink-2 md:col-span-2 xl:col-span-1 xl:border-b-0 xl:py-3">{id}</p>
      <Panel tone="legacy" metric={legacy} mark={mark} />
      <div className="border-t border-line md:border-t-0 md:border-l">
        <Panel tone="direct" metric={direct} mark={mark} />
      </div>
      {why || owner || signals?.length ? (
        <div className="border-t border-line px-3 py-2.5 text-sm md:col-span-2 xl:col-span-1 xl:border-t-0 xl:border-l">
          {why ? <p className="text-ink-2">{why}</p> : null}
          {owner ? (
            <p className="mt-1.5 text-xs text-ink-3">
              Owner <span className="text-ink">{owner}</span>
            </p>
          ) : null}
          {signals?.map((s) => (
            <p key={s.href} className="mt-1.5 text-xs text-ink-3">
              Market signal{' '}
              <Link href={s.href} className="text-ink underline decoration-line-strong underline-offset-2">
                {s.label}
              </Link>
              {` · ${s.recorded}`}
            </p>
          ))}
        </div>
      ) : null}
    </li>
  );
}
