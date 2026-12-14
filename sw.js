/* Service worker : l'application démarre hors ligne (fichiers de l'application seulement).
   Les appels à Supabase (autre origine) et toute requête non-GET ne passent JAMAIS par le cache.
   Pensez à changer VERSION à chaque livraison (un test vérifie qu'elle correspond à js/config.js). */
const VERSION = '3.2.5';
const CACHE = 'rv-' + VERSION + '-s030b';   /* suffixe : force le rechargement des corrections */
const FICHIERS = ['./', './index.html', './css/app.css', './manifest.webmanifest', './icons/icone-192.png', './icons/icone-512.png', './icons/apple-touch-icon.png',
  './js/noyau/outils.js', './js/noyau/config.js', './js/config-locale.js', './js/noyau/calculs.js', './js/noyau/permissions.js', './js/noyau/serveur.js', './js/noyau/serveur-v324.js', './js/noyau/donnees-demo.js', './js/noyau/stockage.js', './js/noyau/auth.js',
  './js/noyau/api.js', './js/noyau/api-supabase.js', './js/noyau/prefs.js', './js/noyau/exports.js', './js/noyau/documents.js', './js/noyau/synchro.js', './js/noyau/cadence.js', './js/noyau/codebarre.js', './js/noyau/sons.js', './js/noyau/qrcode.js', './js/ecrans/base.js', './js/ecrans/connexion.js', './js/ecrans/accueil.js', './js/ecrans/catalogue.js', './js/ecrans/ventes.js', './js/ecrans/clients.js', './js/ecrans/terrain.js', './js/ecrans/v324.js',
  './js/ecrans/lien.js', './js/ecrans/demandes.js', './js/ecrans/ordre.js', './js/ecrans/bulle.js', './js/ecrans/compte.js', './js/ecrans/dev.js', './js/ecrans/demarrage.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k.startsWith('rv-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then((c) => c || fetch(r).then((rep) => { if (rep.ok && FICHIERS.some((f) => new URL(f, self.location).pathname === u.pathname)) { const copie = rep.clone(); caches.open(CACHE).then((x) => x.put(r, copie)); } return rep; })));
});
