/**
 * One public door: renders pages, serves assets, and passes /api, /media and /share to Django.
 * Same origin means plain secure cookies and no CORS.
 */
import http from "node:http";
import https from "node:https";
import compression from "compression";
import express from "express";

const production = process.argv.includes("--production") || process.env.NODE_ENV === "production";
process.env.NODE_ENV = production ? "production" : "development";
// Imported only now: React picks its build from NODE_ENV the moment it loads.
const { createRequestHandler } = await import("@react-router/express");
const API = new URL(process.env.API_URL ?? "http://127.0.0.1:8000");
const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if ((process.env.PUBLIC_URL ?? "").startsWith("https://")) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  // Someone leaving emergency mode in a hurry must not tell the next site where they were.
  if (req.path.startsWith("/emergency")) res.setHeader("Referrer-Policy", "no-referrer");
  // Private tracking links must not leak through the Referer header or a shared cache.
  if (req.path.startsWith("/track") || req.path.startsWith("/desk") || req.path.startsWith("/guardian") || req.path.startsWith("/passport") || req.path === "/alerts/manage" || req.path.startsWith("/account")) {
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex");
  }
  next();
});
app.use((req, _res, next) => {
  // Django trusts only the last address here: the one this server saw itself.
  req.headers["x-forwarded-for"] = [req.headers["x-forwarded-for"], req.socket.remoteAddress].filter(Boolean).join(", ");
  next();
});
app.get("/healthz", (_req, res) => res.json({ ok: true }));

function proxy(req, res) {
  const client = API.protocol === "https:" ? https : http;
  const upstream = client.request(
    { hostname: API.hostname, port: API.port, method: req.method, path: API.pathname.replace(/\/$/, "") + req.originalUrl, timeout: 60_000,
      // Over https the other side is a host's own router, which finds Django by this name.
      headers: { ...req.headers, ...(API.protocol === "https:" && { host: API.host }), "x-forwarded-proto": req.headers["x-forwarded-proto"] ?? "http" } },
    (answer) => { res.writeHead(answer.statusCode ?? 502, answer.headers); answer.pipe(res); },
  );
  upstream.on("timeout", () => upstream.destroy());
  upstream.on("error", () => {
    if (!res.headersSent) res.status(502).json({ detail: "ScamGuard is not answering. Please try again in a minute." });
    else res.destroy();
  });
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
}
app.use(["/api", "/media", "/share", "/control", "/static"], (req, res) => proxy(req, res));
app.use(compression());

if (production) {
  app.use("/assets", express.static("build/client/assets", { immutable: true, maxAge: "1y" }));
  app.use(express.static("build/client", { maxAge: "1h" }));
  app.use(createRequestHandler({ build: await import("./build/server/index.js") }));
} else {
  const vite = await (await import("vite")).createServer({ server: { middlewareMode: true, hmr: { port: PORT + 21000 } } });
  app.use(vite.middlewares);
  app.use(createRequestHandler({ build: () => vite.ssrLoadModule("virtual:react-router/server-build") }));
}
app.listen(PORT, () => console.log(`ScamGuard on http://localhost:${PORT} (API ${API.origin})`));
