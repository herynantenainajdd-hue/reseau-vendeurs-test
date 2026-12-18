/* SYNCHRONISATION LOCALE (V3.2.4) — file d'attente d'envoi, journal détaillé, paquet de diagnostic, coffre chiffré.
   Principes (voir le fichier de recommandations V3.2.5) :
   - une opération d'écriture qui échoue à cause du réseau est GARDÉE sur l'appareil avec sa clé d'opération, puis renvoyée ;
   - le serveur est idempotent : renvoyer deux fois la même opération ne crée rien en double ;
   - nouvelle tentative après 5 s, 15 s, 60 s, 5 min, 30 min, puis une fois par heure ;
   - le journal garde les 200 dernières opérations SANS aucune donnée client (nom d'opération, volume, durée, résultat, motif) ;
   - le paquet de diagnostic n'embarque ni client, ni montant, ni produit. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var O = R.outils, E = R.erreur, CFG = R.config;
  var F = (R.file = { _dernier: 0 });
  var CLE_FILE = 'rv-file-envoi-v1', CLE_JOURNAL = 'rv-journal-synchro-v1';
  var PAUSES = [5, 15, 60, 300, 1800, 3600];
  F.MAX_FILE = 5000; F.ALERTE_FILE = 2000; F.MAX_JOURNAL = 200;
  /* Seules les écritures protégées par une clé d'opération peuvent être mises en attente sans risque de doublon. */
  F.REJOUABLES = ['validate_sale', 'record_payment'];

  function ls() { try { return window.localStorage || null; } catch (e) { return null; } }
  var memoire = {};
  function lire(cle, defaut) { var s = ls(), brut = null; try { brut = s ? s.getItem(cle) : memoire[cle]; } catch (e) { brut = memoire[cle]; } if (!brut) return defaut; try { return JSON.parse(brut); } catch (e2) { return defaut; } }
  function ecrire(cle, v) { var t = JSON.stringify(v), s = ls(); try { if (s) s.setItem(cle, t); else memoire[cle] = t; } catch (e) { memoire[cle] = t; } }

  F.liste = function () { return lire(CLE_FILE, []); };
  F.journal = function () { return lire(CLE_JOURNAL, []); };
  F.noter = function (sens, nom, volume, ms, resultat, motif) {
    var j = F.journal(); j.unshift({ date: R.horloge.maintenant().toISOString(), sens: sens, operation: String(nom).slice(0, 40), volume: volume || 0, duree_ms: Math.round(ms || 0), resultat: resultat, motif: motif ? String(motif).slice(0, 160) : '' });
    ecrire(CLE_JOURNAL, j.slice(0, F.MAX_JOURNAL));
  };
  F.vider = function () { ecrire(CLE_FILE, []); };
  F.reinitialiser = function () { ecrire(CLE_FILE, []); ecrire(CLE_JOURNAL, []); F._dernier = 0; };

  /* Met une opération en attente. Retourne l'enregistrement, ou lève file_pleine / operation_non_rejouable. */
  F.enfiler = function (jeton, nom, charge) {
    if (F.REJOUABLES.indexOf(nom) === -1 || !charge || !charge.idempotency_key) throw E('operation_non_rejouable', "Cette opération ne peut pas être mise en attente : réessayez avec une connexion.");
    if (nom === 'validate_sale' && window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.verifierIntegriteVente) { var vi = window.SOCLE_FEDERATEUR.verifierIntegriteVente(charge); if (!vi.ok) throw E('vente_invalide', vi.raison); }
    var l = F.liste();
    if (l.length >= F.MAX_FILE) throw E('file_pleine', 'La file d\'attente est pleine (' + F.MAX_FILE + '). Connectez-vous pour envoyer les opérations en attente.');
    var deja = l.filter(function (x) { return x.op_id === charge.idempotency_key; })[0];
    if (deja) return deja;
    var op = { op_id: charge.idempotency_key, nom: nom, charge: charge, cree: R.horloge.maintenant().toISOString(), tentatives: 0, statut: 'en_attente', derniere_erreur: '', prochaine: 0 };
    l.push(op); ecrire(CLE_FILE, l); F.noter('sortant', nom, 1, 0, 'mise_en_attente', 'réseau indisponible');
    return op;
  };
  F.etat = function () {
    var l = F.liste(), a = l.filter(function (x) { return x.statut === 'en_attente'; }), e = l.filter(function (x) { return x.statut === 'echec'; }), c = l.filter(function (x) { return x.statut === 'conflit_stock'; });
    var poids = JSON.stringify(l).length;
    return { en_attente: a.length, en_echec: e.length, en_conflit: c.length, poids_octets: poids, alerte: l.length >= F.ALERTE_FILE, etat: !l.length ? 'a_jour' : (a.length ? 'en_retard' : 'a_verifier'), derniere_reussite: F._dernier || null };
  };
  F.pause = function (tentatives) { return PAUSES[Math.min(tentatives, PAUSES.length - 1)] * 1000; };
  /* Envoie les opérations échues, par lots de 200 au plus. appeler(jeton, nom, charge) : l'adaptateur réseau. */
  F.traiter = function (appeler, jeton, force) {
    var now = Date.now(), l = F.liste(), lot = l.filter(function (x) { return x.statut === 'en_attente' && (force || x.prochaine <= now); }).slice(0, 200), res = { envoyees: 0, echecs: 0, reportees: 0 };
    return lot.reduce(function (p, op) {
      return p.then(function () {
        var t0 = Date.now();
        return appeler(jeton, op.nom, op.charge).then(function () {
          op.statut = 'envoye'; res.envoyees++; F.noter('sortant', op.nom, 1, Date.now() - t0, 'ok', ''); F._dernier = Date.now();
        }, function (e) {
          var code = (e && e.code) || 'erreur';
          op.tentatives++; op.derniere_erreur = code;
          if (code === 'reseau_indisponible') { op.prochaine = Date.now() + F.pause(op.tentatives - 1); res.reportees++; F.noter('sortant', op.nom, 1, Date.now() - t0, 'reporte', code + ' · prochaine tentative dans ' + Math.round(F.pause(op.tentatives - 1) / 1000) + ' s'); }
          else if (/stock/i.test(code)) { op.statut = 'conflit_stock'; res.echecs++; F.noter('sortant', op.nom, 1, Date.now() - t0, 'conflit_stock', code); }
          else { op.statut = 'echec'; res.echecs++; F.noter('sortant', op.nom, 1, Date.now() - t0, 'echec', code); }
        });
      });
    }, Promise.resolve()).then(function () {
      /* les opérations envoyées sortent de la file ; les échecs définitifs restent visibles pour décision */
      var restant = F.liste().filter(function (x) { return !lot.some(function (y) { return y.op_id === x.op_id && y.statut === 'envoye'; }); }).map(function (x) { var m = lot.filter(function (y) { return y.op_id === x.op_id; })[0]; return m || x; });
      ecrire(CLE_FILE, restant); return res;
    });
  };
  /* Rythme automatique selon le « mode données » choisi dans les réglages. */
  F.intervalleMs = function (mode, mobile) { return mode === 'economie' ? 0 : mode === 'permanent' ? 60000 : (mobile ? 30 * 60000 : 5 * 60000); };

  /* ---------- décalage d'horloge : l'heure du serveur fait foi ---------- */
  var CLE_HORLOGE = 'rv-ecart-horloge-v1';
  F.SEUIL_HORLOGE_MS = 5 * 60000;
  /* Calcule l'écart (serveur − appareil) au milieu de l'aller-retour ; t0/t1 = heure de l'appareil avant/après la requête. */
  F.mesurerHorloge = function (heureServeur, t0, t1) {
    var s = new Date(heureServeur).getTime(); if (!isFinite(s)) return null;
    var ecart = Math.round(s - ((t0 + (t1 == null ? t0 : t1)) / 2));
    ecrire(CLE_HORLOGE, { ecart_ms: ecart, mesure: new Date(t0).toISOString() }); return ecart;
  };
  F.ecartHorloge = function () { var o = lire(CLE_HORLOGE, null); return o ? o.ecart_ms : null; };
  F.horlogeDecalee = function () { var e = F.ecartHorloge(); return e != null && Math.abs(e) > F.SEUIL_HORLOGE_MS; };

  /* ---------- paquet de diagnostic : AUCUNE donnée client ---------- */
  F.diagnostic = function () {
    var j = F.journal().map(function (x) { return { date: x.date, sens: x.sens, operation: x.operation, volume: x.volume, duree_ms: x.duree_ms, resultat: x.resultat, motif: x.motif }; });
    var cfg = { version: CFG.version, mode: CFG.mode, sync_contract: CFG.syncContract, pbkdf2: CFG.pbkdf2Iterations, pinLongueur: CFG.pinLongueur, verrouillageInactiviteSec: CFG.verrouillageInactiviteSec };
    return { format: 'diagnostic-reseau-vendeurs', version: CFG.version, sync_contract: CFG.syncContract, date: new Date().toISOString(), empreinte_configuration: F.empreinte(JSON.stringify(cfg)),
      ecart_horloge_s: F.ecartHorloge() == null ? null : Math.round(F.ecartHorloge() / 1000), file: F.etat(), journal_synchro: j, journal_technique: (R.journal && R.journal.liste || []).map(function (x) { return { date: x.date, type: x.type }; }), navigateur: typeof navigator !== 'undefined' ? navigator.userAgent : '' };
  };
  F.empreinte = function (s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return ('00000000' + h.toString(16)).slice(-8).toUpperCase(); };

  /* ---------- cache commercial (catalogue hors ligne) ---------- */
  F.cleCache = function (compteId) { return 'rv-cache-catalogue:' + compteId; };
  F.sauverCache = function (compteId, catalogue) { ecrire(F.cleCache(compteId), { date: new Date().toISOString(), catalogue: catalogue }); };
  F.lireCache = function (compteId) { return lire(F.cleCache(compteId), null); };
  /* Après trop de PINS faux : on efface le cache commercial, JAMAIS la file d'envoi (rien ne doit se perdre). */
  F.effacerCacheCommercial = function () {
    var s = ls(); if (!s) return 0; var n = 0, cles = [], i;
    for (i = 0; i < s.length; i++) cles.push(s.key(i));
    cles.forEach(function (k) { if (k && k.indexOf('rv-cache-') === 0) { s.removeItem(k); n++; } });
    return n;
  };

  /* ---------- coffre chiffré (.vnd2) : AES-256-GCM, clé dérivée du PIN et liée à l'identifiant de l'appareil ---------- */
  var K = (R.coffre = {});
  function b64(buf) { var s = '', a = new Uint8Array(buf), i; for (i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function deb64(s) { var b = atob(s), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function sub() { var c = window.crypto || globalThis.crypto; if (!c || !c.subtle) throw E('crypto_indisponible', 'Le chiffrement n\'est pas disponible ici (ouvrez depuis localhost ou HTTPS).'); return c; }
  function cle(pin, sel, appareil, it) {
    var c = sub(), enc = new TextEncoder();
    return c.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      var s = new Uint8Array(sel.length + enc.encode(appareil).length); s.set(sel, 0); s.set(enc.encode(appareil), sel.length);
      return c.subtle.deriveKey({ name: 'PBKDF2', salt: s, iterations: it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  K.EXTENSION = '.vnd2';
  K.chiffrer = function (texte, pin, appareilId) {
    var c, sel, iv, it = CFG.pbkdf2Iterations;
    try { c = sub(); } catch (e) { return Promise.reject(e); }
    sel = new Uint8Array(16); iv = new Uint8Array(12); c.getRandomValues(sel); c.getRandomValues(iv);
    return cle(pin, sel, appareilId, it).then(function (k) { return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(texte)); }).then(function (ct) {
      return JSON.stringify({ format: 'reseau-vendeurs-coffre', version: 1, chiffrement: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: it, sel: b64(sel), iv: b64(iv), date: new Date().toISOString(), donnees: b64(ct) });
    });
  };
  K.dechiffrer = function (enveloppe, pin, appareilId) {
    var o; try { o = JSON.parse(enveloppe); } catch (e) { return Promise.reject(E('coffre_invalide', "Ce fichier n'est pas un coffre valide.")); }
    if (!o || o.format !== 'reseau-vendeurs-coffre' || o.version !== 1 || !o.sel || !o.iv || !o.donnees) return Promise.reject(E('coffre_invalide', "Ce fichier n'est pas un coffre de Réseau Vendeurs."));
    var c; try { c = sub(); } catch (e2) { return Promise.reject(e2); }
    return cle(pin, deb64(o.sel), appareilId, o.iterations || CFG.pbkdf2Iterations).then(function (k) { return c.subtle.decrypt({ name: 'AES-GCM', iv: deb64(o.iv) }, k, deb64(o.donnees)); })
      .then(function (pt) { return new TextDecoder().decode(pt); }, function () { throw E('coffre_refuse', 'PIN incorrect, ou coffre créé sur un autre appareil : le coffre est lié à l\'appareil qui l\'a créé.'); });
  };
})();
