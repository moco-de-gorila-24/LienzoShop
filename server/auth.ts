// Accounts and sessions. The browser only holds a random token, in a cookie that JavaScript can't read.
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { type Db, queryAs } from "./db.js";
import { body, type Env, HttpError, type User } from "./http.js";
import { authAttempts, passwordResets, profiles, sessions, users } from "./schema.js";

export type AuthOptions = {
  db: () => Db;
  /** The public address of the store, for the links in emails. */
  siteUrl: string;
  verifyCaptcha: (token: string) => Promise<boolean>;
  sendPasswordReset: (email: string, link: string) => Promise<void>;
};

const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
const RESET_MINUTES = 60;
// Compared against when the account doesn't exist, so the answer takes the same time.
const NO_PASSWORD = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const inDays = (days: number) => new Date(Date.now() + days * DAY);

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const captchaToken = z.string().min(1).max(4096);
// Keep in step with src/components/Password.tsx. bcrypt ignores everything past 72 bytes.
const newPassword = z.string().min(8).regex(/[a-z]/i).regex(/[0-9]/).refine((p) => Buffer.byteLength(p) <= 72);

function parse<T extends z.ZodType>(input: T, value: unknown, message: string): z.infer<T> {
  const result = input.safeParse(value);
  if (!result.success) throw new HttpError(400, message);
  return result.data;
}
const parseEmail = (value: unknown) => parse(email, value, "Ese correo no es válido. Revísalo.");
const parsePassword = (value: unknown) =>
  parse(newPassword, value, "Esa contraseña no sirve. Usa de 8 a 72 caracteres, con letras y números.");

