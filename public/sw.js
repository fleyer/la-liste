// Service worker : app utilisable hors ligne. JAMAIS de cache pour les autres origines (Supabase).
//  - navigation : réseau d'abord ; chaque réponse réussie met à jour le index.html en cache (sinon le hors-ligne
//    rechargerait indéfiniment la version installée au tout premier passage) ;
//  - tous les fichiers du build (liste `precache.json` générée par vite.config.ts, y compris les écrans chargés à la demande)
//    sont mis en cache à chaque nouvelle version ; ceux d'anciennes versions sont supprimés ;
//  - autres fichiers du même domaine : « stale-while-revalidate ».
const CACHE = 'courses-shell-v2'
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png']

async function precache() {
  try {
    const res = await fetch('./precache.json', { cache: 'no-store' })
    if (!res.ok) return
    const wanted = new Set((await res.json()).map((f) => new URL(f, self.registration.scope).href))
    const cache = await caches.open(CACHE)
    await Promise.all([...wanted].map(async (url) => {
      if (!(await cache.match(url, { ignoreVary: true }))) await cache.add(url).catch(() => {})
    }))
    for (const req of await cache.keys()) {
      if (new URL(req.url).pathname.includes('/assets/') && !wanted.has(req.url)) await cache.delete(req)
    }
  } catch { /* hors ligne : on réessaiera à la prochaine navigation réussie */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(precache).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return // Supabase & co : réseau direct
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
          const copy = res.clone()
          // le index.html n'est remplacé qu'une fois les fichiers de la nouvelle version en cache
          e.waitUntil(precache().then(() => caches.open(CACHE)).then((c) => c.put('./index.html', copy)))
        }
        return res
      }).catch(() => caches.match('./index.html')),
    )
    return
  }
  // stale-while-revalidate pour les assets statiques
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreVary: true })
      const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res }).catch(() => hit)
      return hit || net
    }),
  )
})
