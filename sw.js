importScripts('./sw-langues.js');
/* Service worker : stratégie Network-First pour toujours servir la dernière version,
   avec repli hors ligne sur les fichiers de l'application uniquement.
   Les appels à Supabase (autre origine) et toute requête non-GET ne passent JAMAIS par le cache.
   Pensez à changer VERSION à chaque livraison (un test vérifie qu'elle correspond à js/config.js). */
const VERSION = '3.2.5';
const CACHE = 'rv-' + VERSION + '-messages-n2-dev101';
const FICHIERS = ['./', './index.html', './css/app.css', './theme-dev80.css', './manifest.webmanifest', './icons/icone-192.png', './icons/icone-512.png', './icons/apple-touch-icon.png',
  './js/noyau/outils.js', './js/noyau/socle-federateur.js', './js/noyau/config.js', './js/config-locale.js', './js/noyau/calculs.js', './js/noyau/permissions.js', './js/noyau/serveur.js', './js/noyau/serveur-v324.js', './js/noyau/donnees-demo.js', './js/noyau/stockage.js', './js/noyau/auth.js',
  './js/noyau/langues-auto.js', './js/noyau/theme-sync.js', './js/noyau/idees-banque.js', './js/noyau/idees-banque-data.js', './js/noyau/fonctions-600.js', './js/noyau/fonctions-600-data.js', './js/noyau/adaptateur-donnees.js', './js/noyau/missions-autonomes.js', './js/noyau/api.js', './js/noyau/api-supabase.js', './js/noyau/prefs.js', './js/noyau/exports.js', './js/noyau/documents.js', './js/noyau/synchro.js', './js/noyau/cadence.js', './js/noyau/codebarre.js', './js/noyau/sons.js', './js/noyau/qrcode.js', './js/noyau/traduction.js', './js/noyau/messages-n2.js', './js/noyau/i18n-n34.js', './js/ecrans/base.js', './js/ecrans/connexion.js', './js/ecrans/accueil.js', './js/ecrans/catalogue.js', './js/ecrans/ventes.js', './js/ecrans/clients.js', './js/ecrans/terrain.js', './js/ecrans/v324.js',
  './js/ecrans/lien.js', './js/ecrans/demandes.js', './js/ecrans/ordre.js', './js/ecrans/bulle.js', './js/ecrans/compte.js', './js/ecrans/dev.js', './js/ecrans/demarrage.js'];

const FICHIERS_SET = new Set(FICHIERS.map((f) => new URL(f, self.location).pathname));

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(FICHIERS.map((f) => fetch(f, { cache: 'reload' }).then((rep) => (rep.ok ? c.put(f, rep) : null)).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith('rv-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (u.hostname.endsWith('supabase.co') || u.pathname.startsWith('/rest/') || u.pathname.startsWith('/auth/')) return;

  e.respondWith(
    fetch(r)
      .then((rep) => {
        if (rep && rep.ok && FICHIERS_SET.has(u.pathname)) {
          const copie = rep.clone();
          caches.open(CACHE).then((x) => x.put(r, copie)).catch(() => {});
        }
        return rep;
      })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((c) => c || (r.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
