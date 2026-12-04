import { LineChart } from '@/components/charts/LineChart';
import { StageBar } from '@/components/charts/StageBar';
import { DataTable } from '@/components/ui/DataTable';
import { Meter } from '@/components/ui/Meter';
import { world } from '@/lib/config';
import { count, pct } from '@/lib/format';
import { STAGES, stage } from '@/lib/labels';

export type RegionReadiness = {
  id: string;
  name: string;
  wave: number;
  people: number;
  readinessPct: number;
  stages: Record<string, number>;
  trend: { week: string; readiness: number }[];
};

/** Mindset stages by region: a stacked bar with the counts beside it, and readiness against the gate. */
export function StageDistribution({ regions }: { regions: RegionReadiness[] }) {
  const gate = pct(world.readinessGatePct);
  return (
    <DataTable
      caption="Mindset stage distribution by region"
      columns={[
        { key: 'region', header: 'Region' },
        { key: 'wave', header: 'Wave' },
        { key: 'bar', header: 'Distribution' },
        ...STAGES.map((s) => ({ key: s, header: stage(s).label, align: 'right' as const })),
        { key: 'readiness', header: 'Readiness vs gate' },
      ]}
      rows={regions.map((r) => ({
        id: r.id,
        cells: {
          region: <span className="font-medium whitespace-nowrap">{r.name}</span>,
          wave: <span className="whitespace-nowrap">{`Wave ${r.wave}`}</span>,
          bar: <StageBar counts={r.stages} />,
          ...Object.fromEntries(STAGES.map((s) => [s, count(r.stages[s] ?? 0)])),
          readiness: <Meter label={`${r.name} readiness`} value={r.readinessPct} gate={world.readinessGatePct} text={`${pct(r.readinessPct, 1)} · gate ${gate}`} />,
        },
      }))}
    />
  );
}

/** Average readiness of each region's field staff by week, against the gate line. */
export function ReadinessTrends({ regions }: { regions: RegionReadiness[] }) {
  const gate = pct(world.readinessGatePct);
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
      {regions.map((r) => (
        <li key={r.id} className="min-w-0">
          <p className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold text-ink">{r.name}</span>
            <span className="text-xs text-ink-3">{`Wave ${r.wave} · now ${pct(r.readinessPct, 1)}`}</span>
          </p>
          <LineChart
            label={`${r.name}: average readiness of field staff by week`}
            weeks={r.trend.map((t) => t.week)}
            series={[{ id: r.id, label: 'Readiness', tone: 'direct', values: r.trend.map((t) => t.readiness) }]}
            format="pct"
            rule={{ value: world.readinessGatePct, label: `Gate ${gate}` }}
            yMax={100}
            height={170}
          />
        </li>
      ))}
    </ul>
  );
}
