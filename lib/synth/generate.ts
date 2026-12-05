// The synthetic world, built in memory from config and one fixed seed (PRD 4).
// Same inputs, same world, every time. scripts/seed.ts loads it; nothing here touches the database.
import type { Prisma } from '@prisma/client';
import type { TalentPerson } from '@/lib/talent';
import { buildActivities, finalize, type ActivityRow } from './activities';
import { buildClients, type ClientBook } from './clients';
import { buildDoors, buildRegions, type DoorX } from './doors';
import { buildDoorWeeks, buildRegionWeeks, buildStaffWeeks, setTargets, type DoorWeek, type RegionWeek, type StaffWeek } from './metrics';
import { buildOrders, type OrderX } from './orders';
import { buildProposals, planCoaching, type AuditRow, type CoachingPlan, type ProposalRow } from './proposals';
import { buildStaff, isLead, leadOf, type StaffX } from './staff';
import { WEEKS } from './util';
import { buildWatchProposals } from './watch';

export type SynthWorld = {
  regions: Prisma.RegionCreateManyInput[];
  doors: DoorX[];
  staff: StaffX[];
  book: ClientBook;
  orders: OrderX[];
  staffWeeks: StaffWeek[];
  regionWeeks: RegionWeek[];
  doorWeeks: DoorWeek[];
  activities: ActivityRow[];
  products: Prisma.ProductCreateManyInput[];
  proposals: ProposalRow[];
  audits: AuditRow[];
  coaching: CoachingPlan[];
  people: Map<string, TalentPerson>;
};

/** The inputs the talent scoring needs, per person. A lead carries the team's direct figures. */
export function talentPeople(staff: StaffX[], book: ClientBook, staffWeeks: StaffWeek[]): Map<string, TalentPerson> {
  const byStaff = new Map<string, StaffWeek[]>();
  for (const r of staffWeeks) byStaff.set(r.staffId, [...(byStaff.get(r.staffId) ?? []), r]);
  const coverage = (members: StaffX[]) => {
    const mine = book.clients.filter((c) => c.advisor && members.includes(c.advisor));
    return mine.length ? (mine.filter((c) => c.funnel !== 'assigned').length / mine.length) * 100 : null;
  };
  const people = new Map<string, TalentPerson>();
  for (const s of staff) {
    const own = byStaff.get(s.row.id)!;
    const team = isLead(s) ? staff.filter((t) => t.row.regionId === s.row.regionId && !isLead(t)) : [s];
    const rows = team.map((t) => byStaff.get(t.row.id)!);
    people.set(s.row.id, {
      id: s.row.id,
      regionId: s.row.regionId,
      stage: s.stage,
      adoptionPct: s.row.adoptionPct,
      academyPct: s.row.academyPct,
      targetQtd: s.row.targetQtd,
      bookCoveragePct: coverage(team),
      weeks: WEEKS.map((w, i) => ({
        weekStart: w.iso,
        attributedUsd: rows.reduce((t, r) => t + r[i].attributedUsd, 0),
        consultsHeld: rows.reduce((t, r) => t + r[i].consultsHeld, 0),
        conversions: rows.reduce((t, r) => t + r[i].conversions, 0),
        readiness: own[i].readiness,
      })),
    });
  }
  return people;
}

export function generateWorld(): SynthWorld {
  const regions = buildRegions();
  const doors = buildDoors();
  const staff = buildStaff(doors);
  for (const r of regions) r.leadId = leadOf(staff, r.id).row.id;
  const coaching = planCoaching(staff);
  const book = buildClients(doors, staff);
  const orders = buildOrders(doors, staff, book);
  setTargets(staff, orders);
  const staffWeeks = buildStaffWeeks(doors, staff, orders);
  const activities = buildActivities(doors, staff, book, orders, staffWeeks);
  const products = finalize(doors, staff, book, orders);
  const regionWeeks = buildRegionWeeks(doors, orders);
  const doorWeeks = buildDoorWeeks(doors);
  const people = talentPeople(staff, book, staffWeeks);
  const built = buildProposals({ doors, staff, book, orders, people, coaching });
  // Assumption watch reads the research recordings, after the world is built and numbered: it changes no seeded row.
  const proposals = [...built.proposals, ...buildWatchProposals(built.proposals.length)];
  const audits = built.audits;
  return { regions, doors, staff, book, orders, staffWeeks, regionWeeks, doorWeeks, activities, products, proposals, audits, coaching, people };
}
