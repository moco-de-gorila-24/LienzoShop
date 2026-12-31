import { api, apiSays } from "./http";
import { supabase } from "./supabase";
import type { Design, Order, Product, ProductColor, ProductSize } from "./types";

export const fetchDesigns = () => api<Design[]>("/designs");

export const fetchDesign = (slug: string) => api<Design | null>(`/designs/${encodeURIComponent(slug)}`);

export type ProductOptions = { product: Product; colors: ProductColor[]; sizes: ProductSize[] };

/** Every product on sale with its own colors and sizes, in display order. */
export const fetchProducts = () => api<ProductOptions[]>("/products");

/** Leaves out checkouts the customer never completed. */
export const fetchMyOrders = () => api<Order[]>("/orders");

export async function functionError(error: unknown, fallback: string): Promise<Error> {
  // FunctionsHttpError carries the response; surface our { error } message when present.
  const context = (error as { context?: Response }).context;
  if (context && typeof context.json === "function") {
    const body = await context.json().catch(() => null);
    if (body?.error) return new Error(body.error);
  }
  return new Error(fallback);
}

export type CheckoutLine = { designId: string; colorId: string; size: string; quantity: number };

/** Returns the secret of the payment that our page charges (pages/Payment.tsx). */
export const startCheckout = async (items: CheckoutLine[]) =>
  (await apiSays<{ clientSecret: string }>("No se pudo iniciar el pago", "/checkout", "POST", { items })).clientSecret;

export async function fetchOrderBySession(sessionId: string): Promise<Order> {
  const { data, error } = await supabase.functions.invoke<{ order: Order }>(
    `get-order?session_id=${encodeURIComponent(sessionId)}`,
    { method: "GET" },
  );
  if (error || !data?.order) throw await functionError(error, "No encontramos tu pedido");
  return data.order;
}
