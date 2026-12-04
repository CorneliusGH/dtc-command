// The "Acting as" persona lives in a cookie. Server-side only.
import { cookies } from 'next/headers';
import { defaultPersona, personaById, type Persona } from '@/lib/config';

export const PERSONA_COOKIE = 'dtc_persona';

export async function getPersona(): Promise<Persona> {
  const store = await cookies();
  return personaById(store.get(PERSONA_COOKIE)?.value) ?? defaultPersona;
}
