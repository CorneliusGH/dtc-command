import type { Metadata } from 'next';
import Link from 'next/link';
import { OrgChart } from '@/components/blocks/OrgChart';
import { RoleFitReviews } from '@/components/blocks/RoleFitReviews';
import { TalentGrid } from '@/components/blocks/TalentGrid';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatTile } from '@/components/ui/StatTile';
import { railItem, regionById, regionPhase, talent, waveByNumber, world } from '@/lib/config';
import { getOrg, type ShareRow } from '@/lib/data/org';
import type { TeamMember } from '@/lib/data/team';
import { asOf, formatDate } from '@/lib/dates';
import { count, pct, points } from '@/lib/format';
import { agent, role, trackStatus } from '@/lib/labels';
import { getPersona } from '@/lib/persona';
import { one, type SearchParams } from '@/lib/scope';
import type { TalentScore } from '@/lib/talent';

const item = railItem('/org');
const team = railItem('/team');
const readiness = railItem('/readiness');
const STATUSES = Object.keys(talent.trackStatus);
const FILTERS = 'people';
const REVIEWS = 'role-fit';
const link = 'font-medium text-ink underline decoration-line-strong underline-offset-2';

export const metadata: Metadata = { title: item.label };

const dash = (v: number | null, f: (n: number) => string) => (v === null ? '—' : f(v));

function regionNote(regionId: string): string {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!region || !wave) return '';
  const phase = regionPhase(regionId);
  return `Wave ${count(region.wave)} · ${phase === 'exited' ? 'exited' : 'exit'} ${formatDate(wave.exitDate)}`;
}

function shareColumns(first: string) {
  return [
    { key: 'name', header: first },
    { key: 'people', header: 'People', align: 'right' as const },
    { key: 'onTrack', header: 'On track', align: 'right' as const },
    { key: 'watch', header: 'Watch', align: 'right' as const },
    { key: 'offTrack', header: 'Off track', align: 'right' as const },
    { key: 'share', header: 'On-track share', align: 'right' as const },
    { key: 'previous', header: 'Previous review', align: 'right' as const },
    { key: 'change', header: 'Change', align: 'right' as const },
  ];
}
function shareRow(row: ShareRow, name: string, strong = false) {
  return {
    id: row.id,
    cells: {
      name: <span className={strong ? 'font-semibold whitespace-nowrap' : 'whitespace-nowrap'}>{name}</span>,
      people: count(row.people),
      onTrack: count(row.onTrack),
      watch: count(row.watch),
      offTrack: count(row.offTrack),
      share: dash(row.sharePct, (n) => pct(n)),
      previous: dash(row.previousSharePct, (n) => pct(n)),
      change: dash(row.changePts, (n) => points(n)),
    },
  };
}
function position(score: TalentScore) {
  const st = trackStatus(score.status);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge tone={st.tone}>{st.label}</Badge>
      {score.cell === st.label ? null : <span className="text-xs whitespace-nowrap text-ink-3">{score.cell}</span>}
    </span>
  );
}

