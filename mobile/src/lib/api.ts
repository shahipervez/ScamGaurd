import { ApiError, createClient } from "../../../packages/api-client/src";
import { getToken } from "./session";
import { SITE } from "./site";

export { ApiError };
export type { Schemas } from "../../../packages/api-client/src";
export const api = createClient({
  baseUrl: SITE,
  timeoutMs: 25_000,
  headers: async () => { const token = await getToken(); return token ? { Authorization: `Token ${token}` } : ({} as Record<string, string>); },
});
export const mediaUrl = (path: string) => (path.startsWith("/") ? SITE + path : path);
