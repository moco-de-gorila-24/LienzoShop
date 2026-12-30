/// <reference types="node" />
// The API with its real connections. Used by Vercel (api/index.ts) and by `npm run dev` (vite.config.ts).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";
import { connect, type Db } from "./db.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// Created with the first request and reused by the next ones.
let database: Db | undefined;
let supabase: SupabaseClient | undefined;

export const app = createApp({
  db: () => (database ??= connect(requireEnv("DATABASE_URL"))),
  verifyToken: async (token) => {
    supabase ??= createClient(requireEnv("VITE_SUPABASE_URL"), requireEnv("VITE_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    // If Auth itself is down, the customer isn't signed out: report a server error instead.
    if (error && !(error.status && error.status < 500)) throw error;
    return data.user?.id ?? null;
  },
});
