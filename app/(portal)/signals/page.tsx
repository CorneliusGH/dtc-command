import type { Metadata } from 'next';
import { SignalCard } from '@/components/blocks/SignalCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { railItem, research } from '@/lib/config';
import { asOf, formatDate } from '@/lib/dates';
import { count } from '@/lib/format';
import { listSignals } from '@/lib/research/read';

const item = railItem('/signals');

export const metadata: Metadata = { title: item.label };

export default function SignalsPage() {
  const signals = listSignals();
  const recorded = signals.filter((s) => s.recording);
  const dates = [...new Set(recorded.map((s) => s.recording!.recordedDate))].sort();
  const state = [
    `${count(recorded.length)} of ${count(signals.length)} signals recorded`,
    ...(dates.length ? [dates.length === 1 ? `recorded ${formatDate(dates[0])}` : `recorded ${formatDate(dates[0])} to ${formatDate(dates[dates.length - 1])}`] : []),
    research.provider,
    `As of ${formatDate(asOf())}`,
  ].join(' · ');
  return (
    <>
      <PageHeader title={item.label} state={state} />
      <div className="grid grid-cols-1 items-start gap-4 2xl:grid-cols-2">
        {signals.map((s) => (
          <SignalCard key={s.id} signal={s} />
        ))}
      </div>
    </>
  );
}
