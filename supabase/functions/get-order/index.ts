// Returns the order for a Checkout Session id, so the success page works for guests too.
// The session id is long and random, and only the buyer receives it in the redirect URL.
import { admin, corsHeaders, json } from "../_shared/clients.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const sessionId = new URL(req.url).searchParams.get("session_id");
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    return json({ error: "session_id inválido" }, 400);
  }

  const { data, error } = await admin
    .from("orders")
    .select(
      "id, status, email, currency, subtotal_cents, shipping_cents, total_cents, created_at, " +
        "order_items(product_name, design_name, design_image_url, color_name, color_hex, size, unit_price_cents, quantity)",
    )
    .eq("stripe_session_id", sessionId)
    .maybeSingle();

  if (error) {
    console.error("get-order failed", error);
    return json({ error: "Error al consultar el pedido" }, 500);
  }
  if (!data) return json({ error: "Pedido no encontrado" }, 404);
  return json({ order: data });
});
