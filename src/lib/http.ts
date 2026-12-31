/** Fired when the API no longer recognizes the session: it expired, or the password was changed elsewhere. */
export const SESSION_ENDED = "session-ended";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Calls our own API (server/app.ts). The browser adds the session cookie by itself. */
export async function api<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const result = await res.json().catch(() => null);
  if (res.status === 401) window.dispatchEvent(new Event(SESSION_ENDED));
  if (!res.ok) throw new ApiError(res.status, result?.error ?? "Algo falló. Intenta de nuevo.");
  return result as T;
}

/** The same call, but it keeps what the API says about the failure, and only uses `message` if it says nothing. */
export async function apiSays<T = unknown>(message: string, ...call: Parameters<typeof api>): Promise<T> {
  try {
    return await api<T>(...call);
  } catch (error) {
    console.error(error);
    throw new Error(error instanceof ApiError ? error.message : message);
  }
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
