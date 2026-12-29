// The signed-in customer's saved cards. GET lists them, POST returns a Stripe page to add one, DELETE removes one.
// Card numbers are typed on Stripe's page and never reach this store.
import { corsHeaders, json, requireEnv, stripe } from "../_shared/clients.ts";
import { findStripeCustomer, getStripeCustomer, getUser } from "../_shared/customer.ts";

const SITE_URL = requireEnv("SITE_URL");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const user = await getUser(req);
    if (!user) return json({ error: "Entra a tu cuenta para ver tus tarjetas." }, 401);

    if (req.method === "GET") {
      const customer = await findStripeCustomer(user);
      if (!customer) return json({ cards: [] });
      const { data } = await stripe.customers.listPaymentMethods(customer, { type: "card", limit: 100 });
      return json({
        cards: data.map(({ id, card }) => ({
          id,
          brand: card!.brand,
          last4: card!.last4,
          exp_month: card!.exp_month,
          exp_year: card!.exp_year,
        })),
      });
    }

    if (req.method === "POST") {
      const session = await stripe.checkout.sessions.create({
        mode: "setup",
        locale: "es",
        customer: await getStripeCustomer(user),
        payment_method_types: ["card"],
        success_url: `${SITE_URL}/cuenta/tarjetas?guardada=1`,
        cancel_url: `${SITE_URL}/cuenta/tarjetas`,
      });
      return json({ url: session.url });
    }

    if (req.method === "DELETE") {
      const id = new URL(req.url).searchParams.get("id");
      if (!id || !/^(pm|card)_[A-Za-z0-9]+$/.test(id)) return json({ error: "Tarjeta inválida" }, 400);
      const customer = await findStripeCustomer(user);
      // Only their own cards: Stripe would detach anyone's.
      const card = customer && await stripe.paymentMethods.retrieve(id).catch(() => null);
      if (!card || card.customer !== customer) return json({ error: "No encontramos esa tarjeta" }, 404);
      await stripe.paymentMethods.detach(id);
      return json({ removed: true });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    console.error("cards failed", err);
    return json({ error: "No pudimos consultar tus tarjetas. Intenta de nuevo." }, 500);
  }
});
