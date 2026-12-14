/* SONS DE SCAN — fonctionnent sur Android et ordinateur (la vibration n'existe pas sur ordinateur).
   « ok » : bip court et aigu (produit reconnu). « erreur » : trois « bib » graves (à recommencer). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var contexte = null;
  function audio() {
    if (!contexte) {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      contexte = new A();
    }
    if (contexte.state === 'suspended') contexte.resume();
    return contexte;
  }
  function ton(frequence, duree, forme, debut) {
    var c = audio(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = forme; o.frequency.value = frequence;
    g.gain.setValueAtTime(0.0001, c.currentTime + debut);
    g.gain.exponentialRampToValueAtTime(0.3, c.currentTime + debut + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + debut + duree);
    o.connect(g); g.connect(c.destination);
    o.start(c.currentTime + debut); o.stop(c.currentTime + debut + duree + 0.02);
  }
  R.sons = {
    ok: function () { ton(1320, 0.09, 'sine', 0); ton(1760, 0.12, 'sine', 0.1); },
    erreur: function () { ton(220, 0.22, 'square', 0); ton(180, 0.22, 'square', 0.28); ton(220, 0.22, 'square', 0.56); }
  };
})();
