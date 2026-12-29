// What only an admin can do. The browser never decides who is one: Row Level Security does.
import { functionError } from "./api";
import { supabase } from "./supabase";
import type { AdminColor, AdminDesign, AdminOrder, AdminProduct, AdminSize } from "./types";

type Result<T> = { data: T[] | null; error: { code?: string; message: string } | null };

/** Without permission, an update isn't an error: it just changes nothing. Both cases end up here. */
function changedOne<T>({ data, error }: Result<T>, message: string): T {
  if (error || !data?.length) {
    if (error) console.error(error);
    throw new Error(message);
  }
  return data[0];
}

const NOT_SAVED = "No se guardó el cambio. Intenta de nuevo.";

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
export type OrderView = "por-enviar" | "enviados" | "en-proceso" | "cancelados";

const ORDER_FIELDS =
  "id, status, email, currency, subtotal_cents, shipping_cents, total_cents, created_at, shipping_address, " +
  "shipping_carrier, tracking_number, shipped_email_at, " +
  "order_items(product_name, design_name, design_image_url, color_name, color_hex, size, unit_price_cents, quantity)";

export async function fetchOrders(view: OrderView, limit: number): Promise<{ orders: AdminOrder[]; total: number }> {
  const query = supabase.from("orders").select(ORDER_FIELDS, { count: "exact" });
  const filtered = {
    "por-enviar": () => query.eq("status", "paid"),
    "enviados": () => query.eq("status", "fulfilled"),
    "en-proceso": () => query.eq("status", "processing"),
    // Checkouts nobody completed also end up cancelled: those aren't orders.
    "cancelados": () => query.or("status.eq.refunded,and(status.eq.cancelled,stripe_payment_intent_id.not.is.null)"),
  }[view]();
  const { data, count, error } = await filtered
    // What has waited longest to be shipped goes first.
    .order("created_at", { ascending: view === "por-enviar" })
    .limit(limit)
    .returns<AdminOrder[]>();
  if (error) throw new Error("No pudimos cargar los pedidos. Intenta de nuevo.");
  return { orders: data, total: count ?? data.length };
}

export type Tracking = { shipping_carrier: string | null; tracking_number: string | null };

/** The database emails the customer when the status changes. */
export async function shipOrder(id: string, tracking: Tracking): Promise<void> {
  changedOne(
    await supabase.from("orders").update({ ...tracking, status: "fulfilled" }).eq("id", id).eq("status", "paid").select("id"),
    "No se marcó como enviado. Puede que el pedido ya haya cambiado: recarga la página.",
  );
}

export async function saveTracking(id: string, tracking: Tracking): Promise<void> {
  changedOne(await supabase.from("orders").update(tracking).eq("id", id).eq("status", "fulfilled").select("id"), NOT_SAVED);
}

/** For when the email failed. The function never sends it twice. */
export async function retryShippedEmail(id: string): Promise<void> {
  const failed = "No se pudo enviar el correo. Intenta más tarde.";
  const { error } = await supabase.functions.invoke("order-shipped", { body: { order_id: id } });
  if (error) throw await functionError(error, failed);
  const { data } = await supabase.from("orders").select("shipped_email_at").eq("id", id).single();
  if (!data?.shipped_email_at) throw new Error(failed);
}

// ---------------------------------------------------------------------------
// Designs
// ---------------------------------------------------------------------------
export async function fetchAllDesigns(): Promise<AdminDesign[]> {
  const { data, error } = await supabase
    .from("designs")
    .select("id, name, slug, description, image_url, price_cents, is_active, position")
    .order("position");
  if (error) throw new Error("No pudimos cargar los diseños. Intenta de nuevo.");
  return data;
}

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" };
export const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(",");

/** What is wrong with a file as artwork, or null. The storage bucket enforces the same limits. */
export function imageProblem(file: File): string | null {
  if (!IMAGE_TYPES[file.type]) return "El arte debe ser PNG, WebP o SVG.";
  if (file.size > 20 * 1024 * 1024) return "El archivo pesa más de 20 MB.";
  return null;
}

const slugify = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type DesignValues = Pick<AdminDesign, "name" | "description" | "price_cents" | "position">;

