// Clients: the searchable list (client 360 search, the advisor's book) and the client detail.
import type { Prisma } from '@prisma/client';
import { addDays, asOf } from '@/lib/dates';
import { db } from '@/lib/db';

/** Saved views of an advisor's book (PRD 5.5). */
export type ClientView = 'exiting_not_contacted' | 'service_due' | 'waitlist' | 'high_propensity' | 'dormant';
export type ClientFilters = {
  q?: string;
  regionId?: string;
  advisorId?: string;
  originDoorId?: string;
  status?: string;
  segment?: string;
  consent?: string;
  view?: ClientView;
  take?: number;
  skip?: number;
};

const HIGH_PROPENSITY = 60;
const SERVICE_DUE_DAYS = 90;

function whereOf(f: ClientFilters): Prisma.ClientWhereInput {
  const views: Record<ClientView, Prisma.ClientWhereInput> = {
    exiting_not_contacted: { status: 'assigned', originDoor: { status: 'winding_down' } },
    service_due: { serviceDue: { lte: addDays(asOf(), SERVICE_DUE_DAYS) } },
    waitlist: { waitlistRef: { not: null } },
    high_propensity: { propensity: { gte: HIGH_PROPENSITY } },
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

export async function listClients(filters: ClientFilters = {}) {
  const where = whereOf(filters);
  const [total, rows] = await Promise.all([
    db.client.count({ where }),
    db.client.findMany({
      where,
      orderBy: [{ propensity: 'desc' }, { id: 'asc' }],
      take: filters.take ?? 50,
      skip: filters.skip ?? 0,
      include: {
        originDoor: { select: { id: true, name: true, city: true, state: true, status: true, exitDate: true } },
        advisor: { select: { id: true, name: true } },
        ownerships: { select: { productRef: true, purchasedAt: true }, orderBy: { purchasedAt: 'desc' } },
      },
    }),
  ]);
  return { total, rows };
}
export type ClientListRow = Awaited<ReturnType<typeof listClients>>['rows'][number];

/** How many clients sit in each saved view, for the tabs of an advisor's book. */
export async function countClientViews(advisorId: string) {
  const views: ClientView[] = ['exiting_not_contacted', 'service_due', 'waitlist', 'high_propensity', 'dormant'];
  const counts = await Promise.all(views.map((view) => db.client.count({ where: whereOf({ advisorId, view }) })));
  return Object.fromEntries(views.map((v, i) => [v, counts[i]])) as Record<ClientView, number>;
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
  const [products, proposals] = await Promise.all([
    db.product.findMany(),
    db.agentProposal.findMany({ where: { clientId: id }, orderBy: { createdAt: 'desc' } }),
  ]);
  return { client, products: Object.fromEntries(products.map((p) => [p.ref, p])), proposals };
}
export type ClientDetail = NonNullable<Awaited<ReturnType<typeof getClient>>>;

export function listProducts() {
  return db.product.findMany({ orderBy: { ref: 'asc' } });
}
