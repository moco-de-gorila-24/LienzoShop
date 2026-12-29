// Emails the customer that their order is on its way. The database calls it when an order becomes
// 'fulfilled' (see the orders_shipped trigger), and the admin panel to retry. Deployed with verify_jwt = false: calling it from
// outside does nothing, because it only emails the buyer of an order that was really shipped, once.
import { admin, corsHeaders, json } from "../_shared/clients.ts";
import { notifyShipped, ORDER_EMAIL_FIELDS, type ShippedOrder } from "../_shared/notify.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const orderId = (await req.json().catch(() => null))?.order_id;
  if (typeof orderId !== "string" || !UUID_RE.test(orderId)) return json({ error: "order_id inválido" }, 400);

  // Claiming it first keeps two simultaneous calls from sending two emails.
  const { data: order, error } = await admin
    .from("orders")
    .update({ shipped_email_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "fulfilled")
    .is("shipped_email_at", null)
    .select(`${ORDER_EMAIL_FIELDS}, shipping_carrier, tracking_number`)
    .maybeSingle<ShippedOrder>();
  if (error) {
    console.error(`Shipping email for order ${orderId} failed`, error);
    return json({ error: "No se pudo enviar el correo" }, 500);
  }

  if (order && !(await notifyShipped(order))) {
    // Not sent: marking the order as shipped again will retry.
    const { error } = await admin.from("orders").update({ shipped_email_at: null }).eq("id", orderId);
    if (error) console.error(`Order ${orderId} still says its shipping email was sent`, error);
  }
  return json({ ok: true }); // the same answer always, so it reveals nothing about the order
});
