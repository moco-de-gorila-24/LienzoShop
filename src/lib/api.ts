import { supabase } from "./supabase";
import type { Design, Order, Product, ProductColor, ProductSize } from "./types";

const DESIGN_FIELDS = "id, name, slug, description, image_url, price_cents";
const ORDER_FIELDS =
  "id, status, email, currency, subtotal_cents, shipping_cents, total_cents, created_at, " +
  "order_items(product_name, design_name, design_image_url, color_name, color_hex, size, unit_price_cents, quantity)";

// The store asks only for what is active: Row Level Security would also show an admin the hidden rows.
export async function fetchDesigns(): Promise<Design[]> {
  const { data, error } = await supabase.from("designs").select(DESIGN_FIELDS).eq("is_active", true).order("position");
  if (error) throw error;
  return data;
}

export async function fetchDesign(slug: string): Promise<Design | null> {
  const { data, error } = await supabase.from("designs").select(DESIGN_FIELDS).eq("is_active", true).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data;
}

export type ProductOptions = { product: Product; colors: ProductColor[]; sizes: ProductSize[] };

/** Every product on sale with its own colors and sizes, in display order. */
export async function fetchProducts(): Promise<ProductOptions[]> {
  const [products, colors, sizes] = await Promise.all([
    supabase.from("products").select("slug, name, plural, material, price_cents").eq("is_active", true).order("position"),
    supabase.from("product_colors").select("id, product, name, hex").eq("is_active", true).order("position"),
    supabase.from("product_sizes").select("product, code, extra_cents").eq("is_active", true).order("position"),
  ]);
  if (products.error) throw products.error;
  if (colors.error) throw colors.error;
  if (sizes.error) throw sizes.error;
  return products.data.map((product) => ({
    product,
    colors: colors.data.filter((c) => c.product === product.slug),
    sizes: sizes.data.filter((s) => s.product === product.slug),
  }));
}

/** Leaves out checkouts the customer never completed. The user is explicit because an admin may read every order. */
export async function fetchMyOrders(userId: string): Promise<Order[]> {
  const { data, error } = await supabase
    .from("orders")
    .select(`${ORDER_FIELDS}, shipping_address, shipping_carrier, tracking_number`)
    .eq("user_id", userId)
    .or("status.in.(processing,paid,fulfilled,refunded),and(status.eq.cancelled,stripe_payment_intent_id.not.is.null)")
    .order("created_at", { ascending: false })
    .returns<Order[]>();
  if (error) throw error;
  return data;
}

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
