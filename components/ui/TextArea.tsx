import type { TextareaHTMLAttributes } from 'react';

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & {
  id: string;
  label: string;
};

export function TextArea({ id, label, rows = 3, ...rest }: TextAreaProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        className="block w-full rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 text-base text-ink placeholder:text-ink-3"
        {...rest}
      />
    </div>
  );
}
