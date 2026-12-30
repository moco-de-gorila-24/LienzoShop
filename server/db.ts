import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export function connect(url: string): Db {
  const isLocal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  const client = postgres(url, {
    prepare: false, // Supabase's transaction pooler doesn't support prepared statements
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: isLocal ? false : "require",
  });
  return drizzle(client, { schema });
}

/**
 * Every query goes through here. The connection's own user skips Row Level Security, so the transaction takes the
 * role and the identity of whoever is asking: a route that forgets a filter still can't show someone else's rows.
 */
export function queryAs<T>(db: Db, userId: string | null, run: (tx: Db) => Promise<T>): Promise<T> {
  const role = userId ? "authenticated" : "anon";
  const claims = JSON.stringify(userId ? { sub: userId, role } : { role });
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true), set_config('role', ${role}, true)`);
    return run(tx);
  });
}
