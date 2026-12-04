// Channel economics, derived only from config/world.json (ASM-04, ASM-05, ASM-15, ASM-16).
// Sell-in is revenue at wholesale value; direct revenue is at retail value.
import { world } from '@/lib/config';

/** What a dealer pays for a watch at the average retail price: retail less the dealer margin (ASM-04). */
export const WHOLESALE_UNIT_USD = Math.round(world.avgRetailPriceUsd * (1 - world.dealerMarginPct / 100));

export const LEGACY_MARGIN_PCT = world.wholesaleGrossMarginPct;
export const DIRECT_MARGIN_PCT = world.dtcGrossMarginPct;

export const legacyGrossProfit = (sellInUsd: number) => Math.round((sellInUsd * LEGACY_MARGIN_PCT) / 100);
export const directGrossProfit = (directUsd: number) => Math.round((directUsd * DIRECT_MARGIN_PCT) / 100);

/** Revenue and gross profit on one watch at the average retail price, sold each way. */
export function perWatch() {
  const legacyGp = legacyGrossProfit(WHOLESALE_UNIT_USD);
  const directGp = directGrossProfit(world.avgRetailPriceUsd);
  return {
    retailUsd: world.avgRetailPriceUsd,
    legacyRevenueUsd: WHOLESALE_UNIT_USD,
    directRevenueUsd: world.avgRetailPriceUsd,
    legacyGpUsd: legacyGp,
    directGpUsd: directGp,
    recapturedUsd: directGp - legacyGp,
  };
}

/** Expected next-90-day revenue from a group of owners: the sum of their propensities at the average retail price. */
export const expectedUsd = (propensitySum: number) => Math.round((propensitySum / 100) * world.avgRetailPriceUsd);
