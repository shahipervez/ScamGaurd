import { load, serverApi } from "~/lib/api";
import type { Route } from "./+types/sitemap";

const base = (request: Request) => (process.env.PUBLIC_URL ?? new URL(request.url).origin).replace(/\/$/, "");
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function loader({ request }: Route.LoaderArgs) {
  const root = base(request);
  const pages = await load(serverApi(request).get("/api/v1/sitemap/"));
  const urls = pages.map((p) => `<url><loc>${escape(root + p.path)}</loc>${p.updated ? `<lastmod>${p.updated}</lastmod>` : ""}</url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
