// Dealer doors: the filtered list and the door detail.
import type { Prisma } from '@prisma/client';
import { synth } from '@/lib/config';
import { db } from '@/lib/db';
import { gateStatus } from '@/lib/gate';
import { getRegionSummary } from '@/lib/data/regions';
import { getDoorWeekly } from '@/lib/data/transition';

export type DoorFilters = { regionId?: string; wave?: number; status?: string; format?: string; q?: string };

export function listDoors(filters: DoorFilters = {}) {
  const where: Prisma.DoorWhereInput = {
    regionId: filters.regionId,
    wave: filters.wave,
    status: filters.status,
    format: filters.format,
    ...(filters.q ? { OR: [{ name: { contains: filters.q, mode: 'insensitive' } }, { city: { contains: filters.q, mode: 'insensitive' } }] } : {}),
  };
  return db.door.findMany({ where, orderBy: [{ wave: 'asc' }, { regionId: 'asc' }, { annualSellIn: 'desc' }] });
}
export type DoorListRow = Awaited<ReturnType<typeof listDoors>>[number];

/** A door with its region, account executive, owners by migration status, advisors and proposals. */
export async function getDoor(id: string) {
  const door = await db.door.findUnique({ where: { id }, include: { region: true } });
  if (!door) return null;
  const [accountExec, owners, byStatus, byAdvisor, proposals, visits, weekly, summary, gateProposal] = await Promise.all([
    door.accountExecId ? db.staff.findUnique({ where: { id: door.accountExecId } }) : null,
    db.client.findMany({
      where: { originDoorId: id },
      orderBy: [{ propensity: 'desc' }, { id: 'asc' }],
      select: {
        id: true, firstName: true, lastName: true, segment: true, status: true, consent: true, watchesOwned: true,
        lifetimeValue: true, lastPurchase: true, lastContact: true, propensity: true, advisorId: true,
        advisor: { select: { id: true, name: true } },
      },
    }),
    db.client.groupBy({ by: ['status'], where: { originDoorId: id }, _count: true }),
    db.client.groupBy({ by: ['advisorId'], where: { originDoorId: id, advisorId: { not: null } }, _count: true }),
    db.agentProposal.findMany({ where: { doorId: id }, orderBy: { createdAt: 'desc' } }),
    db.activity.findMany({ where: { doorId: id }, orderBy: { at: 'desc' }, take: 20, include: { staff: { select: { id: true, name: true } } } }),
    getDoorWeekly(id),
    getRegionSummary(door.regionId),
    db.agentProposal.findFirst({ where: { agent: 'wave_gate', regionId: door.regionId }, orderBy: { createdAt: 'desc' } }),
  ]);
  const advisors = await db.staff.findMany({ where: { id: { in: byAdvisor.map((a) => a.advisorId!) } } });
  return {
    door,
    accountExec,
    owners,
    ownersByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>,
    advisors: advisors
      .map((s) => ({ staff: s, owners: byAdvisor.find((a) => a.advisorId === s.id)?._count ?? 0 }))
      .sort((a, b) => b.owners - a.owners),
    proposals,
    recentVisits: visits,
    weekly,
    /** The door's submarket, from the generator's city list: the wave gate agent measures by submarket. */
    market: synth.regions[door.regionId]?.cities.find((c) => c.city === door.city && c.state === door.state)?.market ?? null,
    regionSummary: summary,
    gate: summary ? gateStatus(summary) : null,
    gateProposal,
  };
}
export type DoorDetail = NonNullable<Awaited<ReturnType<typeof getDoor>>>;
