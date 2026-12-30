import type { Route } from "./+types/robots";

export const loader = ({ request }: Route.LoaderArgs) => {
  const root = (process.env.PUBLIC_URL ?? new URL(request.url).origin).replace(/\/$/, "");
  return new Response(["User-agent: *", ...["/desk", "/admin", "/track$", "/account", "/api/", "/search", "/dispute"].map((p) => `Disallow: ${p}`), "", `Sitemap: ${root}/sitemap.xml`, ""].join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
