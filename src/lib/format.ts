import type { OrderStatus } from "./types";

const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function formatMoney(cents: number): string {
  return money.format(cents / 100);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", { dateStyle: "medium" });
}

export const statusLabel: Record<OrderStatus, string> = {
  pending: "Pendiente de pago",
  paid: "Pagado",
  fulfilled: "Enviado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
};
