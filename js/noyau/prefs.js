/* Préférences de l'utilisateur (propres à chaque compte, enregistrées sur l'appareil). Aucune donnée métier ici. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var DEF = { theme: 'auto', langue: 'fr', taille: 'normal', compact: false, verrouillage: 300, accueil: 'accueil', periode: 'mois', confirmer: true, modePaiement: 'Espèces', impression: 'a4', vibration: true, piedFacture: '' };
  var CHOIX = { theme: ['auto', 'light', 'dark'], langue: ['fr', 'mg', 'en'], taille: ['normal', 'grand', 'tres-grand'], verrouillage: [60, 180, 300, 900, 1800], accueil: ['accueil', 'catalogue', 'ventes', 'clients', 'vente'],
    periode: ['jour', 'semaine', 'mois', 'tout'], modePaiement: ['Espèces', 'Mobile Money'], impression: ['a4', 'ticket'] };
  var memoire = {};

  function valider(p) {
    p = p && typeof p === 'object' ? p : {}; var o = {};
    Object.keys(DEF).forEach(function (k) {
      var v = p[k];
      if (CHOIX[k]) o[k] = CHOIX[k].indexOf(v) !== -1 ? v : DEF[k];
      else if (typeof DEF[k] === 'boolean') o[k] = typeof v === 'boolean' ? v : DEF[k];
      else o[k] = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) : DEF[k];
    });
    return o;
  }
  function ls() { try { return window.localStorage || null; } catch (e) { return null; } }
  function cle(id) { return 'reseau-vendeurs-prefs:' + id; }
  function lire(id) { var s = ls(), brut = null; try { brut = s ? s.getItem(cle(id)) : null; } catch (e) { brut = null; } if (brut === null) brut = memoire[id] || null; try { return brut ? JSON.parse(brut) : null; } catch (e) { return null; } }
  function ecrire(id, p) { var t = JSON.stringify(p), s = ls(); memoire[id] = t; try { if (s) s.setItem(cle(id), t); } catch (e) { /* mémoire seulement */ } }

  R.prefs = {
    defauts: DEF, choix: CHOIX, valider: valider,
    charger: function (id) { return valider(lire(id)); },
    sauver: function (id, p) { var v = valider(p); ecrire(id, v); ecrire('_appareil', { theme: v.theme, langue: v.langue, taille: v.taille, compact: v.compact, impression: v.impression }); return v; },
    reinitialiser: function (id) { return R.prefs.sauver(id, DEF); },
    appareil: function () { return valider(lire('_appareil')); },
    /* Applique l'apparence au document (sans effet hors navigateur). */
    appliquer: function (p) {
      if (typeof document === 'undefined') return; p = valider(p); var h = document.documentElement;
      h.setAttribute('data-theme', p.theme === 'light' ? 'light' : p.theme); h.setAttribute('data-taille', p.taille); h.setAttribute('lang', p.langue || 'fr'); h.setAttribute('data-langue', p.langue || 'fr'); if (window.RESEAU && window.RESEAU.ui && typeof window.RESEAU.ui.appliquerLangue === 'function') window.RESEAU.ui.appliquerLangue(p.langue || 'fr');
      if (p.compact) h.setAttribute('data-compact', ''); else h.removeAttribute('data-compact');
      document.body.classList.toggle('ticket', p.impression === 'ticket');
      var st = document.getElementById('page-style'); if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
      st.textContent = p.impression === 'ticket' ? '@page{size:80mm auto;margin:4mm}' : '@page{size:A4;margin:12mm}';
      var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', p.theme === 'dark' ? '#0b2a24' : '#123c35');
    }
  };

  /* Bascule rapide Jour/Nuit depuis l'en-tête, disponible même avant connexion.
     Persiste sur l'appareil (_appareil) et, si un compte est connecté, dans
     les préférences de ce compte (même source de vérité que l'écran Réglages). */
  function themeEffectif() {
    var h = document.documentElement, s = h.getAttribute('data-theme') || 'auto';
    if (s === 'dark' || s === 'light') return s;
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function majIconeTheme() {
    var b = document.getElementById('b-theme');
    if (b) { b.textContent = themeEffectif() === 'dark' ? '☀️' : '🌙'; b.setAttribute('aria-label', themeEffectif() === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#b-theme');
    if (!b) return;
    var next = themeEffectif() === 'dark' ? 'light' : 'dark';
    var appareil = R.prefs.appareil();
    appareil.theme = next;
    R.prefs.sauver('_appareil', appareil);
    var compte = R.ui && R.ui.etat && R.ui.etat.compte;
    if (compte && compte.id) {
      var p = R.prefs.charger(compte.id);
      p.theme = next;
      R.prefs.sauver(compte.id, p);
      if (R.ui.etat) R.ui.etat.prefs = p;
      R.prefs.appliquer(p);
    } else {
      R.prefs.appliquer(appareil);
    }
    majIconeTheme();
  });
  try { R.prefs.appliquer(R.prefs.appareil()); } catch (e) {}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', majIconeTheme);
  else majIconeTheme();
})();
