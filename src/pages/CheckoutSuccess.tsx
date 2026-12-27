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
      <h1 className="font-serif text-4xl font-semibold">¡Gracias por tu compra!</h1>
      {order?.status === "pending" ? (
        <p className="mt-3 text-stone-600">
          Estamos confirmando tu pago. Si pagaste en OXXO, el pedido se confirmará cuando se acredite el pago.
        </p>
      ) : (
        <p className="mt-3 text-stone-600">
          Te enviamos la confirmación{order?.email ? ` a ${order.email}` : ""}.
        </p>
      )}
      <div className="mt-8">
        {error && <ErrorMessage error={error} />}
        {!order && !error && <Loading />}
        {order && <OrderSummary order={order} />}
      </div>
      <Link to="/" className="mt-8 inline-block underline">Seguir comprando</Link>
    </div>
  );
}
