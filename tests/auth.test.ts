import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../server/app.js";
import { type Db, queryAs } from "../server/db.js";
import { users } from "../server/schema.js";
import { createDatabase, LEGACY, noCustomDesigns } from "./database.js";

let pg: PGlite;
let db: Db;
let human = true;
const links: { email: string; link: string }[] = [];

const build = (siteUrl: string) => createApp({ ...noCustomDesigns,
  db: () => db,
  siteUrl,
  verifyCaptcha: async () => human,
  // Not async: a missing setting fails before there is a promise.
  sendPasswordReset: (email, link) => {
    links.push({ email, link });
    return Promise.resolve();
  },
  callFunction: async () => Response.json({}),
  artwork: { signUpload: async (path) => ({ path, token: "", url: "" }), remove: async () => {} },
});
let app: ReturnType<typeof createApp>;

async function call(method: string, path: string, body?: unknown, cookie?: string, headers: Record<string, string> = {}) {
  const res = await app.request(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie && { Cookie: cookie }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, body: await res.json(), setCookie, cookie: setCookie?.split(";")[0] };
}
const enter = (path: "login" | "register", email: string, password: string) =>
  call("POST", `/auth/${path}`, { email, password, captcha: "x" });
const whoAmI = async (cookie?: string) => (await call("GET", "/auth/session", undefined, cookie)).body.user;

beforeAll(async () => {
  ({ pg, db } = await createDatabase());
  app = build("http://localhost:5173");
}, 60_000);
beforeEach(async () => {
  human = true;
  links.length = 0;
  await pg.exec("delete from private.auth_attempts");
});

test("create an account, leave and come back", async () => {
  const created = await enter("register", " Ana@X.mx ", "secreto123");
  expect(created.status).toBe(201);
  expect(created.body.user).toMatchObject({ email: "ana@x.mx", is_admin: false });
  expect(created.setCookie).toMatch(/HttpOnly/);
  expect(created.setCookie).toMatch(/SameSite=Lax/);
  expect(await whoAmI(created.cookie)).toEqual(created.body.user);
  expect((await call("GET", "/me", undefined, created.cookie)).status).toBe(200);

  await call("POST", "/auth/logout", undefined, created.cookie, { "Sec-Fetch-Site": "same-origin" });
  expect(await whoAmI(created.cookie)).toBeNull(); // the copy of an old cookie is useless
  const back = await enter("login", "ANA@x.mx", "secreto123");
  expect(await whoAmI(back.cookie)).toEqual(created.body.user);
});

test("neither passwords nor tokens are stored as they are", async () => {
  const { cookie } = await enter("login", "ana@x.mx", "secreto123");
  const stored = JSON.stringify([
    (await pg.query("select * from private.users")).rows, (await pg.query("select * from private.sessions")).rows,
  ]);
  expect(stored).not.toContain("secreto123");
  expect(stored).not.toContain(cookie!.split("=")[1]);
});

test("accounts from Supabase Auth keep their id and password", async () => {
  const { status, body } = await enter("login", LEGACY.email, LEGACY.password);
  expect(status).toBe(200);
  expect(body.user.id).toBe(LEGACY.id);
});

test("what can't be used to enter", async () => {
  const wrong = await enter("login", "ana@x.mx", "otra-clave-1");
  const unknown = await enter("login", "nadie@x.mx", "otra-clave-1");
  expect([wrong.status, wrong.setCookie]).toEqual([400, null]);
  expect(unknown.body).toEqual(wrong.body);
  expect((await enter("register", "ANA@x.mx", "secreto123")).status).toBe(409);
  expect((await enter("register", "no-es-correo", "secreto123")).status).toBe(400);
  for (const weak of ["corta1", "sinnumeros", "12345678", `a1${"x".repeat(80)}`]) {
    expect((await enter("register", "nueva@x.mx", weak)).status, weak).toBe(400);
  }
  human = false;
  expect((await enter("login", "ana@x.mx", "secreto123")).status).toBe(400);
});

test("too many wrong passwords block the account for a while", async () => {
  for (let i = 0; i < 10; i++) expect((await enter("login", "ana@x.mx", "otra-clave-1")).status).toBe(400);
  expect((await enter("login", "ana@x.mx", "secreto123")).status).toBe(429);
  expect((await enter("login", LEGACY.email, LEGACY.password)).status).toBe(200);
  await pg.exec("update private.auth_attempts set created_at = now() - interval '16 minutes'");
  expect((await enter("login", "ana@x.mx", "secreto123")).status).toBe(200);
});

