// The store's API: every query the website makes to the database. Payments, saved cards and emails are Edge Functions.
import { and, asc, desc, eq, getTableColumns, inArray, isNotNull, or, type SQL } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type AuthOptions, createAuth } from "./auth.js";
import { createCustomDesigns, type CustomDesignOptions } from "./customDesigns.js";
import type { Db } from "./db.js";
import { body, type Env, HttpError, type User } from "./http.js";
import { addresses, designs, orders, productColors, products, productSizes, profiles } from "./schema.js";

type Options = AuthOptions & CustomDesignOptions & {
  /** Calls an Edge Function on behalf of a customer. */
  callFunction: (path: string, method: string, user: User, body?: unknown) => Promise<Response>;
  /** Where the artwork of the designs is stored. The browser uploads it directly, with a permit for a single file. */
  artwork: {
    signUpload: (path: string) => Promise<{ path: string; token: string; url: string }>;
    remove: (path: string) => Promise<void>;
  };
};

/** Without permission, or if the row is gone, a write isn't an error for the database: it just changes nothing. */
function changedOne(rows: unknown[]) {
  if (rows.length === 0) throw new HttpError(404, "No se encontró, o no tienes permiso para cambiarlo.");
}

/** Drizzle wraps the database's error, which is the one with the code. */
function databaseCode(error: unknown): string {
  for (let e = error; e instanceof Error; e = e.cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

// ---------------------------------------------------------------------------
// What the browser may send. Any other field is dropped; lengths and formats are checked again by the database.
// ---------------------------------------------------------------------------
const uuid = z.uuid();
const cents = z.int().min(0).max(100_000_000);
const position = z.int().min(-1_000_000).max(1_000_000);
const line = (max: number) => z.string().min(1).max(max);
const phone = z.string().regex(/^\d{10}$/);

const profileInput = z.object({ full_name: z.string().max(120), phone: phone.nullable() });
const addressInput = z.object({
  recipient: line(120),
  phone,
  street: line(200),
  neighborhood: line(120),
  details: z.string().max(200),
  postal_code: z.string().regex(/^\d{5}$/),
  city: line(120),
  state: line(10),
});
const trackingInput = z.object({
  shipping_carrier: z.string().max(60).nullable(),
  tracking_number: z.string().max(60).nullable(),
});
const orderView = z.enum(["por-enviar", "enviados", "en-proceso", "cancelados"]);
const designInput = z.object({
  name: line(200),
  slug: z.string().regex(/^[a-z0-9-]+$/).max(200),
  description: z.string().max(2000),
  image_url: line(2000),
  price_cents: cents,
  position,
});
const designChanges = designInput.omit({ slug: true }).extend({ is_active: z.boolean() }).partial();
const productChanges = z.object({ price_cents: cents.nullable(), custom_price_cents: cents.nullable(), is_active: z.boolean() }).partial();
const colorInput = z.object({ product: line(100), name: line(100), hex: z.string().regex(/^#[0-9a-f]{6}$/i), position });
const colorChanges = colorInput.pick({ name: true, hex: true }).extend({ is_active: z.boolean() }).partial();
const sizeInput = z.object({ product: line(100), code: line(10), extra_cents: cents, position });
const sizeChanges = z.object({ extra_cents: cents, is_active: z.boolean() }).partial();

const uploadInput = z.object({ slug: designInput.shape.slug, extension: z.enum(["png", "webp", "svg"]) });

// ---------------------------------------------------------------------------
// Columns each screen gets
// ---------------------------------------------------------------------------
const designFields = {
  id: designs.id, name: designs.name, slug: designs.slug, description: designs.description,
  image_url: designs.image_url, price_cents: designs.price_cents,
};
const orderFields = {
  id: true, status: true, email: true, currency: true, subtotal_cents: true, shipping_cents: true, total_cents: true,
  created_at: true, shipping_address: true, shipping_carrier: true, tracking_number: true,
} as const;
const orderItemFields = {
  columns: {
    product_name: true, design_name: true, design_image_url: true, color_name: true, color_hex: true, size: true,
    unit_price_cents: true, quantity: true,
  },
} as const;

/** Checkouts nobody completed also end up cancelled: those aren't orders. */
const cancelledAfterPaying = and(eq(orders.status, "cancelled"), isNotNull(orders.stripe_payment_intent_id));

/** Every product with its own colors and sizes, in display order. */
async function catalog(tx: Db, onlyActive: boolean) {
  const { position: _, ...productFields } = getTableColumns(products);
  const shown = (table: typeof products | typeof productColors | typeof productSizes) =>
    onlyActive ? eq(table.is_active, true) : undefined;
  const list = await tx.select(productFields).from(products).where(shown(products)).orderBy(asc(products.position));
  const colors = await tx.select().from(productColors).where(shown(productColors)).orderBy(asc(productColors.position));
  const sizes = await tx.select().from(productSizes).where(shown(productSizes)).orderBy(asc(productSizes.position));
  return list.map((product) => ({
    product,
    colors: colors.filter((c) => c.product === product.slug),
    sizes: sizes.filter((s) => s.product === product.slug),
  }));
}

export function createApp({ callFunction, artwork, ...options }: Options) {
  const auth = createAuth(options);
  const customDesigns = createCustomDesigns(options);
  const app = new Hono<Env>().basePath("/api");

  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json({ error: error.message }, error.status);
    if (error instanceof HTTPException) return c.json({ error: "No tienes permiso." }, error.status);
    if (error instanceof z.ZodError) return c.json({ error: "Datos inválidos" }, 400);
    const code = databaseCode(error);
    if (code === "23505") return c.json({ error: "Ya existe" }, 409);
    if (code === "42501") return c.json({ error: "No tienes permiso." }, 403);
    if (/^2[23]/.test(code)) return c.json({ error: "Datos inválidos" }, 400);
    console.error(`${c.req.method} ${c.req.path} failed`, error);
    return c.json({ error: "Algo falló. Intenta de nuevo." }, 500);
  });
  app.notFound((c) => c.json({ error: "No existe" }, 404));

  app.use(async (c, next) => {
    await next();
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
  });
  // The cookie travels by itself, so another website could try to use it: only our own pages may change things.
  app.use(csrf());
  app.use(auth.session);
  app.route("/auth", auth.routes);

  // -------------------------------------------------------------------------
  // Store: for everyone. An admin could also read the hidden rows, so it asks only for the active ones.
  // -------------------------------------------------------------------------
  app.get("/designs", async (c) =>
    c.json(await c.var.query((tx) =>
      tx.select(designFields).from(designs).where(eq(designs.is_active, true)).orderBy(asc(designs.position))
    )));

  app.get("/designs/:slug", async (c) => {
    const [design] = await c.var.query((tx) =>
      tx.select(designFields).from(designs).where(and(eq(designs.is_active, true), eq(designs.slug, c.req.param("slug"))))
    );
    return c.json(design ?? null);
  });

  app.get("/products", async (c) => c.json(await c.var.query((tx) => catalog(tx, true))));

  // -------------------------------------------------------------------------
  // My account
  // -------------------------------------------------------------------------
  const customer = (user: User | null): User => {
    if (!user) throw new HttpError(401, "Tu sesión terminó. Vuelve a entrar para continuar.");
    return user;
  };
  const signedIn = (user: User | null) => customer(user).id;

  app.get("/me", async (c) => {
    const id = signedIn(c.var.user);
    const [profile] = await c.var.query((tx) =>
      tx.select({
        full_name: profiles.full_name, phone: profiles.phone, is_admin: profiles.is_admin, created_at: profiles.created_at,
      }).from(profiles).where(eq(profiles.id, id))
    );
    if (!profile) throw new HttpError(404, "No encontramos tu cuenta.");
    return c.json(profile);
  });

  app.patch("/me", async (c) => {
    const id = signedIn(c.var.user);
    const values = await body(c.req, profileInput);
    changedOne(await c.var.query((tx) =>
      tx.update(profiles).set(values).where(eq(profiles.id, id)).returning({ id: profiles.id })
    ));
    return c.json({ ok: true });
  });

  /** One of the customer's own addresses. */
  const ownAddress = (userId: string, id: string) => and(eq(addresses.user_id, userId), eq(addresses.id, uuid.parse(id)));

  app.get("/addresses", async (c) => {
    const userId = signedIn(c.var.user);
    const { user_id: _u, created_at: _c, ...fields } = getTableColumns(addresses);
    return c.json(await c.var.query((tx) =>
      tx.select(fields).from(addresses).where(eq(addresses.user_id, userId))
        .orderBy(desc(addresses.is_default), desc(addresses.created_at))
    ));
  });

  app.post("/addresses", async (c) => {
    const user_id = signedIn(c.var.user);
    const values = await body(c.req, addressInput);
    await c.var.query((tx) => tx.insert(addresses).values({ ...values, user_id }));
    return c.json({ ok: true }, 201);
  });

  app.patch("/addresses/:id", async (c) => {
    const where = ownAddress(signedIn(c.var.user), c.req.param("id"));
    const values = await body(c.req, addressInput);
    changedOne(await c.var.query((tx) => tx.update(addresses).set(values).where(where).returning({ id: addresses.id })));
    return c.json({ ok: true });
  });

  // The database takes the role away from the previous default address.
  app.post("/addresses/:id/default", async (c) => {
    const where = ownAddress(signedIn(c.var.user), c.req.param("id"));
    changedOne(await c.var.query((tx) =>
      tx.update(addresses).set({ is_default: true }).where(where).returning({ id: addresses.id })
    ));
    return c.json({ ok: true });
  });

  app.delete("/addresses/:id", async (c) => {
    const where = ownAddress(signedIn(c.var.user), c.req.param("id"));
    await c.var.query((tx) => tx.delete(addresses).where(where));
    return c.json({ ok: true });
  });

  /** Leaves out checkouts the customer never completed. The user is explicit because an admin may read every order. */
  app.get("/orders", async (c) => {
    const userId = signedIn(c.var.user);
    return c.json(await c.var.query((tx) =>
      tx.query.orders.findMany({
        columns: orderFields,
        with: { order_items: orderItemFields },
        where: and(
          eq(orders.user_id, userId),
          or(inArray(orders.status, ["processing", "paid", "fulfilled", "refunded"]), cancelledAfterPaying),
        ),
        orderBy: desc(orders.created_at),
      })
    ));
  });

  app.route("/custom-designs", customDesigns.routes);

  // -------------------------------------------------------------------------
  // Payments and saved cards: the Edge Functions talk to Stripe
  // -------------------------------------------------------------------------
  const forward = async (c: Context<Env>, ...call: Parameters<typeof callFunction>) => {
    const res = await callFunction(...call);
    // Only our own mistake (a different API_SECRET) gets a 401 here: the customer is signed in.
    if (res.status === 401) throw new Error(`Edge Function ${call[0]} rejected API_SECRET`);
    return c.body(await res.text(), res.status as 200, { "Content-Type": "application/json" });
  };

  app.post("/checkout", async (c) =>
    forward(c, "create-checkout-session", "POST", customer(c.var.user), await c.req.json().catch(() => null)));
  app.get("/cards", (c) => forward(c, "cards", "GET", customer(c.var.user)));
  app.post("/cards", (c) => forward(c, "cards", "POST", customer(c.var.user)));
  app.delete("/cards/:id", (c) =>
    forward(c, `cards?id=${encodeURIComponent(c.req.param("id"))}`, "DELETE", customer(c.var.user)));

  // -------------------------------------------------------------------------
  // Admin panel
  // -------------------------------------------------------------------------
  app.use("/admin/*", async (c, next) => {
    const id = signedIn(c.var.user);
    const [profile] = await c.var.query((tx) =>
      tx.select({ is_admin: profiles.is_admin }).from(profiles).where(eq(profiles.id, id))
    );
    if (!profile?.is_admin) throw new HttpError(403, "No tienes permiso.");
    await next();
  });

  app.route("/admin/custom-designs", customDesigns.adminRoutes);

  app.get("/admin/orders", async (c) => {
    const view = orderView.parse(c.req.query("view"));
    const limit = z.coerce.number().int().min(1).max(1000).parse(c.req.query("limit"));
    const where: SQL | undefined = {
      "por-enviar": eq(orders.status, "paid"),
      "enviados": eq(orders.status, "fulfilled"),
      "en-proceso": eq(orders.status, "processing"),
      "cancelados": or(eq(orders.status, "refunded"), cancelledAfterPaying),
    }[view];
    return c.json(await c.var.query(async (tx) => ({
      orders: await tx.query.orders.findMany({
        columns: { ...orderFields, shipped_email_at: true },
        with: { order_items: orderItemFields },
        where,
        // What has waited longest to be shipped goes first.
        orderBy: view === "por-enviar" ? asc(orders.created_at) : desc(orders.created_at),
        limit,
      }),
      total: await tx.$count(orders, where),
    })));
  });

  app.get("/admin/orders/:id", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const [order] = await c.var.query((tx) =>
      tx.select({ shipped_email_at: orders.shipped_email_at }).from(orders).where(eq(orders.id, id))
    );
    if (!order) throw new HttpError(404, "No encontramos ese pedido.");
    return c.json(order);
  });

  /** The database emails the customer when the status changes. */
  app.post("/admin/orders/:id/ship", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const tracking = await body(c.req, trackingInput);
    changedOne(await c.var.query((tx) =>
      tx.update(orders).set({ ...tracking, status: "fulfilled" })
        .where(and(eq(orders.id, id), eq(orders.status, "paid"))).returning({ id: orders.id })
    ));
    return c.json({ ok: true });
  });

  app.patch("/admin/orders/:id", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const tracking = await body(c.req, trackingInput);
    changedOne(await c.var.query((tx) =>
      tx.update(orders).set(tracking)
        .where(and(eq(orders.id, id), eq(orders.status, "fulfilled"))).returning({ id: orders.id })
    ));
    return c.json({ ok: true });
  });

  app.get("/admin/designs", async (c) =>
    c.json(await c.var.query((tx) => tx.select().from(designs).orderBy(asc(designs.position)))));

  app.post("/admin/designs", async (c) => {
    const values = await body(c.req, designInput);
    await c.var.query((tx) => tx.insert(designs).values(values));
    return c.json({ ok: true }, 201);
  });

  app.patch("/admin/designs/:id", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const values = await body(c.req, designChanges);
    changedOne(await c.var.query((tx) =>
      tx.update(designs).set(values).where(eq(designs.id, id)).returning({ id: designs.id })
    ));
    return c.json({ ok: true });
  });

  /** Always a new file: past orders still point to the previous artwork. */
  app.post("/admin/artwork", async (c) => {
    const { slug, extension } = await body(c.req, uploadInput);
    return c.json(await artwork.signUpload(`${slug}-${Date.now()}.${extension}`), 201);
  });

  /** For when the design couldn't be saved. */
  app.delete("/admin/artwork/:path", async (c) => {
    const path = z.string().regex(/^[a-z0-9-]+\.(png|webp|svg)$/).parse(c.req.param("path"));
    await artwork.remove(path);
    return c.json({ ok: true });
  });

  app.get("/admin/catalog", async (c) => c.json(await c.var.query((tx) => catalog(tx, false))));

  app.patch("/admin/products/:slug", async (c) => {
    const values = await body(c.req, productChanges);
    changedOne(await c.var.query((tx) =>
      tx.update(products).set(values).where(eq(products.slug, c.req.param("slug"))).returning({ slug: products.slug })
    ));
    return c.json({ ok: true });
  });

  app.post("/admin/colors", async (c) => {
    const values = await body(c.req, colorInput);
    await c.var.query((tx) => tx.insert(productColors).values(values));
    return c.json({ ok: true }, 201);
  });

  app.patch("/admin/colors/:id", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const values = await body(c.req, colorChanges);
    changedOne(await c.var.query((tx) =>
      tx.update(productColors).set(values).where(eq(productColors.id, id)).returning({ id: productColors.id })
    ));
    return c.json({ ok: true });
  });

  app.post("/admin/sizes", async (c) => {
    const values = await body(c.req, sizeInput);
    await c.var.query((tx) => tx.insert(productSizes).values(values));
    return c.json({ ok: true }, 201);
  });

  app.patch("/admin/sizes/:product/:code", async (c) => {
    const { product, code } = c.req.param();
    const values = await body(c.req, sizeChanges);
    changedOne(await c.var.query((tx) =>
      tx.update(productSizes).set(values)
        .where(and(eq(productSizes.product, product), eq(productSizes.code, code))).returning({ code: productSizes.code })
    ));
    return c.json({ ok: true });
  });

  return app;
}