export function createAuth({ db, siteUrl, verifyCaptcha, sendPasswordReset }: AuthOptions) {
  const secure = siteUrl.startsWith("https:");
  // Browsers only accept the __Host- prefix over HTTPS, and then no subdomain can overwrite the cookie.
  const COOKIE = secure ? "__Host-session" : "session";
  const cookie = { path: "/", httpOnly: true, secure, sameSite: "Lax" } as const;

  const putCookie = (c: Context, token: string) =>
    setCookie(c, COOKIE, token, { ...cookie, maxAge: SESSION_DAYS * 24 * 60 * 60 });

  async function startSession(c: Context, tx: Db, userId: string) {
    const token = newToken();
    await tx.delete(sessions).where(lt(sessions.expires_at, new Date()));
    await tx.insert(sessions).values({ token_hash: hash(token), user_id: userId, expires_at: inDays(SESSION_DAYS) });
    putCookie(c, token);
  }

  /** Finds out who is asking. An expired session is the same as none: the store stays open to visitors. */
  const session: MiddlewareHandler<Env> = async (c, next) => {
    const token = getCookie(c, COOKIE);
    let user: User | null = null;
    if (token) {
      const token_hash = hash(token);
      const [found] = await db().select({ id: users.id, email: users.email, expires_at: sessions.expires_at })
        .from(sessions).innerJoin(users, eq(users.id, sessions.user_id))
        .where(and(eq(sessions.token_hash, token_hash), gt(sessions.expires_at, new Date())));
      if (found) {
        user = { id: found.id, email: found.email };
        // Whoever keeps coming back stays signed in.
        if (found.expires_at < inDays(SESSION_DAYS / 2)) {
          await db().update(sessions).set({ expires_at: inDays(SESSION_DAYS) }).where(eq(sessions.token_hash, token_hash));
          putCookie(c, token);
        }
      } else deleteCookie(c, COOKIE, cookie);
    }
    c.set("user", user);
    c.set("query", (run) => queryAs(db(), user?.id ?? null, run));
    await next();
  };

  async function checkLimit(key: string, max: number, minutes: number) {
    const since = new Date(Date.now() - minutes * 60 * 1000);
    const recent = await db().$count(authAttempts, and(eq(authAttempts.key, key), gt(authAttempts.created_at, since)));
    if (recent >= max) throw new HttpError(429, "Demasiados intentos. Espera unos minutos y vuelve a probar.");
  }
  async function countAttempt(key: string) {
    await db().delete(authAttempts).where(lt(authAttempts.created_at, inDays(-1)));
    await db().insert(authAttempts).values({ key });
  }

  /** Before anything that a script could repeat to guess passwords or send emails. */
  async function checkPerson(c: Context, captcha: unknown) {
    const key = `ip:${c.req.header("x-real-ip") ?? "local"}`; // Vercel sets it; the browser can't fake it
    await checkLimit(key, 30, 5);
    await countAttempt(key);
    const token = captchaToken.safeParse(captcha);
    if (!token.success || !(await verifyCaptcha(token.data))) {
      throw new HttpError(400, "No pudimos comprobar que eres una persona. Recarga la página e intenta de nuevo.");
    }
  }

  /** What the browser knows about the account. is_admin only decides what to show. */
  async function account(user: User) {
    const [profile] = await db().select({ is_admin: profiles.is_admin }).from(profiles).where(eq(profiles.id, user.id));
    return { user: { ...user, is_admin: profile?.is_admin ?? false } };
  }

  const credentials = z.object({ email: z.unknown(), password: z.unknown(), captcha: z.unknown() });

  const routes = new Hono<Env>();

  routes.get("/session", async (c) => c.json(c.var.user ? await account(c.var.user) : { user: null }));

  routes.post("/register", async (c) => {
    const input = await body(c.req, credentials);
    const address = parseEmail(input.email);
    const password = parsePassword(input.password);
    await checkPerson(c, input.captcha);
    const password_hash = await bcrypt.hash(password, 10);
    const user = await db().transaction(async (tx) => {
      const [created] = await tx.insert(users).values({ email: address, password_hash }).onConflictDoNothing()
        .returning({ id: users.id, email: users.email });
      if (!created) throw new HttpError(409, "Ya hay una cuenta con ese correo. Entra con tu contraseña.");
      await tx.insert(profiles).values({ id: created.id });
      await startSession(c, tx, created.id);
      return created;
    });
    return c.json(await account(user), 201);
  });

  routes.post("/login", async (c) => {
    const input = await body(c.req, credentials);
    const address = parseEmail(input.email);
    const password = z.string().max(1000).parse(input.password);
    await checkPerson(c, input.captcha);
    const failures = `login:${address}`;
    await checkLimit(failures, 10, 15);
    const [user] = await db().select().from(users).where(eq(users.email, address));
    const matches = await bcrypt.compare(password, user?.password_hash ?? NO_PASSWORD);
    if (!user?.password_hash || !matches) {
      await countAttempt(failures);
      throw new HttpError(400, "El correo o la contraseña no son correctos.");
    }
    await startSession(c, db(), user.id);
    return c.json(await account({ id: user.id, email: user.email }));
  });

  routes.post("/logout", async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db().delete(sessions).where(eq(sessions.token_hash, hash(token)));
    deleteCookie(c, COOKIE, cookie);
    return c.json({ ok: true });
  });

  /** The same answer whether or not the account exists, so nobody can find out who is a customer. */
  routes.post("/forgot", async (c) => {
    const input = await body(c.req, z.object({ email: z.unknown(), captcha: z.unknown() }));
    const address = parseEmail(input.email);
    await checkPerson(c, input.captcha);
    const key = `forgot:${address}`;
    await checkLimit(key, 3, 60);
    await countAttempt(key);
    const [user] = await db().select({ id: users.id }).from(users).where(eq(users.email, address));
    if (user) {
      const token = newToken();
      await db().delete(passwordResets).where(lt(passwordResets.expires_at, new Date()));
      await db().insert(passwordResets).values({
        token_hash: hash(token), user_id: user.id, expires_at: new Date(Date.now() + RESET_MINUTES * 60 * 1000),
      });
      // After the #, so the token never reaches a server log.
      try {
        await sendPasswordReset(address, `${siteUrl}/nueva-contrasena#token=${token}`);
      } catch (error) {
        console.error("Password reset email failed", error);
      }
    }
    return c.json({ ok: true });
  });

  routes.post("/reset", async (c) => {
    const input = await body(c.req, z.object({ token: z.string().max(200), password: z.unknown() }));
    const password_hash = await bcrypt.hash(parsePassword(input.password), 10);
    const user = await db().transaction(async (tx) => {
      // Deleting it is what makes the link work only once.
      const [reset] = await tx.delete(passwordResets)
        .where(and(eq(passwordResets.token_hash, hash(input.token)), gt(passwordResets.expires_at, sql`now()`)))
        .returning({ user_id: passwordResets.user_id });
      if (!reset) throw new HttpError(404, "Este enlace ya venció o ya se usó. Pide otro para continuar.");
      const [changed] = await tx.update(users).set({ password_hash }).where(eq(users.id, reset.user_id))
        .returning({ id: users.id, email: users.email });
      // Whoever was in with the old password has to sign in again, and other links stop working.
      await tx.delete(sessions).where(eq(sessions.user_id, reset.user_id));
      await tx.delete(passwordResets).where(eq(passwordResets.user_id, reset.user_id));
      await startSession(c, tx, reset.user_id);
      return changed!;
    });
    return c.json(await account(user));
  });

  return { session, routes };
}
