import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../server/app.js";
import { inspect } from "../server/customDesigns.js";
import { type Db, queryAs } from "../server/db.js";
import { customDesigns } from "../server/schema.js";
import { createDatabase } from "./database.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ANA = id(1), BETO = id(2), ADMIN = id(3);

/** The beginning of a PNG of that size. */
function png(width: number, height: number) {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const data = new DataView(bytes.buffer);
  data.setUint32(16, width);
  data.setUint32(20, height);
  return bytes;
}

const files = new Map<string, Uint8Array>();
const services = {
  siteUrl: "https://tienda.mx",
  verifyCaptcha: async () => true,
  sendPasswordReset: async () => {},
  callFunction: async () => Response.json({}),
  artwork: { signUpload: async (path: string) => ({ path, token: "", url: "" }), remove: async () => {} },
  customArt: {
    signUpload: async () => ({ token: "permiso" }),
    start: async (path: string) => files.get(path) ?? null,
    link: vi.fn(async (path: string, _seconds: number, _downloadAs?: string) => `https://archivos.mx/${path}`),
    remove: vi.fn(async (paths: string[]) => paths.forEach((p) => files.delete(p))),
  },
  sendDesignReview: vi.fn(async () => {}),
  sendDesignToReview: vi.fn(async () => {}),
};

let pg: PGlite;
let db: Db;
let app: ReturnType<typeof createApp>;

