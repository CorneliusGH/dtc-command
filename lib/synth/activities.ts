// PRD 4.7: individual Activity rows for the last weeks, generated FROM the weekly staff
// metrics so they reconcile; then the finishing pass on clients, doors, staff and products.
import type { Prisma } from '@prisma/client';
import { portal, synth, world } from '@/lib/config';
import { formatDate } from '@/lib/dates';
import { productByRef, type ClientBook, type ClientX } from './clients';
import type { DoorX } from './doors';
import type { StaffWeek } from './metrics';
import { isAttributed, type OrderX } from './orders';
import { isLead, type StaffX } from './staff';
import { ANNOUNCEMENT, ASOF, LAUNCH, WEEKS, at, clamp, dateOf, isoOf, pad, stream, weekIndexOf, yearOf } from './util';

export type ActivityRow = Prisma.ActivityCreateManyInput;
type Draft = Omit<ActivityRow, 'id'> & { day: number; minutes: number };

export const OUTREACH_TYPES = new Set(['call', 'text', 'email']);
export const CONSULT_TYPES = new Set(['video_consult', 'boutique_appt']);
export const HELD_OUTCOMES = new Set(['held', 'purchase', 'follow_up', 'declined']);
export const ACTIVITY_FROM_WEEK = WEEKS.length - synth.activityWeeks;

const VISIT_NOTES = [
  'Called on the owner; talked through the wind-down calendar',
  'Checked remaining stock and display',
  'Coffee with the owner; no order discussed',
  'Reviewed open warranty and service cases',
];
const OUTREACH_NOTES: Record<string, string> = {
  no_answer: 'No answer; left a short message',
  replied: 'Replied; wants to hear about new references',
  follow_up: 'Asked to be contacted again next month',
  declined: 'Not interested for now',
  booked: 'Booked a consult',
};

