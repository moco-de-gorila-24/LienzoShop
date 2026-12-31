import { CheckoutElementsProvider, PaymentElement, useCheckoutElements } from "@stripe/react-stripe-js/checkout";
import type { Appearance, Stripe, StripeCheckoutElementsOptions } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { type AddressDraft, AddressForm, newAddress } from "../components/AddressForm";
import { ErrorMessage, Loading } from "../components/Status";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { cardName, fetchAddresses, formatPhone, isExpired } from "../lib/account";
import { formatMoney } from "../lib/format";
import type { Address } from "../lib/types";

const FONTS = [{ cssSrc: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600&display=swap" }];

let stripe: Promise<Stripe | null> | undefined;

/** Stripe.js, only once and only for customers who get to pay. */
function getStripe() {
  stripe ??= loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? "", { locale: "es" }).catch((error) => {
    console.error("Stripe.js did not load. Is VITE_STRIPE_PUBLISHABLE_KEY in .env.local?", error);
    stripe = undefined;
    return null;
  });
  return stripe;
}

/** The card boxes are Stripe's (an iframe), so our CSS doesn't reach them: this gives them the store's colors. */
function readAppearance(): Appearance {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const dark = document.documentElement.dataset.theme !== "light";
  return {
    theme: dark ? "night" : "stripe",
    variables: {
      fontFamily: "Figtree, system-ui, sans-serif",
      fontSizeBase: "16px",
      borderRadius: "16px",
      colorPrimary: color("acento"),
      colorBackground: color("surface"),
      colorText: color("ink"),
      colorTextSecondary: color("muted"),
      colorDanger: dark ? "#fca5a5" : "#b91c1c",
    },
    rules: {
      ".Input": { border: `2px solid ${color("line")}`, boxShadow: "none", padding: "12px 16px" },
      ".Input:focus": { border: `2px solid ${color("ink")}`, boxShadow: "none" },
      ".Tab": { border: `2px solid ${color("line")}`, boxShadow: "none" },
      ".Tab--selected, .Tab--selected:hover, .Tab--selected:focus": {
        border: `2px solid ${color("acento")}`,
        backgroundColor: color("surface"),
        color: color("ink"),
        boxShadow: "none",
      },
      ".TabIcon--selected": { fill: color("ink") },
      ".TabLabel--selected": { color: color("ink") },
      ".Label": { fontWeight: "600", color: color("ink") },
    },
  };
}

function useAppearance() {
  const [appearance, setAppearance] = useState(readAppearance);
  useEffect(() => {
    const observer = new MutationObserver(() => setAppearance(readAppearance()));
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return appearance;
}

function Choice({ name, checked, onChoose, disabled, children }: { name: string; checked: boolean; onChoose: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-start has-disabled:cursor-not-allowed has-disabled:opacity-60 gap-3 rounded-2xl border-2 bg-surface p-4 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${checked ? "border-acento" : "border-line"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChoose} disabled={disabled} className="mt-0.5 h-5 w-5 shrink-0 accent-rosa outline-none" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

const forStripe = (a: Address) => ({
  phoneNumber: `+52${a.phone}`,
  shippingAddress: {
    name: a.recipient,
    address: {
      line1: a.street,
      line2: [a.neighborhood, a.details].filter(Boolean).join(", "),
      postal_code: a.postal_code,
      city: a.city,
      state: a.state,
      country: "MX",
    },
  },
});

function PaymentForm() {
  const state = useCheckoutElements();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<string>();
  const [draft, setDraft] = useState<AddressDraft | null>(null);
  const [chosenMethod, setMethod] = useState<"saved" | "new">();
  const [chosenCard, setCardId] = useState<string>();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);

  /** Chooses the address that wasn't there before, or the default one (the first). */
  const loadAddresses = async (before: Address[]) => {
    const list = await fetchAddresses();
    const added = before.length > 0 && list.find((a) => !before.some((b) => b.id === a.id));
    const empty = list.length === 0 ? await newAddress() : null;
    setAddresses(list);
    setAddressId((added || list[0])?.id);
    setDraft(empty);
  };

  useEffect(() => {
    loadAddresses([]).catch(setLoadError);
  }, []);

  if (state.type === "error") {
    console.error(state.error);
    return <ErrorMessage error={new Error("No pudimos abrir el pago. Vuelve al carrito e intenta de nuevo.")} />;
  }
  if (loadError) return <ErrorMessage error={loadError} />;
  if (state.type === "loading" || !addresses) return <Loading />;

  const { checkout } = state;
  const success = `/checkout/exito?session_id=${encodeURIComponent(checkout.id)}`;
  if (checkout.status.type === "complete") return <Navigate to={success} replace />;
  if (checkout.status.type === "expired") {
    return <ErrorMessage error={new Error("Este pago venció. Vuelve al carrito para iniciar otro.")} />;
  }

  const saved = checkout.savedPaymentMethods ?? [];
  const usable = saved.filter(({ card }) => !isExpired(card.expMonth, card.expYear));
  // With saved cards the customer chooses first; without them there is only one way.
  const method = usable.length > 0 ? chosenMethod : "new";
  const cardId = chosenCard ?? usable[0]?.id;
  const chooseMethod = (next: "saved" | "new") => {
    setMethod(next);
    setError(null);
  };
  const address = addresses.find((a) => a.id === addressId);

  const pay = async () => {
    if (!address || !method) return;
    setPaying(true);
    setError(null);
    try {
      const result = await checkout.confirm({
        ...forStripe(address),
        ...(method === "saved" && { paymentMethod: cardId }),
        redirect: "if_required",
      });
      if (result.type === "success") return navigate(success, { replace: true });
      setError(new Error(result.error.message));
    } catch (e) {
      console.error(e);
      setError(new Error("No se pudo completar el pago. Revisa tu conexión e intenta de nuevo."));
    }
    setPaying(false);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div className="space-y-8">
        <section>
          <h2 className="mb-4 text-2xl">Dirección de envío</h2>
          {draft ? (
            <AddressForm
              draft={draft}
              onCancel={addresses.length > 0 ? () => setDraft(null) : undefined}
              onSaved={() => loadAddresses(addresses).catch(setLoadError)}
            />
          ) : (
            <>
              <div role="radiogroup" aria-label="Dirección de envío" className="space-y-3">
                {addresses.map((a) => (
                  <Choice key={a.id} name="direccion" checked={a.id === addressId} onChoose={() => setAddressId(a.id)} disabled={paying}>
                    <span className="block font-semibold">{a.recipient}</span>
                    <span className="block text-muted">
                      {[a.street, a.neighborhood, a.details].filter(Boolean).join(", ")}<br />
                      {a.postal_code}, {a.city}, {a.state} · Tel. {formatPhone(a.phone)}
                    </span>
                  </Choice>
                ))}
              </div>
              <button type="button" className="text-link mt-4" disabled={paying} onClick={async () => setDraft(await newAddress())}>
                Usar otra dirección
              </button>
            </>
          )}
        </section>

        <section>
          <h2 className="mb-4 text-2xl">Método de pago</h2>
          {usable.length > 0 && (
            <div role="radiogroup" aria-label="Con qué quieres pagar" className="grid gap-3 sm:grid-cols-2">
              <Choice name="metodo" checked={method === "saved"} onChoose={() => chooseMethod("saved")} disabled={paying}>
                <span className="block font-semibold">Tarjeta guardada</span>
                <span className="block text-sm text-muted">Usa una que ya registraste</span>
              </Choice>
              <Choice name="metodo" checked={method === "new"} onChoose={() => chooseMethod("new")} disabled={paying}>
                <span className="block font-semibold">Tarjeta nueva</span>
                <span className="block text-sm text-muted">U otro método disponible</span>
              </Choice>
            </div>
          )}
          {method === "saved" && (
            <div role="radiogroup" aria-labelledby="tus-tarjetas" className="mt-6 space-y-3">
              <h3 id="tus-tarjetas" className="font-semibold">Elige tu tarjeta</h3>
              {saved.map(({ id, card: c }) => {
                const expired = isExpired(c.expMonth, c.expYear);
                return (
                  <Choice key={id} name="tarjeta" checked={cardId === id} onChoose={() => setCardId(id)} disabled={paying || expired}>
                    <span className="font-semibold">{cardName(c.brand, c.last4)}</span>
                    <span className={`block text-sm ${expired ? "text-red-700 dark:text-red-300" : "text-muted"}`}>
                      {expired ? "Venció en" : "Vence en"} {String(c.expMonth).padStart(2, "0")}/{c.expYear}
                    </span>
                  </Choice>
                );
              })}
            </div>
          )}
          {method === "new" && (
            <div className={`panel ${usable.length > 0 ? "mt-4" : ""}`}>
              <PaymentElement options={{ layout: "tabs", wallets: { link: "never" } }} />
            </div>
          )}
        </section>
      </div>

      <aside className="panel h-fit lg:sticky lg:top-6">
        <h2 className="text-2xl">Tu pedido</h2>
        <ul className="mt-4 space-y-3 border-b border-line pb-4">
          {checkout.lineItems.map((l) => (
            <li key={l.id} className="flex justify-between gap-3">
              <span className="min-w-0">
                <span className="block leading-snug font-semibold">{l.name}</span>
                <span className="text-sm text-muted">{[l.description, `${l.quantity} ${l.quantity === 1 ? "pieza" : "piezas"}`].filter(Boolean).join(" · ")}</span>
              </span>
              <span>{formatMoney(l.subtotal.minorUnitsAmount)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(checkout.total.subtotal.minorUnitsAmount)}</dd></div>
          <div className="flex justify-between">
            <dt>Envío</dt>
            <dd>{checkout.total.shippingRate.minorUnitsAmount === 0 ? "Gratis" : formatMoney(checkout.total.shippingRate.minorUnitsAmount)}</dd>
          </div>
          <div className="flex justify-between text-lg font-semibold"><dt>Total</dt><dd>{formatMoney(checkout.total.total.minorUnitsAmount)}</dd></div>
        </dl>
        {error && <div className="mt-4"><ErrorMessage error={error} /></div>}
        <button type="button" className="btn mt-6 w-full" onClick={pay} disabled={paying || !address || !!draft || !method}>
          {paying ? "Procesando…" : `Pagar ${formatMoney(checkout.total.total.minorUnitsAmount)}`}
        </button>
        {draft && <p className="mt-3 text-center text-sm text-muted">Guarda tu dirección para poder pagar.</p>}
        {!draft && !method && <p className="mt-3 text-center text-sm text-muted">Elige con qué tarjeta quieres pagar.</p>}
      </aside>
    </div>
  );
}

/** The cart starts the payment and passes it in the history entry, so reloading the page continues the same one. */
export function Payment() {
  const clientSecret = (useLocation().state as { clientSecret?: string } | null)?.clientSecret;
  const { user, loading } = useAuth();
  const { items } = useCart();

  if (loading) return <Loading />;
  // An empty cart means it was already paid. Without a session, nobody should see the customer's saved cards.
  if (!clientSecret || !user || items.length === 0) return <Navigate to="/carrito" replace />;

  return (
    <div>
      <Link to="/carrito" className="text-link">Volver al carrito</Link>
      <h1 className="mt-3 mb-6 text-4xl">Pagar</h1>
      <StripeSession key={clientSecret} clientSecret={clientSecret} />
    </div>
  );
}

function StripeSession({ clientSecret }: { clientSecret: string }) {
  const appearance = useAppearance();
  const [loaded, setLoaded] = useState<Stripe | null>();
  useEffect(() => {
    getStripe().then(setLoaded);
  }, []);
  const options = useMemo(() => {
    // We list the saved cards ourselves.
    const elementsOptions: StripeCheckoutElementsOptions = { appearance, fonts: FONTS, savedPaymentMethod: { enableRedisplay: "never" } };
    return { clientSecret, elementsOptions };
  }, [clientSecret, appearance]);

  if (loaded === undefined) return <Loading />;
  if (!loaded) return <ErrorMessage error={new Error("No pudimos abrir el pago. Revisa tu conexión y recarga la página.")} />;
  return (
    <CheckoutElementsProvider stripe={loaded} options={options}>
      <PaymentForm />
    </CheckoutElementsProvider>
  );
}
