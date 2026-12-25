/* Two jobs: show alerts, and open the emergency page when there is no internet. Nothing else is stored. */
const STORE = "emergency-1";
const PAGE = "/emergency";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== STORE) await caches.delete(name);
  await self.clients.claim();
})()));

/* The emergency page sends the list of files it needed, so all of them are there next time. */
self.addEventListener("message", (e) => {
  if (!Array.isArray(e.data?.keep)) return;
  const wanted = e.data.keep.filter((u) => { const x = new URL(u, self.location); return x.origin === self.location.origin && x.pathname.startsWith("/assets/"); });
  e.waitUntil(caches.open(STORE).then(async (store) => {
    await store.add(PAGE);
    await Promise.all([...new Set(wanted)].map(async (u) => { if (!(await store.match(u))) await store.add(u).catch(() => {}); }));
  }));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && url.pathname === PAGE) {
    // The kept page is the one without a choice, so the choice moves behind the # and the page applies it once it is running.
    e.respondWith(fetch(e.request).catch(async () => (url.search ? Response.redirect(`${PAGE}#${url.search.slice(1)}`) : (await caches.match(PAGE)) ?? Response.error())));
  } else if (url.pathname.startsWith("/assets/")) {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)));
  }
});

self.addEventListener("push", (e) => {
  let data = {};
  try { data = e.data.json(); } catch { /* an empty push still has to show something */ }
  e.waitUntil(self.registration.showNotification(data.title ?? "ScamGuard", { body: data.body ?? "", icon: "/icon-192.png", data: { url: data.url ?? "/alerts" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const to = new URL(e.notification.data.url, self.location.origin);
  if (to.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(async (open) => {
    const tab = open[0];
    if (tab) { await tab.focus(); return tab.navigate(to.href); }
    return self.clients.openWindow(to.href);
  }));
});
