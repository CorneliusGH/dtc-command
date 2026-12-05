import { db } from '@/lib/db';

export function findUserByEmail(email: string) {
  return db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
}

export function countUsers(): Promise<number> {
  return db.user.count();
}

/** Whether this signed-in user may run "Reset demo". Read from the database on each check, never from the session. */
export async function isAdmin(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { isAdmin: true } });
  return user?.isAdmin === true;
}
