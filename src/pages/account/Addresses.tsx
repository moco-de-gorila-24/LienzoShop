import { useState, type FormEvent } from "react";
import { DeleteButton, Field, INPUT } from "../../components/Form";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchAddresses, fetchProfile, formatPhone, makeDefaultAddress, parsePhone, removeAddress, saveAddress, STATES } from "../../lib/account";
import type { Address } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { useCustomer } from "../Account";

type Draft = Omit<Address, "id" | "is_default"> & { id?: string };

const EMPTY: Draft = { recipient: "", phone: "", street: "", neighborhood: "", details: "", postal_code: "", city: "", state: "" };

export function Addresses() {
  const { id: userId } = useCustomer();
  const [version, setVersion] = useState(0);
  const addresses = useAsync(fetchAddresses, [version]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const reload = () => setVersion((v) => v + 1);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
    } catch (e) {
      setError(e as Error);
    }
    setBusy(false);
  };

  const addNew = async () => {
    // Start with the customer's own name and phone; without them the form is just empty.
    const profile = await fetchProfile(userId).catch(() => null);
    setDraft({ ...EMPTY, recipient: profile?.full_name ?? "", phone: profile?.phone ?? "" });
  };

  if (draft) {
    return (
      <AddressForm
        draft={draft}
        onCancel={() => setDraft(null)}
        onSaved={() => {
          setDraft(null);
          reload();
        }}
      />
    );
  }
  if (!addresses.data) return addresses.error ? <ErrorMessage error={addresses.error} /> : <Loading />;

  return (
    <section>
      <h2 className="sr-only">Mis direcciones</h2>
      <p className="mb-4 text-muted">Al pagar, tu dirección principal ya aparece escrita.</p>
      {error && <div className="mb-4"><ErrorMessage error={error} /></div>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses.data.map((a) => (
          <li key={a.id} className="flex flex-col rounded-3xl border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">{a.recipient}</h3>
              {a.is_default && <span className="rounded-full bg-fondo px-3 py-0.5 text-sm font-semibold">Principal</span>}
            </div>
            <address className="mt-1 mb-4 text-muted not-italic">
              {a.street}<br />
              {[a.neighborhood, a.details].filter(Boolean).join(", ")}<br />
              {a.postal_code}, {a.city}, {a.state}<br />
              Tel. {formatPhone(a.phone)}
            </address>
            <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <button type="button" className="text-link" disabled={busy} onClick={() => setDraft(a)}>
                Editar<span className="sr-only"> {a.street}</span>
              </button>
              {!a.is_default && (
                <button type="button" className="text-link" disabled={busy} onClick={() => run(() => makeDefaultAddress(a.id))}>
                  Usar como principal<span className="sr-only">: {a.street}</span>
                </button>
              )}
              <DeleteButton what={a.street} disabled={busy} onConfirm={() => run(() => removeAddress(a.id))} />
            </div>
          </li>
        ))}
      </ul>
      {addresses.data.length === 0 && <p className="panel text-center text-muted">Aún no tienes direcciones guardadas.</p>}
      <button type="button" className="btn mt-5" onClick={addNew}>Agregar dirección</button>
    </section>
  );
}

function AddressForm({ draft, onCancel, onSaved }: { draft: Draft; onCancel: () => void; onSaved: () => void }) {
  const [values, setValues] = useState({ ...draft, phone: formatPhone(draft.phone) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const bind = (name: Exclude<keyof Draft, "id">) => ({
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
        <button type="button" className="text-link min-h-12 px-3" onClick={onCancel}>Cancelar</button>
      </div>
      {error && <div className="sm:col-span-2"><ErrorMessage error={error} /></div>}
    </form>
  );
}
