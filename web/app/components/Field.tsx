import { type ReactNode, useId } from "react";

interface Props { label: string; hint?: string; error?: string; children: (props: { id: string; "aria-invalid": boolean | undefined; "aria-describedby": string | undefined }) => ReactNode }

/** Label, hint and error tied to one input. */
export function Field({ label, hint, error, children }: Props) {
  const id = useId();
  const ids = [hint && `${id}h`, error && `${id}e`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="hint" id={`${id}h`}>{hint}</p>}
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": ids })}
      {error && <p className="error" id={`${id}e`}>{error}</p>}
    </div>
  );
}
