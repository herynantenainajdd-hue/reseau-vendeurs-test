/* Marketing Automatique — V3.2.5 / DEV-80 — Langues téléchargées automatiquement + notifications du téléphone
   Fichier PARTAGÉ par les 4 logiciels (source : 01-…/langues-auto.js, copié par 08-Outils/synchroniser-et-verifier.mjs).

   1. LANGUES. Trois paquets (fr, mg, en) sont publiés avec le site dans langues/, décrits par langues/manifeste.json ;
      chaque paquet porte une version (empreinte SHA-256 de son contenu). Quand l'appareil est connecté à internet,
      le logiciel compare le manifeste aux paquets installés et télécharge EN ARRIÈRE-PLAN ceux qui manquent ou qui ont
      changé (par exemple après un dépôt sur GitHub), avec une barre de progression. Les paquets sont conservés dans le
      stockage du navigateur (Cache Storage) : ils se rechargent seuls, hors ligne. Les traductions déjà incluses dans
      le logiciel restent le filet de sécurité : rien ne s'affiche en blanc pendant le téléchargement.
   2. NOTIFICATIONS. Avec l'autorisation de l'utilisateur, le téléphone affiche une notification pour la progression des
      langues et pour toute alerte de santé créée (voir v80-sante-systeme.js). Un appui sur la notification ouvre l'écran concerné.
   Réglages : « Télécharger automatiquement les langues » (activé par défaut) et « Notifications sur ce téléphone ». */
