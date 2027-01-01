import type { CartItem, Design, OrderStatus, Product, ProductSize } from "./types";

const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function formatMoney(cents: number): string {
  return money.format(cents / 100);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", { dateStyle: "medium" });
}

export const statusLabel: Record<OrderStatus, string> = {
  pending: "Pendiente de pago",
  processing: "Pago en proceso",
  paid: "Pagado",
  fulfilled: "Enviado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
};

/** "M" → "Talla M", but "15 oz" stays as is: a mug's size is its capacity. */
export function sizeLabel(size: string): string {
  return /^\d/.test(size) ? size : `Talla ${size}`;
}

export function priceOf(product: Product, design: Design, size?: ProductSize): number {
  return (product.price_cents ?? design.price_cents) + (size?.extra_cents ?? 0);
}

/** With the customer's own artwork, or null if the product can't be customized. */
export const customPriceOf = (product: Product) => product.custom_price_cents ?? product.price_cents;

export function designUrl(designSlug: string, productSlug: string, colorId?: string): string {
  const params = new URLSearchParams({ producto: productSlug });
  if (colorId) params.set("color", colorId);
  return `/diseno/${designSlug}?${params}`;
}

export function customDesignUrl(id: string, productSlug: string, colorId: string): string {
  return `/personalizar/${id}?${new URLSearchParams({ producto: productSlug, color: colorId })}`;
}

export const itemUrl = (i: CartItem) =>
  i.custom ? customDesignUrl(i.designId, i.productSlug, i.colorId) : designUrl(i.designSlug, i.productSlug, i.colorId);
