// Clients: the searchable list (client 360 search, the advisor's book), an advisor's day and
// book health, the client detail, and the one write: logging an approved outreach draft.
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { portal, synth } from '@/lib/config';
import { addDays, asOf, isoDate } from '@/lib/dates';
import { db } from '@/lib/db';
import { expectedUsd } from '@/lib/economics';
import { newBatchId } from '@/lib/data/audit';
import { LOGGED_DRAFT_PREFIX } from '@/lib/data/proposals';
import { draftChannel, draftFor, type DraftChannel, type DraftSubject, type OutreachReason } from '@/lib/outreach';

const cfg = portal.clienteling;

/** Saved views of an advisor's book (PRD 5.5). */
export const CLIENT_VIEWS = ['exiting_not_contacted', 'service_due', 'waitlist', 'high_propensity', 'dormant'] as const;
export type ClientView = (typeof CLIENT_VIEWS)[number];
export type ClientFilters = {
  q?: string;
  regionId?: string;
  advisorId?: string;
  originDoorId?: string;
  status?: string;
  segment?: string;
  consent?: string;
  /** 'yes' = Watch ID activated, 'no' = not activated. */
  watchId?: string;
  view?: ClientView;
  take?: number;
  skip?: number;
};

const EXITING_DOOR = { status: 'winding_down' } as const;

function whereOf(f: ClientFilters): Prisma.ClientWhereInput {
  const views: Record<ClientView, Prisma.ClientWhereInput> = {
    exiting_not_contacted: { status: 'assigned', originDoor: EXITING_DOOR },
    service_due: { serviceDue: { lte: addDays(asOf(), cfg.serviceDueWithinDays) } },
    waitlist: { waitlistRef: { not: null } },
    high_propensity: { propensity: { gte: cfg.highPropensityMin } },
    dormant: { status: 'dormant' },
  };
  const words = f.q?.trim().split(/\s+/).filter(Boolean) ?? [];
  return {
    regionId: f.regionId,
    advisorId: f.advisorId,
    originDoorId: f.originDoorId,
    status: f.status,
    segment: f.segment,
    consent: f.consent,
    watchIdScanned: f.watchId === 'yes' ? true : f.watchId === 'no' ? false : undefined,
    ...(f.view ? views[f.view] : {}),
    AND: words.map((w) => ({
      OR: [
        { firstName: { contains: w, mode: 'insensitive' as const } },
        { lastName: { contains: w, mode: 'insensitive' as const } },
        { id: { equals: w.toUpperCase() } },
        { city: { contains: w, mode: 'insensitive' as const } },
      ],
    })),
  };
}

const LIST_INCLUDE = {
  originDoor: { select: { id: true, name: true, city: true, state: true, status: true, exitDate: true } },
  advisor: { select: { id: true, name: true } },
  ownerships: { select: { productRef: true, purchasedAt: true }, orderBy: { purchasedAt: 'desc' } },
  // The most recent outreach draft logged for this owner, if any.
  activities: { where: { id: { startsWith: LOGGED_DRAFT_PREFIX } }, select: { id: true, at: true, type: true }, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 1 },
} satisfies Prisma.ClientInclude;

const BY_PROPENSITY: Prisma.ClientOrderByWithRelationInput[] = [{ propensity: 'desc' }, { id: 'asc' }];

export async function listClients(filters: ClientFilters = {}) {
  const where = whereOf(filters);
  const [total, rows] = await Promise.all([
    db.client.count({ where }),
    db.client.findMany({ where, orderBy: BY_PROPENSITY, take: filters.take ?? cfg.pageSize, skip: filters.skip ?? 0, include: LIST_INCLUDE }),
  ]);
  return { total, rows };
}
export type ClientListRow = Awaited<ReturnType<typeof listClients>>['rows'][number];

/** How many clients sit in each saved view, for the tabs of an advisor's book. */
export async function countClientViews(advisorId: string) {
  const counts = await Promise.all(CLIENT_VIEWS.map((view) => db.client.count({ where: whereOf({ advisorId, view }) })));
  return Object.fromEntries(CLIENT_VIEWS.map((v, i) => [v, counts[i]])) as Record<ClientView, number>;
}

