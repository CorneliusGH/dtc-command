// Seed: wipes and rebuilds the synthetic world (PRD 4) and keeps the sign-in user.
// Deterministic: lib/synth builds the world in memory from config and one fixed seed.
// The tie-outs (PRD 4.9) run first; if one fails nothing is written and the exit code is 1.
//   npm run seed              build, check, load
//   npm run seed -- --dry-run build and check only, no database
import './_env';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { world } from '@/lib/config';
import { DECISION_ACTIVITY_PREFIX, LOGGED_DRAFT_PREFIX } from '@/lib/data/proposals';
import { getRegionSummaries } from '@/lib/data/regions';
import { listStaff } from '@/lib/data/staff';
import { getChannelEconomics } from '@/lib/data/transition';
import { qtdRange } from '@/lib/dates';
import { db } from '@/lib/db';
import { generateWorld, type SynthWorld } from '@/lib/synth/generate';
import { printTieOuts, tieOuts } from '@/lib/synth/tieouts';

const BCRYPT_ROUNDS = 12;
const CHUNK = 2000;

const envSchema = z.object({
  SEED_USER_EMAIL: z.email(),
  SEED_USER_PASSWORD: z.string().min(8, 'at least 8 characters'),
  SEED_USER_NAME: z.string().min(1).optional(),
});

/** "first.last@example.com" → "First Last", when SEED_USER_NAME is not set. */
function nameFromEmail(email: string): string {
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

async function seedUser() {
  const env = envSchema.safeParse(process.env);
  if (!env.success) {
    throw new Error(
      `Set SEED_USER_EMAIL and SEED_USER_PASSWORD in .env.local.\n${z.prettifyError(env.error)}`,
    );
  }
  const email = env.data.SEED_USER_EMAIL.trim().toLowerCase();
  const name = env.data.SEED_USER_NAME ?? nameFromEmail(email);
  const passwordHash = await bcrypt.hash(env.data.SEED_USER_PASSWORD, BCRYPT_ROUNDS);

  await db.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { email, name, passwordHash },
  });
  console.log(`Sign-in user ready: ${email}`);
}

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

/** Wipe the world and reload it in one transaction: a failure leaves the old data in place. */
async function load(w: SynthWorld) {
  const counts: [string, number][] = [];
  await db.$transaction(
    async (tx) => {
      // Children first. Users are kept. Audit rows about the old world go; sign-ins stay.
      await tx.auditEvent.deleteMany({ where: { NOT: { entity: { in: ['User', 'Persona'] } } } });
      await tx.agentProposal.deleteMany();
      await tx.activity.deleteMany();
      await tx.order.deleteMany();
      await tx.ownership.deleteMany();
      await tx.weeklyStaffMetric.deleteMany();
      await tx.weeklyRegionMetric.deleteMany();
      await tx.weeklyDoorMetric.deleteMany();
      await tx.client.deleteMany();
      await tx.door.deleteMany();
      await tx.staff.deleteMany();
      await tx.product.deleteMany();
      await tx.region.deleteMany();

      const put = async <T>(name: string, rows: T[], insert: (data: T[]) => Promise<unknown>) => {
        for (const part of chunks(rows)) await insert(part);
        counts.push([name, rows.length]);
      };
      await put('Region', w.regions, (data) => tx.region.createMany({ data }));
      await put('Product', w.products, (data) => tx.product.createMany({ data }));
      await put('Staff', w.staff.map((s) => s.row), (data) => tx.staff.createMany({ data }));
      await put('Door', w.doors.map((d) => d.row), (data) => tx.door.createMany({ data }));
      await put('Client', w.book.clients.map((c) => c.row), (data) => tx.client.createMany({ data }));
      await put('Ownership', w.book.ownerships, (data) => tx.ownership.createMany({ data }));
      await put('Order', w.orders.map((o) => o.row), (data) => tx.order.createMany({ data }));
      await put('Activity', w.activities, (data) => tx.activity.createMany({ data }));
      await put('WeeklyStaffMetric', w.staffWeeks, (data) => tx.weeklyStaffMetric.createMany({ data }));
      await put('WeeklyRegionMetric', w.regionWeeks, (data) => tx.weeklyRegionMetric.createMany({ data }));
      await put('WeeklyDoorMetric', w.doorWeeks, (data) => tx.weeklyDoorMetric.createMany({ data }));
      await put('AgentProposal', w.proposals, (data) => tx.agentProposal.createMany({ data }));
      await put('AuditEvent (seeded decisions)', w.audits, (data) => tx.auditEvent.createMany({ data }));
    },
    { maxWait: 30_000, timeout: 600_000 },
  );
  return counts;
}

