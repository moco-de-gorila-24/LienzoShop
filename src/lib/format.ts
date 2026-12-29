import type { Design, OrderStatus, Product, ProductSize } from "./types";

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

export function designUrl(designSlug: string, productSlug: string, colorId?: string): string {
  const params = new URLSearchParams({ producto: productSlug });
  if (colorId) params.set("color", colorId);
  return `/diseno/${designSlug}?${params}`;
}
