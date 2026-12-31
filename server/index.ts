/// <reference types="node" />
// The API with its real connections. Used by Vercel (api/index.ts) and by `npm run dev` (vite.config.ts).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";
import { connect, type Db } from "./db.js";
import { sendToMailpit, sendWithResend } from "./email.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const inProduction = Boolean(process.env.VERCEL);
/** Only in local development may a value be missing. */
const env = (name: string, local: string) => (inProduction ? requireEnv(name) : process.env[name] || local);

// Created with the first request and reused by the next ones.
let database: Db | undefined;
let storage: SupabaseClient | undefined;
const artwork = () => {
  storage ??= createClient(requireEnv("VITE_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return storage.storage.from("designs");
};

export const app = createApp({
  db: () => (database ??= connect(requireEnv("DATABASE_URL"))),
  siteUrl: env("SITE_URL", "http://localhost:5173").replace(/\/$/, ""),

  verifyCaptcha: async (token) => {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The local one is Cloudflare's public test secret, which accepts anyone.
      body: JSON.stringify({ secret: env("TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA"), response: token }),
      signal: AbortSignal.timeout(8000),
    });
    const result = (await res.json()) as { success: boolean; "error-codes"?: string[] };
    if (!result.success) console.warn("Captcha rejected", result["error-codes"]);
    return result.success;
  },

  sendPasswordReset: (email, link) =>
    requireEnv("VITE_SUPABASE_URL").startsWith("http://") // hosted projects are always https
      ? sendToMailpit(email, link)
      : sendWithResend(requireEnv("RESEND_API_KEY"), process.env.EMAIL_FROM || "LienzoShop <onboarding@resend.dev>", email, link),

  // The function trusts who we say the customer is because only we know the secret.
  callFunction: (path, method, user, body) =>
    fetch(`${requireEnv("VITE_SUPABASE_URL")}/functions/v1/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${requireEnv("API_SECRET")}`,
        "Content-Type": "application/json",
        "X-User-Id": user.id,
        "X-User-Email": encodeURIComponent(user.email),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    }),

  artwork: {
    signUpload: async (path) => {
      const { data, error } = await artwork().createSignedUploadUrl(path);
      if (error) throw error;
      return { path, token: data.token, url: artwork().getPublicUrl(path).data.publicUrl };
    },
    remove: async (path) => {
      const { error } = await artwork().remove([path]);
      if (error) throw error;
    },
  },
});
