// Receives Stripe events and keeps orders in sync. Deployed with verify_jwt = false:
// authenticity comes from the Stripe signature, checked below.
import Stripe from "npm:stripe@^18";
import { admin, requireEnv, stripe } from "../_shared/clients.ts";
import { notifySale, type PaidOrder } from "../_shared/notify.ts";

const WEBHOOK_SECRET = requireEnv("STRIPE_WEBHOOK_SECRET");
const cryptoProvider = Stripe.createSubtleCryptoProvider();

async function markPaid(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) return;
  // Newer API versions moved shipping details under collected_information.
  // deno-lint-ignore no-explicit-any
  const s = session as any;
  const shipping = s.collected_information?.shipping_details ?? s.shipping_details ?? null;

  const { data: justPaid, error } = await admin.rpc("mark_order_paid", {
    p_order_id: orderId,
    p_payment_intent: typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null,
    p_email: session.customer_details?.email ?? null,
    p_shipping_address: shipping
      ? { ...shipping, phone: session.customer_details?.phone ?? null }
      : null,
    p_shipping_cents: session.shipping_cost?.amount_total ?? null,
    p_total_cents: session.amount_total ?? null,
  });
  if (error) throw error;
  // False when Stripe repeats an event for an order that was already paid: don't email again.
  if (!justPaid) return;

  const { data: order, error: orderError } = await admin
    .from("orders")
    .select(
      "id, email, currency, subtotal_cents, shipping_cents, total_cents, shipping_address, " +
        "order_items(product_name, design_name, color_name, size, unit_price_cents, quantity)",
    )
    .eq("id", orderId)
    .single<PaidOrder>();
  if (orderError) console.error(`Sale email for order ${orderId} failed`, orderError);
  else await notifySale(order);
}

async function cancel(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) return;
  const { error } = await admin
    .from("orders")
    .update({ status: "cancelled" })
    .eq("id", orderId)
    .eq("status", "pending");
  if (error) throw error;
}

Deno.serve(async (req) => {
  const signature = req.headers.get("Stripe-Signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await req.text(),
      signature,
      WEBHOOK_SECRET,
      undefined,
      cryptoProvider,
    );
  } catch (err) {
    console.error("Invalid Stripe signature", err);
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        // Card payments are paid now; OXXO and other delayed methods arrive later
        // as async_payment_succeeded.
        if (event.data.object.payment_status === "paid") await markPaid(event.data.object);
        break;
      case "checkout.session.async_payment_succeeded":
        await markPaid(event.data.object);
        break;
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await cancel(event.data.object);
        break;
      case "charge.refunded": {
        const charge = event.data.object;
        if (charge.refunded && typeof charge.payment_intent === "string") {
          await admin.from("orders").update({ status: "refunded" })
            .eq("stripe_payment_intent_id", charge.payment_intent);
        }
        break;
      }
    }
  } catch (err) {
    console.error(`Failed handling ${event.type}`, err);
    return new Response("Handler error", { status: 500 }); // Stripe retries
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
