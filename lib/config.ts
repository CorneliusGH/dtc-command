// The ONE reader of config/. Everything else imports from here.
// Each file is validated with zod at module load; a bad config fails loudly.
import { z } from 'zod';
import academyJson from '@/config/academy.json';
import assumptionsJson from '@/config/assumptions.json';
import briefJson from '@/config/brief.json';
import kpisJson from '@/config/kpis.json';
import portalJson from '@/config/portal.json';
import researchJson from '@/config/research.json';
import synthJson from '@/config/synth.json';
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
  /** Register entries (SYS-xx) the metric is read from. */
  systems: z.array(z.string().regex(/^SYS-\d{2}$/)).min(1),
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

// ---------- academy.json ----------
const academySchema = z.strictObject({
  note: z.string(),
  modules: z
    .array(
      z.strictObject({
        id: z.string().regex(/^AC-\d{2}$/),
        name: z.string(),
        hours: z.number().positive(),
        /** New roles that take the module; everyone when absent. */
        roles: z.array(z.enum(['regional_dtc_lead', 'client_advisor', 'market_partner_manager', 'content_expert'])).min(1).optional(),
      }),
    )
    .min(1),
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
const sysId = z.string().regex(/^SYS-\d{2}$/);
const coachPresets = z.array(z.strictObject({ id: z.string(), question: z.string() })).min(1);
const portalSchema = z.strictObject({
  product: z.string(),
  chip: z.string(),
  operator: z.string(),
  disclaimer: z.string(),
  personas: z.array(personaSchema).min(1),
  rail: z.array(navItemSchema).min(1),
  userMenu: z.array(navItemSchema),
  clienteling: z.strictObject({
    note: z.string(),
    /** Propensity at or above this is the "high propensity" saved view. */
    highPropensityMin: pct,
    /** Service is "due" when the date falls within this many days from today, or has passed. */
    serviceDueWithinDays: int.positive(),
    /** A Watch ID activation is on today's list for this many days. */
    watchIdRecentDays: int.positive(),
    todayPerReason: int.positive(),
    pageSize: int.positive(),
    draftMaxOwners: int.positive(),
    draftMaxChars: int.positive(),
  }),
  /** The agents of the console, in the order their groups are listed. */
  agents: z.strictObject({
    note: z.string(),
    types: z
      .array(z.strictObject({ id: z.string(), /** Empty for an agent that reads the public web, not a client system. */ reads: z.array(sysId), cadence: z.string(), does: z.string() }))
      .min(1),
  }),
  coach: z.strictObject({
    note: z.string(),
    maxQuestionChars: int.positive(),
    /** Live questions one signed-in user may ask in a day. Past it, presets get prepared answers. */
    dailyLimit: int.positive(),
    maxOutputTokens: int.positive(),
    timeoutMs: int.positive(),
    /** The most rows of a table (team, clients in view) put in the context sent to the model. */
    contextRows: int.positive(),
    presets: z.strictObject({ national: coachPresets, region: coachPresets, book: coachPresets, change: coachPresets }),
  }),
  systems: z.strictObject({
    note: z.string(),
    platform: sysId,
    agentLayer: sysId,
    feeds: z.array(
      z.strictObject({ id: z.string(), name: z.string(), system: sysId, cadence: z.string(), screens: z.array(z.string().startsWith('/')).min(1) }),
    ),
  }),
  audit: z.strictObject({ note: z.string(), pageSize: int.positive() }),
  rejectReasons: z.array(z.string()).min(1),
});

// ---------- brief.json ----------
const briefSchema = z.strictObject({
  note: z.string(),
  title: z.string(),
  subtitle: z.string(),
  sections: z.array(z.strictObject({ heading: z.string(), paragraphs: z.array(z.string()).optional(), list: z.array(z.string()).optional() })),
  phases: z.array(z.strictObject({ name: z.string(), weeks: int.positive().nullable(), where: z.string(), does: z.string() })).min(1),
  agentsHeading: z.string(),
  registerNote: z.string(),
});

// ---------- research.json ----------
const researchSchema = z.strictObject({
  note: z.string(),
  provider: z.string(),
  processorDefault: z.string(),
  processorEscalations: z.record(z.string(), z.string()),
  timeoutMs: int.positive(),
  maxRetries: int.min(0),
  /** Task runs in flight at once. */
  concurrency: int.positive(),
  /** Seconds between status checks on a run. */
  pollSeconds: int.positive(),
  /** Signals shown on the VP home, in list order. */
  homeSignals: int.positive(),
  promptVersion: z.string(),
  provenance: z.array(z.string()),
  staleAfterDays: int.positive(),
  tasks: z.strictObject({
    signals: z.array(
      z.strictObject({
        id: z.string().regex(/^SIG-[A-Z0-9]+$/),
        topic: z.string(),
        question: z.string(),
        links: z.array(z.string()),
      }),
    ),
    /** `alsoUpdate`: world.json keys that state the same fact as a register entry, to change by hand with it. */
    assumptionWatch: z.strictObject({ groups: z.array(z.string()), alsoUpdate: z.record(z.string(), z.array(z.string()).min(1)), question: z.string() }),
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
  scoring: z.strictObject({
    note: z.string(),
    trailingWeeks: int.positive(),
    attributedCapPct: z.number().positive(),
    consultConversionBenchmarkPct: z.number().positive(),
    readinessDeltaWeeks: int.positive(),
    readinessDeltaFullPoints: z.number().positive(),
    stageScores: z.strictObject({
      resisting: pct,
      learning: pct,
      practicing: pct,
      champion: pct,
    }),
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

// ---------- synth.json (generator parameters) ----------
const range = z.tuple([z.number(), z.number()]);
const stageId = z.enum(['resisting', 'learning', 'practicing', 'champion']);
const curveId = z.enum(['steady', 'coached', 'stalled']);
const phaseNumbers = z.strictObject({ exited: z.number(), noticed: z.number(), open: z.number() });
const byStage = <T extends z.ZodType>(v: T) =>
  z.strictObject({ resisting: v, learning: v, practicing: v, champion: v });
const byLegacyRole = <T extends z.ZodType>(v: T) =>
  z.strictObject({
    regional_sales_director: v,
    account_executive: v,
    retail_trainer: v,
    merchandiser: v,
  });
const newRoleId = z.enum([
  'regional_dtc_lead',
  'client_advisor',
  'market_partner_manager',
  'content_expert',
]);
const legacyRoleId = z.enum([
  'regional_sales_director',
  'account_executive',
  'retail_trainer',
  'merchandiser',
]);
const geo = { lat: z.number(), lon: z.number() };
const months12 = z.array(z.number().positive()).length(12);
const perRegionCap = z.strictObject({ pendingPerRegion: int.min(0), decidedPerRegion: int.min(0) });

const synthSchema = z.strictObject({
  note: z.string(),
  seed: z.string().min(1),
  activityWeeks: int.positive(),
  boutiques: z.array(
    z.strictObject({ city: z.string(), state: z.string(), regionId: z.string(), ...geo }),
  ),
  regions: z.record(
    z.string(),
    z.strictObject({
      markets: z.array(z.string()).length(5),
      assignRatePct: pct,
      marketAssignRatePct: z.record(z.string(), pct),
      cities: z
        .array(
          z.strictObject({
            city: z.string(),
            state: z.string(),
            market: z.string(),
            weight: z.number().positive(),
            ...geo,
          }),
        )
        .min(5),
    }),
  ),
  doors: z.strictObject({
    formats: z.array(
      z.strictObject({
        id: z.enum(['independent', 'regional_chain', 'national_chain', 'department_store', 'group_owned']),
        sharePct: pct,
        sellInMultiplier: z.number().positive(),
      }),
    ),
    sellInSigma: z.number().positive(),
    cityWeightExponent: z.number(),
    sellInRoundUsd: int.positive(),
    weeksOfStock: z.number().positive(),
    stockNoise: range,
    partnerSince: range,
    trainedStaff: range,
    displayScore: range,
    dsoDays: range,
    servicePartnersWave1: int.min(0),
    thinMarket: z.strictObject({ maxCityWeight: z.number(), minMilesToBoutique: z.number() }),
    groupOwnedMinCityWeight: z.number(),
    chainMinCityWeight: z.number(),
    windDown: z.strictObject({
      depletion: range,
      noBuybackSharePct: pct,
      buybackPart: range,
      exitBuybackShare: range,
    }),
    names: z.strictObject({
      stems: z.array(z.string()).min(100),
      pairSeconds: z.array(z.string()).min(1),
      suffixes: z.array(z.string()).min(1),
      pairSharePct: pct,
      regionalChains: z.record(z.string(), z.array(z.string()).min(1)),
      nationalChains: z.array(z.string()).min(1),
      departmentStores: z.array(z.string()).min(1),
      groupOwned: z.string(),
    }),
  }),
  sellIn: z.strictObject({
    seasonality: months12,
    afterAnnouncement: z.number(),
    groupOwnedAfterAnnouncement: z.number(),
    noticeStart: z.number(),
    atExit: z.number(),
    weeklyNoiseSigma: z.number(),
    roundUsd: int.positive(),
  }),
  sellThrough: z.strictObject({
    consumerSeasonality: months12,
    afterAnnouncement: z.number(),
    atExit: z.number(),
    noisePct: pct,
  }),
  directPlan: z.strictObject({
    launchRampWeeks: z.number().positive(),
    launchFloor: z.number(),
    channels: z.strictObject({
      ecommerce: z.strictObject({ pre: z.number(), post: z.number() }),
      advisor_assisted: z.strictObject({ pre: z.number(), post: z.number() }),
      boutique: z.strictObject({ pre: z.number(), post: z.number() }),
    }),
    rampWeeksByWave: z.record(z.string(), z.number().positive()),
    holiday: months12,
  }),
  staff: z.strictObject({
    roles: z.array(
      z.strictObject({ legacy: legacyRoleId, next: newRoleId, perRegion: int.positive() }),
    ),
    marketPartnerManagersPerRegion: int.min(0),
    roleWeights: z.strictObject({
      client_advisor: z.number(),
      market_partner_manager: z.number(),
      content_expert: z.number(),
      regional_dtc_lead: z.number(),
    }),
    merchandiserWeight: z.number(),
    merchandiserBookSharePct: pct,
    mpmKeepsBookPct: pct,
    tenureYears: byLegacyRole(range),
    legacyAttainPct: range,
    stageCounts: z.record(z.string(), byStage(int.min(0))),
    stages: byStage(
      z.strictObject({
        readiness: range,
        adoptionPct: range,
        academyPct: range,
        attainPct: range,
        convRatePct: range,
        contactRatePct: range,
        bookRatePct: pct,
        curve: curveId,
      }),
    ),
    phaseReadinessShift: phaseNumbers,
    readinessStart: range,
    readinessCurveK: phaseNumbers,
    stalledPeakWeeksAfterLaunch: z.number(),
    stalledPeakAbove: z.number(),
    productivityExponent: z.number(),
    doorVisitsPerWeek: byLegacyRole(range),
    visitFade: z.strictObject({
      afterAnnouncement: z.number(),
      noticeStart: z.number(),
      atExit: z.number(),
      afterExit: z.number(),
      resistingFloor: z.number(),
      mpmAfterExit: z.number(),
    }),
    attrition: z.strictObject({ highTenureYears: int, mediumTenureYears: int }),
    fixedRegionId: z.string(),
    northeast: z.array(
      z.strictObject({
        name: z.string(),
        legacyRole: legacyRoleId,
        newRole: newRoleId,
        homeCity: z.string(),
        market: z.string().nullable(),
        tenureYears: int.positive(),
        stage: stageId,
        readiness: pct,
        adoptionPct: pct,
        academyPct: pct,
        attritionRisk: z.enum(['low', 'medium', 'high']),
        attainPct: z.number().positive(),
        convRatePct: pct,
        contactRatePct: pct,
        curve: curveId,
        legacyAttainPct: z.number().positive(),
        repeatBuyerBoost: z.boolean().optional(),
        coaching: z
          .strictObject({ since: isoDate, coach: z.string(), readinessBefore: pct })
          .optional(),
        weakFamily: z.strictObject({ family: z.string(), weight: z.number() }).optional(),
      }),
    ),
    /** People whose results changed pace: their share of attributed orders is multiplied by `before` up to `at`, by `after` from it. */
    paceChanges: z.array(
      z.strictObject({
        name: z.string(),
        regionId: z.string(),
        at: isoDate,
        before: z.number().positive(),
        after: z.number().positive(),
        note: z.string(),
      }),
    ),
    firstNames: z.array(z.string()).min(50),
    lastNames: z.array(z.string()).min(50),
  }),
  clients: z.strictObject({
    watchCountsPct: z.array(pct).length(3),
    purchaseFrom: isoDate,
    priceDriftPerYearPct: z.number(),
    serviceIntervalYears: int.positive(),
    optedOutPct: pct,
    segmentsOneWatch: z.record(z.string(), z.number()),
    segmentsNew: z.record(z.string(), z.number()),
    channelPrefs: z.record(z.string(), z.number()),
    waitlistPct: pct,
    /** Share of Watch ID activations made since the announcement; the rest date from after the purchase. */
    watchIdSinceAnnouncementPct: pct,
    hotRefs: z.array(z.string()),
    groupOwnedAssignRatePct: pct,
    phaseContactFactor: phaseNumbers,
    engagedSharePct: pct,
    dormantSharePct: pct,
    dormantBeforeYear: int,
    newConsentOptInPct: pct,
    newWatchIdPct: pct,
    propensity: z.record(z.string(), z.number()),
  }),
  orders: z.strictObject({
    personalLinkSharePct: pct,
    boutiqueAppointmentSharePct: pct,
    disputedPctOfAssisted: pct,
    disputeGapDays: range,
    disputeSameProductPct: pct,
    repeatBuyerKnownSharePct: pct,
    knownClientSharePct: z.record(z.string(), pct),
    assistedAttributionPct: z.strictObject({ consult_30d: pct, appointment: pct, personal_link: pct }),
    repatriatedSharePct: pct,
    daysToShip: z.strictObject({ central_dc: range, repatriated_stock: range, boutique: range }),
    countNoisePct: pct,
    sessionConversionPct: z.number().positive(),
  }),
  metrics: z.strictObject({
    showRatePct: pct,
    trickleConsults: byStage(z.number()),
    coopPctOfSellIn: z.number(),
    marketingPctOfDirect: z.number(),
    launchMarketingUsd: int,
    launchMarketingWeeks: int.positive(),
    dealerScanPct: pct,
    directScanPct: pct,
    noisePct: pct,
  }),
  kpi: z.strictObject({
    note: z.string(),
    unitsPerDealerLine: z.number().positive(),
    dealerFillRatePct: z.strictObject({ beforeAnnouncement: range, afterAnnouncement: range }),
    divertedPctOfSellThrough: z.strictObject({ normal: range, onNotice: range }),
    fromStockPct: z.strictObject({ atLaunch: pct, now: pct, noisePct: pct }),
    waitlist: z.strictObject({
      servedPctOfOrders: pct,
      waitDays: z.strictObject({ atLaunch: z.number().positive(), now: z.number().positive() }),
      within30Pct: z.strictObject({ atLaunch: pct, now: pct }),
      noisePct: pct,
    }),
    financedPctOfDirect: range,
    returnsPctOfDirect: range,
  }),
  products: z.strictObject({ stockWeeks: range, hotStockWeeks: range, inTransitWeeks: range }),
  agents: z.strictObject({
    pendingWindowDays: int.positive(),
    rejectSharePct: pct,
    outreach: perRegionCap.extend({ minOwners: int.positive(), maxOwnersInPayload: int.positive() }),
    attribution: z.strictObject({
      proposeWithinDays: int.positive(),
      maxPendingPerRegion: int.min(0),
      maxDecidedPerRegion: int.min(0),
    }),
    allocation: perRegionCap.extend({ minClients: int.positive() }),
    stockBuyback: perRegionCap.extend({ minUnits: int.positive() }),
    serviceCoverage: z.strictObject({ pendingPerRegion: int.min(0), rejectedWave1: int.min(0) }),
    coaching: z.strictObject({ weeks: int.positive(), sharedCreditPct: pct, wave1ProposedDaysAfterLaunch: int }),
    waveGate: z.strictObject({ delayWeeks: int.positive() }),
  }),
  tieouts: z.strictObject({
    readinessUnderGateMaxGap: z.number().positive(),
    coverageUnderGateMaxGap: z.number().positive(),
    wave1CrossoverWeeks: range,
    northeastCrossoverLastWeeks: int.positive(),
    proposals: range,
    trackSharePct: z.strictObject({ on_track: range, watch: range, off_track: range }),
    minTrackMovers: int.positive(),
    ownersKnownTolerancePct: z.number(),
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
export const synth = load('synth.json', synthSchema, synthJson);
export const academy = load('academy.json', academySchema, academyJson);
export const brief = load('brief.json', briefSchema, briefJson);

export type World = z.infer<typeof worldSchema>;
export type Region = World['regions'][number];
export type Wave = World['waves'][number];
export type AssumptionItem = z.infer<typeof assumptionItemSchema>;
export type AssumptionFormat = z.infer<typeof assumptionFormat>;
export type Persona = z.infer<typeof personaSchema>;
export type NavItem = z.infer<typeof navItemSchema>;
export type KpiRow = z.infer<typeof kpisSchema>['bridge'][number];
export type KpiMetric = KpiRow['legacy'];
export type CoachScope = keyof z.infer<typeof portalSchema>['coach']['presets'];
export type AgentType = z.infer<typeof portalSchema>['agents']['types'][number];
export type AcademyModule = z.infer<typeof academySchema>['modules'][number];
export type Synth = z.infer<typeof synthSchema>;
export type Stage = z.infer<typeof stageId>;
export type NewRole = z.infer<typeof newRoleId>;
export type LegacyRole = z.infer<typeof legacyRoleId>;
export type RosterEntry = Synth['staff']['northeast'][number];
/** Where a region stands today: its wave has exited, has had notice served, or is still open. */
export type Phase = 'exited' | 'noticed' | 'open';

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
for (const region of world.regions) {
  if (!synth.regions[region.id]) fail(`synth.json has no generator settings for region ${region.id}`);
  if (region.id !== synth.staff.fixedRegionId && !synth.staff.stageCounts[region.id]) {
    fail(`synth.json staff.stageCounts is missing region ${region.id}`);
  }
}
const staffPerRegion = synth.staff.roles.reduce((sum, r) => sum + r.perRegion, 0);
if (staffPerRegion * world.regions.length !== world.fieldStaff) {
  fail(`synth staff roles give ${staffPerRegion * world.regions.length} people, world.fieldStaff is ${world.fieldStaff}`);
}
if (synth.staff.northeast.length !== staffPerRegion) {
  fail(`synth staff.northeast lists ${synth.staff.northeast.length} people, a region has ${staffPerRegion}`);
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
for (const row of kpis.bridge) {
  for (const id of [...row.legacy.systems, ...row.direct.systems]) {
    if (!assumptionIndex.has(id)) fail(`kpis.json ${row.id} names ${id}, which is not in the register`);
  }
}
for (const role of ['regional_dtc_lead', 'client_advisor', 'market_partner_manager', 'content_expert'] as const) {
  if (!academy.modules.some((m) => !m.roles || m.roles.includes(role))) fail(`academy.json has no module for ${role}`);
}

for (const s of research.tasks.signals) {
  for (const id of s.links) {
    if (!assumptionIndex.has(id) && !kpis.bridge.some((b) => b.id === id)) fail(`research.json ${s.id} links ${id}, which is neither a register entry nor a KPI bridge row`);
  }
}
for (const [id, keys] of Object.entries(research.tasks.assumptionWatch.alsoUpdate)) {
  if (!assumptionIndex.has(id)) fail(`research.json alsoUpdate names ${id}, which is not in the register`);
  for (const k of keys) if (!(k in world)) fail(`research.json alsoUpdate ${id} names world.${k}, which does not exist`);
}
for (const g of research.tasks.assumptionWatch.groups) if (!assumptions.groups.some((x) => x.id === g)) fail(`research.json assumptionWatch names unknown group ${g}`);

const railHrefs = new Set(portal.rail.map((r) => r.href));
for (const a of portal.agents.types) for (const id of a.reads) if (!assumptionIndex.has(id)) fail(`portal.json agent ${a.id} reads ${id}, which is not in the register`);
for (const id of [portal.systems.platform, portal.systems.agentLayer]) if (!assumptionIndex.has(id)) fail(`portal.json systems names ${id}, which is not in the register`);
for (const f of portal.systems.feeds) {
  if (!assumptionIndex.has(f.system)) fail(`portal.json feed ${f.id} names ${f.system}, which is not in the register`);
  for (const href of f.screens) if (!railHrefs.has(href)) fail(`portal.json feed ${f.id} names screen ${href}, which is not in the rail`);
}
for (const section of brief.sections) {
  for (const text of [...(section.paragraphs ?? []), ...(section.list ?? [])]) {
    for (const m of text.matchAll(/\{([A-Z]{3}-\d{2})\}/g)) if (!assumptionIndex.has(m[1])) fail(`brief.json cites ${m[1]}, which is not in the register`);
  }
}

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

/** exited | noticed | open, from the region's wave dates against world.asOf. */
export function regionPhase(regionId: string): Phase {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!wave) throw new Error(`Unknown region ${regionId}`);
  if (wave.exitDate <= world.asOf) return 'exited';
  if (wave.noticeDate <= world.asOf) return 'noticed';
  return 'open';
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
