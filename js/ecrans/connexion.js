/* ÉCRAN — connexion, création et saisie du PIN, verrouillage, déconnexion. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, api = R.api, CFG = R.config, P = R.prefs, O = R.outils;
  function toast(a, b) { return U.toast(a, b); }
  function msg(e) { return U.msg(e); }
  function activite() { return U.activite(); }
  function aller(a, b, c, d) { return U.aller(a, b, c, d); }

    /* Carte « rejoindre le réseau » : affichée seulement en mode démonstration.
       Elle évite de modifier un fichier à la main : l'adresse et la clé publique
       sont enregistrées sur le téléphone, puis l'application redémarre en mode connecté. */
    function blocReseau() {
      return '<div class="carte" style="margin-top:12px"><h3>Travailler avec le réseau du propriétaire</h3>' +
        '<p class="muted petit">Ce téléphone fonctionne pour l\'instant en démonstration : les ventes restent ici, ' +
        'rien ne part au centre. Pour travailler réellement, revenez au réseau officiel, ou saisissez un autre réseau.</p>' +
        '<button class="petit-b" data-act="reseau-officiel">Revenir au réseau officiel</button>' +
        '<p style="margin-top:8px"><button class="fant petit-b" data-act="reseau-config">Connecter un autre réseau</button></p></div>';
    }
    function ecranConfigReseau() {
      $('#connexion').innerHTML = '<div class="carte"><span class="pill">LOGICIEL N°2</span><h2 style="margin-top:8px">Connecter cet appareil au réseau</h2>' +
        '<p class="muted petit">Ces deux informations viennent du propriétaire (Logiciel N°1 → Liaison → Relier le réseau). ' +
        'N\'utilisez jamais ici une clé « secret » ou « service_role ».</p>' +
        '<label for="rz-url">Adresse du projet (https://…supabase.co)</label><input id="rz-url" type="url" inputmode="url" placeholder="https://votre-projet.supabase.co" autocomplete="off" value="' + h(CFG.supabase.url || '') + '">' +
        '<label for="rz-cle">Clé publique (publishable / anon)</label><input id="rz-cle" type="text" autocomplete="off" placeholder="sb_publishable_…" value="' + h(CFG.supabase.clePublique || '') + '">' +
        '<div class="erreur" id="rz-err"></div>' +
        '<button style="width:100%;margin-top:14px" data-act="reseau-enregistrer">Enregistrer et connecter</button>' +
        '<p><button class="fant petit-b" data-act="reseau-annuler">Annuler</button></p></div>';
      $('#connexion').classList.remove('cache'); $('#app').classList.add('cache');
    }

    /* Vérifie, sans se connecter, que le serveur répond et annonce son schéma.
       Le contrat ne contient aucun secret : version + heure du serveur seulement. */
    function verifierServeur() {
      var zone = $('#cl-serveur'); if (!zone) return;
      var base = String(CFG.supabase.url || '').replace(/\/+$/, ''), cle = CFG.supabase.clePublique || '';
      if (!base || !cle) { zone.textContent = 'Réseau non configuré sur cet appareil.'; return; }
      if (typeof fetch !== 'function') { zone.textContent = 'Ce navigateur ne peut pas vérifier le serveur (fetch absent).'; return; }
      var fin = function (txt, souci) { var z = $('#cl-serveur'); if (!z) return; z.textContent = txt; z.className = 'petit ' + (souci ? 'rouge' : 'muted'); };
      var ctrl = window.fetch ? new AbortController() : null;
      var minuteur = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
      fetch(base + '/rest/v1/rpc/get_sync_contract', {
        method: 'POST', signal: ctrl ? ctrl.signal : undefined,
        headers: { apikey: cle, Authorization: 'Bearer ' + cle, 'Content-Type': 'application/json' },
        body: '{"p_payload":{}}'
      }).then(function (r) {
        return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { } return { ok: r.ok, j: j }; });
      }).then(function (x) {
        if (minuteur) clearTimeout(minuteur);
        if (x.ok && x.j && x.j.schema) {
          var aJour = String(x.j.schema) >= '030';
          fin('Serveur joignable · schéma ' + x.j.schema + ' · version ' + x.j.version + (aJour ? ' ✓' : ' — mise à jour 030 à exécuter'), !aJour);
        } else if (x.j && /permission denied/i.test(String(x.j.message || ''))) {
          fin('Serveur joignable, mais la migration 030 n\'est pas exécutée (lecture du contrat refusée).', true);
        } else if (x.j && (x.j.code === 'PGRST202' || /Could not find the function/i.test(String(x.j.message || '')))) {
          fin('Serveur joignable, mais il n\'a pas la fonction get_sync_contract : exécutez la migration 030.', true);
        } else {
          fin('Serveur joignable, réponse inattendue : ' + String((x.j && x.j.message) || 'inconnue'), true);
        }
      }).catch(function (e) {
        if (minuteur) clearTimeout(minuteur);
        fin(e && e.name === 'AbortError' ? 'Serveur injoignable (délai dépassé). Vérifiez l\'adresse.' : 'Serveur injoignable : ' + (e && e.message ? e.message : 'réseau indisponible'), true);
      });
    }

    function ecranComptes(message) {
    var ctxCrypto = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.verifierContexteCrypto) ? window.SOCLE_FEDERATEUR.verifierContexteCrypto() : { ok: true };
    var msgCrypto = (!ctxCrypto.ok && !message) ? (ctxCrypto.raison + ' ' + ctxCrypto.conseil) : message;
    if (api.typeConnexion === 'email') {
      $('#connexion').innerHTML = '<div class="carte"><span class="pill">LOGICIEL N°2</span><h2 style="margin-top:8px">Cerveau &amp; Réseau Vendeurs</h2><p class="muted petit">Connectez-vous avec le compte créé pour vous par le propriétaire. Un PIN de 6 chiffres protégera ensuite cet appareil.</p>' +
        (msgCrypto ? '<div class="alerte">' + h(msgCrypto) + '</div>' : '') + '<label for="cl-email">Adresse e-mail</label><input id="cl-email" type="email" autocomplete="username" inputmode="email"><label for="cl-mdp">Mot de passe</label><input id="cl-mdp" type="password" autocomplete="current-password">' +
        '<button style="width:100%;margin-top:14px" id="btn-cl" data-act="connexion-cloud">Se connecter</button>' +
        '<p style="margin-top:10px"><button class="fant petit-b" data-act="reseau-config">Changer de réseau</button>' +
        '<button class="fant petit-b" data-act="reseau-demo">Essayer sans réseau (démonstration)</button></p>' +
        '<p class="muted petit" id="cl-serveur">Réseau : ' + h(CFG.supabase.url || 'non configuré') + '</p></div>';
      verifierServeur();
      $('#connexion').classList.remove('cache'); $('#app').classList.add('cache'); return;
    }
    api.comptes().then(function (cs) {
      $('#connexion').innerHTML = '<div class="carte"><span class="pill">LOGICIEL N°2</span><h2 style="margin-top:8px">Cerveau &amp; Réseau Vendeurs</h2><p class="muted petit">Choisissez votre compte vendeur. En version connectée, chaque vendeur s\'identifie d\'abord avec son propre compte sécurisé ; le PIN sert ensuite à reverrouiller l\'appareil.</p>' +
        (message ? '<div class="alerte">' + h(message) + '</div>' : '') +
        cs.map(function (c) {
          return '<button class="compte-btn" data-act="choisir-compte" data-id="' + c.id + '"' + (c.actif ? '' : ' disabled') + '><span><b>' + h(U.nomDe(c.id, c.nom_affichage) || 'Espace ' + c.seller_no) + '</b></span>' +
            '<span class="badge ' + (c.actif ? (c.pin_defini ? 'b-payee' : 'b-partielle') : 'b-annulee') + '">' + (c.actif ? (c.pin_defini ? 'PIN défini' : 'PIN à créer') : 'Désactivé') + '</span></button>';
        }).join('') + '</div>' + blocReseau();
      $('#connexion').classList.remove('cache'); $('#app').classList.add('cache');
    });
  }
  function ecranPin(titre, aide, sousAct) {
    var n = etat.pin.saisie.length, pts = '';
    for (var i = 0; i < CFG.pinLongueur; i++) pts += '<i class="' + (i < n ? 'plein' : '') + '"></i>';
    var touches = '';
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (d) { touches += '<button data-act="pin" data-d="' + d + '">' + d + '</button>'; });
    touches += '<button class="vide"></button><button data-act="pin" data-d="0">0</button><button data-act="pin-eff" aria-label="Effacer">⌫</button>';
    return '<div class="carte centre"><h2>' + h(titre) + '</h2><p class="muted petit">' + h(aide) + '</p><div class="points" id="points">' + pts + '</div><div class="clavier">' + touches + '</div><div class="erreur" id="pin-err">' + h(etat.pin.erreur || '') + '</div>' +
      '<p><button class="fant petit-b" data-act="' + (sousAct || 'pin-retour') + '">' + (etat.verrou ? 'Changer de compte' : '← Choisir un autre compte') + '</button></p></div>';
  }
  function afficherPin() {
    var p = etat.pin, c = p.compte, zone = $('#connexion');
    var t = { entrer: [U.nomDe(c.id, c.nom_affichage) || 'Espace ' + c.seller_no, 'Entrez votre PIN personnel (6 chiffres).'],
      creer1: ['Créer votre PIN', 'Choisissez 6 chiffres que vous seul connaissez. Pas de suite (123456) ni de chiffres répétés.'],
      creer2: ['Confirmez votre PIN', 'Saisissez à nouveau le même PIN.'], verrou: ['Session verrouillée', 'Entrez votre PIN pour continuer, ' + c.nom_affichage + '.'] }[p.mode];
    zone.innerHTML = ecranPin(t[0], t[1], etat.verrou ? 'deconnecter' : 'pin-retour'); zone.classList.remove('cache');
  }
  function majPoints() {
    var n = etat.pin.saisie.length, pts = $('#points'); if (!pts) return;
    pts.innerHTML = new Array(CFG.pinLongueur + 1).join('0').split('').map(function (z, i) { return '<i class="' + (i < n ? 'plein' : '') + '"></i>'; }).join('');
  }
  function saisirPin(ch) {
    var p = etat.pin; if (!p || p.occupe) return;
    if (ch === 'eff') p.saisie = p.saisie.slice(0, -1); else if (p.saisie.length < CFG.pinLongueur) p.saisie += ch;
    p.erreur = ''; majPoints(); var e = $('#pin-err'); if (e) e.textContent = '';
    if (p.saisie.length === CFG.pinLongueur) setTimeout(validerPin, 120);
  }
  function erreurPin(m) { etat.pin.saisie = ''; etat.pin.occupe = false; etat.pin.erreur = m; majPoints(); var e = $('#pin-err'); if (e) e.textContent = m; }
  function validerPin() {
    var p = etat.pin, s = p.saisie; p.occupe = true;
    if (p.mode === 'creer1') {
      var f = R.auth.pinFaible(s); if (f) return erreurPin(f);
      p.premier = s; p.saisie = ''; p.mode = 'creer2'; p.occupe = false; return afficherPin();
    }
    if (p.mode === 'creer2') {
      return api.creerPin(p.compte.id, p.premier, s).then(function () { return p.session || api.connecter(p.compte.id, s); }).then(ouvrirSession, function (e) {
        if (e.code === 'pin_different') { p.mode = 'creer1'; p.premier = ''; p.saisie = ''; p.erreur = msg(e); p.occupe = false; afficherPin(); } else erreurPin(msg(e));
      });
    }
    if (p.mode === 'verrou') return api.reverifierPin(etat.token, s).then(function () { etat.verrou = false; etat.pin = null; activite(); $('#connexion').classList.add('cache'); $('#app').classList.remove('cache'); }, function (e) { erreurPin(msg(e)); });
    api.connecter(p.compte.id, s).then(ouvrirSession, function (e) { erreurPin(msg(e)); });
  }
  function ouvrirSession(r) {
    etat.token = r.token; etat.compte = r.compte; etat.pin = null; etat.verrou = false; etat.vue = 'accueil'; etat.param = null; etat.form = null; etat.conf = null;
    etat.prefs = P.charger(r.compte.id); P.appliquer(etat.prefs); etat.f.per = etat.prefs.periode; etat.limite = {};
    U.chargerPanier(); $('#connexion').classList.add('cache'); $('#app').classList.remove('cache'); activite(); U.construireMenus();
    var d = U.lireHash(), dest = d && U.resoudre(d.vue, d.param);
    if (!dest || !U.VUES[dest.vue]) dest = U.resoudre(etat.prefs.accueil, null);
    etat.hist = 0; try { history.replaceState({ n: 0 }, '', '#/' + dest.vue + (dest.param ? '/' + encodeURIComponent(dest.param) : '')); } catch (e) { /* ignoré */ }
    aller(dest.vue, dest.param, null, { histo: false });
  }
  function sortir(message) {
    if (etat.token) api.deconnecter(etat.token);
    etat.token = null; etat.compte = null; etat.verrou = false; etat.pin = null; etat.panier = null; etat.prefs = null; P.appliquer(P.appareil());
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignoré */ }
    $('#feuille').classList.add('cache'); if (etat.modale) etat.modale(false); ecranComptes(message);
  }
  function verrouiller() {
    if (!etat.token || etat.verrou) return;
    etat.verrou = true; etat.pin = { mode: 'verrou', saisie: '', compte: etat.compte };
    $('#app').classList.add('cache'); $('#feuille').classList.add('cache'); afficherPin();
  }

  U.ecranComptes = ecranComptes; U.afficherPin = afficherPin; U.sortir = sortir; U.verrouiller = verrouiller; U.ouvrirSession = ouvrirSession; U.saisirPin = saisirPin;
  Object.assign(U.ACTIONS, {
    verrouiller: verrouiller,
    deconnecter: function () { sortir(); },
    'choisir-compte': function (el) {
      api.comptes().then(function (cs) { var c = cs.filter(function (x) { return x.id === el.dataset.id; })[0]; etat.pin = { mode: c.pin_defini ? 'entrer' : 'creer1', saisie: '', compte: c }; afficherPin(); });
    },
    pin: function (el) { saisirPin(el.dataset.d); },
    'pin-eff': function () { saisirPin('eff'); },
    'pin-retour': function () { etat.pin = null; ecranComptes(); },
    'reseau-config': function () { ecranConfigReseau(); },
    'reseau-annuler': function () { ecranComptes(); },
    'reseau-oublier': function () { try { window.localStorage.removeItem('rv.reseau'); } catch (e) { } window.location.reload(); },
    'reseau-officiel': function () {
      try { window.localStorage.removeItem('rv.reseau'); window.localStorage.removeItem('rv.demo'); } catch (e) { }
      window.location.reload();
    },
    'reseau-demo': function () {
      try { window.localStorage.setItem('rv.demo', '1'); } catch (e) { }
      window.location.reload();
    },
    'reseau-enregistrer': function () {
      var u = String($('#rz-url').value || '').trim().replace(/\/+$/, ''), k = String($('#rz-cle').value || '').trim(), err = $('#rz-err');
      if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(u)) { err.textContent = 'Adresse invalide : elle doit commencer par https://'; return; }
      if (k.length < 20) { err.textContent = 'Clé publique trop courte : copiez la clé complète depuis Supabase.'; return; }
      if (/service_role|secret/i.test(k)) { err.textContent = "N'utilisez jamais une clé secrète dans le navigateur."; return; }
      try { window.localStorage.setItem('rv.reseau', JSON.stringify({ url: u, cle: k })); } catch (e) { err.textContent = 'Ce navigateur refuse le stockage local.'; return; }
      window.location.reload();
    },
    'connexion-cloud': function () {
      var b = $('#btn-cl'); b.disabled = true; b.textContent = 'Connexion…';
      api.connecterCloud($('#cl-email').value, $('#cl-mdp').value).then(function (sess) {
        if (R.auth.pinDefini(sess.compte.id)) ouvrirSession(sess);
        else { etat.pin = { mode: 'creer1', saisie: '', compte: sess.compte, session: sess }; afficherPin(); }
      }, function (e) { b.disabled = false; b.textContent = 'Se connecter'; toast(msg(e), true); });
    }
  });
})();
