const shell = "krikbuzz-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    await cache.addAll(["/", "/stadium.webp", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"]);
    const page = await cache.match("/");
    const html = await page.text();
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), ([, url]) => url);
    await cache.addAll(assets);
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
