// Emails the seller about a paid order, through Resend (https://resend.com/docs/api-reference/emails/send-email).

import { sizeLabel } from "./format.ts";

export type PaidOrder = {
  id: string;
  email: string | null;
  currency: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  shipping_address: {
    name?: string | null;
    phone?: string | null;
    address?: Partial<Record<"line1" | "line2" | "city" | "state" | "postal_code" | "country", string | null>> | null;
  } | null;
  order_items: {
    product_name: string;
    design_name: string;
    color_name: string;
    size: string;
    unit_price_cents: number;
    quantity: number;
  }[];
};

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Name and address are typed by the buyer: never put them in the HTML unescaped.
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function saleEmail(order: PaidOrder): { subject: string; html: string; text: string } {
  const format = new Intl.NumberFormat("es-MX", { style: "currency", currency: order.currency.toUpperCase() });
  const money = (cents: number) => format.format(cents / 100);
  const number = order.id.slice(0, 8).toUpperCase();

  const items = order.order_items.map((i) => ({
    what: `${i.quantity} × ${i.product_name} “${i.design_name}”`,
    detail: `${i.color_name}, ${sizeLabel(i.size).replace("Talla", "talla")}`,
    price: money(i.unit_price_cents * i.quantity),
  }));
  const totals = [
    ["Subtotal", money(order.subtotal_cents)],
    ["Envío", order.shipping_cents === 0 ? "Gratis" : money(order.shipping_cents)],
    ["Total", money(order.total_cents)],
  ];
  const to = order.shipping_address;
  const a = to?.address;
  const shipping = [
    to?.name,
    a?.line1,
    a?.line2,
    [a?.postal_code, a?.city, a?.state].filter(Boolean).join(", "),
    to?.phone && `Tel. ${to.phone}`,
    order.email,
  ].filter((line): line is string => Boolean(line));

  const text = [
    `Pedido #${number}`,
    "",
    ...items.map((i) => `${i.what} (${i.detail}): ${i.price}`),
    "",
    ...totals.map(([label, value]) => `${label}: ${value}`),
    "",
    "Enviar a:",
    ...shipping,
  ].join("\n");

  const cell = "padding:8px 0;border-bottom:1px solid #e2e0ec";
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#191536;max-width:520px">
<h1 style="font-size:24px;margin:0">Nueva venta: ${esc(money(order.total_cents))}</h1>
<p style="margin:4px 0 20px;color:#5f5b78">Pedido #${number}</p>
<table style="width:100%;border-collapse:collapse">
${
    items.map((i) =>
      `<tr><td style="${cell}"><strong>${esc(i.what)}</strong><br>${esc(i.detail)}</td>` +
      `<td style="${cell};text-align:right;vertical-align:top">${esc(i.price)}</td></tr>`
    ).join("\n")
  }
${
    totals.map(([label, value]) =>
      `<tr><td style="padding:4px 0">${label}</td><td style="padding:4px 0;text-align:right">${esc(value)}</td></tr>`
    ).join("\n")
  }
</table>
<h2 style="font-size:18px;margin:24px 0 4px">Enviar a</h2>
<p style="margin:0">${shipping.map(esc).join("<br>")}</p>
</div>`;

  const units = order.order_items.reduce((sum, i) => sum + i.quantity, 0);
  return {
    subject: `Nueva venta: ${money(order.total_cents)} (${units} ${units === 1 ? "pieza" : "piezas"}) #${number}`,
    html,
    text,
  };
}

/** Never throws: the order is already paid, so a failed email must not make the webhook fail. */
export async function notifySale(order: PaidOrder): Promise<void> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const seller = Deno.env.get("SELLER_EMAIL");
  if (!apiKey || !seller) {
    console.warn("Sale email skipped: set RESEND_API_KEY and SELLER_EMAIL");
    return;
  }
  const from = Deno.env.get("EMAIL_FROM") || "LienzoShop <onboarding@resend.dev>";

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          // Resend drops a repeated key, so the retry cannot send the email twice.
          "Idempotency-Key": `sale-${order.id}`,
        },
        body: JSON.stringify({ from, to: [seller], ...saleEmail(order) }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return;
      console.error(`Sale email for order ${order.id} failed (${res.status})`, await res.text());
      if (res.status < 500 && res.status !== 429) return; // e.g. a wrong key: retrying won't help
    } catch (err) {
      console.error(`Sale email for order ${order.id} failed`, err);
    }
  }
}
