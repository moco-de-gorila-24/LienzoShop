import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { SignedOutError, startCheckout } from "../lib/api";
import { designUrl, formatMoney, sizeLabel } from "../lib/format";
import { ProductMockup } from "../components/ProductMockup";

export function CartPage() {
  const { items, subtotalCents, setQuantity, remove } = useCart();
  const { session, loading: authLoading, signOut } = useAuth();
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
      if (e instanceof SignedOutError) await signOut();
      setError((e as Error).message);
      setLoading(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-4xl">Tu carrito está vacío</h1>
        <Link to="/" className="btn mt-6">
          Ver diseños
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <section>
        <h1 className="mb-6 text-4xl">Carrito</h1>
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.key} className="flex gap-4 py-5">
              <Link to={designUrl(item.designSlug, item.productSlug, item.colorId)} className="w-24 shrink-0 self-start escenario rounded-2xl p-2 sm:w-32 sm:p-3">
                <ProductMockup
                  product={item.productSlug}
                  colorHex={item.colorHex}
                  imageUrl={item.imageUrl}
                  alt={`${item.productName} ${item.designName}`}
                  className="w-full"
                />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-4">
                  <div>
                    <Link to={designUrl(item.designSlug, item.productSlug, item.colorId)} className="text-lg leading-snug font-semibold hover:text-acento">
                      {item.productName} “{item.designName}”
                    </Link>
                    <p className="text-muted">
                      {item.colorName} · {sizeLabel(item.size)}
                    </p>
                  </div>
                  <p className="font-semibold">{formatMoney(item.priceCents * item.quantity)}</p>
                </div>
                <div className="mt-auto flex items-center gap-4 pt-3 text-sm">
                  <div className="flex items-center rounded-full border-2 border-line bg-surface">
                    <button
                      className="h-11 w-11 text-lg disabled:opacity-30"
                      onClick={() => setQuantity(item.key, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label="Quitar una"
                    >
                      −
                    </button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <button
                      className="h-11 w-11 text-lg disabled:opacity-30"
                      onClick={() => setQuantity(item.key, item.quantity + 1)}
                      disabled={item.quantity >= 20}
                      aria-label="Agregar una"
                    >
                      +
                    </button>
                  </div>
                  <button className="text-link" onClick={() => remove(item.key)}>
                    Eliminar
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <aside className="panel h-fit lg:sticky lg:top-6">
        <h2 className="text-2xl">Resumen</h2>
        <dl className="mt-4 space-y-2">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatMoney(subtotalCents)}</dd>
          </div>
          <div className="flex justify-between text-muted">
            <dt>Envío</dt>
            <dd>Se calcula al pagar</dd>
          </div>
        </dl>
        {error && <p role="alert" className="mt-4 rounded-2xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">{error}</p>}
        {session || authLoading ? (
          <button
            onClick={checkout}
            disabled={loading || authLoading}
            className="btn mt-6 w-full"
          >
            {loading ? "Redirigiendo…" : "Pagar"}
          </button>
        ) : (
          <>
            <Link to="/entrar?volver=carrito" className="btn mt-6 w-full">
              Entrar para pagar
            </Link>
            <p className="mt-3 text-center text-sm">Necesitas una cuenta para comprar. Si no tienes, créala ahí mismo.</p>
          </>
        )}
        <p className="mt-3 text-center text-sm text-muted">Pago seguro con Stripe. Tarjeta y OXXO.</p>
      </aside>
    </div>
  );
}