async function call(user: string | null, method: string, path: string, body?: unknown) {
  const res = await app.request(`/api${path}`, {
    method,
    headers: { ...(user && { Cookie: `__Host-session=${user}` }), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

const NEW = { name: "Mi perro", extension: "png", rights: true };

/** Uploads a design and sends it to be reviewed. */
async function upload(user: string, file = png(2000, 1800)): Promise<string> {
  const { body } = await call(user, "POST", "/custom-designs", NEW);
  files.set(body.path, file);
  expect((await call(user, "POST", `/custom-designs/${body.id}/submit`)).status).toBe(200);
  return body.id;
}

beforeAll(async () => {
  ({ pg, db } = await createDatabase());
  app = createApp({ ...services, db: () => db });
  await pg.exec(`
    insert into private.users (id, email) values ('${ANA}', 'ana@x.mx'), ('${BETO}', 'beto@x.mx'), ('${ADMIN}', 'admin@x.mx');
    insert into public.profiles (id, is_admin) values ('${ANA}', false), ('${BETO}', false), ('${ADMIN}', true);
    insert into private.sessions values
      ${[ANA, BETO, ADMIN].map((u) => `('${createHash("sha256").update(u).digest("hex")}', '${u}', now() + interval '30 days')`).join(", ")};
  `);
}, 60_000);

beforeEach(async () => {
  await pg.exec("delete from public.order_items; delete from public.orders; delete from public.custom_designs");
  files.clear();
  vi.clearAllMocks();
});

test("recognizes a real PNG or SVG by its content", () => {
  expect(inspect("a.png", png(800, 600))).toEqual({ width: 800, height: 600 });
  expect(inspect("a.png", png(0, 600))).toBeNull();
  expect(inspect("a.png", new TextEncoder().encode("<html>"))).toBeNull();
  expect(inspect("a.svg", new TextEncoder().encode('<?xml version="1.0"?><svg viewBox="0 0 1 1">'))).toEqual({ width: null, height: null });
  expect(inspect("a.svg", new TextEncoder().encode("<html><script>"))).toBeNull();
});

test("needs an account, a valid file and permission to use it", async () => {
  for (const [method, path] of [["GET", ""], ["POST", ""], ["POST", `/${id(9)}/submit`], ["GET", `/${id(9)}/image`], ["DELETE", `/${id(9)}`]]) {
    expect((await call(null, method, `/custom-designs${path}`, method === "POST" ? NEW : undefined)).status, method + path).toBe(401);
  }
  for (const wrong of [{ extension: "html" }, { rights: false }, { name: "  " }, { name: "x".repeat(81) }]) {
    expect((await call(ANA, "POST", "/custom-designs", { ...NEW, ...wrong })).status).toBe(400);
  }
});

test("upload, approve and tell both sides", async () => {
  const created = await call(ANA, "POST", "/custom-designs", NEW);
  expect(created.status).toBe(201);
  expect(created.body.path).toMatch(new RegExp(`^${ANA}/[0-9a-f-]{36}\\.png$`));
  // Without the file there is nothing to review, and it doesn't show yet.
  expect((await call(ANA, "POST", `/custom-designs/${created.body.id}/submit`)).status).toBe(400);
  expect((await call(ANA, "GET", "/custom-designs")).body).toEqual([]);

  files.set(created.body.path, png(2000, 1800));
  expect((await call(ANA, "POST", `/custom-designs/${created.body.id}/submit`)).status).toBe(200);
  expect((await call(ANA, "POST", `/custom-designs/${created.body.id}/submit`)).status).toBe(409);
  expect(services.sendDesignToReview).toHaveBeenCalledExactlyOnceWith({ name: "Mi perro", email: "ana@x.mx" }, "https://tienda.mx/admin/personalizados");

  const [mine] = (await call(ANA, "GET", "/custom-designs")).body;
  expect(mine).toMatchObject({ name: "Mi perro", status: "pending", width: 2000, height: 1800, image_url: `/api/custom-designs/${mine.id}/image` });
  expect(mine).not.toHaveProperty("path");
  expect((await call(ADMIN, "GET", "/admin/custom-designs?view=pending")).body).toMatchObject([{ id: mine.id, email: "ana@x.mx" }]);

  expect((await call(ADMIN, "POST", `/admin/custom-designs/${mine.id}/review`, { status: "approved" })).body).toEqual({ emailed: true });
  expect(services.sendDesignReview).toHaveBeenCalledWith("ana@x.mx", { name: "Mi perro", reason: null }, `https://tienda.mx/personalizar/${mine.id}`);
  expect((await call(ANA, "GET", "/custom-designs")).body[0].status).toBe("approved");
  // Twice by mistake: no second email.
  expect((await call(ADMIN, "POST", `/admin/custom-designs/${mine.id}/review`, { status: "approved" })).status).toBe(409);
});

test("a rejection needs a reason, and a failed email doesn't undo it", async () => {
  const design = await upload(ANA);
  const path = `/admin/custom-designs/${design}/review`;
  expect((await call(ADMIN, "POST", path, { status: "rejected", reason: " " })).status).toBe(400);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  services.sendDesignReview.mockRejectedValueOnce(new Error("sin correo"));
  expect((await call(ADMIN, "POST", path, { status: "rejected", reason: "Está borroso" })).body).toEqual({ emailed: false });
  log.mockRestore();
  expect((await call(ANA, "GET", "/custom-designs")).body[0]).toMatchObject({ status: "rejected", reason: "Está borroso" });
});

test("a disguised file is deleted", async () => {
  const { body } = await call(ANA, "POST", "/custom-designs", NEW);
  files.set(body.path, new TextEncoder().encode("<html><script>alert(1)</script>"));
  expect((await call(ANA, "POST", `/custom-designs/${body.id}/submit`)).status).toBe(400);
  expect(files.size).toBe(0);
  expect((await pg.query("select 1 from public.custom_designs")).rows).toHaveLength(0);
});

test("nobody sees or touches someone else's design", async () => {
  const design = await upload(ANA);
  expect((await call(BETO, "GET", "/custom-designs")).body).toEqual([]);
  expect((await call(BETO, "GET", `/custom-designs/${design}/image`)).status).toBe(404);
  expect((await call(BETO, "DELETE", `/custom-designs/${design}`)).status).toBe(404);
  expect((await call(BETO, "GET", "/admin/custom-designs?view=pending")).status).toBe(403);

  const image = await call(ANA, "GET", `/custom-designs/${design}/image`);
  expect(image.status).toBe(302);
  expect(image.headers.get("location")).toMatch(/^https:\/\/archivos\.mx\//);
  expect(image.headers.get("cache-control")).toBe("private, max-age=300");
  expect((await call(ADMIN, "GET", `/custom-designs/${design}/image?descargar`)).status).toBe(302);
  expect(services.customArt.link).toHaveBeenLastCalledWith(expect.any(String), 600, "Mi perro.png");
});

test("a customer can't approve their own design, not even skipping the API", async () => {
  const design = await upload(ANA);
  expect((await call(ANA, "POST", `/admin/custom-designs/${design}/review`, { status: "approved" })).status).toBe(403);
  expect(await queryAs(db, ANA, (tx) => tx.update(customDesigns).set({ status: "approved" }).returning())).toHaveLength(0);
  const { body } = await call(ANA, "POST", "/custom-designs", NEW);
  await expect(queryAs(db, ANA, (tx) => tx.update(customDesigns).set({ status: "approved" }))).rejects.toThrow();
  expect((await pg.query("select status from public.custom_designs where id = $1", [body.id])).rows).toEqual([{ status: "uploading" }]);
});

test("limits: 10 waiting and 20 a day", async () => {
  const add = (n: number, status: string) =>
    pg.exec(`insert into public.custom_designs (user_id, email, name, path, status)
      select '${ANA}', 'ana@x.mx', 'x', gen_random_uuid()::text, '${status}' from generate_series(1, ${n})`);
  await add(10, "pending");
  expect((await call(ANA, "POST", "/custom-designs", NEW)).status).toBe(429);
  expect((await call(BETO, "POST", "/custom-designs", NEW)).status).toBe(201);
  await pg.exec("update public.custom_designs set status = 'rejected'");
  await add(9, "rejected");
  expect((await call(ANA, "POST", "/custom-designs", NEW)).status).toBe(201);
  expect((await call(ANA, "POST", "/custom-designs", NEW)).status).toBe(429);
});

test("deletes the file too, unless it is part of an order, and forgets abandoned uploads", async () => {
  const [free, ordered] = [await upload(ANA), await upload(ANA)];
  await pg.exec(`
    insert into public.orders (id, user_id) values ('${id(50)}', '${ANA}');
    insert into public.order_items (order_id, product_name, custom_design_id, design_name, design_image_url, color_name, color_hex, size, unit_price_cents, quantity)
      values ('${id(50)}', 'Taza', '${ordered}', 'Mi perro', '', 'Blanco', '#ffffff', '15 oz', 19900, 1)`);
  expect((await call(ANA, "DELETE", `/custom-designs/${free}`)).status).toBe(200);
  expect(files.size).toBe(1);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await call(ANA, "DELETE", `/custom-designs/${ordered}`)).status).toBe(409);
  log.mockRestore();
  expect(files.size).toBe(1);

  await pg.exec(`insert into public.custom_designs (user_id, email, name, path, created_at) values ('${ANA}', 'ana@x.mx', 'x', 'viejo.png', now() - interval '2 days')`);
  await call(ANA, "POST", "/custom-designs", NEW);
  expect(services.customArt.remove).toHaveBeenLastCalledWith(["viejo.png"]);
  expect((await pg.query("select 1 from public.custom_designs where path = 'viejo.png'")).rows).toHaveLength(0);
});
