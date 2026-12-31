import { useState, type FormEvent } from "react";
import { fetchProfile, formatPhone, parsePhone, saveAddress, STATES } from "../lib/account";
import type { Address } from "../lib/types";
import { Field, INPUT } from "./Form";
import { ErrorMessage } from "./Status";

export type AddressDraft = Omit<Address, "id" | "is_default"> & { id?: string };

/** Starts with the customer's own name and phone; without them the form is just empty. */
export async function newAddress(): Promise<AddressDraft> {
  const profile = await fetchProfile().catch(() => null);
  return {
    recipient: profile?.full_name ?? "", phone: profile?.phone ?? "",
    street: "", neighborhood: "", details: "", postal_code: "", city: "", state: "",
  };
}

/** Saves a new or existing address to the account. Without `onCancel` there is no way back: the address is needed. */
export function AddressForm({ draft, onCancel, onSaved }: { draft: AddressDraft; onCancel?: () => void; onSaved: () => void }) {
  const [values, setValues] = useState({ ...draft, phone: formatPhone(draft.phone) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const bind = (name: Exclude<keyof AddressDraft, "id">) => ({
    value: values[name],
    onChange: (e: { target: { value: string } }) => {
      setValues({ ...values, [name]: e.target.value });
      setError(null);
    },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const phone = parsePhone(values.phone);
    if (!phone) return setError(new Error("El teléfono debe tener 10 dígitos."));
    if (!/^\d{5}$/.test(values.postal_code.trim())) return setError(new Error("El código postal debe tener 5 dígitos."));
    setSaving(true);
    try {
      await saveAddress({
        id: draft.id,
        recipient: values.recipient.trim(),
        phone,
        street: values.street.trim(),
        neighborhood: values.neighborhood.trim(),
        details: values.details.trim(),
        postal_code: values.postal_code.trim(),
        city: values.city.trim(),
        state: values.state,
      });
      onSaved();
    } catch (e) {
      setError(e as Error);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="panel grid gap-4 sm:grid-cols-2 bajo:gap-3 bajo:py-5">
      <h2 className="text-2xl sm:col-span-2">{draft.id ? "Editar dirección" : "Nueva dirección"}</h2>
      <Field label="Quién recibe" required maxLength={120} autoComplete="shipping name" {...bind("recipient")} />
      <Field label="Teléfono" type="tel" required autoComplete="shipping tel" placeholder="10 dígitos" {...bind("phone")} />
      <Field label="Calle y número" required maxLength={200} autoComplete="shipping address-line1" {...bind("street")} />
      <Field label="Colonia" required maxLength={120} autoComplete="shipping address-level3" {...bind("neighborhood")} />
      <Field label="Interior o referencias" wide maxLength={200} autoComplete="shipping address-line2" {...bind("details")} />
      <Field label="Código postal" required inputMode="numeric" maxLength={5} autoComplete="shipping postal-code" {...bind("postal_code")} />
      <Field label="Ciudad o municipio" required maxLength={120} autoComplete="shipping address-level2" {...bind("city")} />
      <label className="block">
        <span className="font-semibold">Estado</span>
        <select required className={`mt-2 bajo:mt-1 ${INPUT}`} {...bind("state")}>
          <option value="" disabled>Elige un estado</option>
          {STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-3">
        <button className="btn flex-1" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button>
        {onCancel && <button type="button" className="text-link min-h-12 px-3" onClick={onCancel}>Cancelar</button>}
      </div>
      {error && <div className="sm:col-span-2"><ErrorMessage error={error} /></div>}
    </form>
  );
}
