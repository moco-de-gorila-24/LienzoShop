import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import { createApp } from "../server/app.js";
import { type Db, queryAs } from "../server/db.js";
import { addresses, designs, orders, profiles } from "../server/schema.js";
import { createDatabase, noCustomDesigns } from "./database.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ANA = id(1), BETO = id(2), ADMIN = id(3);
const PAID = id(11), PENDING = id(12), BETOS = id(13), ABANDONED = id(14);

const services = {
  ...noCustomDesigns,
  siteUrl: "http://localhost:5173",
  verifyCaptcha: async () => true,
  sendPasswordReset: async () => {},
  callFunction: vi.fn(async (..._call: unknown[]) => Response.json({ clientSecret: "cs_test_secret" })),
  artwork: {
    signUpload: async (path: string) => ({ path, token: "permiso", url: `https://x.mx/${path}` }),
    remove: vi.fn(async () => {}),
  },
};

let pg: PGlite;
let db: Db;
let app: ReturnType<typeof createApp>;

/** The session token of these tests is the user's id. */
async function call(user: string | null, method: string, path: string, body?: unknown) {
  const res = await app.request(`/api${path}`, {
    method,
    headers: { ...(user && { Cookie: `session=${user}` }), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const ADDRESS = {
  recipient: "Ana", phone: "6621234567", street: "Calle 1", neighborhood: "Centro", details: "", postal_code: "83000",
  city: "Hermosillo", state: "Son.",
};

beforeAll(async () => {
  ({ pg, db } = await createDatabase());
  app = createApp({ ...services, db: () => db });
  await pg.exec(`
    insert into private.users (id, email) values ('${ANA}', 'ana@x.mx'), ('${BETO}', 'beto@x.mx'), ('${ADMIN}', 'admin@x.mx');
    insert into public.profiles (id) values ('${ANA}'), ('${BETO}'), ('${ADMIN}');
    insert into private.sessions values
      ${[ANA, BETO, ADMIN].map((u) => `('${createHash("sha256").update(u).digest("hex")}', '${u}', now() + interval '30 days')`).join(", ")};
    update public.profiles set is_admin = true where id = '${ADMIN}';
    insert into public.orders (id, user_id, status, total_cents) values
      ('${PAID}', '${ANA}', 'paid', 44800), ('${PENDING}', '${ANA}', 'pending', 100),
      ('${ABANDONED}', '${ANA}', 'cancelled', 100), ('${BETOS}', '${BETO}', 'processing', 200);
    insert into public.order_items (order_id, product_name, design_name, design_image_url, color_name, color_hex, size, unit_price_cents, quantity)
      values ('${PAID}', 'Camiseta', 'Sol', '/sol.svg', 'Negro', '#000000', 'M', 34900, 1);
    update public.designs set is_active = false where slug = 'planeta';
  `);
}, 60_000);

test("a visitor sees only what is on sale", async () => {
  const list = await call(null, "GET", "/designs");
  expect(list.status).toBe(200);
  expect(list.body).toHaveLength(11);
  expect(Object.keys(list.body[0]).sort()).toEqual(["description", "id", "image_url", "name", "price_cents", "slug"]);
  expect((await call(null, "GET", "/designs/sol-de-mediodia")).body.name).toBe("Sol de mediodía");
  expect((await call(null, "GET", "/designs/planeta")).body).toBeNull();

  const { body } = await call(null, "GET", "/products");
  expect(body.map((p: any) => [p.product.slug, p.colors.length, p.sizes.length])).toEqual([["camiseta", 5, 5], ["taza", 4, 1], ["plato", 4, 1]]);
  // An admin doesn't see hidden products in the store either.
  expect((await call(ADMIN, "GET", "/designs")).body).toHaveLength(11);
});

test("private routes need a session", async () => {
  for (const path of ["/me", "/orders", "/addresses", "/admin/designs"]) {
    expect((await call(null, "GET", path)).status, path).toBe(401);
    expect((await call("caducado", "GET", path)).status, path).toBe(401);
  }
});

test("a customer sees their own orders, without unfinished checkouts", async () => {
  const { body } = await call(ANA, "GET", "/orders");
  expect(body.map((o: any) => o.id)).toEqual([PAID]);
  expect(body[0].order_items).toEqual([{
    product_name: "Camiseta", design_name: "Sol", design_image_url: "/sol.svg", color_name: "Negro", color_hex: "#000000",
    size: "M", unit_price_cents: 34900, quantity: 1,
  }]);
  expect(body[0].created_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
  expect(body[0]).not.toHaveProperty("stripe_payment_intent_id");
  expect((await call(BETO, "GET", "/orders")).body.map((o: any) => o.id)).toEqual([BETOS]);
});

test("a customer can't make themselves an admin", async () => {
  const saved = await call(ANA, "PATCH", "/me", { full_name: "Ana", phone: "6621234567", is_admin: true });
  expect(saved.status).toBe(200);
  expect((await call(ANA, "GET", "/me")).body).toMatchObject({ full_name: "Ana", phone: "6621234567", is_admin: false });
  expect((await call(ANA, "PATCH", "/me", { full_name: "Ana", phone: "12" })).status).toBe(400);
});

test("addresses: one default, and nobody touches someone else's", async () => {
  expect((await call(ANA, "POST", "/addresses", ADDRESS)).status).toBe(201);
  // The owner is the session, whatever the browser says.
  expect((await call(ANA, "POST", "/addresses", { ...ADDRESS, street: "Calle 2", user_id: BETO })).status).toBe(201);
  const [first, second] = (await call(ANA, "GET", "/addresses")).body;
  expect([first.street, first.is_default, second.street, second.is_default]).toEqual(["Calle 1", true, "Calle 2", false]);

  expect((await call(BETO, "GET", "/addresses")).body).toEqual([]);
  expect((await call(BETO, "PATCH", `/addresses/${first.id}`, ADDRESS)).status).toBe(404);
  expect((await call(BETO, "POST", `/addresses/${first.id}/default`)).status).toBe(404);
  await call(BETO, "DELETE", `/addresses/${first.id}`);
  expect((await call(ANA, "GET", "/addresses")).body).toHaveLength(2);

  expect((await call(ANA, "PATCH", `/addresses/${second.id}`, { ...ADDRESS, street: "Calle 3" })).status).toBe(200);
  expect((await call(ANA, "POST", `/addresses/${second.id}/default`)).status).toBe(200);
  expect((await call(ANA, "GET", "/addresses")).body.map((a: any) => [a.street, a.is_default]))
    .toEqual([["Calle 3", true], ["Calle 1", false]]);
  await call(ANA, "DELETE", `/addresses/${second.id}`);
  expect((await call(ANA, "GET", "/addresses")).body.map((a: any) => [a.street, a.is_default])).toEqual([["Calle 1", true]]);
  expect((await call(ANA, "POST", "/addresses", { ...ADDRESS, postal_code: "abc" })).status).toBe(400);
  expect((await call(ANA, "PATCH", "/addresses/no-es-un-id", ADDRESS)).status).toBe(400);
});

test("a customer can't use any admin route", async () => {
  const attempts: [string, string, unknown?][] = [
    ["GET", "/admin/orders?view=por-enviar&limit=10"], ["GET", `/admin/orders/${PAID}`],
    ["POST", `/admin/orders/${PAID}/ship`, { shipping_carrier: null, tracking_number: null }],
    ["PATCH", `/admin/orders/${PAID}`, { shipping_carrier: null, tracking_number: null }],
    ["GET", "/admin/designs"], ["POST", "/admin/designs", {}], ["PATCH", `/admin/designs/${PAID}`, { price_cents: 1 }],
    ["GET", "/admin/catalog"], ["PATCH", "/admin/products/taza", { price_cents: 1 }],
    ["POST", "/admin/colors", {}], ["PATCH", `/admin/colors/${PAID}`, { name: "x" }],
    ["POST", "/admin/sizes", {}], ["POST", "/admin/artwork", {}], ["DELETE", "/admin/artwork/sol-1.png"], ["PATCH", "/admin/sizes/taza/15%20oz", { extra_cents: 1 }],
  ];
  for (const [method, path, body] of attempts) {
    expect((await call(ANA, method, path, body)).status, `${method} ${path}`).toBe(403);
  }
});

test("even a query without filters respects Row Level Security", async () => {
  await queryAs(db, ANA, async (tx) => {
    expect((await tx.select().from(orders)).every((o) => o.user_id === ANA)).toBe(true);
    expect((await tx.select({ id: profiles.id }).from(profiles))).toEqual([{ id: ANA }]);
    expect(await tx.update(orders).set({ status: "fulfilled" }).returning({ id: orders.id })).toEqual([]);
    expect(await tx.update(designs).set({ price_cents: 1 }).returning({ id: designs.id })).toEqual([]);
  });
  expect(await queryAs(db, BETO, (tx) => tx.select().from(addresses))).toEqual([]);
  await expect(queryAs(db, ANA, (tx) => tx.update(profiles).set({ is_admin: true }).where(eq(profiles.id, ANA)))).rejects.toThrow();
  await expect(queryAs(db, null, (tx) => tx.select().from(orders))).rejects.toThrow();
});

test("admin: orders", async () => {
  const toShip = await call(ADMIN, "GET", "/admin/orders?view=por-enviar&limit=10");
  expect(toShip.body).toMatchObject({ total: 1, orders: [{ id: PAID, shipped_email_at: null }] });
  expect((await call(ADMIN, "GET", "/admin/orders?view=en-proceso&limit=10")).body.total).toBe(1);
  expect((await call(ADMIN, "GET", "/admin/orders?view=cancelados&limit=10")).body.total).toBe(0);
  expect((await call(ADMIN, "GET", "/admin/orders?view=otra&limit=10")).status).toBe(400);
  // The admin's own history doesn't include everyone's orders.
  expect((await call(ADMIN, "GET", "/orders")).body).toEqual([]);

  const tracking = { shipping_carrier: "Estafeta", tracking_number: "123" };
  expect((await call(ADMIN, "POST", `/admin/orders/${PENDING}/ship`, tracking)).status).toBe(404);
  expect((await call(ADMIN, "POST", `/admin/orders/${PAID}/ship`, tracking)).status).toBe(200);
  expect((await call(ADMIN, "POST", `/admin/orders/${PAID}/ship`, tracking)).status).toBe(404);
  // The database asked for the shipping email, once.
  expect((await pg.query("select body from net.calls")).rows).toEqual([{ body: { order_id: PAID } }]);
  expect((await call(ADMIN, "PATCH", `/admin/orders/${PAID}`, { ...tracking, tracking_number: "456" })).status).toBe(200);
  expect((await call(ANA, "GET", "/orders")).body[0]).toMatchObject({ status: "fulfilled", tracking_number: "456" });
  expect((await call(ADMIN, "GET", `/admin/orders/${PAID}`)).body).toEqual({ shipped_email_at: null });
});

test("admin: catalog", async () => {
  const design = { name: "Nuevo", slug: "nuevo", description: "", image_url: "https://x.mx/a.png", price_cents: 30000, position: 0 };
  expect((await call(ADMIN, "GET", "/admin/designs")).body).toHaveLength(12);
  expect((await call(ADMIN, "POST", "/admin/designs", design)).status).toBe(201);
  expect((await call(ADMIN, "POST", "/admin/designs", design)).status).toBe(409);
  const created = (await call(ADMIN, "GET", "/admin/designs")).body[0];
  expect(created).toMatchObject({ slug: "nuevo", is_active: true });
  expect((await call(ADMIN, "PATCH", `/admin/designs/${created.id}`, { is_active: false })).status).toBe(200);
  expect((await call(ADMIN, "PATCH", `/admin/designs/${created.id}`, { otra: 1 })).status).toBe(400);
  expect((await call(null, "GET", "/designs/nuevo")).body).toBeNull();

  expect((await call(ADMIN, "PATCH", "/admin/products/taza", { price_cents: 25000 })).status).toBe(200);
  expect((await call(ADMIN, "PATCH", "/admin/products/bolsa", { price_cents: 25000 })).status).toBe(404);
  expect((await call(ADMIN, "POST", "/admin/colors", { product: "taza", name: "Verde", hex: "#00ff00", position: 9 })).status).toBe(201);
  expect((await call(ADMIN, "POST", "/admin/colors", { product: "bolsa", name: "Verde", hex: "#00ff00", position: 9 })).status).toBe(400);
  expect((await call(ADMIN, "POST", "/admin/sizes", { product: "taza", code: "20 oz", extra_cents: 1000, position: 2 })).status).toBe(201);
  expect((await call(ADMIN, "POST", "/admin/sizes", { product: "taza", code: "20 oz", extra_cents: 1000, position: 2 })).status).toBe(409);
  expect((await call(ADMIN, "PATCH", "/admin/sizes/taza/15%20oz", { is_active: false })).status).toBe(200);

  const mug = (await call(null, "GET", "/products")).body[1];
  expect([mug.product.price_cents, mug.colors.length, mug.sizes.map((s: any) => s.code)]).toEqual([25000, 5, ["20 oz"]]);
  const blue = mug.colors.find((c: any) => c.name === "Verde");
  expect((await call(ADMIN, "PATCH", `/admin/colors/${blue.id}`, { name: "Lima" })).status).toBe(200);
});

test("payments and cards go to the Edge Functions as the signed-in customer", async () => {
  expect((await call(null, "POST", "/checkout", { items: [] })).status).toBe(401);
  expect(services.callFunction).not.toHaveBeenCalled();
  expect(await call(ANA, "POST", "/checkout", { items: [], user: BETO })).toEqual({ status: 200, body: { clientSecret: "cs_test_secret" } });
  expect(services.callFunction).toHaveBeenLastCalledWith(
    "create-checkout-session", "POST", { id: ANA, email: "ana@x.mx" }, { items: [], user: BETO });
  await call(ANA, "DELETE", "/cards/pm_1%26x=2");
  expect(services.callFunction).toHaveBeenLastCalledWith("cards?id=pm_1%26x%3D2", "DELETE", { id: ANA, email: "ana@x.mx" });
});

test("admin: artwork", async () => {
  const { status, body } = await call(ADMIN, "POST", "/admin/artwork", { slug: "sol", extension: "png" });
  expect(status).toBe(201);
  expect(body.path).toMatch(/^sol-\d+\.png$/);
  expect((await call(ADMIN, "POST", "/admin/artwork", { slug: "../x", extension: "png" })).status).toBe(400);
  expect((await call(ADMIN, "DELETE", `/admin/artwork/${body.path}`)).status).toBe(200);
  expect((await call(ADMIN, "DELETE", "/admin/artwork/..%2Fx.png")).status).toBe(400);
  expect(services.artwork.remove).toHaveBeenCalledTimes(1);
});

test("a database failure doesn't reveal details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = createApp({ ...services, db: () => { throw new Error("clave secreta"); } });
  const res = await broken.request("/api/designs");
  expect(res.status).toBe(500);
  expect(await res.text()).not.toContain("secreta");
  log.mockRestore();
});
