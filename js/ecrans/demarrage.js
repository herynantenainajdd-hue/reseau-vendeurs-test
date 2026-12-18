/* DÉMARRAGE — événements généraux (clics, saisies, clavier, historique, connexion réseau), erreurs inattendues, service worker. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, CFG = R.config, J = R.journal, P = R.prefs, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS, INPUTS = U.INPUTS, CHANGES = U.CHANGES;

  Object.assign(ACTIONS, {
    aller: function (el) { if (el.dataset.vue === 'plus') return U.ouvrirPlus(); U.aller(el.dataset.vue, el.dataset.id); },
    retour: function () { if (etat.hist > 0) history.back(); else { var r = etat.retour || { vue: 'ventes' }; U.aller(r.vue, r.param); } },
    plus: function () { U.ouvrirPlus(); },
    'fermer-feuille': function () { $('#feuille').classList.add('cache'); },
    filtre: function (el) { etat.f[el.dataset.k] = el.dataset.v; etat.limite = {}; U.rendre(); },
    'plus-liste': function (el) { etat.limite[el.dataset.k] = (etat.limite[el.dataset.k] || 30) + 30; U.rendre(); },
    'modale-oui': function () { if (etat.modale) etat.modale(true); }, 'modale-non': function () { if (etat.modale) etat.modale(false); },
    reessayer: function () { U.rendre(); },
    rafraichir: function (el) {
      if (el) el.disabled = true;
      var fin = function (ok) {
        if (el) el.disabled = false;
        U.rendre();
        U.toast(ok ? 'Données actualisées.' : 'Écran actualisé.', 'info');
      };
      if (CFG.mode === 'supabase' && navigator.onLine !== false) {
        if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.synchroniserParametresDepuisSupabase && R.api && R.api.rpc) {
          var _ws = (R.etat && R.etat.workspace_id) || CFG.workspace_id || '';
          if (_ws) window.SOCLE_FEDERATEUR.synchroniserParametresDepuisSupabase(function (n, b) { return R.api.rpc(n, b); }, _ws).catch(function () {});
        }
        Promise.resolve(U.traiterFile ? U.traiterFile(true) : null)
          .then(function () { return U.chargerCatalogue ? U.chargerCatalogue().catch(function () {}) : null; })
          .then(function () { fin(true); }, function () { fin(false); });
      } else {
        fin(false);
      }
    },
    'fermer-bandeau': function () { $('#bandeau').classList.add('cache'); try { sessionStorage.setItem('rv-bandeau-ferme', '1'); } catch (e) { /* ignoré */ } }
  });
  Object.assign(INPUTS, { f: function (el) { etat.f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; etat.limite = {}; clearTimeout(INPUTS.t); INPUTS.t = setTimeout(U.rendre, 220); } });
  Object.assign(CHANGES, { f: function (el) { etat.f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; U.rendre(); } });

  function verifierInactivite() { if (etat.token && !etat.verrou && Date.now() - etat.activite > ((etat.prefs && etat.prefs.verrouillage) || CFG.verrouillageInactiviteSec) * 1000) U.verrouiller(); }
  U.notifier = function (m) { U.toast(m, 'info'); };

  U.demarrer = function () {
    if (CFG.mode !== 'supabase') R.stockage.metier.charger();
    R.stockage.auth.charger();
    document.addEventListener('click', function (e) { var el = e.target.closest('[data-act]'); if (!el || el.disabled) return; U.activite(); var f = ACTIONS[el.dataset.act]; if (f) f(el, e); });
    document.addEventListener('input', function (e) { U.activite(); var el = e.target.closest('[data-in]'); if (el && INPUTS[el.dataset.in]) INPUTS[el.dataset.in](el, e); });
    document.addEventListener('change', function (e) { U.activite(); var el = e.target.closest('[data-ch]'); if (el && CHANGES[el.dataset.ch]) CHANGES[el.dataset.ch](el, e); });
    document.addEventListener('keydown', function (e) {
      U.activite(); if (e.key === 'Escape' && etat.modale) etat.modale(false);
      if (e.key === 'Enter' && e.target && e.target.id === 'cl-mdp') { var bc = $('#btn-cl'); if (bc && !bc.disabled) bc.click(); }
      if (e.key === 'Enter' && e.target && e.target.id === 'code') { e.preventDefault(); ACTIONS['valider-code'](); }
      if (etat.pin && !$('#connexion').classList.contains('cache') && $('#points')) { if (/^\d$/.test(e.key)) U.saisirPin(e.key); else if (e.key === 'Backspace') U.saisirPin('eff'); }
    });
    document.addEventListener('pointerdown', U.activite, true); document.addEventListener('scroll', U.activite, true);
    document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.dataset && d.dataset.pid) etat.f.ouverts[d.dataset.pid] = d.open; }, true);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) verifierInactivite(); });
    setInterval(verifierInactivite, 5000);
    J.charger(); P.appliquer(P.appareil());
    var bd = $('#bandeau'), echantillon = false;
    if (CFG.mode !== 'supabase') { try { echantillon = R.stockage.metier.lire(function (db) { return !!db.parametres.est_fictif; }); } catch (e) { echantillon = false; } }
    var ferme = false; try { ferme = sessionStorage.getItem('rv-bandeau-ferme') === '1'; } catch (e) { ferme = false; }
    if (echantillon && !ferme) { $('#bandeau-txt').textContent = "Données d'exemple — espace autonome sur cet appareil."; bd.classList.remove('cache'); }
    window.addEventListener('online', function () { U.majChip(); U.toast('Connexion rétablie.', 'info'); });
    window.addEventListener('offline', function () { U.majChip(); U.toast('Hors ligne : vos données restent sur cet appareil.', 'info'); });
    window.addEventListener('error', function (e) { J.noter('erreur', e.message); if (etat.token) U.toast("Une erreur inattendue s'est produite. Vos données sont conservées.", true); });
    window.addEventListener('unhandledrejection', function (e) { J.noter('promesse', e.reason && e.reason.message ? e.reason.message : e.reason); });
    window.addEventListener('popstate', function (e) {
      if (!etat.token || etat.verrou) return; if (etat.modale) etat.modale(false);
      etat.hist = e.state && typeof e.state.n === 'number' ? e.state.n : 0; var d = U.lireHash(); U.aller(d ? d.vue : 'accueil', d ? d.param : null, null, { histo: false });
    });
        var ok = window.crypto && window.crypto.subtle;
    if (!document.getElementById('rv-ptr')) {
      var ind = document.createElement('div');
      ind.id = 'rv-ptr'; ind.className = 'ptr-ind';
      ind.textContent = '↓ Tirer pour actualiser';
      document.body.appendChild(ind);
      var y0 = 0, actif = false, pret = false;
      window.addEventListener('touchstart', function (e) {
        if (etat.token && !etat.verrou && window.scrollY <= 2 && e.touches && e.touches.length === 1) { y0 = e.touches[0].clientY; actif = true; pret = false; }
      }, { passive: true });
      window.addEventListener('touchmove', function (e) {
        if (!actif || !e.touches || !e.touches.length) return;
        var dy = e.touches[0].clientY - y0;
        if (dy > 18 && window.scrollY <= 2) {
          pret = dy > 68;
          ind.classList.add('on');
          ind.textContent = pret ? '↻ Relâcher pour actualiser' : '↓ Tirer pour actualiser';
        } else { ind.classList.remove('on'); pret = false; }
      }, { passive: true });
      window.addEventListener('touchend', function () {
        if (!actif) return; actif = false; ind.classList.remove('on');
        if (pret) { pret = false; if (ACTIONS.rafraichir) ACTIONS.rafraichir(document.getElementById('b-rafraichir')); }
      }, { passive: true });
    }
    U.ecranComptes(ok ? null : "Ce navigateur bloque la protection par PIN (contexte non sécurisé). Ouvrez l'application depuis 127.0.0.1, localhost ou une adresse HTTPS.");
    if (U.DEV && api.dev) { var b = document.createElement('button'); b.id = 'dev-btn'; b.textContent = '🛠'; b.setAttribute('data-act', 'dev-ouvrir'); b.setAttribute('aria-label', 'Outils de simulation'); document.body.appendChild(b); }
  };

  /* lancement + service worker (démarrage hors ligne) */
  function go() { U.demarrer(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); R.installation = e; });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      var avait = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').catch(function (e) { J.noter('sw', e.message); });
      navigator.serviceWorker.addEventListener('controllerchange', function () { if (avait) U.notifier("Mise à jour installée : elle s'appliquera au prochain démarrage de l'application."); avait = true; });
    });
  }
})();
