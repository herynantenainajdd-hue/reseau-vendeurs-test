/* CADENCE DE SYNCHRONISATION — pilotée par le Socle Fédérateur (quota gratuit).
   - Actif de 6 h à 18 h (heure de Madagascar), application visible, Internet disponible.
   - Lit ses paramètres dans SOCLE_FEDERATEUR.limites (ou repli 30 s / 6 h–18 h).
   - Jamais de redessin pendant une saisie (un champ en cours ne doit pas être effacé). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var L = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.limites) || {};
  var H = L.horairesSync || {};
  var C = {
    intervalleMs: (L.syncDonneesSec || 30) * 1000,
    debutHeure: H.debut != null ? H.debut : 6,
    finHeure: H.fin != null ? H.fin : 18,
    fuseau: 'Indian/Antananarivo'
  };
  function heure(d) {
    var s = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', hour12: false, timeZone: C.fuseau }).format(d);
    return Number(String(s).replace(/\D/g, '').slice(0, 2)) % 24;
  }
  R.cadence = {
    C: C,
    tache: null,
    minuteur: null,
    dansPlage: function (d) { var h = heure(d || new Date()); return h >= C.debutHeure && h < C.finHeure; },
    peutRedessiner: function () {
      var a = document.activeElement;
      return !a || a === document.body || !(a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    },
    demarrer: function (tache) {
      this.arreter();
      this.tache = tache;
      var self = this;
      this.minuteur = setInterval(function () {
        if (document.hidden || !navigator.onLine || !self.dansPlage(new Date())) return;
        try { self.tache(); } catch (e) { /* une erreur ne doit jamais arrêter la cadence */ }
      }, C.intervalleMs);
    },
    arreter: function () { if (this.minuteur) { clearInterval(this.minuteur); this.minuteur = null; } }
  };
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && R.cadence.tache && R.cadence.dansPlage(new Date())) { try { R.cadence.tache(); } catch (e) { /* ignoré */ } }
  });
})();
