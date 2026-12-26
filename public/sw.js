const shell = "krikbuzz-shell-v3";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    await cache.addAll(["/", "/stadium.webp", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"]);
    const page = await cache.match("/");
    const html = await page.text();
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), ([, url]) => url);
    await cache.addAll(assets);
    const fonts = new Set();
    for (const file of assets.filter((url) => url.endsWith(".css"))) {
      const response = await cache.match(file);
      const css = await response.text();
      for (const [, font] of css.matchAll(/url\(["']?(\/assets\/[^"'()\s]+\.woff2)["']?\)/g)) fonts.add(font);
    }
    await cache.addAll([...fonts]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("krikbuzz-shell-") && name !== shell)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin
    || url.pathname.startsWith("/api/") || url.pathname === "/ws") return;

  event.respondWith((async () => {
    const cache = await caches.open(shell);
    if (event.request.mode === "navigate") {
      try {
        const response = await fetch(event.request);
        if (response.ok) await cache.put("/", response.clone());
        return response;
      } catch {
        return await cache.match("/") ?? Response.error();
      }
    }
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok && url.pathname.startsWith("/assets/")) await cache.put(event.request, response.clone());
    return response;
  })());
});

function claimWicket(sequence) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("krikbuzz-push", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("seen");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("seen", "readwrite");
      const seen = tx.objectStore("seen");
      const previous = seen.get("latest");
      let fresh = false;
      previous.onsuccess = () => {
        fresh = sequence > (previous.result ?? 0);
        if (fresh) seen.put(sequence, "latest");
      };
      tx.oncomplete = () => { db.close(); resolve(fresh); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let notice;
    try { notice = event.data?.json(); } catch { return; }
    if (!Number.isSafeInteger(notice?.seq) || notice.seq < 1
      || !Number.isSafeInteger(notice.cycle) || notice.cycle < 1
      || typeof notice.body !== "string" || !notice.body || notice.body.length > 240) return;
    if (!await self.registration.pushManager.getSubscription()) return;
    if (!await claimWicket(notice.seq)) return;
    await self.registration.showNotification("Wicket · Krikbuzz Live", {
      body: notice.body,
      tag: `wicket-${notice.cycle}-${notice.seq}`,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const match = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (match) await match.focus();
    else await self.clients.openWindow("/");
  })());
});
