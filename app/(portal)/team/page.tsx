import type { Metadata } from 'next';
import Link from 'next/link';
import { TrackStatus } from '@/components/blocks/TrackStatus';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Meter } from '@/components/ui/Meter';
import { Coach } from '@/components/blocks/Coach';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScopeSelect } from '@/components/ui/ScopeSelect';
import { StatTile } from '@/components/ui/StatTile';
import { railItem, regionById, world } from '@/lib/config';
import { getTeam } from '@/lib/data/team';
import { QTD_FROM_ISO, QTD_LAST_DAY_ISO, asOf, formatDate } from '@/lib/dates';
import { count, pct, usd, usdBare } from '@/lib/format';
import { risk, role, stage } from '@/lib/labels';
import { getPersona } from '@/lib/persona';
import { ALL, one, resolveRegion, type SearchParams } from '@/lib/scope';

const item = railItem('/team');
const readiness = railItem('/readiness');
const LEAD = 'regional_dtc_lead';
const STATUS_ORDER: Record<string, number> = { off_track: 0, watch: 1, on_track: 2 };
const RISK_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

export const metadata: Metadata = { title: item.label };

export default async function TeamPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const persona = await getPersona();
  const region = resolveRegion(one(sp.region), persona);
  const team = await getTeam(region?.id);
  const scope = region?.name ?? 'All regions';
  const header = (
    <PageHeader
      title={item.label}
      state={`${scope} · ${count(team.length)} people · As of ${formatDate(asOf())}`}
      actions={
        <>
          <ScopeSelect
            name="region"
            label="Region"
            value={region?.id ?? ALL}
            options={[{ value: ALL, label: 'All regions' }, ...world.regions.map((r) => ({ value: r.id, label: r.name }))]}
          />
          <ButtonLink href={readiness.href}>{readiness.label}</ButtonLink>
          {team.length ? <Coach scope="region" subject={region ? `${region.name} team` : 'All regions'} params={{ regionId: region?.id }} /> : null}
        </>
      }
    />
  );
  if (team.length === 0) {
    return (
      <>
        {header}
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }

  // A lead carries the team's figures, so totals count the people in the field once.
  const field = team.filter((s) => s.newRole !== LEAD);
  const attributed = field.reduce((t, s) => t + s.attributedQtd, 0);
  const target = field.reduce((t, s) => t + s.targetQtd, 0);
  const statusCount = (status: string) => team.filter((s) => s.talent.current?.status === status).length;
  const avgReadiness = team.reduce((t, s) => t + s.readiness, 0) / team.length;
  const qtd = `${formatDate(QTD_FROM_ISO)} to ${formatDate(QTD_LAST_DAY_ISO)}`;

  return (
    <>
      {header}
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
            <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Attributed revenue, QTD</p>
            <p className="mt-1 font-display text-figure font-semibold text-ink tabular-nums">{usd(attributed)}</p>
            <Meter className="mt-1" label="Attainment against target" value={target ? (attributed / target) * 100 : 0} gate={100} text={`${target ? pct((attributed / target) * 100) : '—'} of ${usd(target)} target`} />
          </div>
          <StatTile label="On track" value={`${count(statusCount('on_track'))} of ${count(team.length)}`} sub={`${count(statusCount('watch'))} watch · ${count(statusCount('off_track'))} off track`} cite={citeOf('ASM-23')} />
          <StatTile label="Readiness, average" value={pct(avgReadiness, 1)} sub={`Gate ${pct(world.readinessGatePct)}`} cite={citeOf('ASM-11')} />
          <StatTile
            label="Owners not yet contacted"
            value={count(field.reduce((t, s) => t + s.neverContacted, 0))}
            sub={`of ${count(field.reduce((t, s) => t + s.bookSize, 0))} assigned to the team`}
          />
        </div>

        <Card
          title={`People: ${scope}`}
          aside={
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <span>{`Quarter to date ${qtd} · consults and conversion over the last 8 full weeks`}</span>
              <Cite id="ASM-13" />
              <Cite id="ASM-23" />
            </span>
          }
          flush
        >
          <DataTable
            caption={`People in ${scope}`}
            columns={[
              { key: 'person', header: 'Person', sortable: true },
              ...(region ? [] : [{ key: 'region', header: 'Region', sortable: true }]),
              { key: 'role', header: 'Was → now' },
              { key: 'stage', header: 'Stage', sortable: true },
              { key: 'status', header: 'Track status', sortable: true },
              { key: 'attributed', header: 'Attributed QTD vs target (USD)', sortable: true },
              { key: 'consults', header: 'Consults / week', align: 'right', sortable: true },
              { key: 'conversion', header: 'Conversion', align: 'right', sortable: true },
              { key: 'adoption', header: 'Tool adoption', align: 'right', sortable: true },
              { key: 'academy', header: 'Academy', align: 'right', sortable: true },
              { key: 'risk', header: 'Attrition risk', sortable: true },
              { key: 'signal', header: 'Signal' },
            ]}
            rows={team.map((s) => ({
              id: s.id,
              cells: {
                person: (
                  <span className="whitespace-nowrap">
                    <Link href={`/team/${s.id}`} className="font-medium text-ink underline decoration-line-strong underline-offset-2">
                      {s.name}
                    </Link>{' '}
                    <span className="font-mono text-xs text-ink-3">{s.id}</span>
                  </span>
                ),
                region: <span className="whitespace-nowrap">{regionById(s.regionId)?.name ?? s.regionId}</span>,
                role: (
                  <span className="whitespace-nowrap">
                    <span className="text-ink-3">{role(s.legacyRole).label} →</span>
                    <br />
                    {role(s.newRole).label}
                  </span>
                ),
                stage: <Badge tone={stage(s.stage).tone}>{stage(s.stage).label}</Badge>,
                status: <TrackStatus talent={s.talent} momentumChange={s.momentumChange} />,
                attributed: (
                  <Meter
                    label={`${s.name}: attributed revenue against target`}
                    value={s.attainPct ?? 0}
                    gate={100}
                    text={`${usdBare(s.attributedQtd)} of ${usdBare(s.targetQtd)} · ${s.attainPct === null ? '—' : pct(s.attainPct)}`}
                  />
                ),
                consults: s.newRole === LEAD ? '—' : s.consultsPerWeek.toFixed(1),
                conversion: s.conversionPct === null ? '—' : pct(s.conversionPct),
                adoption: pct(s.adoptionPct),
                academy: pct(s.academyPct),
                risk: <Badge tone={risk(s.attritionRisk).tone}>{risk(s.attritionRisk).label}</Badge>,
                signal: <span className="block min-w-56 text-ink-2">{s.signal}</span>,
              },
              sort: {
                person: s.name,
                region: regionById(s.regionId)?.name ?? s.regionId,
                stage: ['resisting', 'learning', 'practicing', 'champion'].indexOf(s.stage),
                status: s.talent.current ? STATUS_ORDER[s.talent.current.status] : null,
                attributed: s.attainPct,
                consults: s.newRole === LEAD ? null : s.consultsPerWeek,
                conversion: s.conversionPct,
                adoption: s.adoptionPct,
                academy: s.academyPct,
                risk: RISK_ORDER[s.attritionRisk] ?? null,
              },
            }))}
          />
        </Card>
      </div>
    </>
  );
}
