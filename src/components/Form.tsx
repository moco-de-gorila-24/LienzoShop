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
