import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { asOf, formatDate } from '@/lib/dates';

/** A module that is routed but not built yet: its title and one quiet line. */
export function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} state={`As of ${formatDate(asOf())}`} />
      <EmptyState>This module is not built yet.</EmptyState>
    </>
  );
}
