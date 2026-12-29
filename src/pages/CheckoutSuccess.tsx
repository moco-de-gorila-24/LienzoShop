import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useCart } from "../context/CartContext";
import { fetchOrderBySession } from "../lib/api";
import type { Order } from "../lib/types";
import { OrderSummary } from "../components/OrderSummary";
import { ErrorMessage, Loading } from "../components/Status";

export function CheckoutSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const { clear } = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    clear();
  }, [clear]);

  // The webhook may land a moment after the redirect: poll briefly until the order leaves "pending".
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let attempts = 0;
    const poll = async () => {
      try {
        const next = await fetchOrderBySession(sessionId);
        if (cancelled) return;
        setOrder(next);
        if (next.status === "pending" && ++attempts < 10) setTimeout(poll, 2000);
      } catch (e) {
        if (!cancelled) setError(e as Error);
      }
    };
    poll();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!sessionId) return <ErrorMessage error={new Error("Falta el identificador del pago")} />;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-4xl sm:text-5xl">¡Gracias por tu compra!</h1>
      {order?.status === "pending" && (
        <p className="mt-3 text-lg text-muted">
          Estamos confirmando tu pago.
        </p>
      )}
      {order?.status === "processing" && (
        <p className="mt-3 text-lg text-muted">
          Tu pago está en proceso. Si elegiste OXXO, paga tu ficha en la tienda: prepararemos el pedido cuando se confirme.
        </p>
      )}
      {order?.status === "paid" && (
        <p className="mt-3 text-lg text-muted">Recibimos tu pedido y ya lo estamos preparando.</p>
      )}
      <div className="mt-8">
        {error && <ErrorMessage error={error} />}
        {!order && !error && <Loading />}
        {order && <OrderSummary order={order} />}
      </div>
      <Link to="/" className="btn mt-8">Seguir comprando</Link>
    </div>
  );
}
