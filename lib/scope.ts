// Page scope from the URL, falling back to the persona's default filters (PRD 2).
import { regionById, type Persona, type Region } from '@/lib/config';

export const ALL = 'all';
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** The region in force: the one asked for, else the persona's own; undefined means every region. */
export function resolveRegion(param: string | undefined, persona: Persona): Region | undefined {
  if (param === ALL) return undefined;
  return regionById(param ?? '') ?? regionById(persona.regionId ?? '');
}
