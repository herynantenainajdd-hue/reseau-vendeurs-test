/* Couche API — SEUL point d'entrée de l'interface vers les données.
   Même forme qu'un appel RPC : appeler(token, 'nom_fonction', charge) → Promise.
   Un futur adaptateur Supabase remplacera ce fichier (et stockage.js) sans changer l'interface. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var E = R.erreur, S = R.serveur, A = R.auth, O = R.outils;

  function contexte(db, compteId) {
    var c = db.comptes.filter(function (x) { return x.id === compteId; })[0];
    if (!c) throw E('session_invalide', 'Session invalide. Reconnectez-vous.');
    if (!c.actif) { A.deconnecterCompte(compteId); throw E('compte_desactive', 'Ce compte a été désactivé par le propriétaire.'); }
    return { compteId: c.id, role: c.role, sellerNo: c.seller_no, nom: c.nom_affichage };
  }

  function executer(compteId, nom, charge, ctxForce) {
    var fn = S.fonctions[nom], now = R.horloge.maintenant(), ctx = null;
    try {
      if (!fn) throw E('fonction_inconnue', 'Opération inconnue.');
      ctx = ctxForce || R.stockage.metier.lire(function (db) { return contexte(db, compteId); });
      R.stockage.metier.lire(function (db) { S.verifierModule(db, ctx, nom); });
      if (S.lectures[nom]) return O.clone(R.stockage.metier.lire(function (db) { return fn(db, ctx, charge || {}, now); }));
      return O.clone(R.stockage.metier.transaction(function (db) { return fn(db, ctx, charge || {}, now); }));
    } catch (e) {
      var err = e instanceof R.ErreurMetier ? e : E('erreur_interne', "Une erreur inattendue s'est produite. Rien n'a été enregistré.", { technique: String(e && e.message) });
      if (ctx && err.code !== 'session_invalide') {
        try {
          R.stockage.metier.transaction(function (db) {
            S.auditer(db, now, ctx, nom, null, null, err.code === 'permission_refusee' ? 'refuse' : 'echec', err.code);
          });
        } catch (e2) { /* la trace d'audit est faite au mieux */ }
      }
      throw err;
    }
  }

  R.api = {
    mode: function () { return { mode: R.config.mode, fictif: R.stockage.estFictif, nom: R.stockage.nom }; },
    comptes: function () { return Promise.resolve(A.comptesConnexion()); },
    creerPin: function (id, pin, conf) { return A.creerPin(id, pin, conf); },
    connecter: function (id, pin) { return A.connecter(id, pin); },
    reverifierPin: function (token, pin) { return A.reverifierPin(token, pin); },
    changerPin: function (token, a, n, c) { return A.changerPin(token, a, n, c); },
    deconnecter: function (token) { A.deconnecter(token); return Promise.resolve(); },
    /* Lecture publique d'une facture partagée (jeton, sans session). */
    facturePartagee: function (token) {
      try { return Promise.resolve(O.clone(R.stockage.metier.lire(function (db) { return S.facturePartagee(db, token, R.horloge.maintenant()); }))); } catch (e) { return Promise.reject(e); }
    },
    /* Appairage : un code à 8 caractères généré par le propriétaire enregistre cet appareil pour un compte. */
    appairer: function (code, info) {
      try {
        var res = R.stockage.metier.transaction(function (db) { return S.appairer(db, Object.assign({ code: code }, info || {}), R.horloge.maintenant()); });
        if (res && res.erreur) throw res.erreur;
        return Promise.resolve(O.clone(res));
      } catch (e) { return Promise.reject(e instanceof R.ErreurMetier ? e : E('erreur_interne', "Appairage impossible. Rien n'a été enregistré.")); }
    },
    appeler: function (token, nom, charge) {
      try { var s = A.session(token); return Promise.resolve(executer(s.compteId, nom, charge)); }
      catch (e) { return Promise.reject(e); }
    },
    /* --- Outils de démonstration (développeur) : simulent le propriétaire et d'autres appareils --- */
    dev: {
      proprietaire: function (nom, charge) {
        var ctx = R.stockage.metier.lire(function (db) { return contexte(db, 'cpt-1'); });
        try { return Promise.resolve(executer('cpt-1', nom, charge, ctx)); } catch (e) { return Promise.reject(e); }
      },
      comme: function (compteId, nom, charge) {
        try { return Promise.resolve(executer(compteId, nom, charge)); } catch (e) { return Promise.reject(e); }
      },
      reinitialiser: function () { R.stockage.metier.reinitialiser(); R.stockage.auth.reinitialiser(); R.auth._sessions = {}; return Promise.resolve(); },
      reinitialiserPin: function (compteId) { A.reinitialiserPin(compteId); return Promise.resolve(); },
      invariants: function () { return R.stockage.metier.lire(function (db) { return S.verifierInvariants(db); }); }
    }
  };
})();
