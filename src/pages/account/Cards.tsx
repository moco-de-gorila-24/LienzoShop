import { useState } from "react";
import { useSearchParams } from "react-router";
import { DeleteButton, Notice } from "../../components/Form";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchCards, removeCard, startAddingCard } from "../../lib/account";
import type { Card } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

const BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  carnet: "Carnet",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
};

/** A card is good through the last day of its month. */
const isExpired = (c: Card) => new Date(c.exp_year, c.exp_month, 1) <= new Date();

export function Cards() {
  const [params, setParams] = useSearchParams();
  const [version, setVersion] = useState(0);
  const cards = useAsync(fetchCards, [version]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await startAddingCard());
    } catch (e) {
      setError(e as Error);
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await removeCard(id);
      setParams({}, { replace: true });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e as Error);
    }
    setBusy(false);
  };

  if (!cards.data) return cards.error ? <ErrorMessage error={cards.error} /> : <Loading />;

  return (
    <section>
      <h2 className="sr-only">Mis tarjetas</h2>
      <p className="mb-4 text-muted">
        Stripe guarda tus tarjetas de forma segura. Nosotros solo vemos los últimos 4 dígitos.
      </p>
      <div className="mb-4 space-y-4 empty:hidden">
        {params.has("guardada") && <Notice>Guardamos tu tarjeta. Ya puedes usarla al pagar.</Notice>}
        {error && <ErrorMessage error={error} />}
      </div>
      <ul className="space-y-3">
        {cards.data.map((c) => {
          const name = `${BRANDS[c.brand] ?? "Tarjeta"} •••• ${c.last4}`;
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-surface p-4 sm:px-6">
              <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18v12H3V6Z M3 10h18" />
              </svg>
              <div className="flex-1">
                <h3 className="font-semibold whitespace-nowrap">{name}</h3>
                <p className={`text-sm ${isExpired(c) ? "text-red-700 dark:text-red-300" : "text-muted"}`}>
                  {isExpired(c) ? "Venció en" : "Vence en"} {String(c.exp_month).padStart(2, "0")}/{c.exp_year}
                </p>
              </div>
              <span className="text-sm"><DeleteButton what={name} disabled={busy} onConfirm={() => remove(c.id)} /></span>
            </li>
          );
        })}
      </ul>
      {cards.data.length === 0 && <p className="panel text-center text-muted">Aún no tienes tarjetas guardadas.</p>}
      <button type="button" className="btn mt-5" onClick={add} disabled={busy}>Agregar tarjeta</button>
    </section>
  );
}
