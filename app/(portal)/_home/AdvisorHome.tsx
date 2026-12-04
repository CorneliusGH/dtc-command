import Link from 'next/link';
import { LineChart } from '@/components/charts/LineChart';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Meter } from '@/components/ui/Meter';
import { StatTile } from '@/components/ui/StatTile';
import { regionById, waveByNumber, world } from '@/lib/config';
import { getAdvisorToday } from '@/lib/data/home';
import { formatDate, formatDateTime, isoDate } from '@/lib/dates';
import { count, pct, usd } from '@/lib/format';
import { activityType, stage } from '@/lib/labels';

const LIST = 8;

function Who({ person, id }: { person: { firstName: string; lastName: string } | null; id: string | null }) {
  return (
    <span className="whitespace-nowrap">
      <span className="font-medium">{person ? `${person.firstName} ${person.lastName}` : 'Client not recorded'}</span>{' '}
      {id ? <span className="font-mono text-xs text-ink-3">{id}</span> : null}
    </span>
  );
}

export async function AdvisorHome({ staffId }: { staffId: string }) {
  const today = await getAdvisorToday(staffId);
  const me = today.person;
  if (!me) return <EmptyState>No data yet: run npm run seed</EmptyState>;
  const wave = waveByNumber(regionById(me.regionId)?.wave ?? 0);
  const weeks = today.weekly.map((w) => isoDate(w.weekStart));
  const last = weeks.at(-1) ?? world.asOf;
  const markers = [
    { date: world.announcement, label: 'Announcement' },
    { date: world.dtcLaunch, label: 'Direct launch' },
    ...(wave ? [{ date: wave.noticeDate, label: 'Notice' }] : []),
  ].filter((m) => m.date <= last);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
          <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Attributed revenue, QTD</p>
          <p className="mt-1 font-display text-figure font-semibold text-ink tabular-nums">{usd(me.attributedQtd)}</p>
          <Meter
            className="mt-1"
            label="Attainment against target"
            value={me.attainPct ?? 0}
            gate={100}
            text={`${me.attainPct === null ? '—' : pct(me.attainPct)} of ${usd(me.targetQtd)} target`}
          />
        </div>
        <StatTile label="Your book" value={count(me.bookSize)} sub={`${count(me.neverContacted)} never contacted`} />
        <StatTile
          label="Consults held per week"
          value={me.consultsPerWeek.toFixed(1)}
          sub={`Last 8 full weeks · conversion ${me.conversionPct === null ? '—' : pct(me.conversionPct)}`}
        />
        <StatTile label="Stage" value={stage(me.stage).label} sub={`Readiness ${count(me.readiness)} · gate ${count(world.readinessGatePct)}`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Calls due" aside={`${count(today.callsDue.length)} asked to be contacted again`} flush>
          <DataTable
            caption="Calls due"
            empty="No follow-ups are owed."
            columns={[
              { key: 'client', header: 'Client' },
              { key: 'asked', header: 'Asked on' },
              { key: 'via', header: 'Last contact' },
              { key: 'propensity', header: 'Propensity', align: 'right' },
            ]}
            rows={today.callsDue.slice(0, LIST).map((a) => ({
              id: a.clientId ?? '',
              cells: {
                client: <Who person={a.client} id={a.clientId} />,
                asked: <span className="whitespace-nowrap">{formatDate(a.at)}</span>,
                via: activityType(a.type).label,
                propensity: a.client ? count(a.client.propensity) : '—',
              },
            }))}
          />
        </Card>
        <Card title="Consults booked" aside={`${count(today.consults.length)} from today`} flush>
          <DataTable
            caption="Consults booked"
            empty="No consults are booked."
            columns={[
              { key: 'when', header: 'When' },
              { key: 'client', header: 'Client' },
              { key: 'note', header: 'About' },
            ]}
            rows={today.consults.slice(0, LIST).map((a) => ({
              id: a.id,
              cells: {
                when: <span className="whitespace-nowrap">{formatDateTime(a.at)}</span>,
                client: <Who person={a.client} id={a.client?.id ?? null} />,
                note: a.note,
              },
            }))}
          />
        </Card>
        <Card title="Waitlist arrivals" aside={`${count(today.arrivals.length)} of ${count(today.waitlisted)} waitlisted can be served`} flush>
          <DataTable
            caption="Waitlist arrivals"
            empty="No waitlisted watch is in stock."
            columns={[
              { key: 'client', header: 'Client' },
              { key: 'watch', header: 'Waiting for' },
              { key: 'stock', header: 'In stock (units)', align: 'right' },
              { key: 'transit', header: 'In transit (units)', align: 'right' },
            ]}
            rows={today.arrivals.slice(0, LIST).map((c) => ({
              id: c.id,
              cells: {
                client: <Who person={c} id={c.id} />,
                watch: c.product?.name ?? c.waitlistRef,
                stock: count(c.product?.dtcStock ?? 0),
                transit: count(c.product?.inTransit ?? 0),
              },
            }))}
          />
        </Card>
        <Card title="Owners from exiting doors, never contacted" aside={`${count(today.neverContacted.total)} in your book`} flush>
          <DataTable
            caption="Owners from exiting doors, never contacted"
            empty="Every owner from an exiting door has been contacted."
            columns={[
              { key: 'client', header: 'Client' },
              { key: 'door', header: 'Bought at' },
              { key: 'exit', header: 'Door exits' },
              { key: 'propensity', header: 'Propensity', align: 'right' },
            ]}
            rows={today.neverContacted.rows.map((c) => ({
              id: c.id,
              cells: {
                client: <Who person={c} id={c.id} />,
                door: c.originDoor ? (
                  <Link href={`/transition/${c.originDoor.id}`} className="text-ink underline decoration-line-strong underline-offset-2">
                    {c.originDoor.name}
                  </Link>
                ) : (
                  '—'
                ),
                exit: <span className="whitespace-nowrap">{c.originDoor?.exitDate ? formatDate(c.originDoor.exitDate) : '—'}</span>,
                propensity: count(c.propensity),
              },
            }))}
          />
        </Card>
      </div>

      <Card
        title="Your old metrics vs your new ones"
        aside={
          <span className="flex flex-wrap justify-end gap-1.5">
            <Badge tone="legacy">{`Door visits ${me.doorVisitsPerWeek.toFixed(1)} / week`}</Badge>
            <Badge tone="direct">{`Consults ${me.consultsPerWeek.toFixed(1)} / week`}</Badge>
          </span>
        }
      >
        <LineChart
          label="Door visits and consults held, by week"
          weeks={weeks}
          series={[
            { id: 'visits', label: 'Door visits', tone: 'legacy', values: today.weekly.map((w) => w.doorVisits) },
            { id: 'consults', label: 'Consults held', tone: 'direct', values: today.weekly.map((w) => w.consultsHeld) },
          ]}
          format="count"
          unit="Per week"
          markers={markers}
        />
      </Card>
    </div>
  );
}
