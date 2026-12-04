// Where a region stands against its wave gate (ASM-10, ASM-11, ASM-12). The tool measures;
// the go or delay decision is a person's, recorded on the wave gate proposal.
import type { BadgeTone } from '@/components/ui/Badge';
import { regionPhase, world } from '@/lib/config';

export type GateStatus = {
  state: 'passed' | 'at_gate' | 'under_gate' | 'not_noticed';
  label: string;
  tone: BadgeTone;
  readinessOk: boolean;
  coverageOk: boolean;
};

export function gateStatus(region: { id: string; readinessPct: number; coveragePct: number }): GateStatus {
  const readinessOk = region.readinessPct >= world.readinessGatePct;
  const coverageOk = region.coveragePct >= world.clientCoverageGatePct;
  const phase = regionPhase(region.id);
  if (phase === 'exited') return { state: 'passed', label: 'Passed, exited', tone: 'ok', readinessOk, coverageOk };
  if (phase === 'open') return { state: 'not_noticed', label: 'Not yet noticed', tone: 'neutral', readinessOk, coverageOk };
  return readinessOk && coverageOk
    ? { state: 'at_gate', label: 'At or above gate', tone: 'ok', readinessOk, coverageOk }
    : { state: 'under_gate', label: 'Under gate', tone: 'warn', readinessOk, coverageOk };
}
