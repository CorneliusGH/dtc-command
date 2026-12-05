import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { PrintButton } from '@/components/ui/PrintButton';
import { assumption, brief, portal, railItem, userMenuItem } from '@/lib/config';
import { asOf, formatDate } from '@/lib/dates';
import { count, formatAssumption } from '@/lib/format';
import { agent } from '@/lib/labels';

const item = userMenuItem('/brief');
const register = railItem('/assumptions');
const systems = railItem('/systems');

export const metadata: Metadata = { title: item.label };

/** Replace {ASM-02} with that register entry's value, cited by its ID, so no figure is typed into the prose. */
function withFigures(text: string): ReactNode[] {
  return text.split(/(\{[A-Z]{3}-\d{2}\})/g).map((part, i) => {
    const id = /^\{([A-Z]{3}-\d{2})\}$/.exec(part)?.[1];
    if (!id) return part;
    const a = assumption(id);
    return (
      <span key={i} title={`${id}: ${a.label}`} className="font-semibold whitespace-nowrap text-ink">
        {formatAssumption(a)}
      </span>
    );
  });
}

const h2 = 'mt-8 mb-2 font-display text-xl font-semibold tracking-wide text-ink';
const body = 'text-base leading-relaxed text-ink-2';

/** The engagement brief (PRD 9): the one prose page, printable. Text and phase lengths come from config/brief.json. */
export default function BriefPage() {
  return (
    <>
      <PageHeader
        title={brief.title}
        state={`${portal.operator} · ${portal.chip} · As of ${formatDate(asOf())}`}
        actions={
          <>
            <ButtonLink href={register.href}>{register.label}</ButtonLink>
            <PrintButton />
          </>
        }
      />
      <article className="max-w-3xl pb-6">
        <p className="font-display text-xl font-semibold text-ink">{brief.subtitle}</p>

        {brief.sections.map((s) => (
          <section key={s.heading} className="break-inside-avoid-page">
            <h2 className={h2}>{s.heading}</h2>
            {(s.paragraphs ?? []).map((p, i) => (
              <p key={i} className={`${body} mt-2`}>
                {withFigures(p)}
              </p>
            ))}
            {s.list ? (
              <ol className={`${body} mt-2 list-decimal space-y-2 pl-5`}>
                {s.list.map((q, i) => (
                  <li key={i}>{withFigures(q)}</li>
                ))}
              </ol>
            ) : null}
          </section>
        ))}

        <section>
          <h2 className={h2}>Engagement phases</h2>
          <div className="overflow-x-auto rounded-md border border-line" role="region" aria-label="Engagement phases" tabIndex={0}>
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Engagement phases, in order</caption>
              <thead>
                <tr className="bg-surface-2 text-left text-xs text-ink-2">
                  <th scope="col" className="border-b border-line px-3 py-2 font-semibold">Phase</th>
                  <th scope="col" className="border-b border-line px-3 py-2 font-semibold">Length</th>
                  <th scope="col" className="border-b border-line px-3 py-2 font-semibold">Where</th>
                  <th scope="col" className="border-b border-line px-3 py-2 font-semibold">What happens</th>
                </tr>
              </thead>
              <tbody>
                {brief.phases.map((p, i) => (
                  <tr key={p.name} className="align-top last:[&>*]:border-b-0">
                    <th scope="row" className="border-b border-line px-3 py-2 text-left font-semibold whitespace-nowrap text-ink">{`${count(i + 1)}. ${p.name}`}</th>
                    <td className="border-b border-line px-3 py-2 whitespace-nowrap tabular-nums text-ink">{p.weeks === null ? 'Open-ended' : `${count(p.weeks)} weeks`}</td>
                    <td className="border-b border-line px-3 py-2 whitespace-nowrap text-ink">{p.where}</td>
                    <td className="border-b border-line px-3 py-2 text-ink-2">{p.does}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className={h2}>{brief.agentsHeading}</h2>
          <dl className="space-y-3">
            {portal.agents.types.map((a) => (
              <div key={a.id} className="break-inside-avoid-page">
                <dt className="text-base font-semibold text-ink">
                  {agent(a.id).label}
                  <span className="ml-2 text-sm font-normal text-ink-3">{`Runs ${a.cadence.charAt(0).toLowerCase()}${a.cadence.slice(1)}`}</span>
                </dt>
                <dd className={body}>{a.does}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h2 className={h2}>{register.label}</h2>
          <p className={body}>{brief.registerNote}</p>
          <p className="no-print mt-3 flex flex-wrap gap-2">
            <ButtonLink href={register.href}>{`Open the ${register.label.toLowerCase()} register`}</ButtonLink>
            <ButtonLink href={systems.href}>{systems.label}</ButtonLink>
          </p>
        </section>
      </article>
    </>
  );
}