/** Read the loaded world back and confirm it is what was generated. */
async function verify(w: SynthWorld, counts: [string, number][]): Promise<boolean> {
  const [doors, staff, clients, orders, proposals, sellIn, orderUsd, regionUsd, staffUsd] = await Promise.all([
    db.door.count(),
    db.staff.count(),
    db.client.count(),
    db.order.count(),
    db.agentProposal.count(),
    db.door.aggregate({ _sum: { annualSellIn: true } }),
    db.order.aggregate({ _sum: { netUsd: true } }),
    db.weeklyRegionMetric.aggregate({ _sum: { dtcEcomUsd: true, dtcAssistedUsd: true, boutiqueUsd: true } }),
    db.weeklyStaffMetric.aggregate({ _sum: { attributedUsd: true } }),
  ]);
  const attributed = await db.order.aggregate({
    _sum: { netUsd: true },
    where: { advisorId: { not: null }, attribution: { in: ['personal_link', 'consult_30d', 'appointment'] } },
  });
  const region = (regionUsd._sum.dtcEcomUsd ?? 0) + (regionUsd._sum.dtcAssistedUsd ?? 0) + (regionUsd._sum.boutiqueUsd ?? 0);
  // The same functions the screens call: the VP home and the region rows must agree on QTD.
  const [econ, summaries, team] = await Promise.all([getChannelEconomics(), getRegionSummaries(), listStaff()]);
  const qtdOrders = await db.order.aggregate({ _sum: { netUsd: true }, where: { placedAt: qtdRange() } });
  const qtdAttributed = await db.order.aggregate({
    _sum: { netUsd: true },
    where: { placedAt: qtdRange(), advisorId: { not: null }, attribution: { in: ['personal_link', 'consult_30d', 'appointment'] } },
  });
  const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  // Every child event of a bulk action sits under a parent: the event whose id is the batch ID.
  const batched = await db.auditEvent.findMany({ where: { batchId: { not: null } }, select: { id: true, batchId: true } });
  const auditParents = new Set(batched.filter((a) => a.id === a.batchId).map((a) => a.id));
  const auditChildren = batched.filter((a) => a.id !== a.batchId);
  const auditParented = auditChildren.filter((a) => auditParents.has(a.batchId!)).length;
  const checks: [string, number, number][] = [
    ['QTD direct revenue: VP home = sum of the regions (USD)', sumOf(summaries.map((r) => r.qtd.directUsd)), econ?.direct.rev ?? -1],
    ['QTD direct revenue: VP home = orders in the window (USD)', qtdOrders._sum.netUsd ?? 0, econ?.direct.rev ?? -1],
    ['QTD wholesale sell-in: VP home = sum of the regions (USD)', sumOf(summaries.map((r) => r.qtd.sellInUsd)), econ?.legacy.rev ?? -1],
    ['QTD attributed revenue: team table = attributed orders in the window (USD)', qtdAttributed._sum.netUsd ?? 0, sumOf(team.filter((s) => s.newRole !== 'regional_dtc_lead').map((s) => s.attributedQtd))],
    ['Doors in database', w.doors.length, doors],
    ['Staff in database', w.staff.length, staff],
    ['Clients in database', w.book.clients.length, clients],
    ['Orders in database', w.orders.length, orders],
    ['Proposals in database', w.proposals.length, proposals],
    ['Audit child events with a parent event, in database', auditChildren.length, auditParented],
    ['Sell-in in database (USD)', world.annualSellInUsd, sellIn._sum.annualSellIn ?? 0],
    ['Region direct revenue = orders, in database (USD)', orderUsd._sum.netUsd ?? 0, region],
    ['Staff attributed revenue = attributed orders, in database (USD)', attributed._sum.netUsd ?? 0, staffUsd._sum.attributedUsd ?? 0],
  ];
  console.log('\nLoaded:');
  for (const [name, n] of counts) console.log(`  ${name.padEnd(32)} ${n.toLocaleString('en-US')}`);
  console.log('\nRead back from the database:');
  let ok = true;
  for (const [name, expected, actual] of checks) {
    const pass = expected === actual;
    ok &&= pass;
    console.log(`  ${name.padEnd(76)} ${actual.toLocaleString('en-US').padStart(14)}  ${pass ? 'ok' : `FAIL (expected ${expected})`}`);
  }
  return ok;
}