export function buildActivities(
  doors: DoorX[],
  staff: StaffX[],
  book: ClientBook,
  orders: OrderX[],
  staffWeeks: StaffWeek[],
): ActivityRow[] {
  const drafts: Draft[] = [];
  const weekRow = new Map(staffWeeks.map((r) => [r.id, r]));
  const hasBoutique = (regionId: string) => synth.boutiques.some((b) => b.regionId === regionId);
  const refName = (ref: string) => productByRef(ref).name;

  for (const s of staff) {
    if (isLead(s)) continue;
    const rng = stream(`activities/${s.row.id}`);
    const mine = book.clients.filter((c) => c.advisor === s);
    const contactPool = mine.filter((c) => c.funnel !== 'assigned' && c.funnel !== 'unassigned');
    const engagedPool = mine.filter((c) => c.funnel === 'engaged' || c.bought);
    const visitDoors = doors.filter((d) =>
      s.legacyRole === 'account_executive' ? d.row.accountExecId === s.row.id : d.row.regionId === s.row.regionId,
    );
    const myOrders = orders.filter((o) => o.staff === s);
    const push = (day: number, minutes: number, a: Omit<ActivityRow, 'id' | 'at' | 'staffId'>) =>
      drafts.push({ ...a, staffId: s.row.id, at: at(day, minutes), day, minutes });

    for (const w of WEEKS.slice(ACTIVITY_FROM_WEEK)) {
      const row = weekRow.get(`WS-${s.row.id}-${w.iso}`)!;
      const anyDay = () => w.start + rng.int(0, Math.max(0, Math.min(4, w.days - 1)));
      const anyMinute = () => rng.int(9 * 60, 18 * 60);
      let held = 0;

      // Consults that ended in a purchase: one per attributed order that came from a consult.
      for (const o of myOrders) {
        if (o.week !== w.index || !isAttributed(o) || o.row.attribution === 'personal_link' || o.dispute) continue;
        const appt = o.row.attribution === 'appointment';
        push(o.day, Math.max(7 * 60, o.minutes - rng.int(20, 180)), {
          clientId: o.client.row.id,
          doorId: null,
          type: appt ? 'boutique_appt' : 'video_consult',
          outcome: 'purchase',
          note: `${appt ? 'Appointment' : 'Video consult'} on the ${refName(o.row.productRef)}; order ${o.row.id} placed`,
        });
        held++;
      }
      // Consults followed by an online checkout without the personal link (the disputes).
      for (const o of myOrders) {
        if (!o.dispute || weekIndexOf(o.dispute.consultDay) !== w.index) continue;
        push(o.dispute.consultDay, anyMinute(), {
          clientId: o.client.row.id,
          doorId: null,
          type: 'video_consult',
          outcome: 'follow_up',
          note: `Video consult on the ${refName(o.dispute.discussedRef)}; client wanted to think it over`,
        });
        held++;
      }
      for (; held < row.consultsHeld; held++) {
        const c = engagedPool.length ? rng.pick(engagedPool) : null;
        const appt = hasBoutique(s.row.regionId) && rng.pct(25);
        const outcome = rng.key({ held: 60, follow_up: 30, declined: 10 });
        const product = rng.pick(world.products);
        push(anyDay(), anyMinute(), {
          clientId: c?.row.id ?? null,
          doorId: null,
          type: appt ? 'boutique_appt' : 'video_consult',
          outcome,
          note: `${appt ? 'Appointment' : 'Video consult'} on the ${product.name}${outcome === 'declined' ? '; did not proceed' : ''}`,
        });
      }

      for (let i = 0; i < row.outreach; i++) {
        const c = contactPool.length ? rng.pick(contactPool) : null;
        const outcome = i < row.consultsBooked ? 'booked' : rng.key({ no_answer: 40, replied: 30, follow_up: 20, declined: 10 });
        const pref = c?.row.channelPref;
        const type = pref === 'phone' ? 'call' : pref === 'text' ? 'text' : pref === 'email' ? 'email' : rng.pick(['call', 'text', 'email']);
        push(anyDay(), anyMinute(), { clientId: c?.row.id ?? null, doorId: null, type, outcome, note: OUTREACH_NOTES[outcome] });
      }

      for (let i = 0; i < row.doorVisits; i++) {
        const d = rng.pick(visitDoors);
        push(anyDay(), anyMinute(), {
          clientId: null,
          doorId: d.row.id,
          type: 'door_visit',
          outcome: 'logged',
          note: `${d.row.name}, ${d.row.city}: ${rng.pick(VISIT_NOTES)}`,
        });
      }

      if (s.coaching && w.start + 1 >= s.coaching.since && w.start + 1 < ASOF) {
        push(w.start + 1, 16 * 60, {
          clientId: null,
          doorId: null,
          type: 'coaching',
          outcome: 'logged',
          note: `Coaching session with ${s.coaching.coach}: shadowed consults and reviewed the week's book`,
        });
      }
      if (s.newRole === 'content_expert' && w.days === 7) {
        push(w.start + 3, 19 * 60, {
          clientId: null,
          doorId: null,
          type: 'event',
          outcome: 'logged',
          note: `Live session: ${rng.pick(world.products).family} range walk-through`,
        });
      }
    }

    // Consults already booked for the days ahead (today's list).
    const lastFull = weekRow.get(`WS-${s.row.id}-${WEEKS[WEEKS.length - 2].iso}`)!;
    const ahead = Math.round(lastFull.consultsHeld / 2);
    for (let i = 0; i < ahead; i++) {
      const c = engagedPool.length ? rng.pick(engagedPool) : null;
      push(ASOF + rng.int(0, 6), rng.int(9 * 60, 18 * 60), {
        clientId: c?.row.id ?? null,
        doorId: null,
        type: 'video_consult',
        outcome: 'booked',
        note: `Booked: video consult on the ${rng.pick(world.products).name}`,
      });
    }
  }

  drafts.sort((a, b) => a.day - b.day || a.minutes - b.minutes || a.staffId.localeCompare(b.staffId));
  const clientById = new Map(book.clients.map((c) => [c.row.id, c]));
  return drafts.map(({ day, minutes, ...a }, i) => {
    void minutes;
    if (a.clientId && day < ASOF) {
      const c = clientById.get(a.clientId)!;
      c.lastContactDay = Math.max(c.lastContactDay ?? 0, day);
    }
    return { id: `A-${pad(i + 1, 6)}`, ...a };
  });
}

