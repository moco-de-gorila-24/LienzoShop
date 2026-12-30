import { supabase } from "./supabase";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Calls our own API (server/app.ts) as whoever is signed in. */
export async function api<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const result = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, result?.error ?? "Algo falló. Intenta de nuevo.");
  return result as T;
}

/** The same call, but any failure is told to the customer with `message`. */
export async function apiOr<T = unknown>(message: string, ...call: Parameters<typeof api>): Promise<T> {
  try {
    return await api<T>(...call);
  } catch (error) {
    console.error(error);
    throw new Error(message);
  }
}
