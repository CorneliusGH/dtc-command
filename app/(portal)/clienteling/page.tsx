import type { Metadata } from 'next';
import Link from 'next/link';
import { BookTable, type BookRow } from '@/components/blocks/BookTable';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyValues } from '@/components/ui/KeyValues';
import { Meter } from '@/components/ui/Meter';
import { Coach } from '@/components/blocks/Coach';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { ScopeSelect } from '@/components/ui/ScopeSelect';
import { ViewTabs } from '@/components/ui/ViewTabs';
import { portal, railItem, regionById, talent, world } from '@/lib/config';
import { CLIENT_VIEWS, getBook, listClients, type ClientListRow, type ClientView, type TodayReason } from '@/lib/data/clients';
import { RECENT_FULL_WEEKS, listStaff, listStaffNames } from '@/lib/data/staff';
import { QTD_FROM_ISO, QTD_LAST_DAY_ISO, asOf, daysFromAsOf, formatDate } from '@/lib/dates';
import { count, pct, usd } from '@/lib/format';
import { CLIENT_STATUSES, agent, channelPref, clientStatus, doorStatus, outreachReason, role, segment, stage, todayReason } from '@/lib/labels';
import { getPersona } from '@/lib/persona';
import { one, type SearchParams } from '@/lib/scope';

const item = railItem('/clienteling');
const clients = railItem('/clients');
const cfg = portal.clienteling;
const LEAD = 'regional_dtc_lead';
const WHOLE_BOOK = 'all';
const VIEW_LABELS: Record<ClientView, string> = {
  exiting_not_contacted: 'Not yet contacted',
  service_due: 'Service due',
  waitlist: 'Waitlist',
  high_propensity: 'High propensity',
  dormant: 'Dormant',
};
const VIEW_EMPTY: Record<ClientView | typeof WHOLE_BOOK, string> = {
  exiting_not_contacted: 'Every owner from an exiting door has been contacted.',
  service_due: 'No service is due.',
  waitlist: 'Nobody in this book is on a waitlist.',
  high_propensity: 'No owner is at or above the high-propensity mark.',
  dormant: 'No owner is dormant.',
  all: 'This book holds no owners.',
};
const link = 'text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink';
const tile = 'rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm';
const tileLabel = 'text-xs font-medium tracking-wide text-ink-3 uppercase';
const figure = 'mt-1 font-display text-figure font-semibold text-ink tabular-nums';

export const metadata: Metadata = { title: item.label };

function doorNote(door: NonNullable<ClientListRow['originDoor']>): string {
  if (!door.exitDate) return doorStatus(door.status).label;
  return `${daysFromAsOf(door.exitDate) > 0 ? 'Exits' : 'Exited'} ${formatDate(door.exitDate)}`;
}

