// PRD 4.5: known owners (origin door, watches, consent, assignment) and the factory
// for new-to-brand clients created by direct orders.
import type { Prisma } from '@prisma/client';
import { synth, world } from '@/lib/config';
import type { DoorX } from './doors';
import type { StaffX } from './staff';
import { ANNOUNCEMENT, ASOF, clamp, dateOf, dn, pad, stream, sum, yearOf, type Rng } from './util';

export type Funnel = 'unassigned' | 'assigned' | 'contacted' | 'engaged' | 'dormant';
export type ClientX = {
  row: Prisma.ClientCreateManyInput;
  door: DoorX | null;
  advisor: StaffX | null;
  funnel: Funnel;
  bought: boolean;
  lastPurchaseDay: number;
  firstPurchaseDay: number;
  serviceDueDay: number;
  lastContactDay: number | null;
  /** Reference of the most recent watch, for notes and drafts. */
  lastRef: string;
};
export type OwnershipRow = Prisma.OwnershipCreateManyInput;

const productTotal = sum(world.products.map((p) => p.mix));
export const AVG_ORDER_USD = sum(world.products.map((p) => p.priceUsd * p.mix)) / productTotal;
export const productByRef = (ref: string) => {
  const p = world.products.find((x) => x.ref === ref);
  if (!p) throw new Error(`Unknown product ${ref}`);
  return p;
};
export function pickProduct(rng: Rng, weak?: { family: string; weight: number }) {
  return rng.weighted(world.products, (p) => p.mix * (weak && p.family === weak.family ? weak.weight : 1));
}

export type ClientBook = {
  clients: ClientX[];
  ownerships: OwnershipRow[];
  addOwnership(c: ClientX, o: Omit<OwnershipRow, 'id' | 'clientId' | 'serialTail'>, rng: Rng): void;
  newClient(regionId: string, advisor: StaffX | null, day: number, rng: Rng, city?: { city: string; state: string }): ClientX;
};

const SERIAL_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';

