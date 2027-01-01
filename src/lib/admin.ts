// What only an admin can do. The browser never decides who is one: the API and Row Level Security do.
import { functionError } from "./api";
import { ApiError, api, apiOr } from "./http";
import { supabase } from "./supabase";
import type { AdminColor, AdminDesign, AdminOrder, AdminProduct, AdminSize } from "./types";

const NOT_SAVED = "No se guardó el cambio. Intenta de nuevo.";

/** Creates or edits something whose name can't be repeated. */
async function saveUnique(taken: string, ...call: Parameters<typeof api>): Promise<void> {
  try {
    await api(...call);
  } catch (error) {
    console.error(error);
    throw new Error(error instanceof ApiError && error.status === 409 ? taken : NOT_SAVED);
  }
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
export type OrderView = "por-enviar" | "enviados" | "en-proceso" | "cancelados";

export const fetchOrders = (view: OrderView, limit: number) =>
  apiOr<{ orders: AdminOrder[]; total: number }>(
    "No pudimos cargar los pedidos. Intenta de nuevo.",
    `/admin/orders?view=${view}&limit=${limit}`,
  );

export type Tracking = { shipping_carrier: string | null; tracking_number: string | null };

/** The database emails the customer when the status changes. */
export async function shipOrder(id: string, tracking: Tracking): Promise<void> {
  await apiOr(
    "No se marcó como enviado. Puede que el pedido ya haya cambiado: recarga la página.",
    `/admin/orders/${id}/ship`, "POST", tracking,
  );
}

export async function saveTracking(id: string, tracking: Tracking): Promise<void> {
  await apiOr(NOT_SAVED, `/admin/orders/${id}`, "PATCH", tracking);
}

/** For when the email failed. The function never sends it twice. */
export async function retryShippedEmail(id: string): Promise<void> {
  const failed = "No se pudo enviar el correo. Intenta más tarde.";
  const { error } = await supabase.functions.invoke("order-shipped", { body: { order_id: id } });
  if (error) throw await functionError(error, failed);
  const order = await apiOr<Pick<AdminOrder, "shipped_email_at">>(failed, `/admin/orders/${id}`);
  if (!order.shipped_email_at) throw new Error(failed);
}

// ---------------------------------------------------------------------------
// Designs
// ---------------------------------------------------------------------------
export const fetchAllDesigns = () =>
  apiOr<AdminDesign[]>("No pudimos cargar los diseños. Intenta de nuevo.", "/admin/designs");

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

  let path: string | null = null;
  let image_url = design?.image_url;
  if (image) {
    const failed = "No se pudo subir el arte. Intenta de nuevo.";
    const upload = await apiOr<{ path: string; token: string; url: string }>(
      failed, "/admin/artwork", "POST", { slug, extension: IMAGE_TYPES[image.type] },
    );
    // Straight to storage: Vercel doesn't accept files this big.
    const { error } = await supabase.storage.from("designs")
      .uploadToSignedUrl(upload.path, upload.token, image, { contentType: image.type, cacheControl: "31536000" });
    if (error) throw new Error(failed);
    path = upload.path;
    image_url = upload.url;
  }

  try {
    const taken = "Ya hay un diseño con ese nombre. Usa otro.";
    if (design) await saveUnique(taken, `/admin/designs/${design.id}`, "PATCH", { ...values, image_url });
    else await saveUnique(taken, "/admin/designs", "POST", { ...values, image_url, slug });
  } catch (error) {
    if (path) await api(`/admin/artwork/${path}`, "DELETE").catch(console.error);
    throw error;
  }
}

export async function showDesign(id: string, is_active: boolean): Promise<void> {
  await apiOr(NOT_SAVED, `/admin/designs/${id}`, "PATCH", { is_active });
}

// ---------------------------------------------------------------------------
// Products, colors and sizes
// ---------------------------------------------------------------------------
export type CatalogProduct = { product: AdminProduct; colors: AdminColor[]; sizes: AdminSize[] };

export const fetchCatalog = () =>
  apiOr<CatalogProduct[]>("No pudimos cargar los productos. Intenta de nuevo.", "/admin/catalog");

export async function saveProduct(slug: string, values: Partial<Pick<AdminProduct, "price_cents" | "custom_price_cents" | "is_active">>): Promise<void> {
  await apiOr(NOT_SAVED, `/admin/products/${encodeURIComponent(slug)}`, "PATCH", values);
}

export async function saveColor(id: string, values: Partial<Pick<AdminColor, "name" | "hex" | "is_active">>): Promise<void> {
  await apiOr(NOT_SAVED, `/admin/colors/${id}`, "PATCH", values);
}

export async function addColor(values: Pick<AdminColor, "product" | "name" | "hex" | "position">): Promise<void> {
  await apiOr(NOT_SAVED, "/admin/colors", "POST", values);
}

export async function saveSize(size: AdminSize, values: Partial<Pick<AdminSize, "extra_cents" | "is_active">>): Promise<void> {
  const path = `/admin/sizes/${encodeURIComponent(size.product)}/${encodeURIComponent(size.code)}`;
  await apiOr(NOT_SAVED, path, "PATCH", values);
}

export const addSize = (values: Omit<AdminSize, "is_active">) =>
  saveUnique("Esa talla ya existe.", "/admin/sizes", "POST", values);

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