export default async function ClientelingPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const persona = await getPersona();
  const people = (await listStaffNames()).filter((s) => s.newRole !== LEAD);
  if (people.length === 0) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }

  // Acting as an advisor, the book is their own. Anyone else reads a chosen advisor's book,
  // starting with the advisor persona (PRD 5.5).
  const own = persona.staffName ? people.find((s) => s.name === persona.staffName) : undefined;
  const fallback = portal.personas.find((p) => p.staffName)?.staffName;
  const advisor = own ?? people.find((s) => s.id === one(sp.advisor)) ?? people.find((s) => s.name === fallback) ?? people[0];
  const canApprove = own?.id === advisor.id;

  const viewParam = one(sp.view);
  const view: ClientView | typeof WHOLE_BOOK =
    viewParam === WHOLE_BOOK ? WHOLE_BOOK : (CLIENT_VIEWS.find((v) => v === viewParam) ?? CLIENT_VIEWS[0]);
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);

  const [book, me, list] = await Promise.all([
    getBook(advisor.id),
    listStaff(advisor.regionId).then((rows) => rows.find((r) => r.id === advisor.id) ?? null),
    listClients({ advisorId: advisor.id, view: view === WHOLE_BOOK ? undefined : view, take: cfg.pageSize, skip: (page - 1) * cfg.pageSize }),
  ]);
  const { health, products } = book;
  const region = regionById(advisor.regionId);
  const watchName = (c: ClientListRow) => products[c.ownerships[0]?.productRef ?? '']?.name ?? '—';
  const href = (next: { view?: string; page?: number }) => {
    const q = new URLSearchParams();
    if (!own) q.set('advisor', advisor.id);
    q.set('view', next.view ?? view);
    if (next.page && next.page > 1) q.set('page', String(next.page));
    return `${item.href}?${q.toString()}#book`;
  };

  const todayDetail = (reason: TodayReason, c: ClientListRow): string => {
    const waiting = c.waitlistRef ? products[c.waitlistRef] : undefined;
    switch (reason) {
      case 'not_contacted':
        return c.originDoor ? `${c.originDoor.name} · ${doorNote(c.originDoor)}` : '—';
      case 'waitlist_match':
        return waiting ? `${waiting.name}: ${count(waiting.dtcStock)} in stock, ${count(waiting.inTransit)} in transit` : '—';
      case 'service_due':
        return c.serviceDue ? `Service due ${formatDate(c.serviceDue)}` : '—';
      case 'watch_id':
        return c.watchIdScannedAt ? `Activated ${formatDate(c.watchIdScannedAt)}` : '—';
    }
  };

  const rows: BookRow[] = list.rows.map((c) => ({
    id: c.id,
    name: `${c.firstName} ${c.lastName}`,
    segment: segment(c.segment).label,
    door: c.originDoor ? { id: c.originDoor.id, name: c.originDoor.name, note: doorNote(c.originDoor) } : null,
    watches: String(c.watchesOwned),
    latestWatch: watchName(c),
    lastContact: c.lastContact ? formatDate(c.lastContact) : null,
    draftLogged: c.activities[0] ? formatDate(c.activities[0].at) : null,
    propensity: c.propensity,
    propensityText: count(c.propensity),
    nextBestAction: c.nextBestAction,
    channel: channelPref(c.channelPref).label,
    locked: c.consent === 'opted_out' ? 'Opted out of contact' : null,
  }));
  const first = list.total === 0 ? 0 : (page - 1) * cfg.pageSize + 1;
  const last = Math.min(list.total, page * cfg.pageSize);

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${advisor.name} · ${role(advisor.newRole).label}, ${region?.name ?? advisor.regionId} · ${count(health.size)} owners in the book · As of ${formatDate(asOf())}`}
        actions={
          <>
            {own ? null : (
              <ScopeSelect
                name="advisor"
                label="Book of"
                value={advisor.id}
                resets={['page']}
                options={people.map((s) => ({ value: s.id, label: `${s.name} · ${regionById(s.regionId)?.name ?? s.regionId}` }))}
              />
            )}
            <ButtonLink href={`/team/${advisor.id}`}>Person page</ButtonLink>
            <ButtonLink href={clients.href}>{clients.label}</ButtonLink>
            <Coach scope="book" subject={`${advisor.name}’s book`} params={{ advisorId: advisor.id, view: view === WHOLE_BOOK ? undefined : view, page }} />
          </>
        }
      />
      <div className="space-y-4">
        <section aria-label="Personal targets" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={tile}>
            <p className={tileLabel}>Attributed revenue, QTD</p>
            <p className={figure}>{me ? usd(me.attributedQtd) : '—'}</p>
            {me ? (
              <Meter
                className="mt-1"
                label="Attainment against target"
                value={me.attainPct ?? 0}
                gate={100}
                text={`${me.attainPct === null ? '—' : pct(me.attainPct)} of ${usd(me.targetQtd)} target`}
              />
            ) : null}
            <p className="mt-1 text-xs text-ink-3">{`${formatDate(QTD_FROM_ISO)} to ${formatDate(QTD_LAST_DAY_ISO)}`}</p>
          </div>
          <div className={tile}>
            <p className={tileLabel}>Consult conversion</p>
            <p className={figure}>{me?.conversionPct == null ? '—' : pct(me.conversionPct)}</p>
            {me ? (
              <Meter
                className="mt-1"
                label="Consult conversion against the benchmark"
                value={me.conversionPct ?? 0}
                gate={talent.scoring.consultConversionBenchmarkPct}
                text={`Benchmark ${pct(talent.scoring.consultConversionBenchmarkPct)} · ${me.consultsPerWeek.toFixed(1)} consults a week`}
              />
            ) : null}
            <p className="mt-1 text-xs text-ink-3">{`Last ${count(RECENT_FULL_WEEKS)} full weeks`}</p>
          </div>
          <div className={tile}>
            <p className={tileLabel}>Book contacted</p>
            <p className={figure}>{health.contactedPct === null ? '—' : pct(health.contactedPct)}</p>
            <Meter
              className="mt-1"
              label="Share of the book that has been contacted"
              value={health.contactedPct ?? 0}
              text={`${count(health.neverContacted)} of ${count(health.size)} never contacted`}
            />
          </div>
          <div className={tile}>
            <div className="flex items-start justify-between gap-2">
              <p className={tileLabel}>Readiness</p>
              <Cite id="ASM-11" />
            </div>
            <p className={figure}>{me ? count(me.readiness) : '—'}</p>
            {me ? (
              <Meter
                className="mt-1"
                label="Readiness against the gate"
                value={me.readiness}
                gate={world.readinessGatePct}
                text={`Gate ${count(world.readinessGatePct)} · stage: ${stage(me.stage).label}`}
              />
            ) : null}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card
            title="Today's list"
            className="xl:col-span-2"
            aside={<span className="tabular-nums">{book.today.map((g) => `${todayReason(g.reason).label} ${count(g.total)}`).join(' · ')}</span>}
            flush
          >
            <DataTable
              caption="Today's list"
              empty="Nothing is due today."
              columns={[
                { key: 'owner', header: 'Owner' },
                { key: 'why', header: 'Why today' },
                { key: 'detail', header: 'Detail' },
                { key: 'propensity', header: 'Propensity', align: 'right' },
                { key: 'channel', header: 'Channel' },
              ]}
              rows={book.today.flatMap((g) =>
                g.rows.map((c) => {
                  const why = todayReason(g.reason);
                  return {
                    id: `${g.reason}-${c.id}`,
                    cells: {
                      owner: (
                        <span className="block min-w-32">
                          <Link href={`${clients.href}/${c.id}`} className={`${link} font-medium`}>{`${c.firstName} ${c.lastName}`}</Link>
                          <span className="block font-mono text-xs text-ink-3">{c.id}</span>
                        </span>
                      ),
                      why: <Badge tone={why.tone}>{why.label}</Badge>,
                      detail: <span className="block min-w-40">{todayDetail(g.reason, c)}</span>,
                      propensity: count(c.propensity),
                      channel: channelPref(c.channelPref).label,
                    },
                  };
                }),
              )}
            />
            <p className="border-t border-line px-3 py-2 text-xs text-ink-3">
              {`Up to ${count(cfg.todayPerReason)} owners per reason, highest propensity first. Service due within ${count(cfg.serviceDueWithinDays)} days; Watch ID activated in the last ${count(cfg.watchIdRecentDays)} days.`}
            </p>
          </Card>

          <Card title="Book health" aside={`${count(health.size)} owners`} flush>
            <DataTable
              caption="Book by status"
              columns={[
                { key: 'status', header: 'Status' },
                { key: 'owners', header: 'Owners', align: 'right' },
                { key: 'share', header: 'Share', align: 'right' },
              ]}
              rows={CLIENT_STATUSES.filter((s) => (health.byStatus[s] ?? 0) > 0).map((s) => {
                const st = clientStatus(s);
                const n = health.byStatus[s] ?? 0;
                return {
                  id: s,
                  cells: { status: <Badge tone={st.tone}>{st.label}</Badge>, owners: count(n), share: health.size ? pct((n / health.size) * 100) : '—' },
                };
              })}
            />
            <div className="border-t border-line p-3">
              <KeyValues
                items={[
                  { label: 'Opted in to contact', value: `${count(health.optedIn)} (${health.size ? pct((health.optedIn / health.size) * 100) : '—'})` },
                  { label: 'Opted out', value: count(health.optedOut) },
                  { label: 'Watch ID activated', value: `${count(health.watchIdActivated)} (${health.size ? pct((health.watchIdActivated / health.size) * 100) : '—'})` },
                  { label: 'On a waitlist', value: count(health.waitlisted) },
                  { label: 'Average propensity', value: health.avgPropensity.toFixed(1) },
                  { label: 'Lifetime value of the book', value: usd(health.lifetimeValue) },
                ]}
              />
              <p className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2 text-sm text-ink-2">
                <Cite id="ASM-05" />
                {`Expected revenue, next 90 days: ${usd(health.expectedUsd)}`}
              </p>
            </div>
          </Card>
        </div>

        <section id="book" className="scroll-mt-4 rounded-md border border-line bg-surface shadow-sm">
          <h2 className="border-b border-line px-3 py-2 text-sm font-semibold text-ink">Book</h2>
          <ViewTabs
            label="Saved views of the book"
            current={view}
            tabs={[
              ...CLIENT_VIEWS.map((v) => ({ id: v, label: VIEW_LABELS[v], href: href({ view: v }), count: count(book.views[v]) })),
              { id: WHOLE_BOOK, label: 'Whole book', href: href({ view: WHOLE_BOOK }), count: count(health.size) },
            ]}
          />
          <BookTable
            key={`${advisor.id}-${view}-${page}`}
            caption={`${advisor.name}'s book: ${view === WHOLE_BOOK ? 'whole book' : VIEW_LABELS[view].toLowerCase()}`}
            advisor={{ id: advisor.id, name: advisor.name }}
            rows={rows}
            view={view === WHOLE_BOOK ? undefined : view}
            canApprove={canApprove}
            labels={{
              agent: agent('outreach').label,
              reasons: Object.fromEntries(['door_exit', 'waitlist', 'service_due', 'dormant', 'follow_up'].map((r) => [r, outreachReason(r)])),
              channels: { text: channelPref('text').label, email: channelPref('email').label },
            }}
            maxOwners={cfg.draftMaxOwners}
            maxChars={cfg.draftMaxChars}
            empty={VIEW_EMPTY[view]}
          />
          <Pager
            text={`${count(first)} to ${count(last)} of ${count(list.total)}`}
            prevHref={page > 1 ? href({ page: page - 1 }) : undefined}
            nextHref={last < list.total ? href({ page: page + 1 }) : undefined}
          />
        </section>
      </div>
    </>
  );
}
