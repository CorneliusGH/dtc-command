import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { portal, railItem, regionById, world } from '@/lib/config';
import { listClients } from '@/lib/data/clients';
import { isSeeded } from '@/lib/data/regions';
import { asOf, formatDate } from '@/lib/dates';
import { count, usdBare } from '@/lib/format';
import { CLIENT_STATUSES, clientStatus, consent, segment } from '@/lib/labels';
import { one, type SearchParams } from '@/lib/scope';

const item = railItem('/clients');
const clienteling = railItem('/clienteling');
const pageSize = portal.clienteling.pageSize;
const SEGMENTS = ['collector', 'enthusiast', 'first_swiss', 'gifter'];
const CONSENTS = ['opted_in', 'unknown', 'opted_out'];
const WATCH_ID = [
  { value: 'yes', label: 'Activated' },
  { value: 'no', label: 'Not activated' },
];
const link = 'text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink';

export const metadata: Metadata = { title: item.label };

export default async function ClientsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const pick = (name: string, allowed: string[]) => {
    const v = one(sp[name]);
    return v && allowed.includes(v) ? v : undefined;
  };
  const filters = {
    q: one(sp.q),
    regionId: pick('region', world.regions.map((r) => r.id)),
    status: pick('status', CLIENT_STATUSES),
    segment: pick('segment', SEGMENTS),
    consent: pick('consent', CONSENTS),
    watchId: pick('watchId', WATCH_ID.map((w) => w.value)),
    advisorId: one(sp.advisor),
    originDoorId: one(sp.door),
  };
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const [seeded, list] = await Promise.all([isSeeded(), listClients({ ...filters, take: pageSize, skip: (page - 1) * pageSize })]);
  const first = list.total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(list.total, page * pageSize);
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const value = one(v);
      if (value && k !== 'page') q.set(k, value);
    }
    if (p > 1) q.set('page', String(p));
    const qs = q.toString();
    return `${item.href}${qs ? `?${qs}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${count(list.total)} clients match · As of ${formatDate(asOf())}`}
        actions={<ButtonLink href={clienteling.href}>{clienteling.label}</ButtonLink>}
      />
      {!seeded ? (
        <EmptyState>No data yet: run npm run seed</EmptyState>
      ) : (
        <Card flush>
          <div className="border-b border-line p-3">
            <FilterBar
              search={{ name: 'q', label: 'Name, city or client ID' }}
              fields={[
                { name: 'region', label: 'Region', options: world.regions.map((r) => ({ value: r.id, label: r.name })) },
                { name: 'status', label: 'Status', options: CLIENT_STATUSES.map((s) => ({ value: s, label: clientStatus(s).label })) },
                { name: 'segment', label: 'Segment', options: SEGMENTS.map((s) => ({ value: s, label: segment(s).label })) },
                { name: 'consent', label: 'Consent', options: CONSENTS.map((s) => ({ value: s, label: consent(s).label })) },
                { name: 'watchId', label: 'Watch ID', options: WATCH_ID },
              ]}
            />
          </div>
          <DataTable
            caption="Clients"
            empty="No client matches these filters."
            columns={[
              { key: 'client', header: 'Client' },
              { key: 'place', header: 'Location' },
              { key: 'door', header: 'Origin door' },
              { key: 'advisor', header: 'Advisor' },
              { key: 'status', header: 'Status' },
              { key: 'consent', header: 'Consent' },
              { key: 'watchId', header: 'Watch ID' },
              { key: 'watches', header: 'Watches', align: 'right' },
              { key: 'ltv', header: 'Lifetime value (USD)', align: 'right' },
              { key: 'lastPurchase', header: 'Last purchase' },
              { key: 'propensity', header: 'Propensity', align: 'right' },
            ]}
            rows={list.rows.map((c) => {
              const st = clientStatus(c.status);
              const cs = consent(c.consent);
              return {
                id: c.id,
                cells: {
                  client: (
                    <span className="block min-w-36">
                      <Link href={`${item.href}/${c.id}`} className={`${link} font-medium`}>{`${c.firstName} ${c.lastName}`}</Link>
                      <span className="block text-xs text-ink-3">
                        <span className="font-mono">{c.id}</span>
                        {` · ${segment(c.segment).label}`}
                      </span>
                    </span>
                  ),
                  place: (
                    <span className="block min-w-28">
                      {`${c.city}, ${c.state}`}
                      <span className="block text-xs text-ink-3">{regionById(c.regionId)?.name ?? c.regionId}</span>
                    </span>
                  ),
                  door: c.originDoor ? (
                    <Link href={`/transition/${c.originDoor.id}`} className={`${link} block min-w-36`}>
                      {c.originDoor.name}
                    </Link>
                  ) : (
                    <span className="whitespace-nowrap text-ink-3">Bought direct</span>
                  ),
                  advisor: c.advisor ? (
                    <Link href={`/team/${c.advisor.id}`} className={`${link} whitespace-nowrap`}>
                      {c.advisor.name}
                    </Link>
                  ) : (
                    <span className="whitespace-nowrap text-ink-3">No named advisor</span>
                  ),
                  status: <Badge tone={st.tone}>{st.label}</Badge>,
                  consent: <Badge tone={cs.tone}>{cs.label}</Badge>,
                  watchId: <span className="whitespace-nowrap">{c.watchIdScanned ? 'Activated' : <span className="text-ink-3">Not activated</span>}</span>,
                  watches: count(c.watchesOwned),
                  ltv: usdBare(c.lifetimeValue),
                  lastPurchase: <span className="whitespace-nowrap">{formatDate(c.lastPurchase)}</span>,
                  propensity: count(c.propensity),
                },
              };
            })}
          />
          <Pager
            text={`${count(first)} to ${count(last)} of ${count(list.total)}, highest propensity first`}
            prevHref={page > 1 ? href(page - 1) : undefined}
            nextHref={last < list.total ? href(page + 1) : undefined}
          />
        </Card>
      )}
    </>
  );
}
