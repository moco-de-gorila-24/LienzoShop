import { supabase } from "./supabase";
import type { Category, Order, Product } from "./types";

const PRODUCT_FIELDS =
  "id, name, slug, description, images, category_id, " +
  "product_variants(id, name, price_cents, compare_at_cents, stock, position)";

function sortVariants(p: Product): Product {
  return { ...p, product_variants: [...p.product_variants].sort((a, b) => a.position - b.position) };
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug")
    .order("position");
  if (error) throw error;
  return data;
}

export async function fetchProducts(categorySlug?: string): Promise<Product[]> {
  let query = supabase.from("products").select(PRODUCT_FIELDS).order("created_at", { ascending: false });
  if (categorySlug) {
    const { data: cat } = await supabase.from("categories").select("id").eq("slug", categorySlug).maybeSingle();
    if (!cat) return [];
    query = query.eq("category_id", cat.id);
  }
  const { data, error } = await query.returns<Product[]>();
  if (error) throw error;
  return data.map(sortVariants);
}

export async function fetchProduct(slug: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_FIELDS)
    .eq("slug", slug)
    .returns<Product[]>()
    .maybeSingle();
  if (error) throw error;
  return data ? sortVariants(data) : null;
}

export async function fetchMyOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, status, email, currency, subtotal_cents, shipping_cents, total_cents, created_at, " +
        "order_items(product_name, variant_name, unit_price_cents, quantity)",
    )
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .returns<Order[]>();
  if (error) throw error;
  return data;
}

async function functionError(error: unknown, fallback: string): Promise<Error> {
  // FunctionsHttpError carries the response; surface our { error } message when present.
  const context = (error as { context?: Response }).context;
  if (context && typeof context.json === "function") {
    const body = await context.json().catch(() => null);
    if (body?.error) return new Error(body.error);
  }
  return new Error(fallback);
}

export async function startCheckout(items: { variantId: string; quantity: number }[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ url: string }>("create-checkout-session", {
    body: { items },
  });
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
