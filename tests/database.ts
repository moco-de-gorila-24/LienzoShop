/// <reference types="node" />
// An in-memory Postgres with the project's real migrations and seed, plus the little of Supabase they rely on.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "../server/db.js";
import * as schema from "../server/schema.js";

const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage; create schema vault; create schema net; create schema extensions;
  grant usage on schema public, auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, encrypted_password text, created_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (bucket_id text);
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create table net.calls (url text, body jsonb);
  create function net.http_post(url text, body jsonb, timeout_milliseconds integer) returns bigint language sql as
    $$ insert into net.calls values (url, body); select 1::bigint $$;
`;

/** Someone who created their account when it was still Supabase Auth's. */
export const LEGACY = { id: "00000000-0000-4000-8000-000000000099", email: "Vieja@x.mx", password: "clave-vieja-1" };

export async function createDatabase() {
  const pg = await PGlite.create();
  await pg.exec(SUPABASE);
  const folder = "supabase/migrations";
  for (const file of readdirSync(folder).sort()) {
    if (file.endsWith("_own_auth.sql")) {
      await pg.query("insert into auth.users (id, email, encrypted_password) values ($1, $2, $3)",
        [LEGACY.id, LEGACY.email, bcrypt.hashSync(LEGACY.password, 4).replace("$2b$", "$2a$")]); // Supabase's variant
    }
    const sql = readFileSync(`${folder}/${file}`, "utf8").replace(/create extension [^;]*;/g, "");
    await pg.exec(sql);
  }
  await pg.exec(readFileSync("supabase/seed.sql", "utf8"));
  return { pg, db: drizzle(pg, { schema }) as unknown as Db };
}

/** For the tests that have nothing to do with the customers' own designs. */
export const noCustomDesigns = {
  customArt: { signUpload: async () => ({ token: "" }), start: async () => null, link: async () => "", remove: async () => {} },
  sendDesignReview: async () => {},
  sendDesignToReview: async () => {},
};
