const CACHE_NAME = "munabbih-almuallima-cache-v2";
const OFFLINE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png",
  "./school-logo.jpg",
];

const MADRASATI_URL = "https://schools.madrasati.sa/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
        )
      )
      .then(() => self.clients.claim())
  );
});

// استراتيجية Network-First مع الرجوع للتخزين المحلي عند انقطاع الإنترنت في الفصول
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then((networkResp) => {
        if (networkResp && networkResp.status === 200) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkResp;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
          return Response.error();
        })
      )
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "منبّه المعلمة",
    body: "حان وقت تحضير الطالبات",
    tag: "munabbih-period",
    periodId: null,
    url: "./index.html",
    madrasatiUrl: MADRASATI_URL,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const actions = [
    { action: "open_madrasati", title: "فتح منصة مدرستي" },
    { action: "mark_attended", title: "تم التحضير" },
  ];

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      renotify: true,
      requireInteraction: true,
      vibrate: [320, 140, 320, 140, 520],
      dir: "rtl",
      lang: "ar",
      actions,
      data: {
        periodId: payload.periodId ?? null,
        url: payload.url || "./index.html",
        madrasatiUrl: payload.madrasatiUrl || MADRASATI_URL,
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action;

  if (action === "open_madrasati") {
    event.waitUntil(
      self.clients.openWindow
        ? self.clients.openWindow(data.madrasatiUrl || MADRASATI_URL)
        : Promise.resolve()
    );
    return;
  }

  const targetUrl =
    action === "mark_attended" && data.periodId
      ? `./index.html?attended=${encodeURIComponent(data.periodId)}`
      : data.url || "./index.html";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (action === "mark_attended" && data.periodId) {
          client.postMessage({ type: "MARK_ATTENDED", periodId: data.periodId });
        }
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
