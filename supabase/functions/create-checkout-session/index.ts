// Creates a pending order from the cart and returns the secret that our own payment page
// (src/pages/Payment.tsx) needs to charge it. Only for signed-in customers:
// only our API calls it (API_SECRET), so it is deployed with verify_jwt = false.
// Prices always come from the database, never from the browser.
import { admin, json, requireEnv, stripe } from "../_shared/clients.ts";
import { getStripeCustomer, getUser } from "../_shared/customer.ts";
import { sizeLabel } from "../_shared/format.ts";

// designId is from the catalog, or the customer's own artwork once it was approved.
// The color belongs to a product (shirt, mug…), so it also says which product this is.
type CartLine = { designId: string; colorId: string; size: string; quantity: number };

const SITE_URL = requireEnv("SITE_URL");
const CURRENCY = "mxn";
const SHIPPING_CENTS = Number(Deno.env.get("SHIPPING_CENTS") ?? "9900");
const FREE_SHIPPING_OVER_CENTS = Number(Deno.env.get("FREE_SHIPPING_OVER_CENTS") ?? "99900");
const MAX_QTY_PER_LINE = 20;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIZE_RE = /^[A-Z0-9 ]{1,10}$/i;

type Color = { id: string; name: string; hex: string; product: string };

function parseCart(body: unknown): CartLine[] | null {
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return null;
  const merged = new Map<string, CartLine>();
  for (const item of items) {
    if (typeof item !== "object" || item === null) return null;
    const { designId, colorId, size, quantity } = item as Partial<CartLine>;
    if (typeof designId !== "string" || !UUID_RE.test(designId)) return null;
    if (typeof colorId !== "string" || !UUID_RE.test(colorId)) return null;
    if (typeof size !== "string" || !SIZE_RE.test(size)) return null;
    if (!Number.isInteger(quantity) || quantity! < 1) return null;
    const key = `${designId}|${colorId}|${size}`;
    const prev = merged.get(key)?.quantity ?? 0;
    merged.set(key, { designId, colorId, size, quantity: Math.min(prev + quantity!, MAX_QTY_PER_LINE) });
  }
  return [...merged.values()];
}

// Stripe shows product images by URL; only send ones it can actually reach.
function publicImage(url: string): string[] {
  try {
    const u = new URL(url, SITE_URL);
    return u.protocol === "https:" ? [u.href] : [];
  } catch {
    return [];
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const user = getUser(req);
    if (!user) return json({ error: "Entra a tu cuenta para pagar." }, 401);

    const cart = parseCart(await req.json().catch(() => null));
    if (!cart) return json({ error: "Carrito inválido" }, 400);

    const designIds = [...new Set(cart.map((l) => l.designId))];
    const [designsRes, customRes, colorsRes, sizesRes, productsRes] = await Promise.all([
      admin.from("designs").select("id, name, image_url, price_cents")
        .eq("is_active", true).in("id", designIds),
      admin.from("custom_designs").select("id, name")
        .eq("user_id", user.id).eq("status", "approved").in("id", designIds),
      admin.from("product_colors").select("id, name, hex, product")
        .eq("is_active", true).in("id", [...new Set(cart.map((l) => l.colorId))]),
      admin.from("product_sizes").select("product, code, extra_cents")
        .eq("is_active", true).in("code", [...new Set(cart.map((l) => l.size))]),
      admin.from("products").select("slug, name, price_cents, custom_price_cents").eq("is_active", true),
    ]);
    for (const res of [designsRes, customRes, colorsRes, sizesRes, productsRes]) if (res.error) throw res.error;

    const designs = new Map(designsRes.data!.map((d) => [d.id, d]));
    const customs = new Map(customRes.data!.map((d) => [d.id, { ...d, image_url: `/api/custom-designs/${d.id}/image` }]));
    const colors = new Map(colorsRes.data!.map((c: Color) => [c.id, c]));
    const sizes = new Map(sizesRes.data!.map((s) => [`${s.product}|${s.code}`, s]));
    const products = new Map(productsRes.data!.map((p) => [p.slug, p]));

    const lines = [];
    for (const line of cart) {
      const custom = customs.get(line.designId);
      const design = custom ?? designs.get(line.designId);
      const color = colors.get(line.colorId);
      const product = color && products.get(color.product);
      const size = color && sizes.get(`${color.product}|${line.size}`);
      const price = custom
        ? product?.custom_price_cents ?? product?.price_cents
        : product?.price_cents ?? designs.get(line.designId)?.price_cents;
      if (!design || !color || !product || !size || price == null) {
        return json({ error: "Un producto del carrito ya no está disponible. Revísalo e intenta de nuevo." }, 409);
      }
      const unit = price + size.extra_cents;
      lines.push({ product, design, isCustom: !!custom, color, size, quantity: line.quantity, unit });
    }

    const subtotal = lines.reduce((sum, l) => sum + l.unit * l.quantity, 0);
    const shipping = subtotal >= FREE_SHIPPING_OVER_CENTS ? 0 : SHIPPING_CENTS;

    const { data: orderId, error: orderError } = await admin.rpc("start_order", {
      p_user_id: user.id,
      p_email: user.email,
      p_currency: CURRENCY,
      p_subtotal_cents: subtotal,
      p_shipping_cents: shipping,
    });
    if (orderError) throw orderError;
    if (!orderId) {
      return json({ error: "Iniciaste muchos pagos seguidos sin terminarlos. Espera una hora e intenta de nuevo." }, 429);
    }

    const customer = await getStripeCustomer(user);

    const { error: itemsError } = await admin.from("order_items").insert(
      lines.map((l) => ({
        order_id: orderId,
        product_name: l.product.name,
        design_id: l.isCustom ? null : l.design.id,
        custom_design_id: l.isCustom ? l.design.id : null,
        design_name: l.design.name,
        design_image_url: l.design.image_url,
        color_name: l.color.name,
        color_hex: l.color.hex,
        size: l.size.code,
        unit_price_cents: l.unit,
        quantity: l.quantity,
      })),
    );
    if (itemsError) throw itemsError;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      ui_mode: "custom",
      locale: "es",
      client_reference_id: orderId,
      metadata: { order_id: orderId },
      payment_intent_data: { metadata: { order_id: orderId } },
      customer,
      customer_update: { shipping: "auto" },
      // Offers the saved cards, and a checkbox to save a new one.
      saved_payment_method_options: {
        payment_method_save: "enabled",
        allow_redisplay_filters: ["always", "limited", "unspecified"],
      },
      line_items: lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: CURRENCY,
          unit_amount: l.unit,
          product_data: {
            name: `${l.product.name} "${l.design.name}"`,
            description: `Color ${l.color.name} · ${sizeLabel(l.size.code)}`,
            images: l.isCustom ? [] : publicImage(l.design.image_url),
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
            minimum: { unit: "business_day", value: 5 },
            maximum: { unit: "business_day", value: 10 },
          },
        },
      }],
      phone_number_collection: { enabled: true },
      return_url: `${SITE_URL}/checkout/exito?session_id={CHECKOUT_SESSION_ID}`,
    });

    await admin.from("orders").update({ stripe_session_id: session.id }).eq("id", orderId);

    return json({ clientSecret: session.client_secret });
  } catch (err) {
    console.error("create-checkout-session failed", err);
    return json({ error: "No se pudo iniciar el pago. Intenta de nuevo." }, 500);
  }
});
