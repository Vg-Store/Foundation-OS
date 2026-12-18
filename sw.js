const CACHE = 'skillpath-v20';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL.map(async (url) => {
          try {
            const req = new Request(url, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok && !res.redirected) await cache.put(url, res);
          } catch (_) {}
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cachedShell =
          (await cache.match('/index.html')) ||
          (await cache.match('/')) ||
          (await cache.match(e.request, { ignoreSearch: true }));

        if (cachedShell) {
          fetch(e.request)
            .then((res) => {
              const ct = res.headers.get('content-type') || '';
              if (res && res.ok && !res.redirected && ct.includes('text/html')) {
                cache.put('/index.html', res.clone());
              }
            })
            .catch(() => {});
          return cachedShell;
        }

        try {
          const netRes = await fetch(e.request);
          const ct = netRes.headers.get('content-type') || '';
          if (netRes && netRes.ok && !netRes.redirected && ct.includes('text/html')) {
            await cache.put('/index.html', netRes.clone());
          }
          return netRes;
        } catch (_) {
          return new Response('Offline cache missing. Reconnect once to cache Skillpath.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }
      })
    );
    return;
  }

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const netFetch = fetch(e.request)
        .then((res) => {
          if (res && res.ok && !res.redirected) cache.put(e.request, res.clone());
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || netFetch;
    })
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'CHECK_CACHE') {
    caches.open(CACHE).then(async (cache) => {
      const ok = !!((await cache.match('/index.html')) || (await cache.match('/')));
      if (e.source) e.source.postMessage({ type: 'CACHE_STATUS', ready: ok, version: CACHE });
    });
  }
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      const c = cs.find((x) => 'focus' in x);
      return c ? c.focus() : self.clients.openWindow('/');
    })
  );
});
