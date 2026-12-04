// Readiness (PRD 5.8): stages, the readiness trend, academy by module, adoption, attrition
// risk and the pay bridge (ASM-14). Academy module status is derived from each person's
// completion and the curriculum in config/academy.json (lib/academy.ts).
import { academyProgress } from '@/lib/academy';
import { academy, world } from '@/lib/config';
import { getChangeHome } from '@/lib/data/home';
import { getTeam, type TeamMember } from '@/lib/data/team';

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const RISK_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

function adoptionOf(label: string, key: string, people: TeamMember[]) {
  const lowest = [...people].sort((a, b) => a.adoptionPct - b.adoptionPct || a.id.localeCompare(b.id))[0] ?? null;
  return {
    key,
    label,
    people: people.length,
    adoptionPct: avg(people.map((p) => p.adoptionPct)),
    academyPct: avg(people.map((p) => p.academyPct)),
    academyDone: people.filter((p) => p.academyPct >= 100).length,
    lowest,
  };
}

export async function getReadiness() {
  const [home, team] = await Promise.all([getChangeHome(), getTeam()]);
  if (team.length === 0) return null;
  const progress = new Map(team.map((p) => [p.id, academyProgress(p.newRole, p.academyPct)]));

  const modules = academy.modules.map((module) => {
    const enrolled = team.filter((p) => progress.get(p.id)!.some((m) => m.module.id === module.id));
    const stateOf = (p: TeamMember) => progress.get(p.id)!.find((m) => m.module.id === module.id)!.state;
    return {
      module,
      enrolled: enrolled.length,
      completed: enrolled.filter((p) => stateOf(p) === 'completed').length,
      inProgress: enrolled.filter((p) => stateOf(p) === 'in_progress').length,
      notStarted: enrolled.filter((p) => stateOf(p) === 'not_started').length,
    };
  });

  const roles = [...new Set(team.map((p) => p.newRole))];
  return {
    ...home,
    team,
    modules,
    adoptionByRegion: world.regions.map((r) => adoptionOf(r.name, r.id, team.filter((p) => p.regionId === r.id))),
    adoptionByRole: roles.map((role) => adoptionOf(role, role, team.filter((p) => p.newRole === role))),
    risk: team
      .filter((p) => p.attritionRisk !== 'low')
      .sort((a, b) => RISK_ORDER[a.attritionRisk] - RISK_ORDER[b.attritionRisk] || a.readiness - b.readiness || a.id.localeCompare(b.id)),
  };
}
export type Readiness = NonNullable<Awaited<ReturnType<typeof getReadiness>>>;