export function buildClients(doors: DoorX[], staff: StaffX[]): ClientBook {
  const cfg = synth.clients;
  const rng = stream('clients');
  const clients: ClientX[] = [];
  const ownerships: OwnershipRow[] = [];
  const intervalDays = cfg.serviceIntervalYears * 365;

  const name = (r: Rng) => ({ firstName: r.pick(synth.staff.firstNames), lastName: r.pick(synth.staff.lastNames) });
  const consent = (r: Rng, optInPct: number, optOutPct: number) => {
    const x = r.next() * 100;
    return x < optInPct ? 'opted_in' : x < optInPct + optOutPct ? 'opted_out' : 'unknown';
  };

  const book: ClientBook = {
    clients,
    ownerships,
    addOwnership(c, o, r) {
      let tail = '';
      for (let i = 0; i < 4; i++) tail += SERIAL_CHARS[Math.floor(r.next() * SERIAL_CHARS.length)];
      ownerships.push({ id: `OW-${pad(ownerships.length + 1, 6)}`, clientId: c.row.id, serialTail: tail, ...o });
    },
    newClient(regionId, advisor, day, r, city) {
      const place = city ?? r.weighted(synth.regions[regionId].cities, (c) => c.weight);
      const c: ClientX = {
        row: {
          id: `C-${pad(clients.length + 1, 5)}`,
          ...name(r),
          city: place.city,
          state: place.state,
          regionId,
          originDoorId: null,
          advisorId: advisor?.row.id ?? null,
          segment: r.key(cfg.segmentsNew),
          consent: consent(r, cfg.newConsentOptInPct, cfg.optedOutPct / 2),
          watchIdScanned: r.pct(cfg.newWatchIdPct),
          lifetimeValue: 0,
          watchesOwned: 0,
          firstPurchase: dateOf(day),
          lastPurchase: dateOf(day),
          lastContact: null,
          serviceDue: null,
          waitlistRef: null,
          status: 'purchased_dtc',
          channelPref: r.key(cfg.channelPrefs),
          propensity: 0,
          nextBestAction: '',
        },
        door: null,
        advisor,
        funnel: advisor ? 'engaged' : 'unassigned',
        bought: false,
        lastPurchaseDay: day,
        firstPurchaseDay: day,
        serviceDueDay: day + intervalDays,
        lastContactDay: null,
        lastRef: '',
      };
      clients.push(c);
      return c;
    },
  };

  // Who takes the owners of a door: its account executive, unless they became the market
  // partner manager (who keeps a share) or a merchandiser-turned-advisor works that market.
  const advisorsByRegion = new Map<string, StaffX[]>();
  const rr = new Map<string, number>();
  for (const s of staff) {
    if (s.newRole !== 'client_advisor') continue;
    advisorsByRegion.set(s.row.regionId, [...(advisorsByRegion.get(s.row.regionId) ?? []), s]);
  }
  const advisorFor = (d: DoorX): StaffX => {
    const ae = staff.find((s) => s.row.id === d.row.accountExecId)!;
    const advisors = advisorsByRegion.get(d.row.regionId)!;
    if (ae.newRole === 'market_partner_manager') {
      if (rng.pct(synth.staff.mpmKeepsBookPct)) return ae;
      const i = rr.get(d.row.regionId) ?? 0;
      rr.set(d.row.regionId, i + 1);
      return advisors[i % advisors.length];
    }
    const merch = advisors.find((s) => s.legacyRole === 'merchandiser' && s.market === d.market);
    return merch && rng.pct(synth.staff.merchandiserBookSharePct) ? merch : ae;
  };

  // Origin doors weighted by sell-in.
  const cumulative: number[] = [];
  let acc = 0;
  for (const d of doors) cumulative.push((acc += d.row.annualSellIn));
  const pickDoor = () => {
    const x = rng.next() * acc;
    let lo = 0;
    let hi = doors.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cumulative[m] > x) hi = m;
      else lo = m + 1;
    }
    return doors[lo];
  };

  const from = dn(cfg.purchaseFrom);
  for (let i = 0; i < world.ownersKnown; i++) {
    const d = pickDoor();
    const x = rng.next() * 100;
    const watches = x < cfg.watchCountsPct[0] ? 1 : x < cfg.watchCountsPct[0] + cfg.watchCountsPct[1] ? 2 : 3;
    const lastDay = Math.floor(from + (ANNOUNCEMENT - 1 - from) * Math.sqrt(rng.next()));
    const segment =
      watches === 3 ? 'collector' : watches === 2 ? (rng.pct(70) ? 'enthusiast' : 'collector') : rng.key(cfg.segmentsOneWatch);

    const rcfg = synth.regions[d.row.regionId];
    const assignPct =
      d.row.format === 'group_owned'
        ? cfg.groupOwnedAssignRatePct
        : rcfg.marketAssignRatePct[d.market] ?? rcfg.assignRatePct;
    const advisor = rng.pct(assignPct) ? advisorFor(d) : null;
    let funnel: Funnel = advisor ? 'assigned' : 'unassigned';
    if (advisor && rng.chance(advisor.contactRate * cfg.phaseContactFactor[advisor.phase])) {
      funnel =
        yearOf(lastDay) < cfg.dormantBeforeYear && rng.pct(cfg.dormantSharePct * 3)
          ? 'dormant'
          : rng.pct(cfg.engagedSharePct) ? 'engaged' : 'contacted';
    }

    const c: ClientX = {
      row: {
        id: `C-${pad(clients.length + 1, 5)}`,
        ...name(rng),
        city: d.row.city,
        state: d.row.state,
        regionId: d.row.regionId,
        originDoorId: d.row.id,
        advisorId: advisor?.row.id ?? null,
        segment,
        consent: consent(rng, world.consentRatePct, cfg.optedOutPct),
        watchIdScanned: rng.pct(world.watchIdScanRatePct),
        lifetimeValue: 0,
        watchesOwned: 0,
        firstPurchase: dateOf(lastDay),
        lastPurchase: dateOf(lastDay),
        lastContact: null,
        serviceDue: null,
        waitlistRef: rng.pct(cfg.waitlistPct) ? rng.pick(cfg.hotRefs) : null,
        status: funnel,
        channelPref: rng.key(cfg.channelPrefs),
        propensity: 0,
        nextBestAction: '',
      },
      door: d,
      advisor,
      funnel,
      bought: false,
      lastPurchaseDay: lastDay,
      firstPurchaseDay: lastDay,
      serviceDueDay: Number.MAX_SAFE_INTEGER,
      lastContactDay: null,
      lastRef: '',
    };
    clients.push(c);

    let day = lastDay;
    for (let w = 0; w < watches; w++) {
      const product = pickProduct(rng);
      const yearsAgo = (ASOF - day) / 365;
      const price = Math.round((product.priceUsd * clamp(1 - (cfg.priceDriftPerYearPct / 100) * yearsAgo, 0.8, 1)) / 50) * 50;
      const servicedDay = day + intervalDays + rng.int(-120, 120);
      const serviced = servicedDay < ASOF - 200;
      book.addOwnership(
        c,
        {
          productRef: product.ref,
          purchasedAt: dateOf(day),
          doorId: d.row.id,
          channel: 'dealer',
          priceUsd: price,
          lastService: serviced ? dateOf(servicedDay) : null,
        },
        rng,
      );
      c.row.lifetimeValue += price;
      c.row.watchesOwned++;
      c.serviceDueDay = Math.min(c.serviceDueDay, (serviced ? servicedDay : day) + intervalDays);
      if (w === 0) c.lastRef = product.ref;
      c.firstPurchaseDay = day;
      day -= rng.int(300, 1500);
    }
    c.row.firstPurchase = dateOf(c.firstPurchaseDay);
  }
  return book;
}
