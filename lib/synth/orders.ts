// PRD 4.6: direct orders from launch week, per region and week, by channel, with
// attribution (including disputed), fulfilment and margin.
import type { Prisma } from '@prisma/client';
import { synth, world } from '@/lib/config';
import { planShares } from '@/lib/plan';
import { AVG_ORDER_USD, pickProduct, type ClientBook, type ClientX } from './clients';
import { regionBaseWeekly, type DoorX } from './doors';
import { paceAt, type StaffX } from './staff';
import { LAUNCH_WEEK, WEEKS, at, carryApportion, dateOf, dn, pad, stream, sum } from './util';

export type Dispute = {
  consultDay: number;
  gapDays: number;
  sameProduct: boolean;
  discussedRef: string;
  /** Set when a person already decided it (wave 1 history). */
  resolved?: 'approved' | 'rejected';
};
export type OrderX = {
  row: Prisma.OrderCreateManyInput;
  day: number;
  minutes: number;
  week: number;
  /** The advisor credited, or for a dispute the advisor who held the consult. */
  staff: StaffX | null;
  client: ClientX;
  dispute?: Dispute;
};

export const ATTRIBUTED = new Set(['personal_link', 'consult_30d', 'appointment']);
export const isAttributed = (o: OrderX) => o.row.advisorId != null && ATTRIBUTED.has(o.row.attribution);

