// The ONE reader of config/. Everything else imports from here.
// Each file is validated with zod at module load; a bad config fails loudly.
import { z } from 'zod';
import assumptionsJson from '@/config/assumptions.json';
import kpisJson from '@/config/kpis.json';
import portalJson from '@/config/portal.json';
import researchJson from '@/config/research.json';
import talentJson from '@/config/talent.json';
import worldJson from '@/config/world.json';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
const int = z.number().int();
const pct = z.number().min(0).max(100);

// ---------- world.json ----------
const worldSchema = z.strictObject({
  asOf: isoDate,
  historyStart: isoDate,
  announcement: isoDate,
  dtcLaunch: isoDate,
  doors: int.positive(),
  annualSellInUsd: int.positive(),
  dealerMarginPct: pct,
  avgRetailPriceUsd: int.positive(),
  fieldStaff: int.positive(),
  ownersKnown: int.positive(),
  watchIdScanRatePct: pct,
  consentRatePct: pct,
  dtcGrossMarginPct: pct,
  wholesaleGrossMarginPct: pct,
  fulfillmentCostPct: pct,
  attributionWindowDays: int.positive(),
  readinessGatePct: pct,
  clientCoverageGatePct: pct,
  compBridgeQuarters: int.positive(),
  tariffPct: pct,
  regions: z.array(
    z.strictObject({ id: z.string(), name: z.string(), wave: int, doors: int.positive() }),
  ),
  waves: z.array(
    z.strictObject({
      wave: int,
      name: z.string(),
      regions: z.array(z.string()),
      noticeDate: isoDate,
      exitDate: isoDate,
      gateDate: isoDate,
    }),
  ),
  products: z.array(
    z.strictObject({
      ref: z.string(),
      family: z.string(),
      name: z.string(),
      priceUsd: int.positive(),
      mix: z.number().positive(),
    }),
  ),
});

// ---------- assumptions.json ----------
const assumptionFormat = z.enum(['count', 'usd', 'pct', 'date', 'days', 'quarters']);
const assumptionItemSchema = z.strictObject({
  id: z.string().regex(/^(FCT|ASM|SYS)-\d{2}$/),
  label: z.string(),
  value: z.string().optional(),
  world: z.string().optional(),
  format: assumptionFormat.optional(),
  detail: z.string().optional(),
  source: z.url().optional(),
  asOf: z.string().optional(),
  confidence: z.enum(['high', 'medium', 'low', 'proposed']).optional(),
  basis: z.string().optional(),
});
const assumptionsSchema = z.strictObject({
  note: z.string(),
  groups: z.array(
    z.strictObject({
      id: z.enum(['FCT', 'ASM', 'SYS']),
      name: z.string(),
      items: z.array(assumptionItemSchema),
    }),
  ),
});

// ---------- kpis.json ----------
const metricSchema = z.strictObject({
  name: z.string(),
  definition: z.string(),
  source: z.string(),
});
const kpisSchema = z.strictObject({
  note: z.string(),
  bridge: z.array(
    z.strictObject({
      id: z.string().regex(/^B\d{2}$/),
      legacy: metricSchema,
      direct: metricSchema,
      why: z.string(),
      owner: z.string(),
    }),
  ),
});

// ---------- portal.json ----------
const navItemSchema = z.strictObject({ href: z.string().startsWith('/'), label: z.string() });
const personaSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  name: z.string(),
  home: z.string().startsWith('/'),
  regionId: z.string().optional(),
  staffName: z.string().optional(),
});
const portalSchema = z.strictObject({
  product: z.string(),
  chip: z.string(),
  operator: z.string(),
  disclaimer: z.string(),
  personas: z.array(personaSchema).min(1),
  rail: z.array(navItemSchema).min(1),
  userMenu: z.array(navItemSchema),
  rejectReasons: z.array(z.string()).min(1),
});

// ---------- research.json ----------
const researchSchema = z.strictObject({
  note: z.string(),
  provider: z.string(),
  processorDefault: z.string(),
  processorEscalations: z.record(z.string(), z.string()),
  timeoutMs: int.positive(),
  maxRetries: int.min(0),
  promptVersion: z.string(),
  provenance: z.array(z.string()),
  staleAfterDays: int.positive(),
  tasks: z.strictObject({
    signals: z.array(
      z.strictObject({
        id: z.string(),
        topic: z.string(),
        question: z.string(),
        links: z.array(z.string()),
      }),
    ),
    assumptionWatch: z.strictObject({ groups: z.array(z.string()), question: z.string() }),
    marketContext: z.strictObject({ enabled: z.boolean(), note: z.string() }),
  }),
});

