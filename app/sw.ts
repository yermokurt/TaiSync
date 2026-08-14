import type { SerwistGlobalConfig } from 'serwist'
import { Serwist, CacheFirst, NetworkFirst, ExpirationPlugin, CacheableResponsePlugin } from 'serwist'

declare global {
  // Serwist augments the worker scope with the generated precache manifest.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface WorkerGlobalScope extends SerwistGlobalConfig {}
}

const cacheable = new CacheableResponsePlugin({ statuses: [0, 200] })
const serwist = new Serwist({
  // Injected by Serwist at build time; its generated worker declaration is not
  // visible to the application TypeScript program.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  precacheEntries: (self as any).__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    // Structured, authenticated trip data is deliberately not cached here.
    // IndexedDB owns it, preventing a shared/stale HTTP cache from becoming a data store.
    {
      matcher: /^https:\/\/(?:[abcd]\.basemaps\.cartocdn\.com|server\.arcgisonline\.com|[abc]\.tile\.openstreetmap\.org)\/.*$/i,
      handler: new CacheFirst({ cacheName: 'map-tiles-cache', plugins: [new ExpirationPlugin({ maxEntries: 350, maxAgeSeconds: 60 * 60 * 24 * 14 }), cacheable] }),
    },
    {
      matcher: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
      handler: new CacheFirst({ cacheName: 'image-cache', plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 }), cacheable] }),
    },
    {
      // Cache only same-origin document navigations that the user has already
      // visited. Supabase REST/Auth responses are intentionally excluded; trip
      // records belong in IndexedDB, not a shared HTTP cache.
      matcher: ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin,
      handler: new NetworkFirst({ cacheName: 'app-pages-cache', networkTimeoutSeconds: 4, plugins: [new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 7 }), cacheable] }),
    },
  ],
  // `/offline` is explicitly injected into the precache manifest in
  // next.config.ts. It is a public, local shell used only if a previously
  // visited page cannot be served while offline.
  fallbacks: { entries: [{ url: '/offline', matcher({ request }) { return request.destination === 'document' } }] },
})

serwist.addEventListeners()
