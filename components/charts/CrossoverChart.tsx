'use client';

import { useId, useState } from 'react';
import { cn } from '@/lib/cn';
import type { ChannelScope } from '@/lib/data/transition';
import { fmtDay } from './format';
import { LineChart, type LineSeries } from './LineChart';

type Measure = 'revenue' | 'grossProfit';
type CrossoverChartProps = {
  /** National first, then one scope per region. */
  scopes: ChannelScope[];
  initialScope?: string;
  /** Gross margins behind the gross profit view, from config/world.json. */
  margins: { legacyPct: number; directPct: number };
};

const LEGACY = 'Wholesale sell-in';
const DIRECT = 'Direct';

function seriesOf(scope: ChannelScope, measure: Measure): LineSeries[] {
  const gp = measure === 'grossProfit';
  return [
    { id: 'legacy', label: LEGACY, tone: 'legacy', values: scope.points.map((p) => (gp ? p.legacyGp : p.legacyRev)) },
    { id: 'direct', label: DIRECT, tone: 'direct', values: scope.points.map((p) => (gp ? p.directGp : p.directRev)) },
  ];
}

const crossText = (week: string | null) => (week ? `Direct above wholesale since the week of ${fmtDay(week)}` : 'Direct has not yet crossed wholesale');

/** Legacy wholesale falling and direct rising, by week: national, or one region. */
export function CrossoverChart({ scopes, initialScope, margins }: CrossoverChartProps) {
  const selectId = useId();
  const [scopeId, setScopeId] = useState(scopes.some((s) => s.id === initialScope) ? initialScope! : scopes[0]?.id);
  const [measure, setMeasure] = useState<Measure>('revenue');
  const scope = scopes.find((s) => s.id === scopeId);
  if (!scope) return null;
  const weeks = scope.points.map((p) => p.week);
  const cross = scope.crossover[measure];
  const measures: { id: Measure; label: string }[] = [
    { id: 'revenue', label: 'Revenue' },
    { id: 'grossProfit', label: 'Gross profit' },
  ];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor={selectId} className="text-xs font-medium text-ink-2">
            Scope
          </label>
          <select
            id={selectId}
            value={scope.id}
            onChange={(event) => setScopeId(event.target.value)}
            className="min-h-8 rounded-sm border border-line-strong bg-surface px-2 text-sm text-ink"
          >
            {scopes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.wave === null ? s.label : `${s.label} · Wave ${s.wave}`}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="Measure" className="inline-flex rounded-sm border border-line-strong">
          {measures.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={measure === m.id}
              onClick={() => setMeasure(m.id)}
              className={cn(
                'min-h-8 px-2.5 text-sm -outline-offset-2 first:rounded-l-sm last:rounded-r-sm',
                measure === m.id ? 'bg-neutral-bg font-semibold text-ink' : 'bg-surface text-ink-2 hover:bg-surface-2',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-ink-2">{crossText(cross)}</p>
      </div>
      <LineChart
        label={`${scope.label}: weekly wholesale sell-in and direct ${measure === 'revenue' ? 'revenue' : 'gross profit'}`}
        weeks={weeks}
        series={seriesOf(scope, measure)}
        format="usd"
        unit={
          measure === 'revenue'
            ? 'USD per week · sell-in at wholesale value, direct at retail value'
            : `USD per week · gross margin ${margins.legacyPct}% wholesale, ${margins.directPct}% direct`
        }
        markers={scope.markers}
        ring={cross}
        height={280}
      />
      <ul className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {scopes
          .filter((s) => s.wave !== null)
          .map((s) => (
            <li key={s.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={s.id === scope.id}
                onClick={() => setScopeId(s.id)}
                className={cn(
                  'block w-full rounded-sm border px-2 py-1.5 text-left hover:bg-surface-2',
                  s.id === scope.id ? 'border-ink-2 bg-surface-2' : 'border-line bg-surface',
                )}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-ink">{s.label}</span>
                  <span className="text-xs whitespace-nowrap text-ink-3">Wave {s.wave}</span>
                </span>
                <LineChart
                  compact
                  label={`${s.label}: ${crossText(s.crossover[measure])}`}
                  weeks={s.points.map((p) => p.week)}
                  series={seriesOf(s, measure)}
                  format="usd"
                  ring={s.crossover[measure]}
                />
                <span className="block truncate text-xs text-ink-2">
                  {s.crossover[measure] ? `Crossed ${fmtDay(s.crossover[measure]!)}` : 'Not yet crossed'}
                </span>
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}
