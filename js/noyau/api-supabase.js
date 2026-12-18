/* Couche API — MODE CONNECTÉ (Supabase). Actif seulement si config.mode === 'supabase'.
   Même contrat que api.js (appeler(jeton, nom, charge) → Promise) : l'interface ne change pas.
   Aucune bibliothèque externe : appels HTTP directs vers l'authentification et les fonctions serveur (RPC).
   Seule la clé PUBLIQUE est utilisée ; la sécurité repose sur les politiques RLS et les fonctions serveur (migrations 011 à 014). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  if (!R.config || R.config.mode !== 'supabase') return;
  var E = R.erreur, O = R.outils, A = R.auth, CFG = R.config, S = CFG.supabase || {};
  var ET = { session: null, espace: S.espaceId || '', compte: null };

  var MESSAGES = {
    permission_refusee: "Cette action n'est pas autorisée pour ce compte.", compte_desactive: 'Ce compte a été désactivé par le propriétaire.',
    authentication_required: 'Session expirée. Reconnectez-vous.', introuvable: 'Élément introuvable.', panier_vide: 'Le panier est vide.',
    quantite_invalide: 'Quantité invalide.', variante_invalide: "Un article n'existe plus ou n'est plus en vente.", prix_absent: 'Aucun prix officiel pour cet article.',
    remise_non_autorisee: 'La remise dépasse le maximum autorisé.', cle_idempotence_invalide: "Clé d'opération manquante ou invalide : rien n'a été enregistré.",
    cle_idempotence_conflit: "Cette clé d'opération a déjà servi pour une opération différente.", paiement_invalide: 'Paiement invalide.', taux_absent: "Aucun taux de change n'est enregistré pour cette devise.",
    facture_annulee: 'Cette facture est annulée : aucun paiement possible.', deja_soldee: 'Cette facture est déjà soldée.', deja_annulee: 'Cette vente est déjà annulée.',
    demande_deja_en_cours: "Une demande d'annulation est déjà en attente.", demande_deja_traitee: 'Cette demande a déjà été traitée.', donnee_invalide: 'Données invalides : vérifiez les champs saisis.',
    echeance_invalide: "La date d'échéance est invalide.", client_invalide: 'Client introuvable ou non autorisé.', parametres_absents: "Les paramètres du réseau ne sont pas encore configurés par le propriétaire.",
    sale_amounts_are_immutable: 'Une vente validée ne peut plus être modifiée.',
    session_revoquee: 'Vous avez été déconnecté à distance. Reconnectez-vous avec votre PIN.',
    appareil_bloque: 'Cet appareil a été bloqué par le propriétaire.',
    appareil_non_appaire: "Cet appareil n'est pas appairé. Demandez un code d'appairage au propriétaire.",
    appareil_courant: "C'est l'appareil que vous utilisez : utilisez « Se déconnecter ».",
    module_inactif: "Ce module n'est pas activé pour votre compte. Demandez son activation au propriétaire.",
    palier_non_autorise: "Ce palier de prix n'est pas autorisé pour votre compte.",
    trop_de_demandes: 'Vous avez déjà 5 demandes en attente : attendez la réponse du siège.',
    trop_d_essais: 'Trop de codes erronés. Réessayez dans 5 minutes.',
    code_appairage_invalide: "Code d'appairage invalide, expiré ou déjà utilisé.",
    devis_expire: 'Ce devis a expiré. Refaites-en un nouveau.',
    devis_non_ouvert: "Ce devis n'est plus ouvert.",
    lien_invalide: 'Ce lien est invalide, expiré ou révoqué.',
    photo_invalide: 'La photo doit être une image (PNG, JPEG ou WebP) de 150 Ko au plus.',
    coffre_refuse: 'PIN incorrect, ou coffre créé sur un autre appareil.',
    coffre_invalide: "Ce fichier n'est pas un coffre valide.",
    file_pleine: "La file d'attente est pleine. Connectez-vous pour envoyer les opérations en attente.",
    en_attente: "Pas de connexion : l'opération est gardée sur cet appareil et sera envoyée automatiquement, une seule fois.",
    deja_traitee: 'Cette demande a déjà reçu une réponse.'
  };
  function detailsDe(j) { try { return j && j.details ? JSON.parse(j.details) : {}; } catch (e) { return {}; } }
  function erreurServeur(statut, j) {
    var code = (j && (j.message || j.msg || j.error_description || j.error)) || 'erreur_interne', d = detailsDe(j), msg = MESSAGES[code];
    /* Serveur pas encore mis à jour : c'est LA cause de « la caisse ne s'ouvre pas ».
       On le dit clairement au lieu d'afficher un code technique. */
    if ((j && j.code === 'PGRST202') || /Could not find the function|function .* does not exist/i.test(String(code))) {
      return E('serveur_incomplet', "Le serveur n'est pas à jour : exécutez la migration 030 dans Supabase. Sans elle, la caisse, les frais, la tournée et l'objectif ne peuvent pas fonctionner.", { fonction: (j && j.message) || '' });
    }
    if ((j && j.code === '42501') || /permission denied for function/i.test(String(code))) {
      return E('permission_refusee', "Cette action est refusée par le serveur pour votre compte. Vérifiez vos droits dans le Logiciel N°1 (onglet Vendeurs), ou demandez au propriétaire.");
    }
    if (statut === 401 || /JWT|expired/i.test(String(code))) return E('session_expiree', 'Session expirée. Reconnectez-vous.');
    if (code === 'authentication_required') return E('session_invalide', MESSAGES.authentication_required);
    if (code === 'stock_insuffisant') msg = 'Stock insuffisant pour « ' + (d.libelle || 'cet article') + ' »' + (d.disponible != null ? ' : ' + O.nombreFr(d.disponible) + ' ' + (d.unite || '') + ' disponible(s).' : '.');
    if (code === 'prix_modifie') msg = 'Les prix ont changé depuis votre panier. Vérifiez le nouveau total : ' + O.mga(d.total_serveur) + '.';
    if (code === 'paiement_depasse') msg = 'Le paiement dépasse le montant dû (' + O.mga(d.solde) + ').';
    if (code === 'quantite_invalide' && d.produit) msg = 'Quantité invalide pour « ' + d.produit + ' ».';
    if (code === 'Invalid login credentials' || code === 'invalid_credentials') return E('identifiants_invalides', 'E-mail ou mot de passe incorrect.');
    if (!msg && /^[a-z_]+$/.test(String(code))) msg = null;
    return E(typeof code === 'string' && /^[a-z_]+$/.test(code) ? code : 'erreur_interne', msg || "Une erreur est survenue. Rien n'a été enregistré.", d);
  }
  function http(chemin, opt, tentative) {
    opt = opt || {};
    var h = { apikey: S.clePublique, 'Content-Type': 'application/json' };
    if (opt.jeton) h.Authorization = 'Bearer ' + opt.jeton;
    return fetch(S.url.replace(/\/+$/, '') + chemin, { method: opt.methode || 'POST', headers: h, body: opt.corps ? JSON.stringify(opt.corps) : undefined }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) throw erreurServeur(r.status, j);
        return j;
      });
    }, function () {
      throw E('reseau_indisponible', "Connexion impossible. Rien n'est perdu : réessayez, la vente ne sera enregistrée qu'une seule fois.");
    });
  }
  function rafraichir() {
    if (!ET.session || !ET.session.refresh) return Promise.reject(E('session_expiree', 'Session expirée. Reconnectez-vous.'));
    return http('/auth/v1/token?grant_type=refresh_token', { corps: { refresh_token: ET.session.refresh } }).then(function (j) { ET.session.jeton = j.access_token; ET.session.refresh = j.refresh_token || ET.session.refresh; return ET.session.jeton; },
      function () { throw E('session_expiree', 'Session expirée. Reconnectez-vous.'); });
  }
  function rpc(nom, charge, deja) {
    if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.estRpcInterditeTerrain && window.SOCLE_FEDERATEUR.estRpcInterditeTerrain(nom)) {
      return Promise.reject(E('permission_refusee', 'Action réservée au centre (Logiciel N°1) : interdite depuis le terrain.'));
    }
    return http('/rest/v1/rpc/' + nom, { jeton: ET.session.jeton, corps: { p_workspace: ET.espace, p_payload: charge || {} } }).catch(function (e) {
      if (e.code === 'session_expiree' && !deja) return rafraichir().then(function () { return rpc(nom, charge, true); });
      throw e;
    });
  }
  /* Le serveur renvoie les échéances en date simple (AAAA-MM-JJ) ; on normalise l'envoi. */
  function normaliser(charge) {
    if (charge && charge.echeance) { charge = Object.assign({}, charge); charge.echeance = String(charge.echeance).slice(0, 10); }
    /* Client « comptoir » ou identifiant de démonstration (non UUID) : on ne l'envoie pas, le serveur range la vente en client comptoir. */
    if (charge && charge.client_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(charge.client_id))) {
      charge = Object.assign({}, charge); delete charge.client_id;
    }
    return charge;
  }

  /* Contrat d'échange : si le serveur annonce un autre contrat que cette application, la synchronisation est bloquée avec un message clair.
     Un serveur qui ne connaît pas encore la fonction (migration 016 non appliquée) n'est pas bloquant : on l'indique au journal. */
  function contratCompatible() {
    var t0 = Date.now();
    return rpc('get_sync_contract', {}).then(function (c) {
      if (c && c.server_time && R.file) R.file.mesurerHorloge(c.server_time, t0, Date.now());
      var v = typeof c === 'string' ? c : (c && c.sync_contract) || c;
      if (v && String(v) !== String(CFG.syncContract)) { ET.session = null; throw E('contrat_incompatible', 'Cette application (contrat ' + CFG.syncContract + ') et le serveur (contrat ' + v + ') ne sont plus compatibles. Mettez l\'application à jour avant de continuer.'); }
    }, function (e) { if (e && e.code === 'contrat_incompatible') throw e; if (R.file) R.file.noter('entrant', 'get_sync_contract', 0, 0, 'ignore', e && e.code); });
  }
  R.api = {
    typeConnexion: 'email',
    mode: function () { return { mode: 'supabase', fictif: false, nom: 'Connecté à votre espace sécurisé (Supabase)' }; },
    comptes: function () { return Promise.resolve([]); },
    connecterCloud: function (email, motDePasse) {
      var e = String(email || '').trim();
      if (!e || !motDePasse) return Promise.reject(E('identifiants_invalides', 'Saisissez votre e-mail et votre mot de passe.'));
      return http('/auth/v1/token?grant_type=password', { corps: { email: e, password: motDePasse } }).then(function (j) {
        ET.session = { jeton: j.access_token, refresh: j.refresh_token, userId: j.user && j.user.id };
        var q = '/rest/v1/seller_network_accounts?select=workspace_id,seller_no,display_name,active&user_id=eq.' + encodeURIComponent(ET.session.userId) + (ET.espace ? '&workspace_id=eq.' + encodeURIComponent(ET.espace) : '');
        return http(q, { methode: 'GET', jeton: ET.session.jeton });
      }).then(function (rows) {
        var a = rows && rows[0];
        if (!a) { ET.session = null; throw E('permission_refusee', "Ce compte n'est pas un vendeur partenaire de ce réseau."); }
        if (!a.active) { ET.session = null; throw E('compte_desactive', MESSAGES.compte_desactive); }
        ET.espace = a.workspace_id; ET.compte = { id: ET.session.userId, seller_no: a.seller_no, nom_affichage: a.display_name };
        return contratCompatible().then(function () { return rpc('register_device', (function () { var i = R.auth.infoAppareil(); return { device_id: i.appareil_id, nom: i.nom, plateforme: i.plateforme }; })()).then(function () { return a; }, function (e) { if (e && (e.code === 'appareil_bloque' || e.code === 'appareil_non_appaire')) { ET.session = null; throw e; } return a; }); });
      }).then(function (a) {
        A.resoudreCompte = function (id) { return { id: id, role: 'seller', actif: true, seller_no: ET.compte.seller_no, nom_affichage: ET.compte.nom_affichage }; };
        return { token: ET.session.jeton, compte: ET.compte };
      });
    },
    creerPin: function (id, pin, conf) { return A.creerPin(id, pin, conf); },
    connecter: function (id, pin) { return A.connecter(id, pin); },
    reverifierPin: function (token, pin) { return A.connecter(ET.compte.id, pin).then(function (r) { delete A._sessions[r.token]; return true; }); },
    changerPin: function (token, a, n, c) {
      var tmp;
      return A.connecter(ET.compte.id, a).then(function (r) { A._sessions[r.token] && (tmp = r.token); return A.changerPin(r.token, a, n, c); });
    },
    deconnecter: function () {
      var j = ET.session && ET.session.jeton; ET.session = null; ET.compte = null;
      return j ? http('/auth/v1/logout', { jeton: j }).catch(function () { return null; }) : Promise.resolve();
    },
    /* Envoi sans mise en file (utilisé par la file elle-même pour ne jamais se ré-enfiler). */
    envoyerDirect: function (token, nom, charge) {
      if (!ET.session) return Promise.reject(E('session_invalide', 'Session invalide. Reconnectez-vous.'));
      return rpc(nom, normaliser(charge));
    },
    /* Lecture publique d'une facture partagée : jeton seul, clé publique seulement. */
    facturePartagee: function (jeton) {
      return http('/rest/v1/rpc/get_shared_invoice', { corps: { p_token: jeton } });
    },
    /* Appairage : le serveur RENVOIE le refus ({erreur}) pour que le compteur d'essais survive ; on le retransforme en erreur ici. */
    appairer: function (code, info) {
      if (!ET.session) return Promise.reject(E('session_invalide', 'Connectez-vous d\'abord, puis saisissez le code.'));
      return rpc('pair_device', { code: code, device_id: info && info.appareil_id, nom: info && info.nom, plateforme: info && info.plateforme }).then(function (r) {
        if (r && r.erreur) throw E(r.erreur, r.erreur === 'trop_d_essais' ? 'Trop de codes erronés. Réessayez dans 5 minutes.' : "Code d'appairage invalide, expiré ou déjà utilisé.");
        return r;
      });
    },
    appeler: function (token, nom, charge) {
      if (!ET.session) return Promise.reject(E('session_invalide', 'Session invalide. Reconnectez-vous.'));
      var p = rpc(nom, normaliser(charge));
      if (!R.file || R.file.REJOUABLES.indexOf(nom) === -1) return p;
      /* Écriture protégée par une clé d'opération : sans réseau, on la GARDE et on la renverra une seule fois. */
      return p.catch(function (e) {
        if (!e || e.code !== 'reseau_indisponible') throw e;
        var op; try { op = R.file.enfiler(token, nom, charge); } catch (e2) { throw e; }
        throw E('en_attente', "Pas de connexion : l'opération est gardée sur cet appareil et sera envoyée automatiquement, une seule fois.", { op_id: op.op_id });
      });
    }
  };
})();
