import { useState } from "react";
import { type AddressDraft, AddressForm, newAddress } from "../../components/AddressForm";
import { DeleteButton } from "../../components/Form";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchAddresses, formatPhone, makeDefaultAddress, removeAddress } from "../../lib/account";
import { useAsync } from "../../lib/useAsync";

export function Addresses() {
  const [version, setVersion] = useState(0);
  const addresses = useAsync(fetchAddresses, [version]);
  const [draft, setDraft] = useState<AddressDraft | null>(null);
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

  const addNew = async () => setDraft(await newAddress());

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
      <p className="mb-4 text-muted">Al pagar, tu dirección principal ya aparece elegida.</p>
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
