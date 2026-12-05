import type { Metadata } from 'next';
import Link from 'next/link';
import { SystemsMap } from '@/components/blocks/SystemsMap';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { assumption, assumptions, portal, railItem } from '@/lib/config';
import { asOf, formatDate } from '@/lib/dates';
import { count } from '@/lib/format';
import { agent } from '@/lib/labels';

const item = railItem('/systems');
const register = railItem('/assumptions');
const link = 'text-ink underline decoration-line-strong underline-offset-2';

export const metadata: Metadata = { title: item.label };

const SystemChip = ({ id }: { id: string }) => (
  <Link href={`#${id}`} className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <Badge mono>{id}</Badge>
    <span className={link}>{assumption(id).label}</span>
  </Link>
);

export default function SystemsPage() {
  const systems = assumptions.groups.find((g) => g.id === 'SYS')?.items ?? [];
  const feeds = portal.systems.feeds;
  return (
    <>
      <PageHeader
        title={item.label}
        state={`Assumed landscape · ${count(systems.length)} systems · ${count(feeds.length)} data feeds · As of ${formatDate(asOf())}`}
        actions={<ButtonLink href={`${register.href}#SYS`}>{register.label}</ButtonLink>}
      />
      <div className="space-y-4">
        <Card title="Systems landscape" aside="Each box is an assumption with its confidence and basis">
          <SystemsMap systems={systems} />
        </Card>
        <Card title="Data feeds" aside={`${count(feeds.length)} feeds into the data platform`} flush>
          <DataTable
            caption="Data feeds, their refresh cadence and the screens that use them"
            columns={[
              { key: 'id', header: 'ID', mono: true },
              { key: 'feed', header: 'Feed' },
              { key: 'system', header: 'From' },
              { key: 'cadence', header: 'Refresh' },
              { key: 'screens', header: 'Screens that use it' },
            ]}
            rows={feeds.map((f) => ({
              id: f.id,
              cells: {
                id: f.id,
                feed: <span className="block min-w-48 font-medium text-ink">{f.name}</span>,
                system: <SystemChip id={f.system} />,
                cadence: <span className="whitespace-nowrap">{f.cadence}</span>,
                screens: (
                  <span className="flex min-w-48 flex-wrap gap-x-3 gap-y-0.5">
                    {f.screens.map((href) => (
                      <Link key={href} href={href} className={link}>
                        {railItem(href).label}
                      </Link>
                    ))}
                  </span>
                ),
              },
            }))}
          />
        </Card>
        <Card title="Agent layer" aside="Reads the data platform · writes proposals only" flush>
          <DataTable
            caption="What each agent reads and how often it runs in a client build"
            columns={[
              { key: 'agent', header: 'Agent' },
              { key: 'reads', header: 'Reads' },
              { key: 'cadence', header: 'Runs' },
              { key: 'does', header: 'What it does' },
            ]}
            rows={portal.agents.types.map((a) => ({
              id: a.id,
              cells: {
                agent: <span className="font-medium whitespace-nowrap text-ink">{agent(a.id).label}</span>,
                reads: (
                  <span className="flex flex-wrap gap-1">
                    {a.reads.length === 0 ? <span className="text-ink-3">Public web, recorded runs</span> : null}
                    {a.reads.map((id) => (
                      <Badge key={id} mono title={assumption(id).label}>
                        {id}
                      </Badge>
                    ))}
                  </span>
                ),
                cadence: a.cadence,
                does: <span className="block max-w-xl min-w-64 text-ink-2">{a.does}</span>,
              },
            }))}
          />
        </Card>
      </div>
    </>
  );
}
