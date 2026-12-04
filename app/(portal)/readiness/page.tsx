import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadinessTrends, StageDistribution } from '@/components/blocks/Readiness';
import { TrackStatus } from '@/components/blocks/TrackStatus';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Meter } from '@/components/ui/Meter';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatTile } from '@/components/ui/StatTile';
import { railItem, regionById, world } from '@/lib/config';
import { getReadiness } from '@/lib/data/readiness';
import type { TeamMember } from '@/lib/data/team';
import { asOf, formatDate } from '@/lib/dates';
import { count, pct } from '@/lib/format';
import { payBridgeState, risk, role, stage } from '@/lib/labels';

const item = railItem('/readiness');
const team = railItem('/team');

export const metadata: Metadata = { title: item.label };

const link = 'font-medium whitespace-nowrap text-ink underline decoration-line-strong underline-offset-2';
const Person = ({ p }: { p: TeamMember }) => (
  <Link href={`/team/${p.id}`} className={link}>
    {p.name}
  </Link>
);
const regionName = (id: string) => regionById(id)?.name ?? id;
const wasNow = (p: TeamMember) => <span className="whitespace-nowrap">{`${role(p.legacyRole).label} → ${role(p.newRole).label}`}</span>;

export default async function ReadinessPage() {
  const data = await getReadiness();
  if (!data) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }
  const { regions, staff, modules, adoptionByRegion, adoptionByRole, risk: atRisk, team: people } = data;
  const total = (st: string) => regions.reduce((t, r) => t + (r.stages[st] ?? 0), 0);
  const national = regions.reduce((t, r) => t + r.readinessPct * r.people, 0) / staff;
  const gate = pct(world.readinessGatePct);
  const avgOf = (f: (p: TeamMember) => number) => people.reduce((t, p) => t + f(p), 0) / people.length;
  const bridges = { running: people.filter((p) => p.payBridge.state === 'running').length, waiting: people.filter((p) => p.payBridge.state === 'not_started').length };
  const underGate = regions.filter((r) => r.readinessPct < world.readinessGatePct).length;

  const adoptionRows = (rows: typeof adoptionByRegion, name: (key: string, label: string) => string) =>
    rows.map((r) => ({
      id: r.key,
      cells: {
        group: <span className="font-medium whitespace-nowrap">{name(r.key, r.label)}</span>,
        people: count(r.people),
        adoption: <Meter label={`${name(r.key, r.label)} tool adoption`} value={r.adoptionPct} text={pct(r.adoptionPct, 1)} />,
        academy: <Meter label={`${name(r.key, r.label)} academy completion`} value={r.academyPct} text={`${pct(r.academyPct, 1)} · ${count(r.academyDone)} of ${count(r.people)} complete`} />,
        lowest: r.lowest ? (
          <span className="whitespace-nowrap">
            <Person p={r.lowest} /> <span className="text-ink-3 tabular-nums">{pct(r.lowest.adoptionPct)}</span>
          </span>
        ) : (
          '—'
        ),
      },
      sort: { group: name(r.key, r.label), people: r.people, adoption: r.adoptionPct, academy: r.academyPct },
    }));
  const adoptionColumns = (first: string) => [
    { key: 'group', header: first, sortable: true },
    { key: 'people', header: 'People', align: 'right' as const },
    { key: 'adoption', header: 'Tool adoption, average', sortable: true },
    { key: 'academy', header: 'Academy, average', sortable: true },
    { key: 'lowest', header: 'Lowest adoption' },
  ];

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${count(staff)} field staff · ${count(underGate)} of ${count(regions.length)} regions under the ${gate} gate · As of ${formatDate(asOf())}`}
        actions={<ButtonLink href={`${team.href}?region=all`}>{team.label}</ButtonLink>}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="Readiness, national" value={pct(national, 1)} sub={`Gate ${gate} · average of ${count(staff)} field staff`} cite={citeOf('ASM-11')} />
          <StatTile
            label="Practicing or champion"
            value={`${count(total('practicing') + total('champion'))} of ${count(staff)}`}
            sub={`${count(total('learning'))} learning · ${count(total('resisting'))} resisting`}
          />
          <StatTile label="Academy completion" value={pct(avgOf((p) => p.academyPct), 1)} sub={`Tool adoption ${pct(avgOf((p) => p.adoptionPct), 1)}`} cite={citeOf('ASM-25')} />
          <StatTile
            label="Attrition risk, high"
            value={count(atRisk.filter((p) => p.attritionRisk === 'high').length)}
            sub={`${count(atRisk.filter((p) => p.attritionRisk === 'medium').length)} medium · pay bridge running for ${count(bridges.running)}`}
          />
        </div>

        <Card title="Stage distribution by region" flush>
          <StageDistribution regions={regions} />
        </Card>

        <Card title="Readiness trend by region against the gate" aside={<Cite id="ASM-11" />}>
          <ReadinessTrends regions={regions} />
        </Card>

        <Card title="Academy completion by module" aside={<Cite id="ASM-25" />} flush>
          <DataTable
            caption="Academy completion by module"
            columns={[
              { key: 'id', header: 'ID', mono: true },
              { key: 'module', header: 'Module' },
              { key: 'for', header: 'Taken by' },
              { key: 'hours', header: 'Hours', align: 'right' },
              { key: 'completed', header: 'Completed', sortable: true },
              { key: 'progress', header: 'In progress', align: 'right', sortable: true },
              { key: 'not', header: 'Not started', align: 'right', sortable: true },
            ]}
            rows={modules.map((m) => ({
              id: m.module.id,
              cells: {
                id: m.module.id,
                module: <span className="block min-w-56">{m.module.name}</span>,
                for: <span className="whitespace-nowrap">{m.module.roles ? m.module.roles.map((r) => role(r).label).join(', ') : 'Everyone'}</span>,
                hours: count(m.module.hours),
                completed: (
                  <Meter
                    label={`${m.module.id} completed`}
                    value={m.enrolled ? (m.completed / m.enrolled) * 100 : 0}
                    text={`${count(m.completed)} of ${count(m.enrolled)} · ${m.enrolled ? pct((m.completed / m.enrolled) * 100) : '—'}`}
                  />
                ),
                progress: count(m.inProgress),
                not: count(m.notStarted),
              },
              sort: { completed: m.enrolled ? m.completed / m.enrolled : null, progress: m.inProgress, not: m.notStarted },
            }))}
          />
        </Card>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Adoption by region" flush>
            <DataTable caption="Tool adoption and academy completion by region" columns={adoptionColumns('Region')} rows={adoptionRows(adoptionByRegion, (_, label) => label)} />
          </Card>
          <Card title="Adoption by new role" flush>
            <DataTable caption="Tool adoption and academy completion by new role" columns={adoptionColumns('New role')} rows={adoptionRows(adoptionByRole, (key) => role(key).label)} />
          </Card>
        </div>

        <Card title="Attrition risk" aside={`${count(atRisk.length)} people at medium or high risk`} flush>
          <DataTable
            caption="People at medium or high attrition risk"
            columns={[
              { key: 'person', header: 'Person', sortable: true },
              { key: 'region', header: 'Region', sortable: true },
              { key: 'role', header: 'Was → now' },
              { key: 'tenure', header: 'Tenure (years)', align: 'right', sortable: true },
              { key: 'risk', header: 'Attrition risk' },
              { key: 'stage', header: 'Stage' },
              { key: 'status', header: 'Track status' },
              { key: 'readiness', header: 'Readiness', align: 'right', sortable: true },
              { key: 'academy', header: 'Academy', align: 'right', sortable: true },
              { key: 'signal', header: 'Signal' },
            ]}
            rows={atRisk.map((p) => ({
              id: p.id,
              cells: {
                person: <Person p={p} />,
                region: <span className="whitespace-nowrap">{regionName(p.regionId)}</span>,
                role: wasNow(p),
                tenure: count(p.tenureYears),
                risk: <Badge tone={risk(p.attritionRisk).tone}>{risk(p.attritionRisk).label}</Badge>,
                stage: <Badge tone={stage(p.stage).tone}>{stage(p.stage).label}</Badge>,
                status: <TrackStatus talent={p.talent} momentumChange={p.momentumChange} />,
                readiness: count(p.readiness),
                academy: pct(p.academyPct),
                signal: <span className="block min-w-56 text-ink-2">{p.signal}</span>,
              },
              sort: { person: p.name, region: regionName(p.regionId), tenure: p.tenureYears, readiness: p.readiness, academy: p.academyPct },
            }))}
          />
        </Card>

        <Card
          title="Pay bridge"
          aside={
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <span>{`${count(world.compBridgeQuarters)} quarters from each region's exit · running for ${count(bridges.running)}, not yet started for ${count(bridges.waiting)}`}</span>
              <Cite id="ASM-14" />
              <Cite id="ASM-24" />
            </span>
          }
          flush
        >
          <DataTable
            caption="Pay bridge by person"
            initialSort={{ key: 'end', dir: 'asc' }}
            columns={[
              { key: 'person', header: 'Person', sortable: true },
              { key: 'region', header: 'Region', sortable: true },
              { key: 'role', header: 'Was → now' },
              { key: 'start', header: 'Bridge starts', sortable: true },
              { key: 'end', header: 'Bridge ends', sortable: true },
              { key: 'state', header: 'Status' },
              { key: 'days', header: 'Days to the end', align: 'right', sortable: true },
              { key: 'attain', header: 'Attainment QTD', align: 'right', sortable: true },
              { key: 'status', header: 'Track status' },
              { key: 'review', header: 'Role-fit review' },
            ]}
            rows={people.map((p) => {
              const b = p.payBridge;
              return {
                id: p.id,
                cells: {
                  person: <Person p={p} />,
                  region: <span className="whitespace-nowrap">{`${regionName(p.regionId)} · W${regionById(p.regionId)?.wave ?? ''}`}</span>,
                  role: wasNow(p),
                  start: <span className="whitespace-nowrap">{formatDate(b.start)}</span>,
                  end: <span className="font-medium whitespace-nowrap">{formatDate(b.end)}</span>,
                  state: <Badge tone={payBridgeState(b.state).tone}>{payBridgeState(b.state).label}</Badge>,
                  days: count(b.daysLeft),
                  attain: p.attainPct === null ? '—' : pct(p.attainPct),
                  status: <TrackStatus talent={p.talent} momentumChange={p.momentumChange} />,
                  review: p.talent.roleFit.raise ? <Badge tone="warn">{`Open · no change before ${formatDate(b.end)}`}</Badge> : <span className="text-ink-3">None</span>,
                },
                sort: { person: p.name, region: regionName(p.regionId), start: b.start, end: `${b.end} ${p.name}`, days: b.daysLeft, attain: p.attainPct },
              };
            })}
          />
        </Card>
      </div>
    </>
  );
}
