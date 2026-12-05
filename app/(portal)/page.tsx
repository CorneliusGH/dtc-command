import type { Metadata } from 'next';
import { Coach } from '@/components/blocks/Coach';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { railItem, regionById } from '@/lib/config';
import { isSeeded } from '@/lib/data/regions';
import { getStaffByName } from '@/lib/data/staff';
import { asOf, formatDate } from '@/lib/dates';
import { getPersona } from '@/lib/persona';
import { AdvisorHome } from './_home/AdvisorHome';
import { ChangeHome } from './_home/ChangeHome';
import { LeadHome } from './_home/LeadHome';
import { VpHome } from './_home/VpHome';

const item = railItem('/');
const org = railItem('/org');
const transition = railItem('/transition');

export const metadata: Metadata = { title: item.label };

/** The "today" page of whoever the viewer is acting as (PRD 5.1). */
export default async function HomePage() {
  const persona = await getPersona();
  const seeded = await isSeeded();
  // An advisor's home is their own; a lead's is their region's; the other two are national.
  const staff = seeded && persona.staffName ? await getStaffByName(persona.staffName) : null;
  const next = persona.home === item.href ? transition : railItem(persona.home);

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${persona.name}, ${persona.label} · As of ${formatDate(asOf())}`}
        actions={
          <>
            {persona.regionId ? null : <ButtonLink href={org.href}>{org.label}</ButtonLink>}
            <ButtonLink href={next.href}>{next.label}</ButtonLink>
            {!seeded ? null : staff ? (
              <Coach scope="book" subject={`${staff.name}’s book`} params={{ advisorId: staff.id }} />
            ) : persona.regionId ? (
              <Coach scope="region" subject={`${regionById(persona.regionId)?.name ?? persona.regionId} team`} params={{ regionId: persona.regionId }} />
            ) : persona.home === '/readiness' ? (
              <Coach scope="change" subject="Readiness, all regions" />
            ) : (
              <Coach scope="national" subject="National view" />
            )}
          </>
        }
      />
      {!seeded ? (
        <EmptyState>No data yet: run npm run seed</EmptyState>
      ) : staff ? (
        <AdvisorHome staffId={staff.id} />
      ) : persona.regionId ? (
        <LeadHome regionId={persona.regionId} />
      ) : persona.home === '/readiness' ? (
        <ChangeHome />
      ) : (
        <VpHome />
      )}
    </>
  );
}
