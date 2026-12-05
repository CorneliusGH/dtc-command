// Seed: wipes and rebuilds the synthetic world (PRD 4) and keeps the sign-in user.
// Deterministic: lib/synth builds the world in memory from config and one fixed seed.
// The tie-outs (PRD 4.9) run first; if one fails nothing is written and the exit code is 1.
//   npm run seed              build, check, load
//   npm run seed -- --dry-run build and check only, no database
import './_env';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { world } from '@/lib/config';
import { resetDecisions } from '@/lib/data/reset';
import { getRegionSummaries } from '@/lib/data/regions';
import { listStaff } from '@/lib/data/staff';
import { getChannelEconomics } from '@/lib/data/transition';
import { qtdRange } from '@/lib/dates';
import { db } from '@/lib/db';
import { generateWorld, type SynthWorld } from '@/lib/synth/generate';
import { printTieOuts, tieOuts } from '@/lib/synth/tieouts';

const BCRYPT_ROUNDS = 12;
const CHUNK = 2000;

const envSchema = z
  .object({
    SEED_USER_EMAIL: z.email(),
    SEED_USER_PASSWORD: z.string().min(8, 'at least 8 characters'),
    SEED_USER_NAME: z.string().min(1).optional(),
    REVIEWER_EMAIL: z.email(),
    REVIEWER_PASSWORD: z.string().min(8, 'at least 8 characters'),
    REVIEWER_NAME: z.string().min(1).optional(),
  })
  .refine((e) => e.SEED_USER_EMAIL.trim().toLowerCase() !== e.REVIEWER_EMAIL.trim().toLowerCase(), {
    message: 'REVIEWER_EMAIL must be a different address from SEED_USER_EMAIL',
    path: ['REVIEWER_EMAIL'],
  });

/** "first.last@example.com" → "First Last", when no name is set. */
function nameFromEmail(email: string): string {
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * The two sign-ins: the admin (may run "Reset demo") and the viewer (every screen, persona and
 * decision, no reset). Upsert by email: an existing user gets the right role and password.
 */
async function seedUsers() {
  const env = envSchema.safeParse(process.env);
  if (!env.success) {
    throw new Error(
      `Set SEED_USER_EMAIL, SEED_USER_PASSWORD, REVIEWER_EMAIL and REVIEWER_PASSWORD in .env.local.
${z.prettifyError(env.error)}`,
    );
  }
  const users = [
    { role: 'admin', isAdmin: true, email: env.data.SEED_USER_EMAIL, password: env.data.SEED_USER_PASSWORD, name: env.data.SEED_USER_NAME },
    { role: 'viewer', isAdmin: false, email: env.data.REVIEWER_EMAIL, password: env.data.REVIEWER_PASSWORD, name: env.data.REVIEWER_NAME },
  ];
  for (const u of users) {
    const email = u.email.trim().toLowerCase();
    const name = u.name ?? nameFromEmail(email);
    const passwordHash = await bcrypt.hash(u.password, BCRYPT_ROUNDS);
    await db.user.upsert({
      where: { email },
      update: { name, passwordHash, isAdmin: u.isAdmin },
      create: { email, name, passwordHash, isAdmin: u.isAdmin },
    });
    console.log(`Sign-in user ready (${u.role}): ${email}`);
  }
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

/** demo:reset from the command line: the same code the admin "Reset demo" menu item runs. */
async function resetFromCli() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set: run "vercel env pull .env.local" first.');
  console.log('Resetting decisions made since the seed...');
  const summary = await resetDecisions('npm run demo:reset');
  console.log(`  Proposals restored        ${summary.proposalsRestored}`);
  console.log(`  Data changes undone       ${summary.changesUndone}`);
  console.log(`  Logged activities removed ${summary.activitiesRemoved}`);
  console.log(`  Audit events removed      ${summary.auditEventsRemoved}`);
  console.log('\nReset complete. The world is as seeded.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--reset-decisions')) {
    await resetFromCli();
    return;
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
  await seedUsers();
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
