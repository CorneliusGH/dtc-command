// Seed, session 1: the sign-in user only. Session 2 extends this file to build the
// synthetic world (seedrandom('dtc-command-v1')) and print the tie-outs.
import './_env';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/lib/db';

const BCRYPT_ROUNDS = 12;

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

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--reset-decisions')) {
    throw new Error('demo:reset is not built yet: it arrives with the agent console.');
  }
  if (args.includes('--env')) {
    throw new Error('seed:prod is not built yet: it will ask before touching production.');
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set: run "vercel env pull .env.local" first.');
  }

  await seedUser();
  console.log('Synthetic world: not generated yet (session 2).');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
