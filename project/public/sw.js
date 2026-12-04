/* AAPNU HOMES — offline shell, safe static caching and property notifications. */

const STATIC_CACHE = 'aapnu-static-v3';
const STATIC_PREFIX = 'aapnu-static-';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.add('/offline').catch(() => undefined)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(STATIC_PREFIX) && key !== STATIC_CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim())
));

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Keep API, account and mutation-related data online-only. Never persist prices, availability or private responses.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/sanctum/') || /^\/(admin|team|dashboard)(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const offline = await caches.match('/offline');
      return offline || new Response('You are offline. Please reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || /\.(?:png|jpe?g|webp|avif|svg|woff2?)$/i.test(url.pathname)) {
    event.respondWith(caches.open(STATIC_CACHE).then(async (cache) => {
      // Next's stable runtime filenames (for example webpack.js) can keep the same URL
      // across deployments. Check the network first so cached chunks cannot mismatch new HTML.
      if (url.pathname.startsWith('/_next/static/')) {
        try {
          const response = await fetch(request);
          if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
          return response;
        } catch {
          return (await cache.match(request)) || new Response('', { status: 504 });
        }
      }

      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    }));
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'AAPNU HOMES', {
      body: data.body || 'A new property has been listed.',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      image: data.image || undefined,
      tag: data.tag || undefined,
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only ever open pages on this site.
  let target = new URL('/', self.location.origin);
  try {
    const candidate = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
    if (candidate.origin === self.location.origin) target = candidate;
  } catch (e) {
    /* keep homepage */
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url === target.href && 'focus' in client) return client.focus();
      }
      return self.clients.openWindow(target.href);
    })
  );
});
