// The coach's daily cap (PRD 6): live questions per signed-in user per calendar day in New York.
// This is an operating limit on real model calls, so the day is the real one, not world.asOf.
import { db } from '@/lib/db';

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Count one live question for this user today. False when the user is already at the cap: nothing is counted and no call should be made. */
export async function takeCoachTurn(userId: string, limit: number): Promise<boolean> {
  const day = today();
  await db.coachUsage.upsert({ where: { userId_day: { userId, day } }, update: {}, create: { userId, day } });
  const taken = await db.coachUsage.updateMany({ where: { userId, day, count: { lt: limit } }, data: { count: { increment: 1 } } });
  return taken.count === 1;
}

/** Live questions this user has left today. */
export async function coachTurnsLeft(userId: string, limit: number): Promise<number> {
  const row = await db.coachUsage.findUnique({ where: { userId_day: { userId, day: today() } } });
  return Math.max(0, limit - (row?.count ?? 0));
}
