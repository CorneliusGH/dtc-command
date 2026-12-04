import { db } from '@/lib/db';

export function findUserByEmail(email: string) {
  return db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
}

export function countUsers(): Promise<number> {
  return db.user.count();
}
