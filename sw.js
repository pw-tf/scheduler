// GitHub Pages sends max-age=600, so browsers can run a stale (or half-updated) site for 10 minutes.
// Revalidate every same-origin file on each load instead: a deploy shows up on the next refresh.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin)
    e.respondWith(fetch(e.request, { cache: 'no-cache' }));
});
