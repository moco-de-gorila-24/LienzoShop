/// <reference types="node" />
// The API with its real connections. Used by Vercel (api/index.ts) and by `npm run dev` (vite.config.ts).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";
import { connect, type Db } from "./db.js";
import { designReviewEmail, designToReviewEmail, type Email, passwordResetEmail, sendToMailpit, sendWithResend } from "./email.js";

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
const bucket = (name: string) => {
  storage ??= createClient(requireEnv("VITE_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return storage.storage.from(name);
};
const artwork = () => bucket("designs");
const customArt = () => bucket("custom-designs");

const isLocal = () => requireEnv("VITE_SUPABASE_URL").startsWith("http://"); // hosted projects are always https
const send = (to: string, email: Email) =>
  isLocal()
    ? sendToMailpit(to, email)
    : sendWithResend(requireEnv("RESEND_API_KEY"), process.env.EMAIL_FROM || "LienzoShop <onboarding@resend.dev>", to, email);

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

  sendPasswordReset: (email, link) => send(email, passwordResetEmail(link)),
  sendDesignReview: async (email, design, link) => send(email, designReviewEmail(design, link)),
  sendDesignToReview: async (design, link) => {
    const seller = process.env.SELLER_EMAIL || (isLocal() ? "vendedor@lienzoshop.test" : "");
    if (seller) await send(seller, designToReviewEmail(design, link));
    else console.warn("Nobody was told about a design to review: set SELLER_EMAIL");
  },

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

  customArt: {
    signUpload: async (path) => {
      const { data, error } = await customArt().createSignedUploadUrl(path);
      if (error) throw error;
      return { token: data.token };
    },
    start: async (path) => {
      const { data, error } = await customArt().createSignedUrl(path, 60);
      if (error) return null; // it isn't there
      const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-65535" }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`Could not read ${path} (${res.status})`);
      return new Uint8Array(await res.arrayBuffer());
    },
    link: async (path, seconds, downloadAs) => {
      const { data, error } = await customArt().createSignedUrl(path, seconds, { download: downloadAs });
      if (error) throw error;
      return data.signedUrl;
    },
    remove: async (paths) => {
      const { error } = await customArt().remove(paths);
      if (error) throw error;
    },
  },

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
