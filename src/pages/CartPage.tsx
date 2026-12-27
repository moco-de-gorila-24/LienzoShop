import { useState } from "react";
import { Link } from "react-router";
import { useCart } from "../context/CartContext";
import { startCheckout } from "../lib/api";
import { formatMoney } from "../lib/format";
import { TeeMockup } from "../components/TeeMockup";

export function CartPage() {
  const { items, subtotalCents, setQuantity, remove } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkout = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = await startCheckout(
        items.map((i) => ({ designId: i.designId, colorId: i.colorId, size: i.size, quantity: i.quantity })),
      );
      window.location.assign(url);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="py-20 text-center">
        <h1 className="font-serif text-3xl font-semibold">Tu carrito está vacío</h1>
        <Link to="/" className="mt-6 inline-block rounded bg-stone-900 px-6 py-3 text-white hover:bg-stone-700">
          Ver diseños
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <section>
        <h1 className="mb-6 font-serif text-3xl font-semibold">Carrito</h1>
        <ul className="divide-y divide-stone-200 border-y border-stone-200">
          {items.map((item) => (
            <li key={item.key} className="flex gap-4 py-5">
              <Link to={`/diseno/${item.designSlug}`} className="w-24 shrink-0 rounded bg-stone-100 p-2">
                <TeeMockup colorHex={item.colorHex} imageUrl={item.imageUrl} alt={`Camiseta ${item.designName}`} className="w-full" />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-4">
                  <div>
                    <Link to={`/diseno/${item.designSlug}`} className="font-medium hover:underline">
                      Camiseta “{item.designName}”
                    </Link>
                    <p className="text-sm text-stone-500">
                      {item.colorName} · Talla {item.size}
                    </p>
                  </div>
                  <p className="font-medium">{formatMoney(item.priceCents * item.quantity)}</p>
                </div>
                <div className="mt-auto flex items-center gap-4 pt-3 text-sm">
                  <div className="flex items-center rounded border border-stone-300">
                    <button
                      className="px-3 py-1 disabled:opacity-30"
                      onClick={() => setQuantity(item.key, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label="Quitar una"
                    >
                      −
                    </button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <button
                      className="px-3 py-1 disabled:opacity-30"
                      onClick={() => setQuantity(item.key, item.quantity + 1)}
                      disabled={item.quantity >= 20}
                      aria-label="Agregar una"
                    >
                      +
                    </button>
                  </div>
                  <button className="text-stone-500 underline hover:text-stone-900" onClick={() => remove(item.key)}>
                    Eliminar
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <aside className="h-fit rounded-lg bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <h2 className="text-lg font-semibold">Resumen</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatMoney(subtotalCents)}</dd>
          </div>
          <div className="flex justify-between text-stone-500">
            <dt>Envío</dt>
            <dd>Se calcula al pagar</dd>
          </div>
        </dl>
        {error && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button
          onClick={checkout}
          disabled={loading}
          className="mt-6 w-full rounded bg-amber-500 px-6 py-3 font-semibold text-stone-900 hover:bg-amber-400 disabled:opacity-60"
        >
          {loading ? "Redirigiendo…" : "Pagar"}
        </button>
        <p className="mt-3 text-center text-xs text-stone-500">Pago seguro con Stripe. Tarjeta y OXXO.</p>
      </aside>
    </div>
  );
}
