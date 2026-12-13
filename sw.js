/* Poker-App: Hilfsprogramm, damit sich die Seite als App installieren lässt.
 * Immer zuerst aus dem Netz laden (damit Updates sofort da sind), nur ohne Netz aus dem Zwischenspeicher. */
var LAGER = 'poker-app-1';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(function (antwort) {
    if (antwort && antwort.ok) { var kopie = antwort.clone(); caches.open(LAGER).then(function (c) { c.put(req, kopie); }); }
    return antwort;
  }).catch(function () {
    return caches.match(req).then(function (r) { return r || caches.match('./'); });
  }));
});
