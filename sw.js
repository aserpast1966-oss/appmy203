const CACHE_NAME = "da3mi-r-v19";

const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./ai_assistant.js",
  "./auth-gate.js",
  "./notifications.js",
  "./memories.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_FILES);
    })
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("da3mi-r-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match("./index.html");
      })
    );
  }
});

/* =========================================================
   Push Notifications
   ========================================================= */

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "دعمي R", body: event.data.text() };
  }

  const title = payload.title || "دعمي R";
  const body = payload.body || "";
  const icon = payload.icon || "./icon-512.png";
  const badge = payload.badge || "./icon-192.png";
  const data = payload.data || {};

  const options = {
    body,
    icon,
    badge,
    vibrate: [100, 50, 100],
    data,
    actions: data.actions || [],
    renotify: true,
    tag: data.tag || "da3mi-notification"
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const urlToOpen = new URL("./", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url === urlToOpen && "focus" in client) {
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(urlToOpen);
        }
      })
  );
});