/** Without `design` it creates a new one, and then the image is required. */
export async function saveDesign(design: AdminDesign | null, values: DesignValues, image: File | null): Promise<void> {
  // Links to a design use its slug, so renaming it later doesn't change it.
  const slug = design?.slug ?? slugify(values.name);
  if (!slug) throw new Error("El nombre debe tener letras o números.");
  if (!design && !image) throw new Error("Elige el archivo del arte.");

  const bucket = supabase.storage.from("designs");
  let path: string | null = null;
  let image_url = design?.image_url;
  if (image) {
    // Always a new file: past orders still point to the previous artwork.
    path = `${slug}-${Date.now()}.${IMAGE_TYPES[image.type]}`;
    const { error } = await bucket.upload(path, image, { contentType: image.type, cacheControl: "31536000" });
    if (error) throw new Error("No se pudo subir el arte. Intenta de nuevo.");
    image_url = bucket.getPublicUrl(path).data.publicUrl;
  }

  const result: Result<{ id: string }> = design
    ? await supabase.from("designs").update({ ...values, image_url }).eq("id", design.id).select("id")
    : await supabase.from("designs").insert({ ...values, image_url, slug }).select("id");
  if (path && (result.error || !result.data?.length)) await bucket.remove([path]);
  changedOne(result, result.error?.code === "23505" ? "Ya hay un diseño con ese nombre. Usa otro." : NOT_SAVED);
}

export async function showDesign(id: string, is_active: boolean): Promise<void> {
  changedOne(await supabase.from("designs").update({ is_active }).eq("id", id).select("id"), NOT_SAVED);
}

// ---------------------------------------------------------------------------
// Products, colors and sizes
// ---------------------------------------------------------------------------
export type CatalogProduct = { product: AdminProduct; colors: AdminColor[]; sizes: AdminSize[] };

export async function fetchCatalog(): Promise<CatalogProduct[]> {
  const [products, colors, sizes] = await Promise.all([
    supabase.from("products").select("slug, name, plural, material, price_cents, is_active").order("position"),
    supabase.from("product_colors").select("id, product, name, hex, is_active, position").order("position"),
    supabase.from("product_sizes").select("product, code, extra_cents, is_active, position").order("position"),
  ]);
  if (products.error || colors.error || sizes.error) throw new Error("No pudimos cargar los productos. Intenta de nuevo.");
  return products.data.map((product) => ({
    product,
    colors: colors.data.filter((c) => c.product === product.slug),
    sizes: sizes.data.filter((s) => s.product === product.slug),
  }));
}

export async function saveProduct(slug: string, values: Partial<Pick<AdminProduct, "price_cents" | "is_active">>): Promise<void> {
  changedOne(await supabase.from("products").update(values).eq("slug", slug).select("slug"), NOT_SAVED);
}

export async function saveColor(id: string, values: Partial<Pick<AdminColor, "name" | "hex" | "is_active">>): Promise<void> {
  changedOne(await supabase.from("product_colors").update(values).eq("id", id).select("id"), NOT_SAVED);
}

export async function addColor(values: Pick<AdminColor, "product" | "name" | "hex" | "position">): Promise<void> {
  changedOne(await supabase.from("product_colors").insert(values).select("id"), NOT_SAVED);
}

export async function saveSize(size: AdminSize, values: Partial<Pick<AdminSize, "extra_cents" | "is_active">>): Promise<void> {
  changedOne(
    await supabase.from("product_sizes").update(values).eq("product", size.product).eq("code", size.code).select("code"),
    NOT_SAVED,
  );
}

export async function addSize(values: Omit<AdminSize, "is_active">): Promise<void> {
  const result = await supabase.from("product_sizes").insert(values).select("code");
  changedOne(result, result.error?.code === "23505" ? "Esa talla ya existe." : NOT_SAVED);
}

// ---------------------------------------------------------------------------
// Prices are typed in pesos and stored in cents
// ---------------------------------------------------------------------------
export function parsePesos(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  return /^\d{1,5}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

export const pesos = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));

/** Stripe doesn't charge less than $10 MXN. */
export function parsePrice(text: string): number {
  const cents = parsePesos(text);
  if (cents === null || cents < 1000) throw new Error("Escribe un precio en pesos, de $10 o más.");
  return cents;
}
