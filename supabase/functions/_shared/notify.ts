// Emails about orders: the sale to the seller, and the receipt and the shipment to the customer.
// Sent through Resend (https://resend.com/docs/api-reference/emails/send-email).

import { requireEnv } from "./clients.ts";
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

export type ShippedOrder = PaidOrder & { shipping_carrier: string | null; tracking_number: string | null };

/** What PaidOrder needs from the orders table. */
export const ORDER_EMAIL_FIELDS =
  "id, email, currency, subtotal_cents, shipping_cents, total_cents, shipping_address, " +
  "order_items(product_name, design_name, color_name, size, unit_price_cents, quantity)";

type Email = { subject: string; html: string; text: string };

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Name and address are typed by the buyer: never put them in the HTML unescaped.
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

const orderNumber = (order: PaidOrder) => order.id.slice(0, 8).toUpperCase();

/** What was bought, what it cost and where it goes: the part every email shares. */
function details(order: PaidOrder) {
  const format = new Intl.NumberFormat("es-MX", { style: "currency", currency: order.currency.toUpperCase() });
  const money = (cents: number) => format.format(cents / 100);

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
  ].filter((line): line is string => Boolean(line));

  const cell = "padding:8px 0;border-bottom:1px solid #e2e0ec";
  return {
    total: money(order.total_cents),
    shipping,
    itemsText: items.map((i) => `${i.what} (${i.detail}): ${i.price}`),
    totalsText: totals.map(([label, value]) => `${label}: ${value}`),
    table: `<table style="width:100%;border-collapse:collapse">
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
</table>`,
  };
}

const addressHtml = (title: string, lines: string[]) =>
  lines.length === 0 ? "" : `<h2 style="font-size:18px;margin:24px 0 4px">${title}</h2>
<p style="margin:0">${lines.map(esc).join("<br>")}</p>`;

export function saleEmail(order: PaidOrder): Email {
  const number = orderNumber(order);
  const { total, shipping, itemsText, totalsText, table } = details(order);
  const contact = order.email ? [...shipping, order.email] : shipping;
  const units = order.order_items.reduce((sum, i) => sum + i.quantity, 0);
  return {
    subject: `Nueva venta: ${total} (${units} ${units === 1 ? "pieza" : "piezas"}) #${number}`,
    text: [`Pedido #${number}`, "", ...itemsText, "", ...totalsText, "", "Enviar a:", ...contact].join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#191536;max-width:520px">
<h1 style="font-size:24px;margin:0">Nueva venta: ${esc(total)}</h1>
<p style="margin:4px 0 20px;color:#5f5b78">Pedido #${number}</p>
${table}
${addressHtml("Enviar a", contact)}
</div>`,
  };
}

/** The customer's emails look like supabase/templates/recuperar.html. */
function customerEmail(subject: string, title: string, intro: string, body: string, text: string[]): Email {
  const account = `${requireEnv("SITE_URL")}/cuenta`;
  return {
    subject,
    text: [title, "", intro, "", ...text, "", `Ver mis pedidos: ${account}`].join("\n"),
    html: `<!doctype html>
<html lang="es">
<body style="margin:0;padding:32px 16px;background:#eeeef1;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#191536">
<div style="max-width:520px;margin:0 auto;padding:32px;background:#ffffff;border-radius:24px">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold">LienzoShop</p>
<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2">${esc(title)}</h1>
<p style="margin:0 0 20px">${esc(intro)}</p>
${body}
<p style="margin:28px 0 0"><a href="${esc(account)}" style="display:inline-block;padding:14px 28px;background:#d3105f;border-radius:999px;color:#ffffff;font-weight:bold;text-decoration:none">Ver mis pedidos</a></p>
</div>
</body>
</html>`,
  };
}

export function receiptEmail(order: PaidOrder): Email {
  const number = orderNumber(order);
  const { shipping, itemsText, totalsText, table } = details(order);
  return customerEmail(
    `Recibimos tu pedido #${number}`,
    "¡Gracias por tu compra!",
    `Ya recibimos el pago de tu pedido #${number}. Lo imprimimos para ti y te avisamos por correo cuando vaya en camino.`,
    table + addressHtml("Lo enviaremos a", shipping),
    [...itemsText, "", ...totalsText, ...(shipping.length ? ["", "Lo enviaremos a:", ...shipping] : [])],
  );
}

