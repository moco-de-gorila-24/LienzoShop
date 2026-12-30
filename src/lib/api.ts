import { api } from "./http";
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

/** The server doesn't recognize the session (expired, or the account was deleted). */
export class SignedOutError extends Error {}

export async function startCheckout(items: CheckoutLine[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ url: string }>("create-checkout-session", {
    body: { items },
  });
  if ((error as { context?: Response } | null)?.context?.status === 401) {
    throw new SignedOutError("Tu sesión terminó. Vuelve a entrar para pagar.");
  }
  if (error || !data?.url) throw await functionError(error, "No se pudo iniciar el pago");
  return data.url;
}

export async function fetchOrderBySession(sessionId: string): Promise<Order> {
  const { data, error } = await supabase.functions.invoke<{ order: Order }>(
    `get-order?session_id=${encodeURIComponent(sessionId)}`,
    { method: "GET" },
  );
  if (error || !data?.order) throw await functionError(error, "No encontramos tu pedido");
  return data.order;
}