test("recover the password", async () => {
  const before = await enter("login", "ana@x.mx", "secreto123");
  const known = await call("POST", "/auth/forgot", { email: "ana@x.mx", captcha: "x" });
  const unknown = await call("POST", "/auth/forgot", { email: "nadie@x.mx", captcha: "x" });
  expect(unknown.body).toEqual(known.body);
  expect(links.map((l) => l.email)).toEqual(["ana@x.mx"]);
  expect(links[0]!.link).toMatch(/^http:\/\/localhost:5173\/nueva-contrasena#token=/);

  const token = links[0]!.link.split("token=")[1];
  expect((await call("POST", "/auth/reset", { token, password: "corta" })).status).toBe(400); // doesn't use up the link
  const reset = await call("POST", "/auth/reset", { token, password: "nueva-clave-2" });
  expect(reset.status).toBe(200);
  expect((await whoAmI(reset.cookie)).email).toBe("ana@x.mx");
  expect(await whoAmI(before.cookie)).toBeNull();
  expect((await call("POST", "/auth/reset", { token, password: "nueva-clave-3" })).status).toBe(404);
  expect((await enter("login", "ana@x.mx", "secreto123")).status).toBe(400);
  expect((await enter("login", "ana@x.mx", "nueva-clave-2")).status).toBe(200);

  await call("POST", "/auth/forgot", { email: "ana@x.mx", captcha: "x" });
  await pg.exec("update private.password_resets set expires_at = now() - interval '1 minute'");
  const late = links[1]!.link.split("token=")[1];
  expect((await call("POST", "/auth/reset", { token: late, password: "nueva-clave-3" })).status).toBe(404);
});

test("sessions expire, and are renewed by using them", async () => {
  const { cookie } = await enter("login", LEGACY.email, LEGACY.password);
  expect((await call("GET", "/designs", undefined, cookie)).setCookie).toBeNull();
  await pg.exec("update private.sessions set expires_at = now() + interval '5 days'");
  expect((await call("GET", "/designs", undefined, cookie)).setCookie).toContain(cookie);
  // Also when the answer comes from an Edge Function.
  await pg.exec("update private.sessions set expires_at = now() + interval '5 days'");
  expect((await call("GET", "/cards", undefined, cookie)).setCookie).toContain(cookie);

  await pg.exec("update private.sessions set expires_at = now() - interval '1 minute'");
  const expired = await call("GET", "/designs", undefined, cookie);
  expect(expired.status).toBe(200); // the store stays open
  expect(expired.setCookie).toContain("Max-Age=0");
  expect((await call("GET", "/me", undefined, cookie)).status).toBe(401);
});

test("another website can't use the session", async () => {
  const { cookie } = await enter("login", LEGACY.email, LEGACY.password);
  const evil = { "Content-Type": "text/plain", Origin: "https://malo.mx", "Sec-Fetch-Site": "cross-site" };
  expect((await call("PATCH", "/me", { full_name: "x", phone: null }, cookie, evil)).status).toBe(403);
  expect((await call("POST", "/auth/logout", undefined, cookie, evil)).status).toBe(403);
  expect(await whoAmI(cookie)).not.toBeNull();
});

test("in production the cookie only travels over HTTPS", async () => {
  const local = app;
  app = build("https://tienda.mx");
  const { setCookie, cookie } = await enter("login", LEGACY.email, LEGACY.password);
  expect(setCookie).toMatch(/^__Host-session=.*Secure/);
  expect(await whoAmI(cookie)).not.toBeNull();
  app = local;
});

test("the customer's role can't read accounts or sessions", async () => {
  await expect(queryAs(db, LEGACY.id, (tx) => tx.select().from(users))).rejects.toThrow();
  await expect(queryAs(db, null, (tx) => tx.select().from(users))).rejects.toThrow();
});

test("a failed email doesn't reveal that the account exists", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const push = vi.spyOn(links, "push").mockImplementation(() => { throw new Error("sin correo"); });
  expect((await call("POST", "/auth/forgot", { email: LEGACY.email, captcha: "x" })).status).toBe(200);
  expect(log).toHaveBeenCalled();
  push.mockRestore();
  log.mockRestore();
});