export type TodayReason = 'not_contacted' | 'waitlist_match' | 'service_due' | 'watch_id';

/**
 * An advisor's workspace (PRD 5.5): today's list and the health of the book.
 * Today's list is four reasons to reach an owner now, each capped at config todayPerReason
 * with its full count beside it: owners inherited from exiting doors and never contacted,
 * waitlisted owners whose watch is in stock, services falling due, and recent Watch ID activations.
 */
export async function getBook(advisorId: string) {
  const today = asOf();
  const mine = { advisorId };
  const take = cfg.todayPerReason;
  const notContacted: Prisma.ClientWhereInput = whereOf({ advisorId, view: 'exiting_not_contacted' });
  const serviceSoon: Prisma.ClientWhereInput = { ...mine, serviceDue: { gte: today, lte: addDays(today, cfg.serviceDueWithinDays) } };
  const activated: Prisma.ClientWhereInput = { ...mine, watchIdScannedAt: { gte: addDays(today, -cfg.watchIdRecentDays), lt: today } };

  const [byStatus, byConsent, scanned, totals, views, products, nc, ncCount, waitlisted, sd, sdCount, wi, wiCount] = await Promise.all([
    db.client.groupBy({ by: ['status'], where: mine, _count: true }),
    db.client.groupBy({ by: ['consent'], where: mine, _count: true }),
    db.client.count({ where: { ...mine, watchIdScanned: true } }),
    db.client.aggregate({ where: mine, _count: true, _avg: { propensity: true }, _sum: { propensity: true, lifetimeValue: true } }),
    countClientViews(advisorId),
    db.product.findMany(),
    db.client.findMany({ where: notContacted, orderBy: BY_PROPENSITY, take, include: LIST_INCLUDE }),
    db.client.count({ where: notContacted }),
    db.client.findMany({ where: { ...mine, waitlistRef: { not: null } }, orderBy: BY_PROPENSITY, include: LIST_INCLUDE }),
    db.client.findMany({ where: serviceSoon, orderBy: [{ serviceDue: 'asc' }, { id: 'asc' }], take, include: LIST_INCLUDE }),
    db.client.count({ where: serviceSoon }),
    db.client.findMany({ where: activated, orderBy: [{ watchIdScannedAt: 'desc' }, { id: 'asc' }], take, include: LIST_INCLUDE }),
    db.client.count({ where: activated }),
  ]);
  const productByRef = Object.fromEntries(products.map((p) => [p.ref, p]));
  const matches = waitlisted.filter((c) => (productByRef[c.waitlistRef!]?.dtcStock ?? 0) > 0);
  const size = totals._count;
  const status = Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>;
  const consent = Object.fromEntries(byConsent.map((s) => [s.consent, s._count])) as Record<string, number>;

  return {
    products: productByRef,
    views,
    today: [
      { reason: 'not_contacted' as TodayReason, total: ncCount, rows: nc },
      { reason: 'waitlist_match' as TodayReason, total: matches.length, rows: matches.slice(0, take) },
      { reason: 'service_due' as TodayReason, total: sdCount, rows: sd },
      { reason: 'watch_id' as TodayReason, total: wiCount, rows: wi },
    ],
    health: {
      size,
      byStatus: status,
      neverContacted: status.assigned ?? 0,
      contactedPct: size ? ((size - (status.assigned ?? 0)) / size) * 100 : null,
      optedIn: consent.opted_in ?? 0,
      optedOut: consent.opted_out ?? 0,
      watchIdActivated: scanned,
      waitlisted: waitlisted.length,
      avgPropensity: totals._avg.propensity ?? 0,
      /** Expected next-90-day revenue: the sum of propensities at the average retail price. */
      expectedUsd: expectedUsd(totals._sum.propensity ?? 0),
      lifetimeValue: totals._sum.lifetimeValue ?? 0,
    },
  };
}
export type Book = Awaited<ReturnType<typeof getBook>>;