type RecordedEffect = { kind?: string; model?: string; id?: string; field?: string; before?: string | number };

/**
 * demo:reset: put back everything decided since the seed and keep the world.
 * Undoes each approval's recorded effects (newest first), removes the activities decisions
 * created, reopens the proposals as generated, and clears the audit rows written since seeding.
 */
async function resetDecisions() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set: run "vercel env pull .env.local" first.');
  console.log('Resetting decisions made since the seed...');
  const w = generateWorld();
  const summary = await db.$transaction(
    async (tx) => {
      const audits = await tx.auditEvent.findMany({ orderBy: [{ at: 'desc' }, { id: 'desc' }] });
      const since = audits.filter((a) => (a.detail as { seeded?: boolean } | null)?.seeded !== true);
      let undone = 0;
      for (const a of since) {
        const effects = ((a.detail as { effects?: RecordedEffect[] } | null)?.effects ?? []).slice().reverse();
        for (const e of effects) {
          if (e.kind !== 'set' || !e.id || !e.field || e.before === undefined) continue;
          const data = { [e.field]: e.field === 'advisorId' && e.before === '' ? null : e.before };
          if (e.model === 'Door') await tx.door.update({ where: { id: e.id }, data });
          else if (e.model === 'Order') await tx.order.update({ where: { id: e.id }, data });
          else if (e.model === 'Client') await tx.client.update({ where: { id: e.id }, data });
          else if (e.model === 'WeeklyStaffMetric') await tx.weeklyStaffMetric.update({ where: { id: e.id }, data });
          else continue;
          undone += 1;
        }
      }
      const activities = await tx.activity.deleteMany({ where: { OR: [{ id: { startsWith: LOGGED_DRAFT_PREFIX } }, { id: { startsWith: DECISION_ACTIVITY_PREFIX } }] } });
      const current = new Map((await tx.agentProposal.findMany({ select: { id: true, status: true, decidedAt: true } })).map((p) => [p.id, p]));
      let reopened = 0;
      for (const p of w.proposals) {
        const now = current.get(p.id);
        if (!now || (now.status === p.status && (now.decidedAt?.getTime() ?? null) === (p.decidedAt ? new Date(p.decidedAt).getTime() : null))) continue;
        await tx.agentProposal.update({
          where: { id: p.id },
          data: { status: p.status, reason: p.reason ?? null, note: p.note ?? null, decidedBy: p.decidedBy ?? null, decidedAt: p.decidedAt ?? null, payload: p.payload },
        });
        reopened += 1;
      }
      const removed = await tx.auditEvent.deleteMany({ where: { id: { in: since.map((a) => a.id) } } });
      const detail = { proposalsRestored: reopened, changesUndone: undone, activitiesRemoved: activities.count, auditEventsRemoved: removed.count, summary: 'Decisions since the seed were removed' };
      await tx.auditEvent.create({ data: { actor: 'npm run demo:reset', action: 'demo_reset', entity: 'System', entityId: 'demo', detail } });
      return detail;
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
  console.log(`  Proposals restored        ${summary.proposalsRestored}`);
  console.log(`  Data changes undone       ${summary.changesUndone}`);
  console.log(`  Logged activities removed ${summary.activitiesRemoved}`);
  console.log(`  Audit events removed      ${summary.auditEventsRemoved}`);
  console.log('\nReset complete. The world is as seeded.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--reset-decisions')) {
    await resetDecisions();
    return;
  }
  if (args.includes('--env')) {
    throw new Error('seed:prod is not built yet: it will ask before touching production.');
  }
  const dryRun = args.includes('--dry-run');

  console.log(`Building the synthetic world as of ${world.asOf}...`);
  const w = generateWorld();
  console.log('');
  if (!printTieOuts(tieOuts(w))) {
    throw new Error('Tie-outs failed: nothing was written to the database.');
  }
  if (dryRun) {
    console.log('\nDry run: nothing was written to the database.');
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set: run "vercel env pull .env.local" first.');
  }
  console.log('');
  await seedUser();
  console.log('Loading (wipe and rebuild in one transaction)...');
  const counts = await load(w);
  if (!(await verify(w, counts))) throw new Error('The database does not match the generated world.');
  console.log('\nSeed complete.');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
