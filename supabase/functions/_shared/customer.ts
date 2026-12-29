// The signed-in customer, and their counterpart in Stripe (which is where saved cards live).
import type { User } from "npm:@supabase/supabase-js@2";
import { admin, stripe } from "./clients.ts";

export async function getUser(req: Request): Promise<User | null> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token); // a 4xx for the anon key or an expired session
  // If Auth itself is down, the customer isn't signed out: report a server error instead.
  if (error && !(error.status && error.status < 500)) throw error;
  return data.user ?? null;
}

/** The customer's Stripe id, or null if they never paid or saved a card. */
export async function findStripeCustomer(user: User): Promise<string | null> {
  const { data, error } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
  if (error) throw error;
  return data.stripe_customer_id;
}

export async function getStripeCustomer(user: User): Promise<string> {
  const existing = await findStripeCustomer(user);
  if (existing) return existing;
  // The key makes two simultaneous requests get the same customer.
  const customer = await stripe.customers.create(
    { email: user.email, metadata: { user_id: user.id } },
    { idempotencyKey: `customer-${user.id}` },
  );
  const { error } = await admin.from("profiles").update({ stripe_customer_id: customer.id }).eq("id", user.id);
  if (error) throw error;
  return customer.id;
}

/** Copies the default address to Stripe, so Checkout can start with it filled in. */
export async function syncDefaultAddress(user: User, customer: string): Promise<void> {
  const { data: a, error } = await admin.from("addresses").select("*")
    .eq("user_id", user.id).eq("is_default", true).maybeSingle();
  if (error) throw error;
  if (!a) return;
  const phone = `+52${a.phone}`;
  await stripe.customers.update(customer, {
    name: a.recipient,
    phone,
    shipping: {
      name: a.recipient,
      phone,
      address: {
        line1: a.street,
        line2: [a.neighborhood, a.details].filter(Boolean).join(", "),
        postal_code: a.postal_code,
        city: a.city,
        state: a.state,
        country: "MX",
      },
    },
  });
}