/** When a watch is next due for service: the generator's interval after its last service, or after purchase. */
export function nextServiceDue(o: { purchasedAt: Date; lastService: Date | null }): Date {
  return addDays(o.lastService ?? o.purchasedAt, synth.clients.serviceIntervalYears * 365);
}

/** Client 360: identity, watches, origin door, advisor, and the timeline of orders and activities. */
export async function getClient(id: string) {
  const client = await db.client.findUnique({
    where: { id },
    include: {
      region: true,
      originDoor: true,
      advisor: true,
      ownerships: { orderBy: { purchasedAt: 'desc' } },
      orders: { orderBy: { placedAt: 'desc' } },
      activities: { orderBy: { at: 'desc' }, include: { staff: { select: { id: true, name: true } } } },
    },
  });
  if (!client) return null;
  const sellerIds = [...new Set(client.orders.map((o) => o.advisorId).filter((x): x is string => !!x))];
  const [products, proposals, sellers] = await Promise.all([
    db.product.findMany(),
    db.agentProposal.findMany({ where: { clientId: id }, orderBy: { createdAt: 'desc' } }),
    db.staff.findMany({ where: { id: { in: sellerIds } }, select: { id: true, name: true } }),
  ]);
  return {
    client,
    products: Object.fromEntries(products.map((p) => [p.ref, p])),
    sellers: Object.fromEntries(sellers.map((s) => [s.id, s.name])),
    proposals,
  };
}
export type ClientDetail = NonNullable<Awaited<ReturnType<typeof getClient>>>;

export function listProducts() {
  return db.product.findMany({ orderBy: { ref: 'asc' } });
}

// ---------- outreach drafts ----------

export type OutreachDraft = {
  clientId: string;
  name: string;
  channel: DraftChannel;
  reason: OutreachReason;
  message: string;
};

const VIEW_REASON: Partial<Record<ClientView, OutreachReason>> = {
  exiting_not_contacted: 'door_exit',
  service_due: 'service_due',
  waitlist: 'waitlist',
  dormant: 'dormant',
};

type DraftClient = Prisma.ClientGetPayload<{ include: { originDoor: true; ownerships: true } }>;

function subjectOf(c: DraftClient, advisorName: string, products: Record<string, { name: string; dtcStock: number }>): DraftSubject {
  const latest = [...c.ownerships].sort((a, b) => b.purchasedAt.getTime() - a.purchasedAt.getTime())[0];
  const waiting = c.waitlistRef ? products[c.waitlistRef] : undefined;
  const exiting = c.status === 'assigned' && c.originDoor?.status === EXITING_DOOR.status && c.originDoor.exitDate;
  const serviceSoon = c.serviceDue && c.serviceDue.getTime() <= addDays(asOf(), cfg.serviceDueWithinDays).getTime();
  return {
    firstName: c.firstName,
    advisorName,
    watchName: (latest && products[latest.productRef]?.name) ?? 'watch',
    channelPref: c.channelPref,
    exitingDoor: exiting ? { name: c.originDoor!.name, exitIso: isoDate(c.originDoor!.exitDate!) } : null,
    waitlist: waiting ? { watchName: waiting.name, inStock: waiting.dtcStock > 0 } : null,
    serviceDueIso: serviceSoon ? isoDate(c.serviceDue!) : null,
    dormantSinceYear: c.status === 'dormant' ? Number(isoDate(c.lastPurchase).slice(0, 4)) : null,
  };
}

