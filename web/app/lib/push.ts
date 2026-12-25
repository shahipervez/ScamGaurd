import { api } from "~/lib/api";

const TOKEN = "alerts-token";
export const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const savedToken = () => { try { return localStorage.getItem(TOKEN) ?? ""; } catch { return ""; } };
export const forgetToken = () => { try { localStorage.removeItem(TOKEN); } catch { /* private mode */ } };

function bytes(key: string) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "="));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export interface Choices { scam_types: string[]; districts: string[]; keywords: string[] }

/** Ask the browser, then tell the API where to send. Throws Error("denied") when the person said no. */
export async function followHere(key: string, choices?: Choices) {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
  await navigator.serviceWorker.register("/sw.js");
  const worker = await navigator.serviceWorker.ready;
  const sub = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  const { token } = await api.post("/api/v1/alerts/subscribe/", { body: { channel: "web", address: JSON.stringify(sub), alerts: Boolean(choices), ...choices } });
  try { localStorage.setItem(TOKEN, token); } catch { /* private mode */ }
  return token;
}

/** Keep the emergency page on this phone, so it opens without internet. */
export async function keepEmergency() {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js");
  const worker = await navigator.serviceWorker.ready;
  worker.active?.postMessage({ keep: performance.getEntriesByType("resource").map((r) => r.name) });
}
