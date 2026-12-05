import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { assumption, portal, type AssumptionItem } from '@/lib/config';
import { formatAssumption } from '@/lib/format';
import { agent, systemConfidence } from '@/lib/labels';

/** One system of the assumed landscape: its register ID, what it is, and how sure we are. */
function SystemBox({ item, children, className = '' }: { item: AssumptionItem; children?: ReactNode; className?: string }) {
  const cf = systemConfidence(item.confidence ?? '');
  return (
    <div id={item.id} className={`scroll-mt-4 rounded-md border border-line-strong bg-surface p-2.5 ${className}`}>
      <p className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-sm font-semibold text-ink">{item.label}</span>
        <Badge mono>{item.id}</Badge>
      </p>
      <p className="mt-1 text-sm text-ink-2">{formatAssumption(item)}</p>
      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
        {item.confidence ? <Badge tone={cf.tone}>{cf.label}</Badge> : null}
        {item.basis ? <span>{`Basis: ${item.basis}`}</span> : null}
      </p>
      {children}
    </div>
  );
}

/** A labelled step between two layers: the direction is in the words, not only the arrow. */
function Flow({ children }: { children: string }) {
  return (
    <p className="flex items-center justify-center gap-2 py-2 text-xs font-medium text-ink-2">
      <span aria-hidden="true" className="text-base leading-none text-ink-3">
        ↓
      </span>
      {children}
    </p>
  );
}

/**
 * The assumed systems landscape (PRD 5.9), drawn from the SYS entries of the register:
 * the systems of record feed the data platform; the agent layer reads the platform and
 * writes only proposals; a person decides each one.
 */
export function SystemsMap({ systems }: { systems: AssumptionItem[] }) {
  const cfg = portal.systems;
  const platform = assumption(cfg.platform);
  const layer = assumption(cfg.agentLayer);
  const sources = systems.filter((s) => s.id !== cfg.platform && s.id !== cfg.agentLayer);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">Systems of record</p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {sources.map((s) => (
          <li key={s.id} className="flex">
            <SystemBox item={s} className="w-full" />
          </li>
        ))}
      </ul>
      <Flow>Feeds on the cadence in the table below</Flow>
      <SystemBox item={platform} className="bg-surface-2" />
      <Flow>Read only</Flow>
      <SystemBox item={layer} className="border-direct">
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Agents">
          {portal.agents.types.map((a) => (
            <li key={a.id}>
              <Badge tone="direct">{agent(a.id).label}</Badge>
            </li>
          ))}
        </ul>
      </SystemBox>
      <Flow>Writes proposals only</Flow>
      <div className="rounded-md border border-accent bg-surface p-2.5">
        <p className="text-sm font-semibold text-ink">People decide</p>
        <p className="mt-1 text-sm text-ink-2">Every proposal waits in the agent console for a named person to approve or reject it. Each decision is written to the audit trail. Nothing is approved, sent or published by software.</p>
      </div>
    </div>
  );
}