/** The owners of one advisor's book that may be drafted for: theirs, and not opted out of contact. */
async function draftable(advisorId: string, clientIds: string[], tx: Prisma.TransactionClient = db) {
  const [advisor, clients, products] = await Promise.all([
    tx.staff.findUnique({ where: { id: advisorId }, select: { id: true, name: true } }),
    tx.client.findMany({
      where: { id: { in: clientIds }, advisorId, consent: { not: 'opted_out' } },
      include: { originDoor: true, ownerships: true },
    }),
    tx.product.findMany({ select: { ref: true, name: true, dtcStock: true } }),
  ]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  return {
    advisor,
    // In the order asked for.
    clients: clientIds.map((id) => byId.get(id)).filter((c): c is DraftClient => !!c),
    products: Object.fromEntries(products.map((p) => [p.ref, p])),
  };
}

/** The outreach agent's drafts: one message per owner, written by code from the owner's record. Nothing is stored. */
export async function draftOutreach(advisorId: string, clientIds: string[], view?: ClientView): Promise<OutreachDraft[]> {
  const { advisor, clients, products } = await draftable(advisorId, clientIds);
  if (!advisor) return [];
  return clients.map((c) => {
    const subject = subjectOf(c, advisor.name, products);
    const { reason, message } = draftFor(subject, view ? VIEW_REASON[view] : undefined);
    return { clientId: c.id, name: `${c.firstName} ${c.lastName}`, channel: draftChannel(c.channelPref), reason, message };
  });
}

export type LogDraftsInput = {
  advisorId: string;
  items: Array<{ clientId: string; message: string }>;
  view?: ClientView;
  /** The signed-in user's email and the persona they act as. */
  actor: string;
  persona: string;
};

/**
 * Approve-and-log: for each approved draft, one Activity (outcome "logged") and one AuditEvent,
 * in one transaction. Several drafts logged together are one audit line: a parent event (who,
 * how many, whose book and which door) with each draft's event as a child under the same batchId. Nothing is sent and nothing else changes: the owner's status and last
 * contact stay as they were, because no contact has happened. Returns how many were logged.
 */
export async function logOutreachDrafts(input: LogDraftsInput): Promise<number> {
  return db.$transaction(async (tx) => {
    const { advisor, clients, products } = await draftable(input.advisorId, input.items.map((i) => i.clientId), tx);
    if (!advisor) return 0;
    const text = new Map(input.items.map((i) => [i.clientId, i.message]));
    const at = asOf();
    const logged = clients.map((c) => {
      const { reason, message: drafted } = draftFor(subjectOf(c, advisor.name, products), input.view ? VIEW_REASON[input.view] : undefined);
      const message = text.get(c.id) ?? drafted;
      return { id: `${LOGGED_DRAFT_PREFIX}${randomUUID()}`, client: c, channel: draftChannel(c.channelPref), reason, message, edited: message !== drafted };
    });
    if (logged.length === 0) return 0;
    await tx.activity.createMany({
      data: logged.map((l) => ({
        id: l.id,
        at,
        staffId: advisor.id,
        clientId: l.client.id,
        type: l.channel,
        outcome: 'logged',
        note: `Outreach draft approved and logged, not sent: ${l.message}`,
      })),
    });
    const batchId = logged.length > 1 ? newBatchId() : null;
    if (batchId) {
      const doors = [...new Map(logged.flatMap((l) => (l.client.originDoor ? [[l.client.originDoor.id, l.client.originDoor] as const] : []))).values()];
      const from = doors.length === 1 ? `owners from ${doors[0].name}, ${doors[0].city}` : `owners from ${doors.length} doors`;
      await tx.auditEvent.create({
        data: {
          id: batchId,
          batchId,
          actor: input.actor,
          action: 'outreach_batch_logged',
          entity: 'OutreachBatch',
          entityId: batchId,
          detail: {
            agent: 'outreach',
            advisorId: advisor.id,
            staffName: advisor.name,
            scope: `${advisor.name}'s book: ${from}`,
            view: input.view ?? null,
            items: logged.length,
            draftsLogged: logged.length,
            draftsEdited: logged.filter((l) => l.edited).length,
            persona: input.persona,
            sent: false,
          },
        },
      });
    }
    await tx.auditEvent.createMany({
      data: logged.map((l) => ({
        batchId,
        actor: input.actor,
        action: 'outreach_draft_logged',
        entity: 'Activity',
        entityId: l.id,
        detail: {
          agent: 'outreach',
          clientId: l.client.id,
          clientName: `${l.client.firstName} ${l.client.lastName}`,
          advisorId: advisor.id,
          advisorName: advisor.name,
          channel: l.channel,
          reason: l.reason,
          edited: l.edited,
          message: l.message,
          persona: input.persona,
          sent: false,
        },
      })),
    });
    return logged.length;
  });
}
