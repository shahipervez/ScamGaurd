/** What another app handed us, reduced to the one thing we check. Everything here comes from outside, so nothing is trusted. */
export interface Payload { shareType?: string; value?: string; mimeType?: string }
export type ToCheck = { kind: "text"; text: string } | { kind: "image"; uri: string; type: string } | { kind: "unsupported" } | { kind: "empty" };

const IMAGE = /^image\/(png|jpe?g|webp|heic|heif)$/i;
export const LONGEST = 6000;

export function fromShare(list: readonly Payload[]): ToCheck {
  if (!list.length) return { kind: "empty" };
  const picture = list.find((p) => IMAGE.test(p.mimeType ?? "") && /^(content|file):/i.test(p.value ?? ""));
  if (picture) return { kind: "image", uri: picture.value!, type: picture.mimeType! };
  // A browser often shares a title and an address: both matter, once each.
  const words = [...new Set(list.filter((p) => !p.shareType || p.shareType === "text" || p.shareType === "url").map((p) => (p.value ?? "").trim()).filter(Boolean))].join("\n");
  if (words) return { kind: "text", text: words.slice(0, LONGEST) };
  return { kind: "unsupported" };
}

/** The address the phone opens after a share, or a link into the app. Only our own screens; anything else goes home. */
export function route(path: string): string {
  let url: URL;
  try { url = new URL(path, "scamguard://app/"); } catch { return "/"; }
  if (url.hostname === "expo-sharing") return "/handle-share";
  const where = url.protocol === "scamguard:" && !["", "app"].includes(url.hostname) ? `/${url.hostname}${url.pathname}` : url.pathname;
  return inside(where + url.search) ?? "/";
}

/** A site address as a screen in this app, or null when only the website has it. */
export function inside(address: string): string | null {
  const [path = "", query = ""] = address.split("?");
  const clean = path.replace(/\/+$/, "") || "/";
  const story = /^\/(?:stories|story)\/([A-Za-z0-9_-]{4,20})$/.exec(clean);
  if (story && story[1] !== "track") return `/story/${story[1]}`;
  if (clean === "/emergency") { const paid = new URLSearchParams(query).get("paid"); return paid && /^[a-z-]{2,12}$/.test(paid) ? `/steps/${paid}` : "/emergency"; }
  const same: Record<string, string> = { "/": "/", "/check": "/", "/stories": "/stories", "/alerts": "/alerts", "/guardian": "/family", "/family": "/family", "/account": "/you", "/you": "/you", "/scan": "/scan", "/handle-share": "/handle-share" };
  return same[clean] ?? null;
}
