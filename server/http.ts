// What every route shares.
import type { z } from "zod";
import type { Db } from "./db.js";

export type User = { id: string; email: string };
export type Env = { Variables: { user: User | null; query: <T>(run: (tx: Db) => Promise<T>) => Promise<T> } };

export class HttpError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429, message: string) {
    super(message);
  }
}

export async function body<T extends z.ZodType>(req: { json: () => Promise<unknown> }, input: T): Promise<z.infer<T>> {
  const data = input.parse(await req.json().catch(() => null));
  if (Object.keys(data as object).length === 0) throw new HttpError(400, "No hay nada que cambiar.");
  return data;
}
