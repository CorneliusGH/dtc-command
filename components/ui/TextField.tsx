import type { InputHTMLAttributes } from 'react';

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string;
  label: string;
};

export function TextField({ id, label, ...rest }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}
      </label>
      <input
        id={id}
        className="block min-h-9 w-full rounded-sm border border-line-strong bg-surface px-2.5 text-base text-ink placeholder:text-ink-3"
        {...rest}
      />
    </div>
  );
}
