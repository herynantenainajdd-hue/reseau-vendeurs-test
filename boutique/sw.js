importScripts('./sw-langues.js');
const CACHE = 'dev31-n3-boutique-v4.17.0-dev101';
const ASSETS = ['./', './index.html', './socle-federateur.js', './langues-auto.js', './theme-sync.js', './idees-banque.js', './idees-banque-data.js', './fonctions-600.js', './fonctions-600-data.js', './adaptateur-donnees.js', './missions-autonomes.js', './theme-dev80.css', './manifest.webmanifest'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Ne jamais mettre en cache les appels API Supabase ni les polices tierces dynamiques
  if (url.hostname.includes('supabase.co')) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res && res.status === 200 && url.origin === self.location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
