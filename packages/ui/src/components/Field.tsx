import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface FieldBase { label: ReactNode; hint?: ReactNode; error?: ReactNode }

export function TextField({ label, hint, error, id, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="mt-field">
      <label className="mt-label" htmlFor={fid}>{label}</label>
      <input id={fid} className="mt-input" aria-invalid={error ? true : undefined} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined} {...rest} />
      {hint && !error && <span id={`${fid}-hint`} className="mt-hint">{hint}</span>}
      {error && <span id={`${fid}-err`} className="mt-error" role="alert">{error}</span>}
    </div>
  );
}

export function SelectField({ label, hint, error, id, options, ...rest }: FieldBase & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="mt-field">
      <label className="mt-label" htmlFor={fid}>{label}</label>
      <select id={fid} className="mt-select" aria-invalid={error ? true : undefined} {...rest}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && !error && <span className="mt-hint">{hint}</span>}
      {error && <span className="mt-error" role="alert">{error}</span>}
    </div>
  );
}

export function TextAreaField({ label, hint, error, id, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="mt-field">
      <label className="mt-label" htmlFor={fid}>{label}</label>
      <textarea id={fid} className="mt-textarea" aria-invalid={error ? true : undefined} {...rest} />
      {hint && !error && <span className="mt-hint">{hint}</span>}
      {error && <span className="mt-error" role="alert">{error}</span>}
    </div>
  );
}