// ---------- talent.json ----------
const bandsSchema = z.strictObject({ low: z.number(), mid: z.number(), high: z.number() });
const talentSchema = z.strictObject({
  note: z.string(),
  reviewCadence: z.string(),
  reviewsSinceLaunch: z.string(),
  performance: z.strictObject({
    label: z.string(),
    weights: z.strictObject({
      attributedVsTargetPct: z.number(),
      bookCoveragePct: z.number(),
      consultConversionPct: z.number(),
    }),
    bands: bandsSchema,
  }),
  momentum: z.strictObject({
    label: z.string(),
    inputs: z.array(z.string()),
    weights: z.strictObject({
      readinessDelta8w: z.number(),
      stage: z.number(),
      adoptionPct: z.number(),
      academyPct: z.number(),
    }),
    bands: bandsSchema,
  }),
  grid: z.strictObject({
    rows: z.string(),
    cols: z.string(),
    cells: z.record(z.string(), z.string()),
  }),
  trackStatus: z.strictObject({
    on_track: z.array(z.string()),
    watch: z.array(z.string()),
    off_track: z.array(z.string()),
  }),
  roleFitReview: z.strictObject({
    raiseWhen: z.string(),
    consecutiveReviews: int.positive(),
    minAcademyPct: pct,
    minCoachingWeeks: int.positive(),
    outcomes: z.array(z.string()).min(1),
    decidedBy: z.string(),
    payBridgeRule: z.string(),
  }),
});

function load<T>(file: string, schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`config/${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export const world = load('world.json', worldSchema, worldJson);
export const assumptions = load('assumptions.json', assumptionsSchema, assumptionsJson);
export const kpis = load('kpis.json', kpisSchema, kpisJson);
export const portal = load('portal.json', portalSchema, portalJson);
export const research = load('research.json', researchSchema, researchJson);
export const talent = load('talent.json', talentSchema, talentJson);

export type World = z.infer<typeof worldSchema>;
export type Region = World['regions'][number];
export type Wave = World['waves'][number];
export type AssumptionItem = z.infer<typeof assumptionItemSchema>;
export type AssumptionFormat = z.infer<typeof assumptionFormat>;
export type Persona = z.infer<typeof personaSchema>;
export type NavItem = z.infer<typeof navItemSchema>;
export type KpiRow = z.infer<typeof kpisSchema>['bridge'][number];

// ---------- cross-file checks: the register and the world cannot drift ----------
function fail(message: string): never {
  throw new Error(`config check failed: ${message}`);
}

const regionIds = new Set(world.regions.map((r) => r.id));
const regionDoorSum = world.regions.reduce((sum, r) => sum + r.doors, 0);
if (regionDoorSum !== world.doors) {
  fail(`world.regions doors sum to ${regionDoorSum}, world.doors is ${world.doors}`);
}
for (const wave of world.waves) {
  for (const id of wave.regions) {
    if (!regionIds.has(id)) fail(`wave ${wave.wave} names unknown region ${id}`);
  }
}
for (const persona of portal.personas) {
  if (persona.regionId && !regionIds.has(persona.regionId)) {
    fail(`persona ${persona.id} names unknown region ${persona.regionId}`);
  }
}
for (const group of assumptions.groups) {
  for (const item of group.items) {
    if (!item.id.startsWith(`${group.id}-`)) fail(`${item.id} sits in group ${group.id}`);
    if ((item.value === undefined) === (item.world === undefined)) {
      fail(`${item.id} needs exactly one of "value" or "world"`);
    }
    if (item.world !== undefined) {
      if (!item.format) fail(`${item.id} has a world key but no format`);
      const v = (world as Record<string, unknown>)[item.world];
      if (typeof v !== 'number' && typeof v !== 'string') {
        fail(`${item.id} points at world.${item.world}, which is not a number or a date`);
      }
    }
  }
}

// ---------- helpers ----------
const assumptionIndex = new Map<string, AssumptionItem>(
  assumptions.groups.flatMap((g) => g.items.map((i) => [i.id, i] as const)),
);

/** A register entry by ID (FCT-07, ASM-11, SYS-03). Throws on an unknown ID. */
export function assumption(id: string): AssumptionItem {
  const item = assumptionIndex.get(id);
  if (!item) throw new Error(`Unknown assumption ${id}`);
  return item;
}

/** The raw value behind an entry: from world.json when it has a world key. */
export function assumptionRawValue(item: AssumptionItem): string | number {
  if (item.world !== undefined) {
    return (world as Record<string, unknown>)[item.world] as string | number;
  }
  return item.value as string;
}

export function regionById(id: string): Region | undefined {
  return world.regions.find((r) => r.id === id);
}

export function waveByNumber(n: number): Wave | undefined {
  return world.waves.find((w) => w.wave === n);
}

export const defaultPersona: Persona = portal.personas[0];

export function personaById(id: string | undefined): Persona | undefined {
  return portal.personas.find((p) => p.id === id);
}

/** The rail entry for a route, so a page title is never typed twice. */
export function railItem(href: string): NavItem {
  const item = portal.rail.find((r) => r.href === href);
  if (!item) throw new Error(`No rail item for ${href} in config/portal.json`);
  return item;
}

export function userMenuItem(href: string): NavItem {
  const item = portal.userMenu.find((r) => r.href === href);
  if (!item) throw new Error(`No user menu item for ${href} in config/portal.json`);
  return item;
}
