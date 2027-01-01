// Artwork uploaded by customers. Until an admin approves it, it can't be bought (create-checkout-session checks it too).
import { and, asc, desc, eq, getTableColumns, gt, inArray, lt, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { body, type Env, HttpError, type User } from "./http.js";
import { customDesigns } from "./schema.js";

export type CustomDesignOptions = {
  siteUrl: string;
  /** The private bucket. The browser uploads straight to it, with a permit for a single file. */
  customArt: {
    signUpload: (path: string) => Promise<{ token: string }>;
    /** The first bytes of a file, or null if it was never uploaded. */
    start: (path: string) => Promise<Uint8Array | null>;
    /** A link that expires. With a name, the browser downloads the file instead of showing it. */
    link: (path: string, seconds: number, downloadAs?: string) => Promise<string>;
    remove: (paths: string[]) => Promise<void>;
  };
  sendDesignReview: (email: string, design: { name: string; reason: string | null }, link: string) => Promise<void>;
  /** Tells the seller that there is something to review. */
  sendDesignToReview: (design: { name: string; email: string }, link: string) => Promise<void>;
};

const MAX_WAITING = 10;
const MAX_PER_DAY = 20;

const uuid = z.uuid();
const newDesign = z.object({
  name: z.string().trim().min(1).max(80),
  extension: z.enum(["png", "svg"]),
  /** They confirm they may use the image. */
  rights: z.literal(true),
});
const review = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved") }),
  z.object({ status: z.literal("rejected"), reason: z.string().trim().min(1).max(500) }),
]);
const view = z.enum(["pending", "approved", "rejected"]);

const { user_id: _u, email: _e, path: _p, ...fields } = getTableColumns(customDesigns);
const withImage = <T extends { id: string }>(design: T) => ({ ...design, image_url: `/api/custom-designs/${design.id}/image` });

/** What the file really is, whatever its name says. Null if it can't be printed. */
export function inspect(path: string, start: Uint8Array): { width: number | null; height: number | null } | null {
  if (path.endsWith(".svg")) {
    return /<svg[\s>]/i.test(new TextDecoder().decode(start)) ? { width: null, height: null } : null;
  }
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (start.length < 24 || signature.some((byte, i) => start[i] !== byte)) return null;
  const data = new DataView(start.buffer, start.byteOffset);
  const [width, height] = [data.getUint32(16), data.getUint32(20)];
  return width > 0 && height > 0 && width <= 30_000 && height <= 30_000 ? { width, height } : null;
}

