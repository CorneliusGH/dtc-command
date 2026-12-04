import Link from 'next/link';
import { LineChart } from '@/components/charts/LineChart';
import { StageBar } from '@/components/charts/StageBar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Meter } from '@/components/ui/Meter';
import { StatTile } from '@/components/ui/StatTile';
import { world } from '@/lib/config';
import { getChangeHome } from '@/lib/data/home';
import { count, pct } from '@/lib/format';
import { STAGES, risk, role, stage } from '@/lib/labels';

export async function ChangeHome() {
  const { regions, atRisk, staff } = await getChangeHome();
  if (staff === 0) return <EmptyState>No data yet: run npm run seed</EmptyState>;
  const total = (st: string) => regions.reduce((t, r) => t + (r.stages[st] ?? 0), 0);
  const national = regions.reduce((t, r) => t + r.readinessPct * r.people, 0) / staff;
  const gate = pct(world.readinessGatePct);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Readiness, national" value={pct(national, 1)} sub={`Gate ${gate} · average of ${count(staff)} field staff`} cite={citeOf('ASM-11')} />
        <StatTile label="Practicing or champion" value={count(total('practicing') + total('champion'))} sub={`of ${count(staff)} field staff`} />
        <StatTile label="Resisting" value={count(total('resisting'))} sub={`${count(total('learning'))} learning`} />
        <StatTile
          label="Attrition risk, high"
          value={count(atRisk.filter((s) => s.attritionRisk === 'high').length)}
          sub={`${count(atRisk.filter((s) => s.attritionRisk === 'medium').length)} medium`}
        />
      </div>

      <Card title="Stage distribution by region" flush>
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
              readiness: (
                <Meter label={`${r.name} readiness`} value={r.readinessPct} gate={world.readinessGatePct} text={`${pct(r.readinessPct, 1)} · gate ${gate}`} />
              ),
            },
          }))}
        />
      </Card>

      <Card title="Readiness trend by region" aside={<Cite id="ASM-11" />}>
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
      </Card>

      <Card title="Attrition risk" aside={`${count(atRisk.length)} people at medium or high risk`} flush>
        <DataTable
          caption="People at medium or high attrition risk"
          columns={[
            { key: 'person', header: 'Person', sortable: true },
            { key: 'region', header: 'Region', sortable: true },
            { key: 'role', header: 'Was → now' },
            { key: 'tenure', header: 'Tenure (years)', align: 'right', sortable: true },
            { key: 'stage', header: 'Stage' },
            { key: 'readiness', header: 'Readiness', align: 'right', sortable: true },
            { key: 'academy', header: 'Academy', align: 'right', sortable: true },
            { key: 'risk', header: 'Attrition risk' },
          ]}
          rows={atRisk.map((s) => ({
            id: s.id,
            cells: {
              person: (
                <Link href="/team" className="font-medium whitespace-nowrap text-ink underline decoration-line-strong underline-offset-2">
                  {s.name}
                </Link>
              ),
              region: s.region.name,
              role: <span className="whitespace-nowrap">{`${role(s.legacyRole).label} → ${role(s.newRole).label}`}</span>,
              tenure: count(s.tenureYears),
              stage: <Badge tone={stage(s.stage).tone}>{stage(s.stage).label}</Badge>,
              readiness: count(s.readiness),
              academy: pct(s.academyPct),
              risk: <Badge tone={risk(s.attritionRisk).tone}>{risk(s.attritionRisk).label}</Badge>,
            },
            sort: { person: s.name, region: s.region.name, tenure: s.tenureYears, readiness: s.readiness, academy: s.academyPct },
          }))}
        />
      </Card>
    </div>
  );
}