export function buildOrders(doors: DoorX[], staff: StaffX[], book: ClientBook): OrderX[] {
  const cfg = synth.orders;
  const orders: OrderX[] = [];
  const firstExit = Math.min(...world.waves.map((w) => dn(w.exitDate)));
  const lastReadiness = (s: StaffX) => s.readinessWeekly[s.readinessWeekly.length - 1];

  for (const region of world.regions) {
    const rng = stream(`orders/${region.id}`);
    const base = regionBaseWeekly(doors, region.id);
    const sellers = staff.filter((s) => s.row.regionId === region.id && s.weight > 0);
    const sellerIds = sellers.map((s) => s.row.id);
    const share = carryApportion();
    const boutiqueCities = synth.boutiques.filter((b) => b.regionId === region.id);
    let disputeCarry = 0;

    // Known owners an advisor can sell to: engaged first, then contacted. Each buys direct once.
    const pools = new Map<string, ClientX[]>();
    for (const s of sellers) {
      const mine = book.clients.filter((c) => c.advisor === s && (c.funnel === 'engaged' || c.funnel === 'contacted'));
      const shuffled = rng.shuffle(mine);
      pools.set(s.row.id, [...shuffled.filter((c) => c.funnel === 'contacted'), ...shuffled.filter((c) => c.funnel === 'engaged')]);
    }
    const regionPool = rng.shuffle(book.clients.filter((c) => c.row.regionId === region.id && c.door));
    const knownFrom = (pool: ClientX[] | undefined): ClientX | null => {
      while (pool && pool.length) {
        const c = pool.pop()!;
        if (!c.bought) return c;
      }
      return null;
    };

    for (const week of WEEKS.slice(LAUNCH_WEEK)) {
      if (week.days === 0) continue;
      const shares = planShares(region.id, week.iso);
      const count = (s: number) =>
        Math.max(0, Math.round(((base * s * (week.days / 7)) / AVG_ORDER_USD) * rng.jitter(cfg.countNoisePct)));
      const nAssisted = count(shares.advisor_assisted);
      const nBoutique = count(shares.boutique);
      disputeCarry += (nAssisted * cfg.disputedPctOfAssisted) / 100;
      const nDisputed = Math.floor(disputeCarry);
      disputeCarry -= nDisputed;
      const nEcom = Math.max(count(shares.ecommerce), nDisputed);
      const nLink = Math.round(((nEcom - nDisputed) * cfg.personalLinkSharePct) / 100);
      const nAppt = Math.round((nBoutique * cfg.boutiqueAppointmentSharePct) / 100);

      // Attributed orders go to people by role weight, attainment and how far along they are.
      const weights = sellers.map(
        (s) =>
          s.weight *
          s.attain *
          (s.readinessWeekly[week.index] / lastReadiness(s)) ** synth.staff.productivityExponent *
          paceAt(s, week.mid),
      );
      const perSeller = share(nAssisted + nLink + nAppt, sellerIds, weights);
      const owners = rng.shuffle(sellers.flatMap((s, i) => Array.from({ length: perSeller[i] }, () => s)));
      const kinds = rng.shuffle([
        ...Array.from({ length: nAssisted }, () => 'assisted' as const),
        ...Array.from({ length: nLink }, () => 'link' as const),
        ...Array.from({ length: nAppt }, () => 'appt' as const),
      ]);

      const add = (
        channel: 'ecommerce' | 'advisor_assisted' | 'boutique',
        attribution: string,
        seller: StaffX | null,
        disputed = false,
      ) => {
        const day = week.start + rng.int(0, week.days - 1);
        const minutes = rng.int(8 * 60, 22 * 60);
        const product = pickProduct(rng, seller?.weakFamily);
        const role = seller ? seller.newRole : channel;
        const knownPct = seller?.repeatBuyerBoost ? cfg.repeatBuyerKnownSharePct : cfg.knownClientSharePct[role] ?? 0;
        let client = rng.pct(disputed ? 100 : knownPct)
          ? knownFrom(seller ? pools.get(seller.row.id) : regionPool)
          : null;
        client ??= book.newClient(
          region.id,
          seller,
          day,
          rng,
          channel === 'boutique' && boutiqueCities.length ? rng.pick(boutiqueCities) : undefined,
        );
        client.bought = true;
        const from =
          channel === 'boutique'
            ? 'boutique'
            : day >= firstExit && rng.pct(cfg.repatriatedSharePct) ? 'repatriated_stock' : 'central_dc';
        const ship = cfg.daysToShip[from as keyof typeof cfg.daysToShip];
        const o: OrderX = {
          row: {
            id: '',
            placedAt: at(day, minutes),
            channel,
            clientId: client.row.id,
            regionId: region.id,
            advisorId: seller?.row.id ?? null,
            attribution,
            productRef: product.ref,
            netUsd: product.priceUsd,
            marginPct: world.dtcGrossMarginPct,
            fulfilledFrom: from,
            daysToShip: rng.int(ship[0], ship[1]),
          },
          day,
          minutes,
          week: week.index,
          staff: seller,
          client,
        };
        if (disputed) {
          const gapDays = rng.int(cfg.disputeGapDays[0], cfg.disputeGapDays[1]);
          const sameProduct = rng.pct(cfg.disputeSameProductPct);
          o.dispute = {
            consultDay: day - gapDays,
            gapDays,
            sameProduct,
            discussedRef: sameProduct ? product.ref : pickProduct(rng).ref,
          };
        }
        orders.push(o);
      };

      kinds.forEach((kind, i) => {
        const seller = owners[i];
        if (kind === 'assisted') add('advisor_assisted', rng.key(cfg.assistedAttributionPct), seller);
        else if (kind === 'link') add('ecommerce', 'personal_link', seller);
        else add('boutique', 'appointment', seller);
      });
      for (let i = 0; i < nDisputed; i++) {
        add('ecommerce', 'disputed', rng.weighted(sellers, (s) => weights[sellers.indexOf(s)] + 1e-9), true);
      }
      for (let i = 0; i < nEcom - nLink - nDisputed; i++) add('ecommerce', 'none', null);
      for (let i = 0; i < nBoutique - nAppt; i++) add('boutique', 'none', null);
    }
  }

  // Wave 1 history: disputes with strong evidence were already put to a person and decided.
  const acfg = synth.agents;
  const decideRng = stream('orders/disputes');
  for (const region of world.regions) {
    const exited = dn(world.waves.find((w) => w.wave === region.wave)!.exitDate) <= dn(world.asOf);
    if (!exited) continue;
    orders
      .filter((o) => o.row.regionId === region.id && o.dispute && strongEvidence(o))
      .sort((a, b) => b.row.netUsd - a.row.netUsd || a.day - b.day || a.minutes - b.minutes)
      .slice(0, acfg.attribution.maxDecidedPerRegion)
      .forEach((o) => {
        const approved = !decideRng.pct(acfg.rejectSharePct);
        o.dispute!.resolved = approved ? 'approved' : 'rejected';
        o.row.attribution = approved ? 'consult_30d' : 'none';
        if (!approved) o.row.advisorId = null;
      });
  }

  orders.sort((a, b) => a.day - b.day || a.minutes - b.minutes || a.row.regionId.localeCompare(b.row.regionId));
  const ownRng = stream('orders/ownership');
  orders.forEach((o, i) => {
    o.row.id = `O-${pad(i + 1, 6)}`;
    const c = o.client;
    book.addOwnership(
      c,
      {
        productRef: o.row.productRef,
        purchasedAt: dateOf(o.day),
        doorId: null,
        channel: o.row.channel,
        priceUsd: o.row.netUsd,
        lastService: null,
      },
      ownRng,
    );
    c.row.lifetimeValue += o.row.netUsd;
    c.row.watchesOwned++;
    c.lastPurchaseDay = Math.max(c.lastPurchaseDay, o.day);
    c.lastRef = o.row.productRef;
  });
  return orders;
}

/** The attribution agent only proposes when the consult was recent and about the same watch. */
export function strongEvidence(o: OrderX): boolean {
  return !!o.dispute && o.dispute.sameProduct && o.dispute.gapDays <= synth.agents.attribution.proposeWithinDays;
}

export const orderTotal = (orders: OrderX[]) => sum(orders.map((o) => o.row.netUsd));
