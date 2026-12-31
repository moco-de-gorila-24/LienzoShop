import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.local");
}

/** For what needs no session: uploading a file with a permit from our API, and the public Edge Functions. */
export const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
