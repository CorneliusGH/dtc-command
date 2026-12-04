import type { Metadata } from 'next';
import Link from 'next/link';
import { WavePlanTable, WaveTimelineBlock } from '@/components/blocks/WavePlan';
import { CrossoverChart } from '@/components/charts/CrossoverChart';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { railItem, regionById, world } from '@/lib/config';
import { listDoors } from '@/lib/data/doors';
import { isSeeded } from '@/lib/data/regions';
import { getChannelScopes, getWavePlan } from '@/lib/data/transition';
import { asOf, formatDate } from '@/lib/dates';
import { DIRECT_MARGIN_PCT, LEGACY_MARGIN_PCT } from '@/lib/economics';
import { count, usdBare } from '@/lib/format';
import { DOOR_FORMATS, DOOR_STATUSES, doorFormat, doorStatus } from '@/lib/labels';

const item = railItem('/transition');

export const metadata: Metadata = { title: item.label };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function TransitionPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  if (!(await isSeeded())) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }
  const region = regionById(one(sp.region) ?? '');
  const wave = world.waves.find((w) => String(w.wave) === one(sp.wave));
  const status = DOOR_STATUSES.find((s) => s === one(sp.status));
  const format = DOOR_FORMATS.find((f) => f === one(sp.format));
  const [plan, scopes, doors, allDoors] = await Promise.all([
    getWavePlan(),
    getChannelScopes(),
    listDoors({ regionId: region?.id, wave: wave?.wave, status, format, q: one(sp.q) }),
    listDoors(),
  ]);
  const exited = allDoors.filter((d) => d.status === 'exited' || d.status === 'service_partner').length;

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${count(exited)} of ${count(allDoors.length)} doors exited · ${count(allDoors.filter((d) => d.status === 'winding_down').length)} winding down · As of ${formatDate(asOf())}`}
      />
      <div className="space-y-4">
        <Card title="Wave timeline" aside={<Cite id="ASM-10" />}>
          <WaveTimelineBlock plan={plan} />
        </Card>

        <Card
          title="Wave plan by region"
          aside={
            <span className="flex gap-1.5">
              <Cite id="ASM-11" />
              <Cite id="ASM-12" />
            </span>
          }
          flush
        >
          <WavePlanTable plan={plan} />
        </Card>

        <Card title="Crossover: wholesale sell-in vs direct, by week">
          {/* Keyed by region so the door filter and the chart move together. */}
          <CrossoverChart key={region?.id ?? 'ALL'} scopes={scopes} initialScope={region?.id} margins={{ legacyPct: LEGACY_MARGIN_PCT, directPct: DIRECT_MARGIN_PCT }} />
        </Card>

        <section id="doors" className="scroll-mt-4">
          <Card title="Doors" aside={`${count(doors.length)} of ${count(allDoors.length)}`} flush>
            <div className="border-b border-line px-3 py-2">
              <FilterBar
                anchor="doors"
                fields={[
                  { name: 'region', label: 'Region', options: world.regions.map((r) => ({ value: r.id, label: r.name })) },
                  { name: 'wave', label: 'Wave', options: world.waves.map((w) => ({ value: String(w.wave), label: w.name })) },
                  { name: 'status', label: 'Status', options: DOOR_STATUSES.map((s) => ({ value: s, label: doorStatus(s).label })) },
                  { name: 'format', label: 'Format', options: DOOR_FORMATS.map((f) => ({ value: f, label: doorFormat(f).label })) },
                ]}
                search={{ name: 'q', label: 'Door or city' }}
              />
            </div>
            <DataTable
              caption="Dealer doors"
              empty="No doors match these filters."
              columns={[
                { key: 'id', header: 'ID', mono: true, sortable: true },
                { key: 'door', header: 'Door', sortable: true },
                { key: 'city', header: 'City', sortable: true },
                { key: 'region', header: 'Region', sortable: true },
                { key: 'format', header: 'Format' },
                { key: 'status', header: 'Status', sortable: true },
                { key: 'sellIn', header: 'Annual sell-in (USD)', align: 'right', sortable: true },
                { key: 'stock', header: 'Stock (units)', align: 'right', sortable: true },
                { key: 'buyback', header: 'Bought back (units)', align: 'right', sortable: true },
                { key: 'known', header: 'Clients known', align: 'right', sortable: true },
                { key: 'migrated', header: 'Migrated', align: 'right', sortable: true },
                { key: 'consented', header: 'Consented', align: 'right', sortable: true },
              ]}
              rows={doors.map((d) => {
                const st = doorStatus(d.status);
                return {
                  id: d.id,
                  cells: {
                    id: d.id,
                    door: (
                      <Link href={`/transition/${d.id}`} className="font-medium whitespace-nowrap text-ink underline decoration-line-strong underline-offset-2">
                        {d.name}
                      </Link>
                    ),
                    city: <span className="whitespace-nowrap">{`${d.city}, ${d.state}`}</span>,
                    region: <span className="whitespace-nowrap">{`${regionById(d.regionId)?.name ?? d.regionId} · W${d.wave}`}</span>,
                    format: <span className="whitespace-nowrap">{doorFormat(d.format).label}</span>,
                    status: <Badge tone={st.tone}>{st.label}</Badge>,
                    sellIn: usdBare(d.annualSellIn),
                    stock: count(d.stockUnits),
                    buyback: count(d.buybackUnits),
                    known: count(d.clientsKnown),
                    migrated: count(d.clientsMigrated),
                    consented: count(d.clientsConsented),
                  },
                  sort: {
                    door: d.name,
                    city: d.city,
                    region: regionById(d.regionId)?.name ?? d.regionId,
                    wave: d.wave,
                    status: st.label,
                    sellIn: d.annualSellIn,
                    stock: d.stockUnits,
                    buyback: d.buybackUnits,
                    known: d.clientsKnown,
                    migrated: d.clientsMigrated,
                    consented: d.clientsConsented,
                  },
                };
              })}
            />
          </Card>
        </section>
      </div>
    </>
  );
}
