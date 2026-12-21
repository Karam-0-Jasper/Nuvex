// Lets the menu open with no signal. Pages come from the network first (so updates show),
// built files and pictures from the phone first. Orders and prices from the database are never cached.
const CACHE = "qw-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())
));
const save = (req, res) => {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
};
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  if (request.mode === "navigate") {
    e.respondWith(fetch(request).then((r) => save("/", r)).catch(() => caches.match("/")));
  } else {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => save(request, r))));
  }
});
