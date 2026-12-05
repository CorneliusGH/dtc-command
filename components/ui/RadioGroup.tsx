type RadioGroupProps = {
  name: string;
  legend: string;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
  disabled?: boolean;
};

/**
 * One choice from a short list. Nothing is checked to begin with and no option is styled
 * apart from the others: the person choosing makes the choice.
 */
export function RadioGroup({ name, legend, options, required, disabled }: RadioGroupProps) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-sm font-medium text-ink-2">{legend}</legend>
      <div className="divide-y divide-line rounded-sm border border-line-strong">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-9 cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-base text-ink hover:bg-surface-2">
            <input type="radio" name={name} value={o.value} required={required} className="size-4 shrink-0 accent-(--c-ink)" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
