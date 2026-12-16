/* «Косметичка Team» on the web (admin website): Web Push for staff.
   Served next to index.html (/admin/sw.js, scope /admin/); paths follow the scope, so a preview build
   under another base path works too. The offline shell excludes API responses. */

const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, ""); // "/admin"

// Only the public Expo shell belongs here. Seller data lives in IndexedDB.
const ROOT = self.registration.scope;
const SHELL = "team-shell-v1:" + BASE;
const scripts = BASE + "/_expo/static/js/web/";
function entryUrl(value) {
  const u = new URL(value, ROOT);
  return u.origin === self.location.origin && u.pathname.startsWith(scripts) &&
    /^entry-[a-f0-9]+\.js$/.test(u.pathname.slice(scripts.length)) && !u.search ? u.href : null;
}
async function pageEntry(page) {
  const html = await page.clone().text();
  const match = html.match(/<script[^>]+src=["']([^"']*\/entry-[a-f0-9]+\.js)["']/i);
  return match && entryUrl(match[1]);
}
async function prepare(expected) {
  const cache = await caches.open(SHELL);
  const previous = await cache.match(ROOT);
  if (previous && expected && await pageEntry(previous) === expected && await cache.match(expected)) return;
  const page = await fetch(ROOT, { cache: "no-cache", credentials: "omit" });
  if (!page.ok || page.redirected) return;
  const entry = await pageEntry(page);
  if (!entry) return;
  if (!await cache.match(entry)) {
    const js = await fetch(entry, { credentials: "omit" });
    if (!js.ok || js.redirected || !/javascript/i.test(js.headers.get("Content-Type") || "")) return;
    await cache.put(entry, js);
  }
  // Publish the new HTML only after its matching script is available.
  await cache.put(ROOT, page);
  for (const request of await cache.keys()) {
    if (request.url !== ROOT && request.url !== entry) await cache.delete(request);
  }
}
let preparing;
function refreshShell(entry) {
  if (!preparing) preparing = prepare(entry).catch(() => {}).finally(() => { preparing = null; });
  return preparing;
}
self.addEventListener("install", (event) => event.waitUntil(
  Promise.all([self.skipWaiting(), refreshShell()])
));
self.addEventListener("message", (event) => {
  if (event.data?.type === "team-shell") event.waitUntil(refreshShell(entryUrl(event.data.entry)));
});
async function openTeam(request) {
  const saved = await caches.match(ROOT, { cacheName: SHELL }).catch(() => null);
  if (!saved) return fetch(request);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(request, { signal: controller.signal });
    return response.status >= 500 ? saved : response;
  } catch {
    return saved;
  } finally {
    clearTimeout(timeout);
  }
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && [BASE + "/", BASE + "/login", BASE + "/index.html"].includes(url.pathname)) {
    event.respondWith(openTeam(request));
  } else if (entryUrl(url.href)) {
    event.respondWith(caches.open(SHELL).then(cache => cache.match(request)).then(hit => hit || fetch(request)).catch(() => fetch(request)));
  } else if (url.pathname.startsWith(BASE + "/assets/") && /\.(woff2?|ttf)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL + ":fonts").catch(() => null);
      if (!cache) return fetch(request);
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok && !response.redirected && !/html/i.test(response.headers.get("content-type") || "")) {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })());
  }
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/** in-app path ("/order/42") → URL inside the scope; anything else → the app's start page */
function appUrl(path) {
  const p = typeof path === "string" && /^\/[A-Za-z0-9/_\-?=&.%]*$/.test(path) && !path.startsWith("//") ? path : "/";
  return BASE + p;
}

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "Косметичка Team", body: e.data ? e.data.text() : "" };
  }
  // the server sends `path` (in-app) and `link` (/admin/...); prefer the path so the base URL is ours
  let path = d.path;
  if (!path && typeof d.link === "string" && d.link.startsWith("/admin/")) path = d.link.slice("/admin".length);
  e.waitUntil(
    self.registration.showNotification(d.title || "Косметичка Team", {
      body: d.body || "",
      icon: BASE + "/assets/pwa/icon-192.png",
      badge: BASE + "/assets/pwa/icon-192.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { path: path || "/" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const path = (e.notification.data && e.notification.data.path) || "/";
  const url = appUrl(path);
  e.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const scope = self.registration.scope;
      const win = list.find((c) => c.url.startsWith(scope));
      if (win) {
        await win.focus().catch(() => {});
        // the open app navigates itself (no reload); see src/webPush.ts
        win.postMessage({ t: "open", path });
        return;
      }
      await self.clients.openWindow(url);
    })()
  );
});

// the browser replaced the subscription: register the new one with the site
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    (async () => {
      const opts = e.oldSubscription && e.oldSubscription.options;
      const sub = e.newSubscription || (opts ? await self.registration.pushManager.subscribe(opts) : null);
      if (!sub) return;
      await fetch("/api/team/web-push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      }).catch(() => {});
    })()
  );
});