export function shippedEmail(order: ShippedOrder): Email {
  const number = orderNumber(order);
  const { shipping, itemsText } = details(order);
  const tracking = [
    order.shipping_carrier && `Paquetería: ${order.shipping_carrier}`,
    order.tracking_number && `Número de guía: ${order.tracking_number}`,
  ].filter((line): line is string => Boolean(line));
  const pieces = order.order_items.map((i) => `${i.quantity} × ${i.product_name} “${i.design_name}”`);
  return customerEmail(
    `Tu pedido #${number} va en camino`,
    "Tu pedido va en camino",
    `Ya enviamos tu pedido #${number}.`,
    [
      tracking.length ? addressHtml("Rastrea tu paquete", tracking) : "",
      addressHtml("Qué enviamos", pieces),
      addressHtml("Va para", shipping),
    ].join("\n"),
    [
      ...(tracking.length ? [...tracking, ""] : []),
      "Qué enviamos:",
      ...pieces,
      ...(shipping.length ? ["", "Va para:", ...shipping] : []),
    ],
  );
}

const SENDER = { name: "LienzoShop", email: "onboarding@resend.dev" };

/** Never throws: the order is already paid or shipped, and a failed email must not undo that. */
async function sendWithResend(what: string, key: string, to: string, email: Email): Promise<boolean> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.warn(`${what} skipped: set RESEND_API_KEY`);
    return false;
  }
  const from = Deno.env.get("EMAIL_FROM") || `${SENDER.name} <${SENDER.email}>`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          // Resend drops a repeated key, so the retry cannot send the email twice.
          "Idempotency-Key": key,
        },
        body: JSON.stringify({ from, to: [to], ...email }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return true;
      console.error(`${what} failed (${res.status})`, await res.text());
      if (res.status < 500 && res.status !== 429) return false; // e.g. a wrong key: retrying won't help
    } catch (err) {
      console.error(`${what} failed`, err);
    }
  }
  return false;
}

/** Local Supabase: customers' emails stay in Mailpit (http://127.0.0.1:54324), so tests never reach anyone. */
async function sendToMailpit(what: string, to: string, email: Email): Promise<boolean> {
  try {
    const res = await fetch("http://inbucket:8025/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Name: SENDER.name, Email: SENDER.email },
        To: [{ Email: to }],
        Subject: email.subject,
        HTML: email.html,
        Text: email.text,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`${what} failed (${res.status})`, await res.text());
    return res.ok;
  } catch (err) {
    console.error(`${what} failed`, err);
    return false;
  }
}

function sendToCustomer(what: string, key: string, to: string, email: Email): Promise<boolean> {
  const isLocal = requireEnv("SUPABASE_URL").startsWith("http://"); // hosted projects are always https
  return isLocal ? sendToMailpit(what, to, email) : sendWithResend(what, key, to, email);
}

export async function notifySale(order: PaidOrder): Promise<void> {
  const seller = Deno.env.get("SELLER_EMAIL");
  if (!seller) return console.warn("Sale email skipped: set SELLER_EMAIL");
  await sendWithResend(`Sale email for order ${order.id}`, `sale-${order.id}`, seller, saleEmail(order));
}

export async function notifyReceipt(order: PaidOrder): Promise<void> {
  if (!order.email) return;
  await sendToCustomer(`Receipt for order ${order.id}`, `receipt-${order.id}`, order.email, receiptEmail(order));
}

/** False when it should be tried again. */
export async function notifyShipped(order: ShippedOrder): Promise<boolean> {
  if (!order.email) return true;
  return await sendToCustomer(
    `Shipping email for order ${order.id}`,
    `shipped-${order.id}`,
    order.email,
    shippedEmail(order),
  );
}