(function () {
  'use strict';
  if (window.LANGUES_AUTO) return;

  var SCRIPT = document.currentScript && document.currentScript.src, BASE;
  try { BASE = new URL('langues/', SCRIPT || location.href).href; } catch (e) { BASE = 'langues/'; }
  var CACHE = 'langues-packs-v1', LANGS = ['fr', 'mg', 'en'];
  function appCourante() {
    var b = document.body && document.body.getAttribute('data-app');
    if (b === 'n1' || b === 'n2' || b === 'n3' || b === 'n4') return b;
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('/n1/') >= 0 || p.indexOf('logiciel-1') >= 0 || window.MA323) return 'n1';
    if (p.indexOf('/boutique/') >= 0 || p.indexOf('logiciel-3') >= 0) return 'n3';
    if (p.indexOf('/livreur/') >= 0 || p.indexOf('logiciel-4') >= 0) return 'n4';
    return 'n2';
  }
  function estN1() { return appCourante() === 'n1'; }
  var BC_NAME = 'socle_dev94_lang';
  var _bc = null;
  var _acksMem = {};
  try { if (typeof BroadcastChannel === 'function') _bc = new BroadcastChannel(BC_NAME); } catch (e) { _bc = null; }
  function cacheNomApp(app) { return CACHE + '-' + (app || appCourante()); }
  function metaKeyUrl(app) { return new URL('__v94_lang_meta_' + app + '.json', BASE).href; }
  function sauverMetaCache(app, payload) {
    _acksMem[app] = payload;
    if (!('caches' in window)) return Promise.resolve(payload);
    return caches.open(cacheNomApp(app)).then(function (ca) {
      return ca.put(metaKeyUrl(app), new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }).then(function () { return payload; }).catch(function () { return payload; });
  }
  function lireMetaCache(app) {
    if (!('caches' in window)) return Promise.resolve(_acksMem[app] || null);
    return caches.open(cacheNomApp(app)).then(function (ca) {
      return ca.match(metaKeyUrl(app));
    }).then(function (res) {
      if (!res) return _acksMem[app] || null;
      return res.json().then(function (d) { _acksMem[app] = d; return d; });
    }).catch(function () { return _acksMem[app] || null; });
  }
  function publierAck(app, data) {
    var payload = Object.assign({ app: app, ts: Date.now() }, data || {});
    _acksMem[app] = payload;
    sauverMetaCache(app, payload);
    try { if (_bc) _bc.postMessage({ type: 'ack', payload: payload }); } catch (e) {}
    prevenir();
    return payload;
  }
  function lireAcks() {
    var out = {};
    ['n1', 'n2', 'n3', 'n4'].forEach(function (a) {
      if (_acksMem[a]) out[a] = _acksMem[a];
    });
    return out;
  }
  function chargerAcksCache() {
    return Promise.all(['n1', 'n2', 'n3', 'n4'].map(function (a) {
      return lireMetaCache(a);
    })).then(function () { prevenir(); return lireAcks(); });
  }
  function appliquerLangueLocale(lang) {
    if (!lang || LANGS.indexOf(lang) < 0) return;
    try { document.documentElement.setAttribute('data-langue', lang); } catch (e) {}
    try { document.documentElement.setAttribute('lang', lang); } catch (e) {}
    var app = appCourante();
    try {
      if (app === 'n2' && window.RESEAU && window.RESEAU.ui && typeof window.RESEAU.ui.appliquerLangue === 'function') {
        window.RESEAU.ui.appliquerLangue(lang);
      }
    } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent('v80-lang-cmd', { detail: { lang: lang, app: app } }));
    } catch (e) {}
  }
  function telechargerDirectPourApp(app, baseUrl, cmd) {
    var lang = (cmd.lang && LANGS.indexOf(cmd.lang) >= 0) ? cmd.lang : 'fr';
    var notifOn = !!cmd.notif;
    publierAck(app, { id: cmd.id, lang: lang, notif: notifOn, status: 'telechargement', mode: 'direct-cache' });
    if (!navigator.onLine) {
      return Promise.resolve(publierAck(app, { id: cmd.id, lang: lang, notif: notifOn, status: 'hors_ligne', detail: 'Hors ligne (aucun stockage local utilisé)' }));
    }
    return fetch(baseUrl + 'manifeste.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (m) {
      var pack = (m && m.packs && m.packs[lang]) ? m.packs[lang] : null;
      var packFile = (pack && pack.file) ? pack.file : ('pack-' + lang + '.json');
      var packUrl = baseUrl + packFile;
      return fetch(packUrl + '?t=' + Date.now(), { cache: 'no-store' }).then(function (pr) {
        if (!pr.ok) throw new Error('Pack HTTP ' + pr.status);
        return pr.text().then(function (txt) {
          var putPromise = ('caches' in window)
            ? caches.open(cacheNomApp(app)).then(function (ca) {
                return ca.put(packUrl, new Response(txt, { headers: { 'Content-Type': 'application/json' } }));
              })
            : Promise.resolve();
          return putPromise.then(function () {
            if (app === appCourante()) {
              appliquerLangueLocale(lang);
              try { if (window.TRADUCTION && typeof window.TRADUCTION.recharger === 'function') window.TRADUCTION.recharger(); } catch (e) {}
              try { if (window.RESEAU && window.RESEAU.traduction && typeof window.RESEAU.traduction.recharger === 'function') window.RESEAU.traduction.recharger(); } catch (e) {}
            }
            return publierAck(app, {
              id: cmd.id,
              lang: lang,
              notif: notifOn,
              status: 'pret',
              version: (pack && pack.version) || '1',
              bytes: txt.length,
              detail: 'Téléchargé directement dans ' + app.toUpperCase() + ' (cache ' + cacheNomApp(app) + ')'
            });
          });
        });
      });
    }).catch(function (err) {
      return publierAck(app, {
        id: cmd.id,
        lang: lang,
        notif: notifOn,
        status: 'en_attente',
        detail: 'Chemin ' + app.toUpperCase() + ' non joignable ici — se téléchargera dans ' + app.toUpperCase() + ' (' + ((err && err.message) || 'offline') + ')'
      });
    });
  }
  function executerCommandeApp(cmd) {
    if (!cmd || !cmd.id) return Promise.resolve(null);
    return telechargerDirectPourApp(appCourante(), BASE, cmd);
  }
  function commanderTout(opts) {
    var lang = (opts && opts.lang && LANGS.indexOf(opts.lang) >= 0) ? opts.lang : (document.documentElement.getAttribute('data-langue') || 'fr');
    var notifOn = opts && typeof opts.notif === 'boolean' ? opts.notif : notifActif();
    var cmd = { id: 'cmd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), lang: lang, notif: notifOn, ts: Date.now(), targets: ['n1', 'n2', 'n3', 'n4'] };
    try { if (_bc) _bc.postMessage({ type: 'cmd', payload: cmd }); } catch (e) {}
    var urls = {
      n1: BASE,
      n2: new URL('../langues/', location.href).href,
      n3: new URL('../boutique/langues/', location.href).href,
      n4: new URL('../livreur/langues/', location.href).href
    };
    return Promise.all([
      telechargerDirectPourApp('n1', urls.n1, cmd),
      telechargerDirectPourApp('n2', urls.n2, cmd),
      telechargerDirectPourApp('n3', urls.n3, cmd),
      telechargerDirectPourApp('n4', urls.n4, cmd)
    ]).then(function () {
      if (notifOn) notifier('✓ Langues & notifications', 'Paquets téléchargés directement dans N°1, N°2, N°3 et N°4 (' + lang.toUpperCase() + ').', { tag: 'v80-dispatch', vue: 'p323-pont' });
      return { cmd: cmd, acks: lireAcks() };
    });
  }
  var NOMS = { fr: 'Français', mg: 'Malagasy', en: 'English' };
  var K = { auto: 'v80_langues_auto', inst: 'v80_langues_installees', notif: 'v80_notif', verif: 'v80_langues_verif', push: 'v80_push' };
  /* Clé publique VAPID (Web Push). La clé privée reste côté serveur (Edge Function). */
  var PUSH_VAPID_PUBLIC = 'BBq24kD2POvSjFydGizrEaNKH-hqY5r-yZZILjIT_0S_7VNGxAUK7fwiZhrNw57Pe0t2N9TNubAyLG_c9UA_g5o';
  var INTERVALLE = 15 * 60 * 1000;                        /* au plus une vérification automatique toutes les 15 minutes (le manifeste pèse moins de 1 Ko) */
  var DATA = {}, abonnes = [];
  var etat = { phase: 'repos', pct: 0, courante: null, erreur: null, derniere: null, langues: {} };
  LANGS.forEach(function (l) { etat.langues[l] = { etat: 'inconnu', pct: 0, version: null, octets: 0 }; });

  /* ---------- utilitaires ---------- */
  function lire(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : v; } catch (e) { return def; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } }
  function lireJson(k, def) { try { return JSON.parse(lire(k, '')) || def; } catch (e) { return def; } }
  function T(t) { try { var R = window.RESEAU && window.RESEAU.traduction; return R && R.traduireTexte ? R.traduireTexte(t) : t; } catch (e) { return t; } }
  function ko(n) { return Math.max(1, Math.round(n / 1024)) + ' Ko'; }
  function actif() { return lire(K.auto, '1') !== '0'; }
  function prevenir() { abonnes.slice().forEach(function (f) { try { f(etat); } catch (e) { /* un abonné défaillant ne bloque rien */ } }); majBarre(); }

  /* ---------- style (barre de progression, fenêtre des réglages, bouton 🌐) ---------- */
  (function () {
    if (document.getElementById('v80l-css')) return;
    var st = document.createElement('style'); st.id = 'v80l-css';
    st.textContent = [
      '#v80l-barre{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:99999;min-width:240px;max-width:min(92vw,420px);background:var(--sf,#fff);color:var(--ink,#0E1613);border:1px solid var(--line,#D2D9D1);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:10px 14px;font:600 .84rem/1.3 system-ui,sans-serif}',
      '#v80l-barre .v80l-fil{margin-top:7px;height:6px;border-radius:99px;background:var(--line2,#E5EAE2);overflow:hidden}',
      '#v80l-barre .v80l-fil i{display:block;height:100%;width:0;border-radius:99px;background:var(--ac,var(--blue,#1560e8));transition:width .25s ease}',
      '.v80l-bouton{appearance:none;border:1px solid var(--line,#D2D9D1);background:var(--sf,#fff);color:inherit;border-radius:50%;width:38px;height:38px;font-size:1.05rem;line-height:1;cursor:pointer;flex:0 0 auto;margin:0 4px}',
      '#v80l-fond{position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:0}',
      '#v80l-fond .v80l-fen{width:min(560px,100%);max-height:88vh;overflow:auto;background:var(--sf,#fff);color:var(--ink,#0E1613);border-radius:18px 18px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.25)}',
      '@media (min-width:700px){#v80l-fond{align-items:center}#v80l-fond .v80l-fen{border-radius:18px}}',
      '.v80l-panel h3{margin:0 0 6px;font-size:1.05rem}',
      '.v80l-row{display:flex;gap:10px;align-items:flex-start;margin:12px 0 4px;font-weight:700;font-size:.92rem}',
      '.v80l-row input{width:20px;height:20px;margin:1px 0 0;flex:0 0 auto}',
      '.v80l-note{margin:2px 0 8px 30px;font-size:.8rem;line-height:1.4;color:var(--mut,#5C6A63)}',
      '.v80l-liste{list-style:none;margin:12px 0;padding:0;display:grid;gap:8px}',
      '.v80l-liste li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--line,#D2D9D1);border-radius:12px;font-size:.9rem}',
      '.v80l-liste small{display:block;color:var(--mut,#5C6A63);font-weight:500;font-size:.74rem}',
      '.v80l-chip{padding:3px 9px;border-radius:99px;font-size:.72rem;font-weight:800;white-space:nowrap;background:var(--ot-soft,#E7EBE6);color:var(--ot,#5C6A63)}',
      '.v80l-chip.ok{background:var(--ac-soft,#DDEAE2);color:var(--ac2,#0A5540)}.v80l-chip.cours{background:var(--warn-soft,#F8EBD2);color:var(--warn,#9C6209)}.v80l-chip.ko{background:var(--bad-soft,#F6DDD8);color:var(--bad,#A93A2E)}',
      '.v80l-btn{appearance:none;border:1px solid var(--ac,var(--blue,#1560e8));background:transparent;color:var(--ac,var(--blue,#1560e8));border-radius:99px;padding:8px 14px;font:700 .85rem system-ui,sans-serif;cursor:pointer;margin:4px 6px 4px 0}',
      '.v80l-btn.plein{background:var(--ac,var(--blue,#1560e8));color:#fff}',
      '@media (prefers-reduced-motion:reduce){#v80l-barre .v80l-fil i{transition:none}}'
    ].join('');
    document.head.appendChild(st);
  })();

  /* ---------- notifications du téléphone ---------- */
  function permission() { return ('Notification' in window) ? Notification.permission : 'indisponible'; }
  function notifActif() { return lire(K.notif, '1') !== '0' && permission() === 'granted'; }
  function demanderPermission() {
    if (!('Notification' in window)) return Promise.resolve('indisponible');
    return Promise.resolve(Notification.requestPermission()).then(function (p) { if (p === 'granted') ecrire(K.notif, '1'); prevenir(); return p; });
  }
  function icone() { var l = document.querySelector('link[rel="icon"],link[rel="apple-touch-icon"]'); return l && l.href ? l.href : undefined; }
  /* titre et corps sont écrits en français : ils sont traduits dans la langue choisie (dictionnaire + motifs). */
  function notifier(titre, corps, opt) {
    opt = opt || {};
    if (!notifActif()) return Promise.resolve(false);
    var o = { body: T(corps), tag: opt.tag || 'v80', renotify: !!opt.renotify, silent: !!opt.silencieux, icon: icone(), badge: icone(), data: { vue: opt.vue || null, url: location.href } };
    if (!opt.silencieux) o.vibrate = [120, 60, 120];
    var t = T(titre);
    function direct() { try { new Notification(t, o); return true; } catch (e) { return false; } }
    if (!(navigator.serviceWorker && navigator.serviceWorker.getRegistration)) return Promise.resolve(direct());
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.showNotification) return reg.showNotification(t, o).then(function () { return true; });
      return direct();
    }).catch(function () { return direct(); });
  }

  /* ---------- Web Push (notifications même logiciel fermé) ---------- */
  var PUSH_I18N = {
    fr: {
      pushTitle: 'Notifications en temps réel (même logiciel fermé)',
      pushNote: 'Reçoit les nouvelles commandes, alertes et mises à jour sur ce téléphone, même quand l’application est fermée. Nécessite une connexion internet.',
      pushOn: 'Activer les notifications push', pushOff: 'Désactiver les notifications push',
      pushTest: 'Tester les notifications push', pushOk: '✓ Notifications push activées.',
      pushOff2: 'Notifications push désactivées.', pushUnsupported: 'Push Web non pris en charge sur cet appareil.',
      pushErr: 'Impossible d’activer le push : '
    },
    mg: {
      pushTitle: 'Fampandrenesana an-tserasera (naakatody ny rindrambaiko)',
      pushNote: 'Mahazo ny baiko vaovao, fampandrenesana vaovao ary vaovao amin’ity finday ity, naakatody aza ny fampiharana. Mila Internet.',
      pushOn: 'Ampidiro ny fampandrenesana push', pushOff: 'Atsaharo ny fampandrenesana push',
      pushTest: 'Andramo ny fampandrenesana push', pushOk: '✓ Nalefa ny fampandrenesana push.',
      pushOff2: 'Natsahatra ny fampandrenesana push.', pushUnsupported: 'Tsy zahana ny Push Web amin’ity fitaovana ity.',
      pushErr: 'Tsy azo nampidirina ny push : '
    },
    en: {
      pushTitle: 'Real-time notifications (even when the app is closed)',
      pushNote: 'Receive new orders, alerts and updates on this phone even when the app is closed. An internet connection is required.',
      pushOn: 'Turn on push notifications', pushOff: 'Turn off push notifications',
      pushTest: 'Test push notifications', pushOk: '✓ Push notifications enabled.',
      pushOff2: 'Push notifications disabled.', pushUnsupported: 'Web Push is not supported on this device.',
      pushErr: 'Could not enable push: '
    }
  };
  function langCourante() {
    var l = (document.documentElement.getAttribute('data-langue') || lire('n4_lang', '') || lire('socle_dev31_lang', '') || 'fr');
    return PUSH_I18N[l] ? l : 'fr';
  }
  function Pt(k) { var l = langCourante(); return (PUSH_I18N[l] && PUSH_I18N[l][k]) || PUSH_I18N.fr[k] || k; }
  function pushDisponible() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function pushApp() {
    try {
      if (window.RESEAU && window.RESEAU.config && /vendeur|reseau|n°2/i.test(RESEAU.config.nomLogiciel || '')) return 'N2';
    } catch (e) { }
    var t = document.title || '';
    if (/livreur|n°4/i.test(t)) return 'N4';
    if (/boutique|ma boutique/i.test(t)) return 'N3';
    return 'N1';
  }
  function pushConfig() {
    var SF = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel) || {};
    var url = '', anon = '';
    try { if (window.RESEAU && RESEAU.config && RESEAU.config.supabase) { url = RESEAU.config.supabase.url; anon = RESEAU.config.supabase.clePublique; } } catch (e) { }
    if (!url && window.CFG) { url = window.CFG.supabaseUrl; anon = window.CFG.supabaseAnonKey; }
    if (!url) { url = SF.url || ''; anon = SF.clePublique || ''; }
    return { url: String(url || '').replace(/\/+$/, ''), anon: anon || '' };
  }
  function pushRpc(fn, body) {
    var c = pushConfig();
    if (!c.url) return Promise.reject(new Error('réseau non configuré'));
    return fetch(c.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: c.anon, Authorization: 'Bearer ' + c.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.message) || fn + ' ' + r.status); return j; }); });
  }
  function b64urlToArr(s) {
    var pad = '='.repeat((4 - (s.length % 4)) % 4);
    var bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
  }
  function pushSauvegarder(sub) {
    var keys = (sub && sub.keys) || {};
    var plateforme = '';
    try { var SF = window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.detecterProfilAppareil; if (SF) { var p = SF(); plateforme = (p && p.type) || String(p || ''); } } catch (e) { }
    return pushRpc('push_subscription_save', {
      p_workspace: null,
      p_payload: { endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth, app: pushApp(), lang: langCourante(), plateforme: plateforme }
    });
  }
  function pushAbonner() {
    if (!pushDisponible()) return Promise.resolve({ ok: false, raison: 'indisponible' });
    return Promise.resolve(Notification.requestPermission()).then(function (perm) {
      if (perm !== 'granted') return { ok: false, raison: 'permission' };
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (existante) {
          var promesse = existante ? Promise.resolve(existante)
            : reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToArr(PUSH_VAPID_PUBLIC) });
          return promesse.then(function (sub) {
            if (!sub) throw new Error('subscription introuvable');
            return pushSauvegarder(sub).then(function () { ecrire(K.push, '1'); return { ok: true, sub: sub }; });
          });
        });
      });
    });
  }
  function pushDesabonner() {
    if (!('serviceWorker' in navigator)) return Promise.resolve({ ok: true });
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) { ecrire(K.push, '0'); return { ok: true }; }
      var ep = sub.endpoint;
      return pushRpc('push_subscription_delete', { p_endpoint: ep }).catch(function () { /* hors ligne : on désabonne quand même localement */ }).then(function () {
        return sub.unsubscribe();
      }).then(function () { ecrire(K.push, '0'); return { ok: true }; });
    });
  }
  function pushEtat() { return { disponible: pushDisponible(), abonne: lire(K.push, '0') === '1', permission: permission() }; }
  function pushRafraichir() {
    /* Au démarrage, si le push était actif, on remet à jour la dernière présence côté serveur. */
    if (lire(K.push, '0') !== '1' || !pushDisponible()) return Promise.resolve(false);
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (sub) return pushSauvegarder(sub).then(function () { return true; }).catch(function () { return false; });
      ecrire(K.push, '0'); return false;
    }).catch(function () { return false; });
  }

  /* ---------- application des paquets au moteur de traduction ---------- */
  function appliquer() {
    var SF = window.SOCLE_FEDERATEUR; if (!SF) return false;
    var d = { fr: {}, mg: {}, en: {} }, msg = { fr: {}, mg: {}, en: {}, prefixes: [] }, pre = {}, pt = {}, pat = [], tous = false;
    LANGS.forEach(function (l) { if (DATA[l]) { tous = true; d[l] = DATA[l].entries || {}; } });
    if (!tous) return false;
    ['mg', 'en'].forEach(function (l) {
      var p = DATA[l]; if (!p) return;
      msg[l] = p.msg || {};
      (p.prefixes || []).forEach(function (x) { (pre[x.fr] = pre[x.fr] || { fr: x.fr })[l] = x.t; });
      (p.pat || []).forEach(function (x) { (pt[x.re] = pt[x.re] || { re: x.re })[l] = x.t; });
    });
    Object.keys(pre).forEach(function (k) { msg.prefixes.push(pre[k]); });
    Object.keys(pt).forEach(function (k) { pat.push(pt[k]); });
    SF.i18nDev99 = d; SF.i18nMsgDev99 = msg; SF.i18nPatDev99 = pat;      /* ordre 101 : passe après tous les dictionnaires inclus */
    try { var R = window.RESEAU && window.RESEAU.traduction; if (R && R.recharger) R.recharger(); } catch (e) { /* le moteur reprendra au prochain passage */ }
    return true;
  }

  /* ---------- paquets déjà installés (relus au démarrage, même hors ligne) ---------- */
  function chargerInstalles() {
    var inst = lireJson(K.inst, {});
    if (!window.caches) return Promise.resolve();
    return caches.open(CACHE).then(function (c) {
      return Promise.all(LANGS.map(function (l) {
        var v = inst[l]; if (!v) return null;
        return c.match(BASE + 'pack-' + l + '.json?v=' + v).then(function (r) {
          if (!r) { delete inst[l]; return null; }
          return r.json().then(function (j) { DATA[l] = j; etat.langues[l].etat = 'a_jour'; etat.langues[l].version = v; });
        }).catch(function () { delete inst[l]; });
      }));
    }).then(function () { ecrire(K.inst, JSON.stringify(inst)); if (Object.keys(DATA).length) { appliquer(); } prevenir(); }).catch(function () { /* stockage indisponible : les traductions incluses suffisent */ });
  }

  /* ---------- barre de progression ---------- */
  var barre = null, masquer = 0;
  function majBarre() {
    var vis = etat.phase === 'telechargement' || etat.phase === 'termine' || etat.phase === 'erreur';
    if (!vis) { if (barre) { barre.remove(); barre = null; } return; }
    if (!barre) { barre = document.createElement('div'); barre.id = 'v80l-barre'; barre.setAttribute('role', 'status'); barre.setAttribute('aria-live', 'polite'); document.body.appendChild(barre); }
    var titre = etat.phase === 'telechargement' ? '🌐 Téléchargement des langues' : (etat.phase === 'termine' ? '✓ Langues à jour' : '⚠ Langues : téléchargement interrompu');
    var detail = etat.phase === 'telechargement' && etat.courante ? ('<b>' + NOMS[etat.courante] + '</b> <span>' + Math.round(etat.langues[etat.courante].pct) + ' %</span>') : '';
    barre.innerHTML = '<div><span>' + titre + '</span>' + (detail ? ' · ' + detail : '') + '</div><div class="v80l-fil"><i style="width:' + Math.round(etat.phase === 'erreur' ? etat.pct : (etat.phase === 'termine' ? 100 : etat.pct)) + '%"></i></div>';
    clearTimeout(masquer);
    if (etat.phase !== 'telechargement') masquer = setTimeout(function () { if (etat.phase !== 'telechargement') { etat.phase = 'repos'; prevenir(); } }, etat.phase === 'erreur' ? 6000 : 3500);
  }

  /* ---------- téléchargement ---------- */
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function telecharger(l, meta, global) {
    etat.courante = l; etat.langues[l].etat = 'telechargement'; etat.langues[l].pct = 0; prevenir();
    return fetch(BASE + meta.file + '?v=' + meta.version, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var total = Number(r.headers.get('Content-Length')) || meta.bytes, recu = 0, morceaux = [];
      function ajoute(n) { recu += n; global.recu += n; etat.langues[l].pct = Math.min(99, 100 * recu / total); etat.pct = Math.min(99, 100 * global.recu / global.total); prevenir(); notifierAvancement(); }
      if (r.body && r.body.getReader) {
        var lecteur = r.body.getReader();
        return (function suite() { return lecteur.read().then(function (x) { if (x.done) return; morceaux.push(x.value); ajoute(x.value.length); return suite(); }); })().then(function () { return new Blob(morceaux); });
      }
      return r.blob().then(function (b) { ajoute(b.size); return b; });
    }).then(function (blob) {
      return blob.arrayBuffer().then(function (buf) {
        var verif = (window.crypto && crypto.subtle) ? crypto.subtle.digest('SHA-256', buf).then(function (h) { if (hex(h).slice(0, 12) !== meta.version) throw new Error('paquet corrompu'); }) : Promise.resolve();
        return verif.then(function () {
          var json = JSON.parse(new TextDecoder().decode(buf));
          return (window.caches ? caches.open(CACHE).then(function (c) {
            return c.keys().then(function (cles) { return Promise.all(cles.filter(function (k) { return k.url.indexOf('pack-' + l + '.json') > -1; }).map(function (k) { return c.delete(k); })); })
              .then(function () { return c.put(BASE + meta.file + '?v=' + meta.version, new Response(blob, { headers: { 'Content-Type': 'application/json' } })); });
          }) : Promise.resolve()).then(function () {
            DATA[l] = json;
            var inst = lireJson(K.inst, {}); inst[l] = meta.version; ecrire(K.inst, JSON.stringify(inst));
            etat.langues[l].etat = 'a_jour'; etat.langues[l].pct = 100; etat.langues[l].version = meta.version; etat.langues[l].octets = meta.bytes;
            appliquer(); prevenir();
          });
        });
      });
    });
  }
  var dernierPalier = -1;
  function notifierAvancement() {
    var palier = Math.floor(etat.pct / 25);
    if (palier <= dernierPalier || etat.phase !== 'telechargement') return;
    dernierPalier = palier;
    notifier('🌐 Téléchargement des langues', NOMS[etat.courante] + ' ' + Math.round(etat.pct) + ' %', { tag: 'v80-langues', silencieux: true, vue: 'v80-langues' });
  }
  var enCours = null;
  function verifier(force) {
    if (enCours) return enCours;
    if (!force && !actif()) return Promise.resolve(etat);
    if (!navigator.onLine) { etat.phase = 'hors_ligne'; prevenir(); return Promise.resolve(etat); }
    if (!force && Date.now() - Number(lire(K.verif, '0')) < INTERVALLE) return Promise.resolve(etat);
    etat.phase = 'verification'; etat.erreur = null; prevenir();
    enCours = fetch(BASE + 'manifeste.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('manifeste HTTP ' + r.status);
      return r.json();
    }).then(function (m) {
      var inst = lireJson(K.inst, {}), packs = m.packs || {};
      var liste = LANGS.filter(function (l) { return packs[l] && inst[l] !== packs[l].version; });
      LANGS.forEach(function (l) { if (packs[l]) { etat.langues[l].octets = packs[l].bytes; if (liste.indexOf(l) < 0) { etat.langues[l].etat = 'a_jour'; etat.langues[l].version = packs[l].version; } else etat.langues[l].etat = 'attente'; } });
      ecrire(K.verif, String(Date.now())); etat.derniere = new Date();
      if (!liste.length) { etat.phase = force ? 'termine' : 'repos'; if (force) etat.pct = 100; return; }
      var global = { total: liste.reduce(function (s, l) { return s + (packs[l].bytes || 0); }, 0) || 1, recu: 0 };
      etat.phase = 'telechargement'; etat.pct = 0; dernierPalier = -1; prevenir();
      notifier('🌐 Téléchargement des langues', liste.map(function (l) { return NOMS[l]; }).join(', '), { tag: 'v80-langues', silencieux: true, vue: 'v80-langues' });
      return liste.reduce(function (p, l) { return p.then(function () { return telecharger(l, packs[l], global); }); }, Promise.resolve()).then(function () {
        etat.phase = 'termine'; etat.pct = 100; etat.courante = null; prevenir();
        notifier('✓ Langues à jour', liste.map(function (l) { return NOMS[l]; }).join(', '), { tag: 'v80-langues', silencieux: false, renotify: true, vue: 'v80-langues' });
      });
    }).catch(function (e) {
      etat.phase = 'erreur'; etat.erreur = (e && e.message) || String(e);
      LANGS.forEach(function (l) { if (etat.langues[l].etat === 'telechargement' || etat.langues[l].etat === 'attente') etat.langues[l].etat = 'erreur'; });
      prevenir();
    }).then(function () { enCours = null; return etat; });
    return enCours;
  }

  /* ---------- fenêtre / panneau des réglages ---------- */
  var LIB = { a_jour: ['À jour', 'ok'], telechargement: ['Téléchargement…', 'cours'], attente: ['En attente', 'cours'], erreur: ['Erreur', 'ko'], inconnu: ['Pas encore vérifié', ''] };
  function panneauHTML() {
    var p = permission();
    var lignes = LANGS.map(function (l) {
      var x = etat.langues[l], lib = LIB[x.etat] || LIB.inconnu, pct = x.etat === 'telechargement' ? ' <span>' + Math.round(x.pct) + ' %</span>' : '';
      return '<li><div><b>' + NOMS[l] + '</b><small>' + (x.version ? '<span>Version</span> ' + x.version + (x.octets ? ' · ' + ko(x.octets) : '') : '<span>Version incluse dans le logiciel</span>') + '</small></div><span class="v80l-chip ' + lib[1] + '"><span>' + lib[0] + '</span>' + pct + '</span></li>';
    }).join('');
    var permLib = p === 'granted' ? 'Autorisées' : (p === 'denied' ? 'Refusées par le navigateur' : (p === 'default' ? 'Pas encore demandées' : 'Non prises en charge sur cet appareil'));
    return '<div class="v80l-panel"><h3>🌐 Langues et notifications</h3>' +
      '<label class="v80l-row"><input type="checkbox" data-v80l="auto"' + (actif() ? ' checked' : '') + '><span>Télécharger automatiquement les langues en arrière-plan</span></label>' +
      '<p class="v80l-note">À chaque nouvelle version déposée sur GitHub, les langues nouvelles ou modifiées (Français, Malagasy, English) se téléchargent toutes seules quand l’appareil est connecté à internet. Une barre de progression s’affiche, sans bloquer le logiciel.</p>' +
      '<ul class="v80l-liste">' + lignes + '</ul>' +
      '<button type="button" class="v80l-btn plein" data-v80l="verifier"' + (etat.phase === 'telechargement' || etat.phase === 'verification' ? ' disabled' : '') + '>Vérifier maintenant</button>' +
      (etat.erreur ? '<p class="v80l-note">' + String(etat.erreur).replace(/[<>&]/g, '') + '</p>' : '') +
      '<label class="v80l-row"><input type="checkbox" data-v80l="notif"' + (notifActif() ? ' checked' : '') + (p === 'indisponible' ? ' disabled' : '') + '><span>Notifications sur ce téléphone</span></label>' +
      '<p class="v80l-note"><span>Progression des langues et alertes de santé du système. Autorisation :</span> <b>' + permLib + '</b></p>' +
      (p === 'default' ? '<button type="button" class="v80l-btn" data-v80l="permission">Autoriser les notifications</button>' : '') +
      (p === 'granted' ? '<button type="button" class="v80l-btn" data-v80l="test">Envoyer une notification d’essai</button>' : '') +
      pushHtml() +
      '</div>';
  }
  function pushHtml() {
    if (!pushDisponible()) return '<p class="v80l-note">' + Pt('pushUnsupported') + '</p>';
    var st = pushEtat();
    return '<label class="v80l-row"><input type="checkbox" data-v80l="push"' + (st.abonne ? ' checked' : '') + '><span>' + Pt('pushTitle') + '</span></label>' +
      '<p class="v80l-note">' + Pt('pushNote') + '</p>' +
      (st.abonne
        ? '<button type="button" class="v80l-btn" data-v80l="push-off">' + Pt('pushOff') + '</button>' +
          '<button type="button" class="v80l-btn plein" data-v80l="push-test">' + Pt('pushTest') + '</button>'
        : '<button type="button" class="v80l-btn plein" data-v80l="push-on">' + Pt('pushOn') + '</button>');
  }
  var fond = null;
  function ouvrir() {
    if (!estN1()) return;
    if (fond) return;
    fond = document.createElement('div'); fond.id = 'v80l-fond'; fond.setAttribute('role', 'dialog'); fond.setAttribute('aria-modal', 'true');
    fond.innerHTML = '<div class="v80l-fen"><div data-v80l-corps></div><button type="button" class="v80l-btn" data-v80l="fermer">Fermer</button></div>';
    document.body.appendChild(fond); rendreModal();
    var b = fond.querySelector('[data-v80l=fermer]'); if (b) b.focus();
  }
  function fermer() { if (fond) { fond.remove(); fond = null; } }
  function rendreModal() { if (!fond) return; var c = fond.querySelector('[data-v80l-corps]'); if (c) c.innerHTML = panneauHTML(); }
  abonnes.push(rendreModal);

  window.addEventListener('click', function (ev) {
    if (fond && ev.target === fond) { fermer(); return; }
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-v80l]') : null; if (!b) return;
    var a = b.getAttribute('data-v80l');
    if (a === 'ouvrir') { ev.preventDefault(); ouvrir(); }
    else if (a === 'fermer') fermer();
    else if (a === 'verifier') verifier(true);
    else if (a === 'permission') demanderPermission();
    else if (a === 'test') notifier('✓ Notifications activées', 'Vous recevrez ici la progression des langues et les alertes de santé.', { tag: 'v80-essai', vue: 'v80-langues' });
    else if (a === 'push-on') pushAbonner().then(function (r) {
      if (r && r.ok) { notifier('✓ Push', Pt('pushOk'), { tag: 'v80-push', vue: 'v80-langues' }); pousserTest(); }
      else notifier('⚠ Push', Pt('pushErr') + ((r && r.raison) || ''), { tag: 'v80-push' });
      rendreModal();
    }).catch(function (e) { notifier('⚠ Push', Pt('pushErr') + (e && e.message ? e.message : ''), { tag: 'v80-push' }); rendreModal(); });
    else if (a === 'push-off') pushDesabonner().then(function () { notifier('✓ Push', Pt('pushOff2'), { tag: 'v80-push' }); rendreModal(); });
    else if (a === 'push-test') pushAbonner().then(function () { pousserTest(); }).catch(function () { notifier('⚠ Push', Pt('pushUnsupported'), { tag: 'v80-push' }); });
  });
  function pousserTest() {
    /* Dépose une notification de test dans la file serveur (l'Edge Function l'envoie). */
    pushRpc('notify_app', { p_app: pushApp(), p_title: '✓ Test push', p_body: Pt('pushOk'), p_payload: { url: location.href }, p_audience: 'ALL' }).catch(function () { /* Edge Function pas encore déployée : repli local */ });
    notifier('✓ Test push', Pt('pushOk'), { tag: 'v80-push-test', vue: 'v80-langues' });
  }
  window.addEventListener('change', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-v80l]') : null; if (!b) return;
    var a = b.getAttribute('data-v80l');
    if (a === 'auto') { ecrire(K.auto, b.checked ? '1' : '0'); if (b.checked) verifier(true); prevenir(); }
    if (a === 'notif') {
      if (b.checked) { ecrire(K.notif, '1'); if (permission() === 'default') demanderPermission(); } else ecrire(K.notif, '0');
      prevenir();
    }
    if (a === 'push') {
      if (b.checked) pushAbonner().then(function (r) { if (!(r && r.ok)) b.checked = false; rendreModal(); }).catch(function () { b.checked = false; rendreModal(); });
      else pushDesabonner().then(function () { rendreModal(); });
    }
  });
  window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fermer(); });

  /* ---------- bouton 🌐 près du sélecteur de langue (logiciels N°2, N°3, N°4) ---------- */
  function monterBouton() {
    if (!estN1()) {
      var oldB = document.getElementById('v80l-btn');
      if (oldB) oldB.remove();
      return true;
    }
    if (document.getElementById('v80l-btn')) return true;
    var cible = document.getElementById('langSel'), n2 = document.getElementById('b-theme'), ref = cible || n2; if (!ref || !ref.parentNode) return false;
    var b = document.createElement('button'); b.id = 'v80l-btn'; b.type = 'button'; b.className = 'v80l-bouton'; b.setAttribute('data-v80l', 'ouvrir');
    b.title = 'Langues et notifications'; b.setAttribute('aria-label', 'Langues et notifications'); b.textContent = '🌐';
    ref.parentNode.insertBefore(b, cible ? cible.nextSibling : n2);
    return true;
  }

  /* ---------- ouverture d'un écran depuis une notification ---------- */
  function ouvrirVue(v) { try { if (v && window.MA323 && window.MA323.go) window.MA323.go(v); } catch (e) { /* écran absent de ce logiciel */ } }
  if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'v80-ouvrir') ouvrirVue(e.data.vue); });
  (function () { var m = /[?&]ouvrir=([\w-]+)/.exec(location.search); if (m) { setTimeout(function () { ouvrirVue(m[1]); try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignoré */ } }, 1500); } })();

  /* ---------- démarrage ---------- */
  window.LANGUES_AUTO = {
    etat: function () { return etat; }, verifier: verifier, actif: actif, activer: function (v) { ecrire(K.auto, v ? '1' : '0'); prevenir(); },
    panneauHTML: panneauHTML, abonner: function (f) { abonnes.push(f); }, ouvrir: ouvrir, fermer: fermer,
    notifier: notifier, permission: permission, demanderPermission: demanderPermission, notifActif: notifActif,
    installees: function () { return lireJson(K.inst, {}); },
    commanderTout: commanderTout, lireAcks: lireAcks, chargerAcksCache: chargerAcksCache, estN1: estN1, appCourante: appCourante,
    executerCommandeApp: executerCommandeApp,
    push: { abonner: pushAbonner, desabonner: pushDesabonner, etat: pushEtat, rafraichir: pushRafraichir }
  };
  window.V80_NOTIF = { notifier: notifier, permission: permission, actif: notifActif, demander: demanderPermission };
  window.V80_PUSH = { abonner: pushAbonner, desabonner: pushDesabonner, etat: pushEtat };
  function demarrer() {
    chargerInstalles().then(function () { setTimeout(function () { verifier(false); }, 3000); });
    window.addEventListener('online', function () { setTimeout(function () { verifier(false); pushRafraichir(); }, 2000); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) verifier(false); });
    chargerAcksCache().then(function () {
      var myAck = _acksMem[appCourante()];
      if (!estN1() && myAck && myAck.lang) appliquerLangueLocale(myAck.lang);
    });
    if (_bc) {
      _bc.addEventListener('message', function (ev) {
        if (!ev || !ev.data) return;
        if (ev.data.type === 'cmd' && !estN1()) executerCommandeApp(ev.data.payload);
        if (ev.data.type === 'ack' && ev.data.payload && ev.data.payload.app) {
          _acksMem[ev.data.payload.app] = ev.data.payload;
          prevenir();
        }
      });
    }
    if (estN1()) pushRafraichir();
    if (estN1()) [300, 1200, 3000, 6000].forEach(function (ms) { setTimeout(monterBouton, ms); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
