/** Typed client for the ScamGuard API, shared by the website and the phone app. No dependencies. */
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];
type Method = "get" | "post" | "put" | "patch" | "delete";
type PathsWith<M extends Method> = {
  [P in keyof paths]: paths[P] extends { [K in M]: infer O } ? (O extends undefined ? never : P) : never;
}[keyof paths];
type Op<P extends keyof paths, M extends Method> = NonNullable<paths[P][M & keyof paths[P]]>;
type Params<O> = O extends { parameters: infer X } ? X : never;
type PathArgs<O> = Params<O> extends { path: infer X } ? { path: X } : { path?: undefined };
type QueryArgs<O> = Params<O> extends { query?: infer X } ? { query?: X } : { query?: undefined };
type Ok<O> = O extends { responses: infer R }
  ? { [S in keyof R]: S extends 200 | 201 | 202 ? (R[S] extends { content: { "application/json": infer B } } ? B : undefined) : never }[keyof R]
  : never;

export class ApiError extends Error {
  constructor(public status: number, public data: unknown) {
    super(messageFrom(data) ?? `Request failed (${status})`);
  }
  /** Errors by form field, for showing next to the input. */
  get fields(): Record<string, string> {
    if (!this.data || typeof this.data !== "object" || Array.isArray(this.data)) return {};
    return Object.fromEntries(Object.entries(this.data).map(([k, v]) => [k, Array.isArray(v) ? v.map(String).join(" ") : String(v)]));
  }
}

function messageFrom(data: unknown): string | undefined {
  if (typeof data === "string") return data.length < 200 ? data : undefined;
  if (Array.isArray(data)) return messageFrom(data[0]);
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    return messageFrom(d.detail ?? Object.values(d)[0]);
  }
}

export interface ClientOptions {
  baseUrl: string;
  /** Extra headers for each request: CSRF token, sign-in token, forwarded cookies. */
  headers?: (method: string) => Record<string, string> | Promise<Record<string, string>>;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

type Args<O> = PathArgs<O> & QueryArgs<O> & { body?: unknown; signal?: AbortSignal };

export function createClient(options: ClientOptions) {
  async function send(method: Method, path: string, args: { path?: object; query?: object; body?: unknown; signal?: AbortSignal } = {}) {
    let url = options.baseUrl + path.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(String((args.path as Record<string, unknown>)[k])));
    const query = Object.entries(args.query ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
    if (query.length) url += "?" + query.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
    const headers: Record<string, string> = { Accept: "application/json", ...(await options.headers?.(method)) };
    const form = typeof FormData !== "undefined" && args.body instanceof FormData;
    if (args.body !== undefined && !form) headers["Content-Type"] = "application/json";
    const timeout = AbortSignal.timeout ? AbortSignal.timeout(options.timeoutMs ?? 30_000) : undefined;
    const res = await (options.fetch ?? fetch)(url, {
      method: method.toUpperCase(),
      headers,
      body: args.body === undefined ? undefined : form ? (args.body as FormData) : JSON.stringify(args.body),
      signal: args.signal ?? timeout,
      credentials: "same-origin",
    });
    if (res.status === 204) return undefined;
    const type = res.headers.get("content-type") ?? "";
    const data = type.includes("json") ? await res.json() : type.includes("pdf") ? await res.blob() : await res.text();
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
  }
  const verb = <M extends Method>(method: M) =>
    <P extends PathsWith<M>>(path: P, args?: Args<Op<P, M>>) => send(method, path as string, args as object) as Promise<Ok<Op<P, M>>>;
  return { get: verb("get"), post: verb("post"), put: verb("put"), patch: verb("patch"), del: verb("delete") };
}
export type Client = ReturnType<typeof createClient>;
