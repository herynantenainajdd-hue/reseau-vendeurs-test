/* TRADUCTION DE L'INTERFACE (N°2) — traduit automatiquement les libellés courants (boutons, titres, étiquettes)
   à partir du dictionnaire du socle (SOCLE_FEDERATEUR.i18n). Le texte d'origine est conservé (data-fr) pour revenir au français.
   Le malgache est une traduction de travail : à relire par un locuteur natif. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var SELECTEURS = 'button, a, label, h1, h2, h3, h4, th, td, span, li, option, summary, p';
  function langue() {
    var dl = document.documentElement.getAttribute('data-langue');
    if (dl) return dl;
    try { return (R.prefs && R.prefs.appareil && R.prefs.appareil().langue) || 'fr'; } catch (e) { return 'fr'; }
  }
  function table() {
    /* Fusion des deux sources : dictionnaire du socle (s'il existe) + table dédiée (RESEAU_I18N). */
    var S = window.SOCLE_FEDERATEUR, a = (S && S.i18n) || {}, b = window.RESEAU_I18N || {}, I = {};
    ['fr', 'mg', 'en'].forEach(function (l) { I[l] = Object.assign({}, a[l] || {}, b[l] || {}); });
    if (!I.fr || !Object.keys(I.fr).length) return null;
    var inverse = {};
    Object.keys(I.fr).forEach(function (cle) { var f = String(I.fr[cle]).trim(); if (f && !inverse[f]) inverse[f] = cle; });
    return { I: I, inverse: inverse };
  }
  var TABLE = null;
  function traduire() {
    var l = langue();
    TABLE = TABLE || table();
    if (!TABLE) return 0;
    var nb = 0;
    document.querySelectorAll(SELECTEURS).forEach(function (el) {
      if (el.children.length > 0 && el.tagName !== 'BUTTON') return;   /* seulement les feuilles de texte */
      var txt = el.textContent.trim();
      if (!el.hasAttribute('data-fr')) { if (!txt) return; el.setAttribute('data-fr', txt); }
      var origine = el.getAttribute('data-fr');
      var cible = (l === 'fr' || !TABLE.I[l]) ? origine : null;
      if (cible === null) {
        var cle = TABLE.inverse[origine];
        cible = cle && TABLE.I[l][cle] ? TABLE.I[l][cle] : origine;
      }
      if (el.textContent.trim() !== cible && el.textContent.trim() !== origine.trim() || (el.textContent.trim() === origine && cible !== origine)) {
        if (el.textContent !== cible) { el.textContent = cible; nb++; }
      }
    });
    return nb;
  }

  /* Messages (toast) : traduits au moment de l'affichage, à partir de messages-n2.js. */
  function traduireMessage(m) {
    var l = langue(), M = window.RESEAU_MESSAGES;
    if (!M || l === 'fr' || typeof m !== 'string') return m;
    if (M[l] && M[l][m] !== undefined) return M[l][m];
    var pref = (M.prefixes || []).slice().sort(function (a, b) { return b.fr.length - a.fr.length; });
    for (var i = 0; i < pref.length; i++) {
      if (m.indexOf(pref[i].fr) === 0 && pref[i][l]) return pref[i][l] + m.slice(pref[i].fr.length);
    }
    return m;
  }
  function brancherMessages() {
    var U = R.ui;
    if (!U || typeof U.toast !== 'function' || U.toast.__traduit) return;
    var original = U.toast;
    U.toast = function (m, type) { return original.call(this, traduireMessage(m), type); };
    U.toast.__traduit = true;
  }
  brancherMessages();
  setTimeout(brancherMessages, 0);

  /* Affichage des messages dans #toast (N°1 : la fonction d'affichage est interne au logiciel).
     Le texte affiché est traduit sur place ; le texte d'origine reste celui du code. */
  function brancherToastElement() {
    ['toast', 'toastBox'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !el.__traduitToast) brancherUnElement(el);
    });
  }
  function brancherUnElement(el) {
    el.__traduitToast = true;
    new MutationObserver(function () {
      if (el.children.length > 0) return;
      var txt = el.textContent;
      if (!txt || txt === el.getAttribute('data-trad')) return;
      var tr = traduireMessage(txt);
      if (tr !== txt) { el.textContent = tr; el.setAttribute('data-trad', tr); }
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }
  brancherToastElement();
  document.addEventListener('DOMContentLoaded', brancherToastElement);
  /* alert() natif (N°4) : le message est traduit avant affichage. */
  if (typeof window.alert === 'function' && !window.alert.__traduit) {
    var alertOrigine = window.alert;
    window.alert = function (m) { return alertOrigine.call(window, traduireMessage(m)); };
    window.alert.__traduit = true;
  }
  var attente = null;
  function planifier() { clearTimeout(attente); attente = setTimeout(traduire, 60); }
  R.traduction = { traduire: traduire, langue: langue };
  R.traduction.traduireMessage = traduireMessage;
  document.addEventListener('DOMContentLoaded', planifier);
  if (document.readyState !== 'loading') planifier();
  new MutationObserver(function () { planifier(); }).observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
  /* Changement de langue : l'attribut data-langue de la page déclenche aussi une traduction. */
  new MutationObserver(function () { planifier(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-langue'] });
})();
