/* Marketing Automatique — DEV-80/81 — Partie COMMUNE aux 4 Service Workers
   1. Les paquets de langues (langues/manifeste.json, langues/pack-*.json) ne sont JAMAIS servis depuis le cache de l'application :
      ils viennent toujours du réseau, sinon un nouveau dépôt sur GitHub ne serait jamais détecté (repli sur le cache si hors ligne).
   2. Notifications Web Push : le message poussé par l'Edge Function s'affiche même le logiciel fermé.
   3. Un appui sur une notification du téléphone rouvre (ou ramène au premier plan) le logiciel, puis ouvre l'écran concerné. */
self.addEventListener('fetch', function (e) {
  if (e.request.method === 'GET' && /\/langues\/(manifeste\.json|pack-[a-z]+\.json)/.test(e.request.url)) {
    e.stopImmediatePropagation();
    e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(function () { return caches.match(e.request); }));
  }
});

self.addEventListener('push', function (e) {
  var payload = {};
  try { payload = e.data ? e.data.json() : {}; }
  catch (erreur) { payload = { body: e.data ? e.data.text() : '' }; }
  var titre = payload.title || 'Marketing Automatique';
  var options = {
    body: payload.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: payload.tag || 'v80-push',
    data: { url: payload.url || './index.html', vue: (payload.payload && payload.payload.vue) || null }
  };
  e.waitUntil(self.registration.showNotification(titre, options));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var d = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (liste) {
    for (var i = 0; i < liste.length; i++) {
      if ('focus' in liste[i]) {
        if (d.vue) liste[i].postMessage({ type: 'v80-ouvrir', vue: d.vue });
        if (d.url && 'navigate' in liste[i]) liste[i].navigate(d.url);
        return liste[i].focus();
      }
    }
    return self.clients.openWindow(self.registration.scope + (d.url || './index.html'));
  }));
});
