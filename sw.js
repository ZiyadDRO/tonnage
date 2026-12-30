/* Keeps a copy of Tonnage on the device, so it opens instantly and with no signal.
   The copy is refreshed quietly in the background, and the page is told when there's a
   new version. Nothing to bump here: upload a new index.html and it gets picked up. */
const CACHE = "tonnage-2";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./archivo.woff2", "./icon-180.png", "./icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache:"reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("tonnage") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* Only this app's own files are ever kept. Calls to GitHub go straight to the network. */
const OWN = new Set(FILES.map(f => new URL(f, self.location).pathname));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !OWN.has(url.pathname)) return;
  const page = e.request.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
  const key = page ? "./index.html" : url.pathname;
  const fresh = refresh(key, page);
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(key, { cacheName:CACHE }).then(hit => hit || fresh));
});
async function refresh(key, page){
  const res = await fetch(key, { cache:"no-cache" });
  if (!res.ok) return res;
  const cache = await caches.open(CACHE), old = page && await cache.match(key);
  const changed = old && await old.text() !== await res.clone().text();
  await cache.put(key, res.clone());
  if (page) await cache.put("./", res.clone());
  if (changed) for (const c of await self.clients.matchAll({ type:"window", includeUncontrolled:true })) c.postMessage("updated");
  return res;
}
