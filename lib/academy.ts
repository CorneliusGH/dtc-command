// The transition academy (ASM-25). The curriculum comes from config/academy.json; a person's
// completion comes from the learning record (Staff.academyPct). Modules are taken in order,
// so each module's status is derived from the two and always adds back up to the person's figure.
import { academy, type AcademyModule, type NewRole } from '@/lib/config';

export type ModuleState = 'completed' | 'in_progress' | 'not_started';
export type ModuleProgress = { module: AcademyModule; state: ModuleState; /** 0-100 of this module's hours. */ pct: number };

const EPSILON = 1e-6;

/** The modules a new role takes, in curriculum order. */
export function curriculum(newRole: string): AcademyModule[] {
  return academy.modules.filter((m) => !m.roles || m.roles.includes(newRole as NewRole));
}

export const curriculumHours = (newRole: string) => curriculum(newRole).reduce((t, m) => t + m.hours, 0);

/** Each module of a person's curriculum with its status, from their overall completion. */
export function academyProgress(newRole: string, academyPct: number): ModuleProgress[] {
  const modules = curriculum(newRole);
  let left = (Math.min(100, Math.max(0, academyPct)) / 100) * modules.reduce((t, m) => t + m.hours, 0);
  return modules.map((module) => {
    const done = Math.min(module.hours, Math.max(0, left));
    left -= done;
    const share = done / module.hours;
    const state: ModuleState = share >= 1 - EPSILON ? 'completed' : share > EPSILON ? 'in_progress' : 'not_started';
    return { module, state, pct: state === 'completed' ? 100 : Math.round(share * 100) };
  });
}

/** The module a person is on, or the first one not started; null when the curriculum is done. */
export function nextModule(newRole: string, academyPct: number): ModuleProgress | null {
  return academyProgress(newRole, academyPct).find((m) => m.state !== 'completed') ?? null;
}
