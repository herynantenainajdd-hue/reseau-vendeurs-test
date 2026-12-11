/* Couche OUTILS — fonctions utilitaires sans logique commerciale. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});

  /* Erreur métier : code stable (testable) + message français affichable. */
  function ErreurMetier(code, message, details) {
    this.name = 'ErreurMetier';
    this.code = code;
    this.message = message || code;
    this.details = details || {};
  }
  ErreurMetier.prototype = Object.create(Error.prototype);
  ErreurMetier.prototype.constructor = ErreurMetier;
  R.ErreurMetier = ErreurMetier;
  R.erreur = function (code, message, details) { return new ErreurMetier(code, message, details); };

  /* Horloge remplaçable : permet des tests déterministes. */
  R.horloge = {
    _fixe: null,
    maintenant: function () { return this._fixe === null ? new Date() : new Date(this._fixe); },
    fixer: function (d) { this._fixe = d ? new Date(d).getTime() : null; }
  };

  var o = (R.outils = {});
  o.clone = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };
  o.uuid = function () {
    var c = window.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto);
    if (c && c.randomUUID) return c.randomUUID();
    var a = new Uint8Array(16); c.getRandomValues(a);
    a[6] = (a[6] & 15) | 64; a[8] = (a[8] & 63) | 128;
    var h = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  o.nombreFr = function (n) { return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n); };
  o.mga = function (n) { return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(n || 0)) + ' Ar'; };
  o.echap = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  o.dateFr = function (iso) {
    var d = new Date(iso);
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  o.dateHeureFr = function (iso) {
    var d = new Date(iso);
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };
  /* Date locale AAAA-MM-JJ (évite le décalage UTC de toISOString). */
  o.dateLocale = function (d) { d = new Date(d); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  o.debutJour = function (d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  o.ajouterJours = function (d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; };
  /* Représentation canonique (clés triées) pour comparer deux charges utiles. */
  o.canonique = function (v) {
    if (Array.isArray(v)) return '[' + v.map(o.canonique).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + o.canonique(v[k]); }).join(',') + '}';
    }
    return JSON.stringify(v === undefined ? null : v);
  };
})();
