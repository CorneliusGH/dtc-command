import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProposalTable } from '@/components/blocks/ProposalTable';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { KeyValues } from '@/components/ui/KeyValues';
import { Meter } from '@/components/ui/Meter';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatTile } from '@/components/ui/StatTile';
import { portal, railItem, synth } from '@/lib/config';
import { getClient, nextServiceDue } from '@/lib/data/clients';
import { asOf, daysFromAsOf, formatDate } from '@/lib/dates';
import { count, usd, usdBare } from '@/lib/format';
import {
  activityOutcome,
  activityType,
  attribution,
  channelPref,
  clientStatus,
  consent,
  doorFormat,
  doorStatus,
  fulfilledFrom,
  orderChannel,
  role,
  segment,
  stage,
} from '@/lib/labels';

const parent = railItem('/clients');
const cfg = portal.clienteling;
type Params = Promise<{ clientId: string }>;
const link = 'text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink';
const tile = 'rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm';
const tileLabel = 'text-xs font-medium tracking-wide text-ink-3 uppercase';
const days = (n: number) => `${count(Math.abs(n))} ${Math.abs(n) === 1 ? 'day' : 'days'}`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { clientId } = await params;
  return { title: `${clientId} · ${parent.label}` };
}

/** Client 360 (PRD 5.6). */
export default async function ClientPage({ params }: { params: Params }) {
  const { clientId } = await params;
  const detail = await getClient(clientId.toUpperCase());
  if (!detail) notFound();
  const { client, products, sellers, proposals } = detail;
  const name = `${client.firstName} ${client.lastName}`;
  const st = clientStatus(client.status);
  const cs = consent(client.consent);
  const door = client.originDoor;
  const advisor = client.advisor;
  const waiting = client.waitlistRef ? products[client.waitlistRef] : undefined;
  const productName = (ref: string) => products[ref]?.name ?? ref;
  const today = asOf().getTime();
  const serviceIn = client.serviceDue ? daysFromAsOf(client.serviceDue) : null;
  const exitIn = door?.exitDate ? daysFromAsOf(door.exitDate) : null;

  const timeline = [
    ...client.orders.map((o) => ({
      id: o.id,
      at: o.placedAt,
      event: 'Direct order',
      detail: (
        <>
          {`${productName(o.productRef)} · ${orderChannel(o.channel).label} · ${fulfilledFrom(o.fulfilledFrom).label}, shipped in ${days(o.daysToShip)}`}
          <span className="block font-mono text-xs text-ink-3">{o.id}</span>
        </>
      ),
      who: o.advisorId ? { id: o.advisorId, name: sellers[o.advisorId] ?? o.advisorId } : null,
      result: (
        <span className="inline-flex flex-col items-start gap-0.5">
          <span className="whitespace-nowrap tabular-nums">{usd(o.netUsd)}</span>
          <Badge tone={attribution(o.attribution).tone}>{attribution(o.attribution).label}</Badge>
        </span>
      ),
    })),
    ...client.activities.map((a) => {
      const out = activityOutcome(a.outcome);
      return {
        id: a.id,
        at: a.at,
        event: activityType(a.type).label,
        detail: <>{a.note}</>,
        who: { id: a.staff.id, name: a.staff.name },
        result: <Badge tone={out.tone}>{a.outcome === 'booked' && a.at.getTime() >= today ? 'Booked ahead' : out.label}</Badge>,
      };
    }),
  ].sort((a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id));

  return (
    <>
      <PageHeader
        title={name}
        state={
          <>
            <span className="font-mono">{client.id}</span>
            {` · ${client.city}, ${client.state} · ${client.region.name} · ${segment(client.segment).label} · As of ${formatDate(asOf())}`}
          </>
        }
        actions={
          <>
            {advisor ? <ButtonLink href={`/clienteling?advisor=${advisor.id}&view=all`}>{`${advisor.name}'s book`}</ButtonLink> : null}
            <ButtonLink href={parent.href}>{`All ${parent.label.toLowerCase()}`}</ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={tile}>
            <p className={tileLabel}>Status</p>
            <p className="mt-1.5">
              <Badge tone={st.tone}>{st.label}</Badge>
            </p>
            <p className="mt-1.5 text-sm text-ink-2">{client.lastContact ? `Last contact ${formatDate(client.lastContact)}` : 'Never contacted'}</p>
          </div>
          <div className={tile}>
            <p className={tileLabel}>Propensity, next 90 days</p>
            <p className="mt-1 font-display text-figure font-semibold text-ink tabular-nums">{count(client.propensity)}</p>
            <Meter
              className="mt-1"
              label="Purchase propensity against the high-propensity mark"
              value={client.propensity}
              gate={cfg.highPropensityMin}
              text={`Of 100 · high from ${count(cfg.highPropensityMin)}`}
            />
          </div>
          <StatTile label="Lifetime value" value={usd(client.lifetimeValue)} sub={`First purchase ${formatDate(client.firstPurchase)}`} />
          <StatTile label="Watches owned" value={count(client.watchesOwned)} sub={`Last purchase ${formatDate(client.lastPurchase)}`} />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card title="Identity and consent" aside={<Cite id="ASM-20" />}>
            <KeyValues
              items={[
                { label: 'Client ID', value: <span className="font-mono text-xs">{client.id}</span> },
                { label: 'Segment', value: segment(client.segment).label },
                { label: 'Location', value: `${client.city}, ${client.state}` },
                { label: 'Region', value: client.region.name },
                { label: 'Preferred channel', value: channelPref(client.channelPref).label },
                { label: 'Consent to contact', value: <Badge tone={cs.tone}>{cs.label}</Badge> },
                {
                  label: 'Watch ID',
                  value: client.watchIdScanned ? (
                    <Badge tone="direct">{client.watchIdScannedAt ? `Activated ${formatDate(client.watchIdScannedAt)}` : 'Activated'}</Badge>
                  ) : (
                    <Badge>Not activated</Badge>
                  ),
                },
                {
                  label: 'Next service due',
                  value: client.serviceDue && serviceIn !== null ? `${formatDate(client.serviceDue)} (${serviceIn >= 0 ? `in ${days(serviceIn)}` : `${days(serviceIn)} overdue`})` : '—',
                },
              ]}
            />
          </Card>

          <Card title="Next best action">
            <p className="text-base text-ink">{client.nextBestAction}</p>
            <div className="mt-3 border-t border-line pt-3">
              <KeyValues
                items={[
                  { label: 'Waitlist', value: waiting ? waiting.name : client.waitlistRef ? client.waitlistRef : 'Not on a waitlist' },
                  ...(waiting
                    ? [
                        { label: 'In stock', value: `${count(waiting.dtcStock)} units` },
                        { label: 'In transit', value: `${count(waiting.inTransit)} units` },
                        { label: 'Waiting for this watch', value: `${count(waiting.waitlist)} clients` },
                      ]
                    : []),
                ]}
              />
            </div>
          </Card>

          <Card title="Origin door and advisor">
            <KeyValues
              items={[
                {
                  label: 'Origin door',
                  value: door ? (
                    <Link href={`/transition/${door.id}`} className={link}>
                      {door.name}
                    </Link>
                  ) : (
                    'None: first purchase was direct'
                  ),
                },
                ...(door
                  ? [
                      { label: 'Door', value: `${door.city}, ${door.state} · ${doorFormat(door.format).label}` },
                      { label: 'Door status', value: <Badge tone={doorStatus(door.status).tone}>{doorStatus(door.status).label}</Badge> },
                      {
                        label: 'Door exit',
                        value: door.exitDate && exitIn !== null ? `${formatDate(door.exitDate)} (${exitIn > 0 ? `in ${days(exitIn)}` : `${days(exitIn)} ago`})` : 'No exit date set',
                      },
                    ]
                  : []),
                {
                  label: 'Advisor',
                  value: advisor ? (
                    <Link href={`/team/${advisor.id}`} className={link}>
                      {advisor.name}
                    </Link>
                  ) : (
                    <Badge tone="bad">No named advisor</Badge>
                  ),
                },
                ...(advisor
                  ? [
                      { label: 'Advisor role', value: role(advisor.newRole).label },
                      { label: 'Advisor stage', value: <Badge tone={stage(advisor.stage).tone}>{stage(advisor.stage).label}</Badge> },
                    ]
                  : []),
              ]}
            />
          </Card>
        </div>

        <Card title="Watches owned" aside={<Cite id="ASM-19" />} flush>
          <DataTable
            caption={`Watches owned by ${name}`}
            empty="No watch is recorded."
            columns={[
              { key: 'watch', header: 'Watch' },
              { key: 'ref', header: 'Reference', mono: true },
              { key: 'serial', header: 'Serial', mono: true },
              { key: 'bought', header: 'Purchased' },
              { key: 'channel', header: 'Bought through' },
              { key: 'price', header: 'Price (USD)', align: 'right' },
              { key: 'serviced', header: 'Last service' },
              { key: 'due', header: 'Next service due' },
            ]}
            rows={client.ownerships.map((o) => {
              const due = nextServiceDue(o);
              const ch = orderChannel(o.channel);
              return {
                id: o.id,
                cells: {
                  watch: <span className="whitespace-nowrap">{productName(o.productRef)}</span>,
                  ref: o.productRef,
                  serial: `····${o.serialTail}`,
                  bought: <span className="whitespace-nowrap">{formatDate(o.purchasedAt)}</span>,
                  channel: <Badge tone={ch.tone}>{ch.label}</Badge>,
                  price: usdBare(o.priceUsd),
                  serviced: <span className="whitespace-nowrap">{o.lastService ? formatDate(o.lastService) : <span className="text-ink-3">Not yet serviced</span>}</span>,
                  due: (
                    <span className="whitespace-nowrap">
                      {formatDate(due)}
                      {daysFromAsOf(due) < 0 ? <span className="text-ink-3"> · overdue</span> : null}
                    </span>
                  ),
                },
              };
            })}
          />
          <p className="border-t border-line px-3 py-2 text-xs text-ink-3">{`Service interval: ${count(synth.clients.serviceIntervalYears)} years from the last service, or from purchase.`}</p>
        </Card>

        <Card title="Timeline" aside={`${count(client.orders.length)} ${client.orders.length === 1 ? 'order' : 'orders'} · ${count(client.activities.length)} ${client.activities.length === 1 ? 'activity' : 'activities'}`} flush>
          <DataTable
            caption={`Orders and activities for ${name}, newest first`}
            empty="No order or activity is recorded."
            columns={[
              { key: 'when', header: 'Date' },
              { key: 'event', header: 'Event' },
              { key: 'detail', header: 'Detail' },
              { key: 'who', header: 'With' },
              { key: 'result', header: 'Outcome' },
            ]}
            rows={timeline.map((t) => ({
              id: t.id,
              cells: {
                when: <span className="whitespace-nowrap">{formatDate(t.at)}</span>,
                event: <span className="whitespace-nowrap">{t.event}</span>,
                detail: <span className="block min-w-64">{t.detail}</span>,
                who: t.who ? (
                  <Link href={`/team/${t.who.id}`} className={`${link} whitespace-nowrap`}>
                    {t.who.name}
                  </Link>
                ) : (
                  <span className="text-ink-3">—</span>
                ),
                result: t.result,
              },
            }))}
          />
        </Card>

        {proposals.length > 0 ? (
          <Card title="Agent proposals about this client" flush>
            <ProposalTable caption={`Agent proposals about ${name}`} proposals={proposals} />
          </Card>
        ) : null}
      </div>
    </>
  );
}