/** Last pass: statuses, contact dates, propensity, next best action, and the counters on doors, staff and products. */
export function finalize(doors: DoorX[], staff: StaffX[], book: ClientBook, orders: OrderX[]): Prisma.ProductCreateManyInput[] {
  const cfg = synth.clients;
  const rng = stream('finalize');
  const p = cfg.propensity;
  const windowStart = WEEKS[ACTIVITY_FROM_WEEK].start;
  // Watch ID activation dates draw from their own stream, so adding them moved nothing else.
  const scanRng = stream('watch-id');
  const view = portal.clienteling;

  for (const c of book.clients) {
    if (c.row.watchIdScanned) {
      const day = !c.door
        ? c.firstPurchaseDay + scanRng.int(0, 10)
        : scanRng.pct(cfg.watchIdSinceAnnouncementPct)
          ? scanRng.int(ANNOUNCEMENT, ASOF - 1)
          : scanRng.int(Math.min(c.firstPurchaseDay, ANNOUNCEMENT - 1), ANNOUNCEMENT - 1);
      c.row.watchIdScannedAt = dateOf(Math.min(day, ASOF - 1));
    }
    const contacted = c.funnel === 'contacted' || c.funnel === 'engaged' || c.funnel === 'dormant';
    if (contacted && c.lastContactDay === null) {
      // Contacted before the activity window: older weeks exist only as weekly metrics.
      c.lastContactDay = rng.int(LAUNCH, c.funnel === 'dormant' ? LAUNCH + 40 : windowStart - 1);
    }
    c.row.status = c.bought ? 'purchased_dtc' : c.funnel;
    c.row.lastContact = c.lastContactDay === null ? null : dateOf(c.lastContactDay);
    c.row.lastPurchase = dateOf(c.lastPurchaseDay);
    c.row.serviceDue = dateOf(c.serviceDueDay);

    const serviceSoon = c.serviceDueDay - ASOF <= view.serviceDueWithinDays;
    const recent = ASOF - c.lastPurchaseDay <= 365;
    c.row.propensity = clamp(
      Math.round(
        p.base +
          (p[c.row.segment] ?? 0) +
          (c.funnel === 'engaged' ? p.engaged : 0) +
          (c.row.waitlistRef ? p.waitlist : 0) +
          (serviceSoon ? p.serviceDue : 0) +
          (recent ? p.recentBuyer : 0) +
          (c.funnel === 'dormant' ? p.dormant : 0) +
          (rng.next() * 2 - 1) * p.noise,
      ),
      1,
      99,
    );

    const last = productByRef(c.lastRef);
    const other = world.products.find((x) => x.family !== last.family) ?? last;
    const exiting = c.door && c.door.phase === 'noticed' && c.door.row.format !== 'group_owned';
    c.row.nextBestAction = c.row.waitlistRef
      ? `Waitlisted for the ${productByRef(c.row.waitlistRef).name}: confirm interest and offer the next allocation`
      : c.funnel === 'assigned' && exiting
        ? `Introduce yourself before ${c.door!.row.name} exits on ${formatDate(isoOf(c.door!.exit))}`
        : c.funnel === 'unassigned' && c.door && !c.bought
          ? `No named advisor yet: assign one for this ${c.door.row.name} owner`
          : serviceSoon
            ? `Service due ${formatDate(isoOf(c.serviceDueDay))}: offer pickup and a look at the ${other.family}`
            : c.bought
              ? `Thank-you follow-up and bracelet fitting for the ${last.name}`
              : c.funnel === 'dormant'
                ? `Re-engage: last purchase in ${yearOf(c.lastPurchaseDay)}; invite to a live session`
                : c.row.propensity >= view.highPropensityMin
                  ? `Invite to a video consult on the ${other.family}`
                  : `Share the ${other.family} story by ${c.row.channelPref}`;
  }

  for (const d of doors) {
    const owners = book.clients.filter((c) => c.door === d);
    d.row.clientsKnown = owners.length;
    d.row.clientsMigrated = owners.filter((c) => c.advisor).length;
    d.row.clientsConsented = owners.filter((c) => c.row.consent === 'opted_in').length;
    const from = ASOF - 365;
    d.row.watchIdActivations = Math.round(
      (WEEKS.filter((w) => w.start >= from).reduce((u, w) => u + d.sellInWeekly[w.index], 0) /
        (d.row.annualSellIn || 1)) *
        d.unitsPerYear *
        (world.watchIdScanRatePct / 100),
    );
  }
  for (const s of staff) s.row.bookSize = book.clients.filter((c) => c.advisor === s).length;

  // Products: stock from the recent weekly run-rate; hot references run thin and carry a waitlist.
  const recentFrom = WEEKS[WEEKS.length - 5].start;
  const recentTo = WEEKS[WEEKS.length - 1].start;
  const prng = stream('products');
  const pc = synth.products;
  return world.products.map((prod) => {
    const perWeek =
      orders.filter((o) => o.row.productRef === prod.ref && o.day >= recentFrom && o.day < recentTo).length / 4;
    const hot = cfg.hotRefs.includes(prod.ref);
    const weeks = hot ? pc.hotStockWeeks : pc.stockWeeks;
    return {
      ref: prod.ref,
      family: prod.family,
      name: prod.name,
      priceUsd: prod.priceUsd,
      dtcStock: Math.round(perWeek * prng.range(weeks[0], weeks[1])),
      inTransit: Math.round(perWeek * prng.range(pc.inTransitWeeks[0], pc.inTransitWeeks[1])),
      waitlist: book.clients.filter((c) => c.row.waitlistRef === prod.ref).length,
    };
  });
}
