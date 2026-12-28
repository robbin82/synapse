/* SYNAPSE Offline-Start: sofort aus dem Cache, die neue Fassung lädt im Hintergrund fürs nächste Öffnen.
   Andere Projekte teilen sich die Origin (robbin82.github.io), daher nur eigene Caches anfassen. */
const CACHE_PREFIX = 'synapse-';
const CACHE = `${CACHE_PREFIX}v1`;
const APP_URL = './';

async function refreshApp() {
  const response = await fetch(APP_URL, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const cache = await caches.open(CACHE);
  await cache.put(APP_URL, response.clone());
  return response;
}

async function removeOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE).map(n => caches.delete(n)));
  await self.clients.claim();
}

/** Nur die App-Seite selbst, nicht README & Co. im selben Ordner. */
function isAppPage(request) {
  const scope = new URL(self.registration.scope).pathname;
  return request.mode === 'navigate' && [scope, `${scope}index.html`].includes(new URL(request.url).pathname);
}

self.addEventListener('install', event => event.waitUntil(refreshApp().then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(removeOldCaches()));
self.addEventListener('fetch', event => {
  if (!isAppPage(event.request)) return;
  const fresh = refreshApp();
  event.waitUntil(fresh.catch(error => console.warn('SYNAPSE: offline, nutze Cache.', error)));
  event.respondWith(caches.open(CACHE).then(cache => cache.match(APP_URL)).then(cached => cached || fresh));
});