export default async function OrgPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const persona = await getPersona();
  const org = await getOrg();
  if (org.team.length === 0 || !org.reviewDate) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }

  const region = regionById(one(sp.region) ?? '');
  const roleFilter = org.roles.find((r) => r === one(sp.role));
  const statusFilter = STATUSES.find((s) => s === one(sp.status));
  const matches = (m: TeamMember) =>
    (!region || m.regionId === region.id) && (!roleFilter || m.newRole === roleFilter) && (!statusFilter || m.talent.current?.status === statusFilter);
  const shown = org.team.filter(matches);
  const scope = [region?.name ?? 'All regions', ...(roleFilter ? [role(roleFilter).label] : []), ...(statusFilter ? [trackStatus(statusFilter).label] : [])].join(' · ');
  const chartRegions = org.regions
    .filter((r) => !region || r.region.id === region.id)
    .map((r) => ({
      id: r.region.id,
      name: r.region.name,
      note: regionNote(r.region.id),
      lead: r.lead,
      leadMatches: r.lead ? matches(r.lead) : false,
      members: r.members.filter(matches),
    }))
    .filter((r) => r.leadMatches || r.members.length > 0);

  const people = (k: number) => `${count(k)} ${k === 1 ? 'person' : 'people'}`;
  const n = org.national;
  const review = formatDate(org.reviewDate);
  const against = org.previousReviewDate ? `the ${formatDate(org.previousReviewDate)} review` : null;
  const open = org.reviews.filter((r) => r.proposal?.status === 'pending').length;
  const recorded = org.reviews.filter((r) => r.proposal && r.proposal.status !== 'pending').length;
  const up = org.movers.filter((m) => m.direction === 'up').length;
  const reviewed = n.onTrack + n.watch + n.offTrack;
  const shareOf = (k: number) => (reviewed ? pct((k / reviewed) * 100) : '—');

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${count(org.team.length)} people in ${count(org.regions.length)} regions · ${review} monthly review · As of ${formatDate(asOf())}`}
        actions={
          <>
            <ButtonLink href={`#${REVIEWS}`}>{`Role-fit reviews (${count(org.reviews.length)})`}</ButtonLink>
            <ButtonLink href={team.href}>{team.label}</ButtonLink>
            <ButtonLink href={readiness.href}>{readiness.label}</ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="On track"
            value={dash(n.sharePct, (v) => pct(v))}
            sub={`${count(n.onTrack)} of ${count(reviewed)} people${n.changePts !== null && against ? ` · ${points(n.changePts)} on ${against}` : ''}`}
            cite={citeOf('ASM-23')}
          />
          <StatTile label="Watch" value={count(n.watch)} sub={`${shareOf(n.watch)} of ${count(reviewed)} people`} />
          <StatTile label="Off track" value={count(n.offTrack)} sub={`${shareOf(n.offTrack)} of ${count(reviewed)} people`} />
          <StatTile label="Role-fit reviews" value={count(org.reviews.length)} sub={`${count(open)} awaiting an outcome · ${count(recorded)} recorded`} cite={citeOf('ASM-24')} />
        </div>

        <div id={FILTERS} className="scroll-mt-4 rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
          <FilterBar
            anchor={FILTERS}
            fields={[
              { name: 'region', label: 'Region', options: world.regions.map((r) => ({ value: r.id, label: r.name })) },
              { name: 'role', label: 'New role', options: org.roles.map((r) => ({ value: r, label: role(r).label })) },
              { name: 'status', label: 'Track status', options: STATUSES.map((s) => ({ value: s, label: trackStatus(s).label })) },
            ]}
          />
        </div>

        <Card
          title="Org chart"
          aside={
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <span>{`${scope} · ${count(shown.length)} of ${people(org.team.length)}`}</span>
              <Cite id="ASM-21" />
            </span>
          }
        >
          {chartRegions.length ? <OrgChart head={{ name: org.vp.name, label: org.vp.label }} regions={chartRegions} /> : <EmptyState>No one matches these filters.</EmptyState>}
        </Card>

        <Card
          title="Talent grid"
          aside={
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <span>{`${scope} · ${people(shown.length)} · ${review} review`}</span>
              <Cite id="ASM-23" />
            </span>
          }
        >
          <TalentGrid people={shown} caption={`Talent grid, ${scope}: ${talent.performance.label} by ${talent.momentum.label}`} />
        </Card>

        <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
          <Card title="On-track share by region" aside={against ? `${review} review against ${against}` : `${review} review`} flush>
            <DataTable
              caption="On-track share by region"
              columns={shareColumns('Region')}
              rows={[...org.byRegion.map((r) => shareRow(r, regionById(r.id)?.name ?? r.id)), shareRow(n, 'All regions', true)]}
            />
          </Card>
          <Card title="On-track share by new role" aside={against ? `${review} review against ${against}` : `${review} review`} flush>
            <DataTable caption="On-track share by new role" columns={shareColumns('New role')} rows={[...org.byRole.map((r) => shareRow(r, role(r.id).label)), shareRow(n, 'All roles', true)]} />
          </Card>
        </div>

        <Card
          title="Status moved at this review"
          aside={against ? `${people(org.movers.length)} · ${count(up)} up, ${count(org.movers.length - up)} down · against ${against}` : undefined}
          flush
        >
          <DataTable
            caption="People whose track status moved at this monthly review"
            empty="Nobody's track status moved at this review."
            columns={[
              { key: 'person', header: 'Person', sortable: true },
              { key: 'region', header: 'Region', sortable: true },
              { key: 'role', header: 'Was → now' },
              { key: 'from', header: against ? `${formatDate(org.previousReviewDate!)} review` : 'Previous review' },
              { key: 'to', header: `${review} review` },
              { key: 'direction', header: 'Moved', sortable: true },
              { key: 'signal', header: 'Signal' },
            ]}
            rows={org.movers.map(({ member: m, from, to, direction }) => ({
              id: m.id,
              cells: {
                person: (
                  <span className="whitespace-nowrap">
                    <Link href={`/team/${m.id}`} className={link}>
                      {m.name}
                    </Link>{' '}
                    <span className="font-mono text-xs text-ink-3">{m.id}</span>
                  </span>
                ),
                region: <span className="whitespace-nowrap">{regionById(m.regionId)?.name ?? m.regionId}</span>,
                role: (
                  <span className="whitespace-nowrap">
                    <span className="text-ink-3">{role(m.legacyRole).label} →</span>
                    <br />
                    {role(m.newRole).label}
                  </span>
                ),
                from: position(from),
                to: position(to),
                direction: <span className="font-medium whitespace-nowrap">{direction === 'up' ? '↑ Up' : '↓ Down'}</span>,
                signal: <span className="block min-w-56 text-ink-2">{m.signal}</span>,
              },
              sort: { person: m.name, region: regionById(m.regionId)?.name ?? m.regionId, direction: direction === 'up' ? 1 : 0 },
            }))}
          />
        </Card>

        <div id={REVIEWS} className="scroll-mt-4">
          <Card
            title="Role-fit reviews"
            aside={
              <span className="flex flex-wrap items-center justify-end gap-1.5">
                <span>{`${agent('talent_review').label} raises · ${talent.roleFitReview.decidedBy} decide`}</span>
                <Cite id="ASM-24" />
              </span>
            }
            flush
          >
            <RoleFitReviews cases={org.reviews} canDecide={!persona.staffName} />
          </Card>
        </div>
      </div>
    </>
  );
}
