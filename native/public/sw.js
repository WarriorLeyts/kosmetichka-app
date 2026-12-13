/* Web Push for the website (src/webPush.ts). No caching: push and notification taps only. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch (_) {
    d = { body: e.data ? e.data.text() : "" };
  }
  const link = typeof d.link === "string" && /^\/(?!\/)/.test(d.link) ? d.link : "/notifications";
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(d.title || "Косметичка", {
        body: d.body || "",
        icon: "/assets/pwa/icon-192.png",
        badge: "/assets/pwa/badge-96.png",
        data: { link },
        tag: d.tag || undefined,
        renotify: !!d.tag,
      }),
      // an open site refreshes its bell at once
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((list) => list.forEach((c) => c.postMessage({ type: "push" }))),
    ])
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || "/notifications";
  const url = new URL(link, self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const own = list.filter((c) => new URL(c.url).origin === self.location.origin);
      const c = own.find((w) => w.focused) || own[0];
      if (c) {
        // the open app navigates itself (no reload); focus first, then tell it where to go
        return c.focus().then((w) => (w || c).postMessage({ type: "open", link }));
      }
      return self.clients.openWindow(url);
    })
  );
});

// Intercept only storefront home navigations. Never replay a checkout or API call.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.mode !== "navigate" || request.method !== "GET" || url.origin !== self.location.origin || url.pathname !== "/" || url.search) return;
  event.respondWith((async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(request, { signal: controller.signal });
        if (![502, 503, 504].includes(response.status)) return response;
      } catch {
        // A VPN reconnect can interrupt the first request.
      } finally {
        clearTimeout(timeout);
      }
      if (!attempt) await new Promise(resolve => setTimeout(resolve, 900));
    }
    return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Косметичка</title>
      <body style="margin:0;display:grid;place-content:center;min-height:100vh;text-align:center;background:#f8f3ff;color:#28183b;font:16px system-ui">
      <b style="color:#782ce6;letter-spacing:3px;font-size:21px">КОСМЕТИЧКА</b>
      <p style="padding:0 24px">Не удалось подключиться к магазину.<br>Проверьте интернет и попробуйте ещё раз.</p>
      <a style="color:#7629df;padding:16px" href="/">Повторить подключение</a>
      <script>window.addEventListener("online",function(){ location.reload(); },{once:true})</script></body></html>`,
      {status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
  })());
});
