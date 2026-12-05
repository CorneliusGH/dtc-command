import { ButtonLink, buttonClass } from '@/components/ui/Button';

type PagerProps = {
  /** Already formatted, for example "1 to 50 of 7,250". */
  text: string;
  prevHref?: string;
  nextHref?: string;
};

/** Previous and next under a table that is read a page at a time. The page lives in the URL. */
export function Pager({ text, prevHref, nextHref }: PagerProps) {
  const off = (label: string) => (
    <span aria-disabled="true" className={buttonClass('secondary', 'sm')}>
      {label}
    </span>
  );
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
      <p className="text-sm text-ink-3 tabular-nums">{text}</p>
      <div className="flex gap-2">
        {prevHref ? (
          <ButtonLink href={prevHref} size="sm" scroll={false}>
            Previous
          </ButtonLink>
        ) : (
          off('Previous')
        )}
        {nextHref ? (
          <ButtonLink href={nextHref} size="sm" scroll={false}>
            Next
          </ButtonLink>
        ) : (
          off('Next')
        )}
      </div>
    </nav>
  );
}