export function createCustomDesigns({ siteUrl, customArt, sendDesignReview, sendDesignToReview }: CustomDesignOptions) {
  const signedIn = (user: User | null): User => {
    if (!user) throw new HttpError(401, "Tu sesión terminó. Vuelve a entrar para continuar.");
    return user;
  };
  /** An email that fails doesn't undo what was already saved. */
  const emailed = (sending: Promise<void>) => sending.then(() => true, (error) => {
    console.error("Email about a custom design failed", error);
    return false;
  });

  const routes = new Hono<Env>();

  routes.get("/", async (c) => {
    const user = signedIn(c.var.user);
    const list = await c.var.query((tx) =>
      tx.select(fields).from(customDesigns)
        .where(and(eq(customDesigns.user_id, user.id), ne(customDesigns.status, "uploading")))
        .orderBy(desc(customDesigns.created_at))
    );
    return c.json(list.map(withImage));
  });

  /** Reserves the place of a file and returns the permit to upload it. */
  routes.post("/", async (c) => {
    const user = signedIn(c.var.user);
    const { name, extension } = await body(c.req, newDesign);
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const own = eq(customDesigns.user_id, user.id);

    const { id, abandoned } = await c.var.query(async (tx) => {
      // One request at a time per customer, so simultaneous ones can't get around the limits.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`custom_designs:${user.id}`}, 0))`);
      const today = await tx.$count(customDesigns, and(own, gt(customDesigns.created_at, sql`now() - interval '1 day'`)));
      if (today >= MAX_PER_DAY) throw new HttpError(429, "Subiste muchos diseños hoy. Intenta de nuevo mañana.");
      const waiting = await tx.$count(customDesigns, and(own, eq(customDesigns.status, "pending")));
      if (waiting >= MAX_WAITING) {
        throw new HttpError(429, `Ya tienes ${MAX_WAITING} diseños en revisión. Espera nuestra respuesta para subir más.`);
      }
      const abandoned = await tx.select({ id: customDesigns.id, path: customDesigns.path }).from(customDesigns)
        .where(and(own, eq(customDesigns.status, "uploading"), lt(customDesigns.created_at, sql`now() - interval '1 day'`)));
      const [created] = await tx.insert(customDesigns).values({ user_id: user.id, email: user.email, name, path })
        .returning({ id: customDesigns.id });
      return { id: created.id, abandoned };
    });

    if (abandoned.length > 0) {
      // First the files: if that fails, the rows still say what is left to delete.
      await customArt.remove(abandoned.map((a) => a.path))
        .then(() => c.var.query((tx) => tx.delete(customDesigns).where(and(own, inArray(customDesigns.id, abandoned.map((a) => a.id))))))
        .catch((error) => console.error("Abandoned uploads not deleted", error));
    }
    return c.json({ id, path, token: (await customArt.signUpload(path)).token }, 201);
  });

  const find = async (c: { var: Env["Variables"] }, id: string) => {
    const [design] = await c.var.query((tx) => tx.select().from(customDesigns).where(eq(customDesigns.id, uuid.parse(id))));
    if (!design) throw new HttpError(404, "No encontramos ese diseño.");
    return design;
  };

  /** The file is already there: checks it and sends it to be reviewed. */
  routes.post("/:id/submit", async (c) => {
    const user = signedIn(c.var.user);
    const design = await find(c, c.req.param("id"));
    if (design.user_id !== user.id || design.status !== "uploading") throw new HttpError(409, "Ese diseño ya se envió.");

    const start = await customArt.start(design.path);
    if (!start) throw new HttpError(400, "No recibimos el archivo. Intenta subirlo de nuevo.");
    const size = inspect(design.path, start);
    if (!size) {
      await customArt.remove([design.path]);
      await c.var.query((tx) => tx.delete(customDesigns).where(eq(customDesigns.id, design.id)));
      throw new HttpError(400, "El archivo está dañado o no es un PNG o SVG de verdad.");
    }
    const sent = await c.var.query((tx) =>
      tx.update(customDesigns).set({ ...size, status: "pending" })
        .where(and(eq(customDesigns.id, design.id), eq(customDesigns.status, "uploading"))).returning({ id: customDesigns.id })
    );
    if (sent.length === 0) throw new HttpError(409, "Ese diseño ya se envió.");
    await emailed(sendDesignToReview({ name: design.name, email: user.email }, `${siteUrl}/admin/personalizados`));
    return c.json({ ok: true });
  });

  routes.delete("/:id", async (c) => {
    const user = signedIn(c.var.user);
    const design = await find(c, c.req.param("id"));
    if (design.user_id !== user.id) throw new HttpError(404, "No encontramos ese diseño.");
    // The database refuses if it is part of an order.
    await c.var.query((tx) => tx.delete(customDesigns).where(eq(customDesigns.id, design.id))).catch((error) => {
      console.error(error);
      throw new HttpError(409, "Ese diseño es parte de un pedido, así que no se puede eliminar.");
    });
    await customArt.remove([design.path]).catch((error) => console.error(`File ${design.path} not deleted`, error));
    return c.json({ ok: true });
  });

  /** A stable address for the image, for its owner and for admins (RLS). The real link expires. */
  routes.get("/:id/image", async (c) => {
    signedIn(c.var.user);
    const { path, name } = await find(c, c.req.param("id"));
    const download = c.req.query("descargar") !== undefined;
    const filename = `${name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "arte"}.${path.split(".").pop()}`;
    // The browser may reuse it for less time than the link lasts.
    c.header("Cache-Control", download ? "no-store" : "private, max-age=300");
    return c.redirect(await customArt.link(path, 600, download ? filename : undefined));
  });

  /** Mounted under /admin, which already checks who is asking. */
  const adminRoutes = new Hono<Env>();

  adminRoutes.get("/", async (c) => {
    const status = view.parse(c.req.query("view"));
    const list = await c.var.query((tx) =>
      tx.select({ ...fields, email: customDesigns.email }).from(customDesigns).where(eq(customDesigns.status, status))
        // Who has waited longest goes first.
        .orderBy(status === "pending" ? asc(customDesigns.created_at) : desc(customDesigns.reviewed_at)).limit(200)
    );
    return c.json(list.map(withImage));
  });

  adminRoutes.post("/:id/review", async (c) => {
    const id = uuid.parse(c.req.param("id"));
    const answer = await body(c.req, review);
    const reason = answer.status === "rejected" ? answer.reason : null;
    const [design] = await c.var.query((tx) =>
      tx.update(customDesigns).set({ status: answer.status, reason, reviewed_at: new Date() })
        .where(and(eq(customDesigns.id, id), ne(customDesigns.status, "uploading"), ne(customDesigns.status, answer.status)))
        .returning({ email: customDesigns.email, name: customDesigns.name })
    );
    if (!design) throw new HttpError(409, "Ese diseño ya cambió. Recarga la página.");
    const link = answer.status === "approved" ? `${siteUrl}/personalizar/${id}` : `${siteUrl}/personalizar`;
    return c.json({ emailed: await emailed(sendDesignReview(design.email, { name: design.name, reason }, link)) });
  });

  return { routes, adminRoutes };
}
