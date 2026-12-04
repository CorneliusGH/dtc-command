'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, signOut } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { defaultPersona, personaById } from '@/lib/config';
import { writeAudit } from '@/lib/data/audit';
import { PERSONA_COOKIE } from '@/lib/persona';

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

/** Change the "Acting as" persona: audit first, then the cookie, then the persona's home. */
export async function switchPersona(id: string): Promise<void> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);

  const next = personaById(id);
  if (!next) return;

  const store = await cookies();
  const from = personaById(store.get(PERSONA_COOKIE)?.value) ?? defaultPersona;
  if (from.id !== next.id) {
    await writeAudit({
      actor: session.user.email ?? 'unknown',
      action: 'persona_switch',
      entity: 'persona',
      entityId: next.id,
      detail: { from: from.id, to: next.id },
    });
    store.set(PERSONA_COOKIE, next.id, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });
  }
  redirect(next.home);
}

export async function signOutAction(): Promise<void> {
  const session = await auth();
  if (session?.user) {
    await writeAudit({
      actor: session.user.email ?? 'unknown',
      action: 'sign_out',
      entity: 'user',
      entityId: session.user.id ?? 'unknown',
    });
  }
  await signOut({ redirectTo: SIGN_IN_PATH });
}
