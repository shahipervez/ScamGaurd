import { ApiError, createClient } from "@api";

export { ApiError };
export type { Schemas } from "@api";

let csrf = "";
export const setCsrf = (value: string) => { csrf = value; };

let asking: Promise<void> | null = null;
/** Django sets the CSRF cookie and returns the matching token. */
export const askCsrf = () => (asking ??= fetch("/api/v1/auth/session/", { credentials: "same-origin" }).then((r) => r.json()).then((s) => setCsrf(s.csrf)).catch(() => {}).finally(() => { asking = null; }));

/** For event handlers and queries in the browser. A write waits for the token, however early it is sent. */
export const api = createClient({ baseUrl: "", headers: async (method): Promise<Record<string, string>> => {
  if (method !== "get" && !csrf) await askCsrf();
  return csrf ? { "X-CSRFToken": csrf } : {};
} });

/** For loaders on the server: talks to Django directly and passes on who the visitor is. */
export function serverApi(request: Request) {
  const base = (typeof process !== "undefined" && process.env.API_URL) || "http://127.0.0.1:8000";
  const headers: Record<string, string> = {};
  const cookie = request.headers.get("cookie");
  if (cookie) headers.cookie = cookie;
  const ip = request.headers.get("x-forwarded-for");
  if (ip) headers["x-forwarded-for"] = ip;
  return createClient({ baseUrl: base.replace(/\/$/, ""), headers: () => headers, timeoutMs: Number(process.env.API_TIMEOUT_MS ?? 8000) });
}

/** Turn "not found" from the API into a real 404 page, and an outage into a clear 503. */
export async function load<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) throw new Response("Not found", { status: 404 });
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) throw new Response("Not allowed", { status: 403 });
    console.error(e);
    throw new Response("Unavailable", { status: 503 });
  }
}
export const orNull = <T,>(promise: Promise<T>): Promise<T | null> => promise.catch(() => null);
