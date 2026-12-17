const scope = self.registration.scope;
const cachePrefix = `garden-assistant:${scope}:`;
const cacheName = `${cachePrefix}v2`;
const indexUrl = new URL('index.html', scope).href;
const shellUrls = new Set([
  'index.html',
  'manifest.webmanifest',
  'icons/garden-180.png',
  'icons/garden-192.png',
  'icons/garden-512.png',
  'src/styles.css',
  'src/theme.js',
  'src/board-client.js',
  'src/privacy.js',
  'src/temperature.js',
  'src/moisture.js',
  'src/weather-client.js',
  'src/weather.js',
  'src/board-status.js',
  'src/app.js',
  'src/install.js',
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => {
    const requests = Array.from(shellUrls, url => new Request(url, { cache: 'reload' }));
    return cache.addAll(requests);
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    const oldCaches = cacheNames.filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(oldCaches.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const hasQuery = Boolean(url.search);
  url.search = '';

  if (request.mode === 'navigate') {
    if (url.href === scope || url.href === indexUrl) {
      event.respondWith(networkFirst(request, indexUrl, !hasQuery));
    }
  } else if (shellUrls.has(url.href)) {
    // Cache-busting query strings stay on network requests. Offline copies use the base URL.
    // Board and weather requests are outside this list and always use the network.
    event.respondWith(networkFirst(request, url.href, true));
  }
});

async function networkFirst(request, cacheKey, updateCache) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw error;
  }

  if (updateCache && response.ok && !response.redirected) {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(cacheKey, response.clone());
    } catch {
      // The page can still load if the browser cannot update its offline copy.
    }
  }
  return response;
}
