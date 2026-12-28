const CACHE = 'tailfin-shell-v1';
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/tailfin.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];
const SHELL = [];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );

  void caches
    .open(CACHE)
    .then((cache) =>
      Promise.allSettled(
        SHELL.filter((path) => !CORE.includes(path)).map((path) => cache.add(path)),
      ),
    );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('tailfin-shell-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return;
  if (url.origin !== self.location.origin || request.mode === 'navigate') {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response.ok)
              caches.open(CACHE).then((cache) => cache.put('/index.html', response.clone()));
            return response;
          })
          .catch(() => caches.match('/index.html', { ignoreVary: true })),
      );
    }
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      const network = fetch(request).then((response) => {
        if (
          response.ok &&
          (url.pathname.startsWith('/assets/') ||
            /\.(js|css|woff2?|png|jpg|webp|svg)$/.test(url.pathname))
        ) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
      return cached || network.catch(() => cached || Response.error());
    }),
  );
});
