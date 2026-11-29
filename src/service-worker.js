const cachePrefix = 'lexifield-app-'
const cacheName = cachePrefix + precache.revision
const scope = self.registration.scope
const shell = new URL('index.html', scope).href
const assets = new Map(
  precache.files.map(([file, integrity]) => [new URL(file, scope).href, integrity]),
)

self.addEventListener('install', (event) => {
  // Install the whole build together; a partial download keeps the current app active.
  const requests = [...assets].map(([url, integrity]) =>
    new Request(url, { cache: 'reload', integrity }),
  )
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (!url.href.startsWith(scope)) return
  const path = url.origin + url.pathname
  const appNavigation =
    request.mode === 'navigate' && (path === scope || path === shell)
  const cacheKey = appNavigation ? shell : url.href
  if (!assets.has(cacheKey)) return
  // The active worker serves HTML and assets from the same build.
  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      const cached = await cache.match(cacheKey)
      return cached || fetch(request)
    }),
  )
})
