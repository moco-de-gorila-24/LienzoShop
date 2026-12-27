// Creates a pending order from the cart and returns a Stripe Checkout URL.
// Prices and stock always come from the database, never from the browser.
import { admin, corsHeaders, json, requireEnv, stripe } from "../_shared/clients.ts";

type CartLine = { variantId: string; quantity: number };

const SITE_URL = requireEnv("SITE_URL");
const CURRENCY = "mxn";
const SHIPPING_CENTS = Number(Deno.env.get("SHIPPING_CENTS") ?? "14900");
const FREE_SHIPPING_OVER_CENTS = Number(Deno.env.get("FREE_SHIPPING_OVER_CENTS") ?? "150000");
const MAX_QTY_PER_LINE = 20;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseCart(body: unknown): CartLine[] | null {
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return null;
  const merged = new Map<string, number>();
  for (const item of items) {
    const { variantId, quantity } = item as Partial<CartLine>;
    if (typeof variantId !== "string" || !UUID_RE.test(variantId)) return null;
    if (!Number.isInteger(quantity) || quantity! < 1) return null;
    merged.set(variantId, Math.min((merged.get(variantId) ?? 0) + quantity!, MAX_QTY_PER_LINE));
  }
  return [...merged].map(([variantId, quantity]) => ({ variantId, quantity }));
}

async function getUser(req: Request) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token); // fails for the anon key → guest checkout
  return data.user ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const cart = parseCart(await req.json().catch(() => null));
    if (!cart) return json({ error: "Carrito inválido" }, 400);

    const { data: variants, error } = await admin
      .from("product_variants")
      .select("id, name, price_cents, stock, products!inner(name, images, is_active)")
      .in("id", cart.map((l) => l.variantId));
    if (error) throw error;

    const byId = new Map(variants.map((v) => [v.id, v]));
    const lines = [];
    for (const line of cart) {
      const v = byId.get(line.variantId);
      // deno-lint-ignore no-explicit-any
      const product = v?.products as any;
      if (!v || !product?.is_active) {
        return json({ error: "Un producto del carrito ya no está disponible" }, 409);
      }
      if (v.stock < line.quantity) {
        return json({ error: `Solo quedan ${v.stock} de "${product.name} – ${v.name}"` }, 409);
      }
      lines.push({ variant: v, product, quantity: line.quantity });
    }

    const subtotal = lines.reduce((sum, l) => sum + l.variant.price_cents * l.quantity, 0);
    const shipping = subtotal >= FREE_SHIPPING_OVER_CENTS ? 0 : SHIPPING_CENTS;
    const user = await getUser(req);

    const { data: order, error: orderError } = await admin
      .from("orders")
      .insert({
        user_id: user?.id ?? null,
        email: user?.email ?? null,
        currency: CURRENCY,
        subtotal_cents: subtotal,
        shipping_cents: shipping,
        total_cents: subtotal + shipping,
      })
      .select("id")
      .single();
    if (orderError) throw orderError;

    const { error: itemsError } = await admin.from("order_items").insert(
      lines.map((l) => ({
        order_id: order.id,
        variant_id: l.variant.id,
        product_name: l.product.name,
        variant_name: l.variant.name,
        unit_price_cents: l.variant.price_cents,
        quantity: l.quantity,
      })),
    );
    if (itemsError) throw itemsError;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "es",
      client_reference_id: order.id,
      metadata: { order_id: order.id },
      payment_intent_data: { metadata: { order_id: order.id } },
      customer_email: user?.email ?? undefined,
      line_items: lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: CURRENCY,
          unit_amount: l.variant.price_cents,
          product_data: {
            name: `${l.product.name} – ${l.variant.name}`,
            images: (l.product.images as string[]).slice(0, 1),
          },
        },
      })),
      shipping_address_collection: { allowed_countries: ["MX"] },
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: shipping === 0 ? "Envío gratis" : "Envío estándar",
          fixed_amount: { amount: shipping, currency: CURRENCY },
          delivery_estimate: {
            minimum: { unit: "business_day", value: 3 },
            maximum: { unit: "business_day", value: 7 },
          },
        },
      }],
      phone_number_collection: { enabled: true },
      success_url: `${SITE_URL}/checkout/exito?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}/carrito`,
    });

    await admin.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);

    return json({ url: session.url });
  } catch (err) {
    console.error("create-checkout-session failed", err);
    return json({ error: "No se pudo iniciar el pago. Intenta de nuevo." }, 500);
  }
});
