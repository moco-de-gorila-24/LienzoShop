import { useState, type InputHTMLAttributes, type ReactNode } from "react";

export const INPUT = "min-h-12 w-full rounded-2xl border-2 border-line bg-surface px-4";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; wide?: boolean };

/** Labelled input for a two-column form. `wide` takes the whole row. */
export function Field({ label, wide, ...input }: FieldProps) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="font-semibold">{label}</span>
      {!input.required && <span className="text-sm text-muted"> (opcional)</span>}
      <input {...input} className={`mt-2 bajo:mt-1 ${INPUT}`} />
    </label>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-2xl bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100">{children}</p>
  );
}

/** On or off, saved right away. */
export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: () => void; disabled: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={disabled} onClick={onChange} className="grid min-h-11 place-items-center">
      <span className={`flex h-7 w-12 items-center rounded-full border-2 px-0.5 transition-colors ${on ? "border-rosa bg-rosa" : "border-muted"}`}>
        <span className={`h-5 w-5 rounded-full transition-transform ${on ? "translate-x-5 bg-white" : "bg-muted"}`} />
      </span>
    </button>
  );
}

/** Asks once more before deleting. `what` completes the label for screen readers. */
export function DeleteButton({ what, onConfirm, disabled }: { what: string; onConfirm: () => void; disabled: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="text-link" disabled={disabled} onClick={() => setAsking(true)}>
        Eliminar<span className="sr-only"> {what}</span>
      </button>
    );
  }
  return (
    <span className="inline-flex gap-4">
      <button type="button" autoFocus className="text-link text-red-700 dark:text-red-300" disabled={disabled} onClick={onConfirm}>
        Sí, eliminar
      </button>
      <button type="button" className="text-link" disabled={disabled} onClick={() => setAsking(false)}>No</button>
    </span>
  );
}
