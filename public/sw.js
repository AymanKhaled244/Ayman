// Speichert nur die Seite selbst, damit sie ohne Netz startet. Namen und Einträge hält Firestore in einem eigenen Speicher.
// Version erhöhen, wenn sich an dieser Datei oder an den Icons etwas ändert.
const CACHE = 'helferplan-v1'
const SHELL = '/index.html'
const CONFIG = '/__/firebase/init.json'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([SHELL, '/logo.png', '/icon-192.png', '/manifest.webmanifest'])))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('helferplan-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function cacheFirst(request) {
  const hit = await caches.match(request)
  if (hit) return hit
  const response = await fetch(request)
  // Fehlt eine alte Datei, liefert Hosting wegen des Rewrites index.html mit Status 200. Die gehört nicht unter /assets/.
  const html = response.headers.get('content-type')?.includes('text/html')
  if (response.ok && !html) await (await caches.open(CACHE)).put(request, response.clone())
  return response
}

async function networkFirst(request, key) {
  try {
    const response = await fetch(request)
    if (response.ok && !response.redirected) await (await caches.open(CACHE)).put(key, response.clone())
    return response
  } catch (error) {
    const hit = await caches.match(key)
    if (hit) return hit
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname === CONFIG) event.respondWith(networkFirst(request, CONFIG))
  // Weitere Firebase-Seiten wie /__/auth/action (E-Mail bestätigen, Passwort neu setzen) bleiben unberührt.
  else if (url.pathname.startsWith('/__/')) return
  else if (request.mode === 'navigate') event.respondWith(networkFirst(request, SHELL))
  else if (url.pathname.startsWith('/assets/') || url.pathname === '/logo.png') event.respondWith(cacheFirst(request))
})
