/* Couche AUTHENTIFICATION de démonstration : PIN personnel à 6 chiffres (PBKDF2-SHA-256 + sel),
   limitation des essais avec délai progressif, sessions en mémoire.
   En production, le PIN ne remplace PAS l'authentification serveur : il ne fait que reverrouiller
   l'appareil après une connexion cloud (voir Documentation/DECISIONS-PIN-ET-COMPTES.md). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var E = R.erreur, O = R.outils, CFG = R.config;
  var A = (R.auth = { _sessions: {} });

  function b64(buf) { var s = ''; var a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function alea(n) { var a = new Uint8Array(n); (window.crypto || globalThis.crypto).getRandomValues(a); return a; }
  function subtle() {
    var c = window.crypto || globalThis.crypto;
    if (!c || !c.subtle) throw E('crypto_indisponible', "Ce navigateur ne permet pas la protection par PIN. Ouvrez l'application depuis 127.0.0.1, localhost ou HTTPS.");
    return c.subtle;
  }
  function hacher(pin, sel, iterations) {
    return subtle().importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return subtle().deriveBits({ name: 'PBKDF2', salt: sel, iterations: iterations, hash: 'SHA-256' }, k, 256);
    }).then(b64);
  }
  function deb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function egal(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

  /* PIN refusés : mauvais format, chiffres répétés, suites, motifs répétés, PIN très courants. */
  A.pinFaible = function (pin) {
    if (!/^\d{6}$/.test(pin)) return "Le PIN doit comporter exactement 6 chiffres.";
    if (/^(\d)\1{5}$/.test(pin)) return 'PIN trop simple : chiffres identiques.';
    if ('01234567890123456789'.indexOf(pin) !== -1 || '98765432109876543210'.indexOf(pin) !== -1) return 'PIN trop simple : suite de chiffres.';
    if (/^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return 'PIN trop simple : motif répété.';
    if (['112233', '123321', '121212', '654321', '111222', '000111', '999000', '102030', '147258', '159753', '246810', '135790'].indexOf(pin) !== -1) return 'PIN trop courant : choisissez-en un autre.';
    return null;
  };

  /* Résolution du compte : locale en démonstration ; remplacée en mode connecté (api-supabase.js). */
  A.resoudreCompte = function (compteId) {
    var c = R.stockage.metier.lire(function (db) { return db.comptes.filter(function (x) { return x.id === compteId; })[0]; });
    if (!c || c.role !== 'seller') throw E('compte_inconnu', "Ce compte n'existe pas dans le réseau vendeurs.");
    return c;
  }
  function compteVendeur(compteId) { return A.resoudreCompte(compteId); }
  A.pinDefini = function (compteId) { return R.stockage.auth.lire(function (a) { return !!a.pins[compteId]; }); };

  A.comptesConnexion = function () {
    var pins = R.stockage.auth.lire(function (a) { return a.pins; });
    return R.stockage.metier.lire(function (db) {
      return db.comptes.filter(function (c) { return c.role === 'seller'; }).map(function (c) {
        return { id: c.id, seller_no: c.seller_no, nom_affichage: c.nom_affichage, actif: c.actif, pin_defini: !!pins[c.id] };
      });
    });
  };

  A.creerPin = function (compteId, pin, confirmation) {
    var c = compteVendeur(compteId);
    if (!c.actif) return Promise.reject(E('compte_desactive', 'Ce compte a été désactivé par le propriétaire.'));
    if (R.stockage.auth.lire(function (a) { return !!a.pins[compteId]; })) return Promise.reject(E('pin_deja_defini', 'Un PIN existe déjà pour ce compte.'));
    if (pin !== confirmation) return Promise.reject(E('pin_different', 'Les deux saisies du PIN ne sont pas identiques.'));
    var faible = A.pinFaible(pin);
    if (faible) return Promise.reject(E('pin_faible', faible));
    var sel = alea(16), it = CFG.pbkdf2Iterations;
    return hacher(pin, sel, it).then(function (h) {
      R.stockage.auth.transaction(function (a) { a.pins[compteId] = { sel: b64(sel), hash: h, iterations: it, echecs: 0, niveau: 0, verrou_jusqua: null }; });
      return true;
    });
  };

  /* Identifiant stable de CET appareil (jamais un identifiant matériel : un tirage aléatoire conservé localement). */
  A.infoAppareil = function () {
    var id = null, ls = null; try { ls = window.localStorage; id = ls && ls.getItem('rv-appareil-id'); } catch (e) { id = null; }
    if (!id) id = A._idMemoire || null;
    if (!id) { id = 'DV-' + Array.prototype.map.call(alea(8), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').toUpperCase(); A._idMemoire = id; try { if (ls) ls.setItem('rv-appareil-id', id); } catch (e2) { /* mémoire seule */ } }
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '', pf = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Navigateur';
    var nom = ''; try { nom = (ls && ls.getItem('rv-appareil-nom')) || ''; } catch (e3) { nom = ''; }
    return { appareil_id: A._appareilForce || id, nom: nom || (pf + ' · ' + id.slice(-4)), plateforme: pf };
  };
  A.connecter = function (compteId, pin) {
    var c;
    try { c = compteVendeur(compteId); } catch (e) { return Promise.reject(e); }
    if (!c.actif) return Promise.reject(E('compte_desactive', 'Ce compte a été désactivé par le propriétaire.'));
    var rec = R.stockage.auth.lire(function (a) { return a.pins[compteId] ? O.clone(a.pins[compteId]) : null; });
    if (!rec) return Promise.reject(E('pin_non_defini', "Aucun PIN n'est défini pour ce compte."));
    var now = R.horloge.maintenant();
    if (rec.verrou_jusqua && now.getTime() < new Date(rec.verrou_jusqua).getTime()) {
      var sec = Math.ceil((new Date(rec.verrou_jusqua).getTime() - now.getTime()) / 1000);
      return Promise.reject(E('compte_verrouille', 'Trop d\'essais. Réessayez dans ' + sec + ' s.', { secondes: sec }));
    }
    return hacher(String(pin), deb64(rec.sel), rec.iterations).then(function (h) {
      if (egal(h, rec.hash)) {
        R.stockage.auth.transaction(function (a) { a.pins[compteId].echecs = 0; a.pins[compteId].niveau = 0; a.pins[compteId].verrou_jusqua = null; });
        var info = A.infoAppareil(), dev = R.stockage.metier.transaction(function (db) { return R.serveur.enregistrerAppareil(db, compteId, info, now); });
        var token = O.uuid() + O.uuid();
        A._sessions[token] = { compteId: compteId, expire: now.getTime() + CFG.sessionDureeMin * 60000, cree: now.getTime(), appareilId: dev.id, appareil: info.appareil_id };
        return { token: token, appareil_id: info.appareil_id, compte: { id: c.id, seller_no: c.seller_no, nom_affichage: c.nom_affichage } };
      }
      var restants = 0, verrou = 0;
      R.stockage.auth.transaction(function (a) {
        var r = a.pins[compteId]; r.echecs += 1; restants = CFG.pinEssaisMax - r.echecs;
        if (r.echecs >= CFG.pinEssaisMax) {
          r.niveau += 1; r.echecs = 0;
          verrou = Math.min(CFG.pinVerrouBaseSec * Math.pow(2, r.niveau - 1), CFG.pinVerrouMaxSec);
          if (R.file && R.file.effacerCacheCommercial) R.file.effacerCacheCommercial();   /* jamais la file d'envoi */
          r.verrou_jusqua = new Date(now.getTime() + verrou * 1000).toISOString();
        }
      });
      if (verrou) throw E('compte_verrouille', 'Trop d\'essais. Compte verrouillé pendant ' + verrou + ' s.', { secondes: verrou });
      throw E('pin_incorrect', 'PIN incorrect. Essais restants : ' + restants + '.', { restants: restants });
    });
  };

  A.session = function (token) {
    var s = A._sessions[token];
    if (!s) throw E('session_invalide', 'Session invalide. Reconnectez-vous.');
    if (R.horloge.maintenant().getTime() > s.expire) { delete A._sessions[token]; throw E('session_expiree', 'Session expirée. Reconnectez-vous.'); }
    if (s.appareilId && R.serveur.etatAppareil) {
      var etat = R.stockage.metier.lire(function (db) { return R.serveur.etatAppareil(db, s.appareilId, s.cree); });
      if (etat === 'bloque') { delete A._sessions[token]; throw E('appareil_bloque', 'Cet appareil a été bloqué par le propriétaire.'); }
      if (etat === 'deconnecte') { delete A._sessions[token]; throw E('session_revoquee', 'Vous avez été déconnecté à distance. Reconnectez-vous avec votre PIN.'); }
    }
    return s;
  };
  A.deconnecter = function (token) { delete A._sessions[token]; };
  A.deconnecterCompte = function (compteId) { Object.keys(A._sessions).forEach(function (t) { if (A._sessions[t].compteId === compteId) delete A._sessions[t]; }); };

  A.changerPin = function (token, ancien, nouveau, confirmation) {
    var s; try { s = A.session(token); } catch (e) { return Promise.reject(e); }
    var rec = R.stockage.auth.lire(function (a) { return a.pins[s.compteId] ? O.clone(a.pins[s.compteId]) : null; });
    if (!rec) return Promise.reject(E('pin_non_defini', "Aucun PIN n'est défini."));
    if (nouveau !== confirmation) return Promise.reject(E('pin_different', 'Les deux saisies du nouveau PIN ne sont pas identiques.'));
    var faible = A.pinFaible(nouveau); if (faible) return Promise.reject(E('pin_faible', faible));
    return hacher(String(ancien), deb64(rec.sel), rec.iterations).then(function (h) {
      if (!egal(h, rec.hash)) throw E('pin_incorrect', "L'ancien PIN est incorrect.");
      var sel = alea(16), it = CFG.pbkdf2Iterations;
      return hacher(nouveau, sel, it).then(function (h2) {
        R.stockage.auth.transaction(function (a) { a.pins[s.compteId] = { sel: b64(sel), hash: h2, iterations: it, echecs: 0, niveau: 0, verrou_jusqua: null }; });
        return true;
      });
    });
  };

  /* Le propriétaire ne peut JAMAIS lire un PIN : il peut seulement le réinitialiser. */
  A.reinitialiserPin = function (compteId) {
    R.stockage.auth.transaction(function (a) { delete a.pins[compteId]; });
    A.deconnecterCompte(compteId);
  };
  /* Vérifie à nouveau le PIN de la session (déverrouillage après inactivité). */
  A.reverifierPin = function (token, pin) {
    var s = A.session(token);
    return A.connecter(s.compteId, pin).then(function (r) { delete A._sessions[r.token]; return true; });
  };
})();
