import type { Metadata } from 'next';
import Link from 'next/link';
import { BridgeRow } from '@/components/blocks/BridgeRow';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScopeSelect } from '@/components/ui/ScopeSelect';
import { kpis, railItem, regionById, world } from '@/lib/config';
import { getKpiBridge, getPersonalBridge } from '@/lib/data/kpi';
import { listStaffNames } from '@/lib/data/staff';
import { QTD_FROM_ISO, QTD_LAST_DAY_ISO, addDays, asOf, formatDate } from '@/lib/dates';
import { count } from '@/lib/format';
import { role } from '@/lib/labels';
import { getPersona } from '@/lib/persona';
import { MISSING, signalsFor } from '@/lib/research/read';
import { ALL, one, resolveRegion, type SearchParams } from '@/lib/scope';

const item = railItem('/kpi-bridge');
const NO_PERSON = 'none';

export const metadata: Metadata = { title: item.label };

export default async function KpiBridgePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const persona = await getPersona();
  const region = resolveRegion(one(sp.region), persona);
  const [bridge, staff] = await Promise.all([getKpiBridge(region?.id), listStaffNames(region?.id)]);
  if (!bridge) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }
  // A lead's own figures are the region's, so the personal bridge is for the people in the field.
  const people = staff.filter((s) => s.newRole !== 'regional_dtc_lead');
  const asked = one(sp.person);
  const own = people.find((s) => s.name === persona.staffName);
  const personId = asked === NO_PERSON ? null : (people.find((s) => s.id === asked)?.id ?? own?.id ?? null);
  const personal = personId ? await getPersonalBridge(personId) : null;
  const scope = region?.name ?? 'National';
  const periods = `Legacy year ${formatDate(bridge.legacyYear.from)} to ${formatDate(addDays(bridge.legacyYear.to, -1))} · quarter to date ${formatDate(QTD_FROM_ISO)} to ${formatDate(QTD_LAST_DAY_ISO)}`;

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${scope} · ${count(kpis.bridge.length)} measures · As of ${formatDate(asOf())}`}
        actions={
          <>
            <ScopeSelect
              name="region"
              label="Region"
              value={region?.id ?? ALL}
              resets={['person']}
              options={[{ value: ALL, label: 'All regions' }, ...world.regions.map((r) => ({ value: r.id, label: r.name }))]}
            />
            <ScopeSelect
              name="person"
              label="Personal bridge"
              value={personId ?? NO_PERSON}
              options={[
                { value: NO_PERSON, label: 'None' },
                ...people.map((s) => ({ value: s.id, label: region ? s.name : `${s.name} · ${regionById(s.regionId)?.name ?? s.regionId}` })),
              ]}
            />
          </>
        }
      />
      <div className="space-y-4">
        {personal ? (
          <Card
            title={`Personal bridge: ${personal.person.name}`}
            aside={
              <Link href={`/team/${personal.person.id}`} className="text-ink underline decoration-line-strong underline-offset-2">
                {`${role(personal.person.legacyRole).label} → ${role(personal.person.newRole).label}, ${personal.person.region.name}`}
              </Link>
            }
            flush
          >
            <ol>
              {personal.rows.map((r) => (
                <BridgeRow
                  key={r.id}
                  id={r.id}
                  legacy={{ name: r.legacyName, measured: r.legacy }}
                  direct={{ name: r.directName, measured: r.direct }}
                  mark={personal.announcementIndex}
                />
              ))}
            </ol>
          </Card>
        ) : null}

        <Card
          title={`Legacy to direct: ${scope}`}
          aside={
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <span>{`${periods} · trends by week from ${formatDate(bridge.weeks[0])}, rule at the announcement`}</span>
              <Cite id="ASM-08" />
            </span>
          }
          flush
        >
          <ol>
            {kpis.bridge.map((row) => {
              const measured = bridge.rows[row.id];
              if (!measured) return null;
              return (
                <BridgeRow
                  key={row.id}
                  id={row.id}
                  legacy={{ ...row.legacy, measured: measured.legacy }}
                  direct={{ ...row.direct, measured: measured.direct }}
                  why={row.why}
                  owner={row.owner}
                  signals={signalsFor(row.id).map((s) => ({
                    href: `/signals#${s.id}`,
                    label: s.topic,
                    recorded: s.recording ? `recorded ${formatDate(s.recording.recordedDate)}${s.stale ? ', stale' : ''}` : MISSING,
                  }))}
                  mark={bridge.announcementIndex}
                />
              );
            })}
          </ol>
        </Card>
      </div>
    </>
  );
}
