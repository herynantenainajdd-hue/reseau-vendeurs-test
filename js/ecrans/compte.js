/* ÉCRAN « Compte & réglages » — profil et PIN, préférences, mes données (exports, sauvegarde), application et aide. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function nbPanier() { return U.nbPanier ? U.nbPanier() : 0; } function sortir(m) { return U.sortir(m); }
  var P = R.prefs, X = R.exports, J = R.journal, INPUTS = U.INPUTS, CHANGES = U.CHANGES;

  var ONGLETS = [['profil', '👤 Profil'], ['reglages', '⚙️ Préférences'], ['donnees', '💾 Mes données'], ['application', 'ℹ️ Application']];
  U.SUR_ALLER.compte = function (p) { if (ONGLETS.some(function (o) { return o[0] === p; })) etat.f.onglet = p; };
  var ACTIONS_JOURNAL = { 'vente.valider': 'Vente validée', 'paiement.enregistrer': 'Paiement enregistré', 'paiement.client': 'Encaissement client', 'client.creer': 'Client créé', 'client.modifier': 'Client modifié', 'annulation.demander': "Demande d'annulation",
    'retour.demander': 'Demande de retour', 'remboursement.enregistrer': 'Remboursement', 'annulation.approuver': 'Annulation approuvée', 'retour.approuver': 'Retour approuvé' };
  var LIB = {
    theme: { auto: "Automatique (selon l'appareil)", light: 'Clair', dark: 'Sombre' }, langue: { fr: 'Français', mg: 'Malagasy', en: 'English' }, taille: { normal: 'Normale', grand: 'Grande', 'tres-grand': 'Très grande' },
    verrouillage: { 60: '1 minute', 180: '3 minutes', 300: '5 minutes', 900: '15 minutes', 1800: '30 minutes' },
    accueil: { accueil: 'Tableau de bord', catalogue: 'Catalogue & stock', ventes: 'Ventes & factures', clients: 'Clients & créances', vente: 'Nouvelle vente' }, impression: { a4: 'Facture A4', ticket: 'Ticket de caisse 80 mm' }
  };
  function sel(k, valeurs, lib) { return '<select data-ch="pref" data-k="' + k + '" aria-label="' + k + '">' + valeurs.map(function (v) { return '<option value="' + h(v) + '"' + (String(etat.prefs[k]) === String(v) ? ' selected' : '') + '>' + h(lib(v)) + '</option>'; }).join('') + '</select>'; }
  function interr(k) { return '<input type="checkbox" class="sw" data-ch="pref" data-k="' + k + '"' + (etat.prefs[k] ? ' checked' : '') + ' role="switch" aria-label="' + k + '">'; }
  function reglage(titre, aide, ctl) { return '<div class="reglage"><div><b>' + titre + '</b>' + (aide ? '<div class="petit muted">' + aide + '</div>' : '') + '</div>' + ctl + '</div>'; }

  function profil() {
    return Promise.all([appel('get_account'), appel('get_my_activity')]).then(function (r) {
      var c = r[0], act = r[1];
      return '<div class="carte"><span class="pill">VENDEUR N°' + c.seller_no + '</span><h3 style="margin-top:8px">' + h(c.nom_affichage) + '</h3><div class="ligne"><span>Identifiant</span><b>Compte N°' + c.seller_no + '</b></div><div class="ligne"><span>Rôle</span><b>Vendeur partenaire</b></div><div class="ligne"><span>Devise de travail</span><b>Ariary (MGA)</b></div>' +
        '<div class="ligne"><span>Modifier les prix</span><b>Non autorisé</b></div><div class="ligne"><span>Modifier le stock ou le catalogue</span><b>Non autorisé</b></div><div class="ligne"><span>Voir les autres vendeurs</span><b>Non autorisé</b></div>' +
        '<div class="rang" style="margin:10px 0 0"><button class="sec" data-act="verrouiller">🔒 Verrouiller</button><button class="fant" data-act="deconnecter">Se déconnecter</button></div></div>' +
        '<div class="carte"><h3>Changer mon PIN</h3><label for="cp-a">PIN actuel</label><input id="cp-a" type="password" inputmode="numeric" maxlength="6" autocomplete="off"><label for="cp-n">Nouveau PIN (6 chiffres)</label><input id="cp-n" type="password" inputmode="numeric" maxlength="6" autocomplete="off"><label for="cp-c">Confirmer le nouveau PIN</label><input id="cp-c" type="password" inputmode="numeric" maxlength="6" autocomplete="off"><button style="margin-top:10px" id="btn-cp" data-act="changer-pin">Changer mon PIN</button><p class="petit muted">En cas de perte du PIN, contactez le propriétaire : il peut le réinitialiser, jamais le lire.</p></div>' +
        '<div class="carte"><h3>Mon activité récente</h3>' + (act.length ? act.slice(0, 15).map(function (a) { return '<div class="ligne" style="padding:8px 0"><span class="petit">' + h(ACTIONS_JOURNAL[a.action] || a.action) + (a.motif ? ' · ' + h(a.motif) : '') + '</span><span class="petit muted">' + O.dateHeureFr(a.date) + (a.resultat !== 'ok' ? ' · ' + h(a.resultat) : '') + '</span></div>'; }).join('') : vide('Aucune activité.')) + '</div>';
    });
  }
  function preferences() {
    var p = etat.prefs, P_ = P.choix;
    return '<div class="carte"><h3>Apparence</h3>' + reglage('Langue / Fiteny / Language', 'Français, Malagasy ou English.', sel('langue', P_.langue || ['fr', 'mg', 'en'], function (v) { return (LIB.langue && LIB.langue[v]) || v; })) +
      reglage('Thème', 'Clair, sombre ou selon l\'appareil.', sel('theme', P_.theme, function (v) { return LIB.theme[v]; })) +
      reglage('Taille du texte', 'Plus lisible en plein soleil.', sel('taille', P_.taille, function (v) { return LIB.taille[v]; })) + reglage('Affichage compact', 'Réduit les marges pour voir plus de lignes.', interr('compact')) + '</div>' +
      '<div class="carte"><h3>Fonctionnement</h3>' + reglage('Page de démarrage', 'Affichée à chaque connexion.', sel('accueil', P_.accueil, function (v) { return LIB.accueil[v]; })) +
      reglage('Période du tableau de bord', 'Période affichée par défaut.', sel('periode', P_.periode, periodeLib)) + reglage('Confirmer avant de valider une vente', 'Évite les validations par erreur.', interr('confirmer')) +
      reglage('Mode de paiement par défaut', '', sel('modePaiement', P_.modePaiement, function (v) { return v; })) + reglage('Verrouillage automatique', 'Après une période sans activité, le PIN est redemandé.', sel('verrouillage', P_.verrouillage, function (v) { return LIB.verrouillage[v]; })) +
      reglage('Vibration', 'Léger retour à chaque action réussie.', interr('vibration')) + '</div>' +
      '<div class="carte"><h3>Impression</h3>' + reglage('Format', 'A4 pour une facture complète, ticket pour une imprimante de caisse.', sel('impression', P_.impression, function (v) { return LIB.impression[v]; })) +
      '<label for="pf">Message en bas de vos factures (facultatif)</label><textarea id="pf" rows="2" maxlength="200" data-in="pref" data-k="piedFacture" placeholder="Ex. Merci de votre confiance — contact : 034 00 000 00">' + h(p.piedFacture) + '</textarea></div>';
  }
  function donnees() {
    var local = CFG.mode !== 'supabase', btn = function (t, l) { return '<button class="sec" data-act="export-csv" data-t="' + t + '" data-tout="1">⬇️ ' + l + '</button>'; };
    return '<div class="carte"><h3>Exports</h3><p class="muted petit">Fichiers compatibles Excel (séparateur « ; », accents conservés). Ils ne contiennent que vos propres données.</p><div class="grille g2 m1">' +
      btn('ventes', 'Mes factures') + btn('registre', 'Registre des lignes vendues') + btn('paiements', 'Mes paiements') + btn('creances', 'Mes créances') + btn('clients', 'Mes clients') + '</div></div>' +
      (local ? '<div class="carte"><h3>Sauvegarde de cet appareil</h3><p class="muted petit">En mode autonome, toutes les données sont sur cet appareil : sauvegardez-les régulièrement.</p><div class="grille g2 m1"><button data-act="sauvegarder">💾 Sauvegarder</button><button class="sec" data-act="restaurer">📂 Restaurer…</button></div><input type="file" id="f-restore" class="cache" accept=".json,application/json" data-ch="restaure"><button class="fant" style="width:100%;margin-top:8px" data-act="verifier-integrite">🔍 Vérifier la cohérence des données</button></div>' : '');
  }
  function application() {
    var local = CFG.mode !== 'supabase', journal = J.liste.length ? J.liste.slice(0, 8).map(function (j) { return '<div class="ligne" style="padding:6px 0"><span class="petit">' + h(j.type) + ' · ' + h(j.message) + '</span><span class="petit muted">' + O.dateHeureFr(j.date) + '</span></div>'; }).join('') : '<div class="petit muted">Aucune erreur enregistrée.</div>';
    return '<div class="carte"><h3>Application</h3>' + (R.installation ? '<button class="sec" style="width:100%;margin-bottom:10px" data-act="installer">📲 Installer l\'application sur cet appareil</button>' : '') +
      '<div class="ligne"><span>Version</span><b>' + h(CFG.version) + '</b></div><div class="ligne"><span>Mode</span><b>' + (local ? 'Autonome (données locales)' : 'Connecté') + '</b></div><div class="ligne"><span>Fonctionne hors ligne</span><b>' + ((navigator.serviceWorker && navigator.serviceWorker.controller) ? 'Oui' : 'Après le premier chargement') + '</b></div></div>' +
      '<div class="carte"><h3>Journal technique</h3>' + journal + '<div class="grille g2 m1" style="margin-top:10px"><button class="fant petit-b" data-act="vider-journal">Vider le journal</button><button class="danger petit-b" data-act="reset-prefs">Réinitialiser mes préférences</button></div></div>' +
      '<div class="carte petit muted">Les ventes ' + (local ? 'restent sur cet appareil tant que la liaison avec le propriétaire n\'est pas activée.' : 'sont enregistrées dans votre espace sécurisé.') + ' Aide : demandez au propriétaire de réinitialiser votre PIN en cas d\'oubli.</div>';
  }
  VUES.compte = function () {
    var o = etat.f.onglet, tete = '<div class="carte"><h2>Compte &amp; réglages</h2><p class="muted petit">Vos préférences sont propres à votre compte et enregistrées sur cet appareil.</p></div><div class="puces">' +
      ONGLETS.map(function (t) { return '<button class="' + (t[0] === o ? 'actif' : '') + '" data-act="onglet" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var corps = o === 'reglages' ? preferences() : o === 'donnees' ? donnees() : o === 'application' ? application() : profil();
    return Promise.resolve(corps).then(function (c) { return tete + c; });
  };

  function enregistrerPref(k, v) { var n = Object.assign({}, etat.prefs); n[k] = v; etat.prefs = P.sauver(etat.compte.id, n); P.appliquer(etat.prefs); if (k === 'periode') etat.f.per = etat.prefs.periode; }
  Object.assign(ACTIONS, {
    onglet: function (el) { etat.f.onglet = el.dataset.v; rendre(); },
    'changer-pin': function () {
      var b = $('#btn-cp'); b.disabled = true;
      api.changerPin(etat.token, $('#cp-a').value, $('#cp-n').value, $('#cp-c').value).then(function () { toast('PIN modifié.'); ['#cp-a', '#cp-n', '#cp-c'].forEach(function (s) { $(s).value = ''; }); b.disabled = false; }, function (e) { b.disabled = false; toast(msg(e), true); });
    },
    sauvegarder: function () { var db = R.stockage.metier.db; X.telecharger(X.nomFichier('sauvegarde-reseau-vendeurs', null, null, 'json'), X.sauvegarde(db), 'application/json'); toast('Sauvegarde téléchargée (' + db.ventes.length + ' vente(s)).'); },
    restaurer: function () { var f = $('#f-restore'); if (f) { f.value = ''; f.click(); } },
    'verifier-integrite': function () {
      var an = X.verifierIntegrite();
      confirmer({ titre: an.length ? 'Anomalies détectées' : 'Données cohérentes', html: an.length ? an.slice(0, 5).map(h).join('<br>') + (an.length > 5 ? '<br>… et ' + (an.length - 5) + ' autre(s)' : '') + '<br><br>Faites une sauvegarde puis contactez le propriétaire.' : 'Stock, ventes, factures et paiements sont cohérents entre eux.', oui: 'Fermer', non: 'OK' });
    },
    'reset-prefs': function () {
      var motif = window.prompt('Pourquoi voulez-vous réinitialiser vos préférences ? (5 caractères minimum, le propriétaire verra ce motif)', '');
      if (motif === null) return;
      U.appel('request_reset', { motif: motif }).then(function () { toast('Demande envoyée au propriétaire. Vos préférences seront réinitialisées après son accord.'); rendre(); }, function (e) { toast(msg(e), true); });
    },
    'vider-journal': function () { J.vider(); rendre(); },
    installer: function () { if (!R.installation) return; R.installation.prompt(); R.installation = null; setTimeout(rendre, 400); }
  });
  Object.assign(INPUTS, { pref: function (el) { clearTimeout(INPUTS.tp); INPUTS.tp = setTimeout(function () { enregistrerPref(el.dataset.k, el.value); }, 400); } });
  Object.assign(CHANGES, {
    pref: function (el) {
      var k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value; if (k === 'verrouillage') v = Number(v);
      enregistrerPref(k, v); toast('Préférence enregistrée.'); if (k === 'theme' || k === 'langue' || k === 'taille' || k === 'compact' || k === 'impression') rendre();
    },
    restaure: function (el) {
      var f = el.files && el.files[0]; if (!f) return;
      var lire = f.text ? f.text() : new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = ko; r.readAsText(f); });
      lire.then(function (txt) {
        var r = X.lireSauvegarde(txt); if (!r.ok) { toast(r.erreur, true); return; }
        confirmer({ titre: 'Restaurer cette sauvegarde ?', html: 'Sauvegarde du <b>' + O.dateHeureFr(r.date) + '</b> : ' + r.ventes + ' vente(s).<br>Les données actuelles de cet appareil seront <b>remplacées</b>. Vous devrez vous reconnecter.', oui: 'Remplacer mes données', danger: true }).then(function (ok) {
          if (!ok) return; R.stockage.metier.remplacer(r.db); try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('reseau-vendeurs-brouillon') === 0) localStorage.removeItem(k); }); } catch (e) { /* ignoré */ }
          sortir('Sauvegarde restaurée. Reconnectez-vous pour continuer.');
        });
      }, function () { toast('Lecture du fichier impossible.', true); });
    }
  });
  /* I7 : enveloppes déposées par d'autres modules (v324), appliquées ici, dans n'importe quel ordre. */
  U.enveloppesCompte = U.enveloppesCompte || [];
  U.compteMonte = true;
  U.enveloppesCompte.forEach(function (f) { VUES.compte = f(VUES.compte); });
  U.enveloppesCompte = [];
})();
