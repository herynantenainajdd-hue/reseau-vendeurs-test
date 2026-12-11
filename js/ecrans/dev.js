/* OUTILS DE SIMULATION (?dev=1) : jouent le propriétaire et d'autres vendeurs pour tester les scénarios. Absents de la version de production. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function nbPanier() { return U.nbPanier ? U.nbPanier() : 0; } function sortir(m) { return U.sortir(m); }
  var P = R.prefs;
  function devHtml() {
    var db = R.stockage.metier.db, vs = db.variantes.map(function (v) {
      var p = db.produits.filter(function (x) { return x.id === v.produit_id; })[0];
      return '<option value="' + v.id + '">' + h(p.nom + ' — ' + v.libelle) + (p.type === 'produit' ? ' (stock ' + O.nombreFr(C.stockDisponible(db.mouvements, v.id)) + ')' : '') + '</option>';
    }).join('');
    var dem = db.demandes.filter(function (d) { return d.statut === 'en_attente'; }).map(function (d) {
      return '<div class="ligne"><span class="petit">' + d.type + ' · vendeur ' + d.vendeur_compte_id.slice(-1) + ' · ' + h(d.motif) + '</span><span><button class="petit-b" data-act="dev-approuver" data-id="' + d.id + '" data-t="' + d.type + '">Approuver</button> <button class="danger petit-b" data-act="dev-refuser" data-id="' + d.id + '">Refuser</button></span></div>';
    }).join('') || '<div class="muted petit">Aucune demande en attente.</div>';
    var cpts = db.comptes.filter(function (c) { return c.role === 'seller'; });
    return '<div style="display:flex;justify-content:space-between"><b>🛠 Outils de démonstration (développeur)</b><button class="fant petit-b" data-act="dev-fermer">Fermer</button></div><p class="petit muted">Simule le propriétaire (Logiciel N°1) et d\'autres vendeurs pour tester les scénarios. Ces outils n\'existent pas dans la version de production.</p>' +
      '<h4>Propriétaire : prix et stock</h4><select id="dv-var">' + vs + '</select><div class="grille g2"><input id="dv-prix" inputmode="numeric" placeholder="Nouveau prix (Ar)"><input id="dv-delta" inputmode="decimal" placeholder="Ajustement de stock (+/−)"></div><div class="grille g2" style="margin-top:6px"><button class="petit-b" data-act="dev-prix">Appliquer le prix</button><button class="petit-b" data-act="dev-stock">Ajuster le stock</button></div>' +
      '<h4 style="margin-top:12px">Un autre vendeur vend 1 unité</h4><div class="grille g2"><select id="dv-cpt">' + cpts.map(function (c) { return '<option value="' + c.id + '">Vendeur ' + c.seller_no + '</option>'; }).join('') + '</select><button class="petit-b" data-act="dev-autre">Vendre 1 unité de l\'article ci-dessus</button></div>' +
      '<h4 style="margin-top:12px">Demandes en attente (propriétaire)</h4>' + dem +
      '<h4 style="margin-top:12px">Comptes</h4>' + cpts.map(function (c) { return '<div class="ligne" style="padding:6px 0"><span>Vendeur ' + c.seller_no + ' ' + (c.actif ? '' : '(désactivé)') + '</span><span><button class="petit-b sec" data-act="dev-compte" data-id="' + c.id + '" data-a="' + (c.actif ? '0' : '1') + '">' + (c.actif ? 'Désactiver' : 'Réactiver') + '</button> <button class="petit-b fant" data-act="dev-pin" data-id="' + c.id + '">Réinitialiser le PIN</button></span></div>'; }).join('') +
      '<h4 style="margin-top:12px">Fiabilité</h4><div class="grille g2"><button class="petit-b sec" data-act="dev-panne">' + (R.serveur._panne ? 'Désactiver' : 'Activer') + ' la panne simulée (milieu de transaction)</button><button class="petit-b sec" data-act="dev-inv">Vérifier les invariants</button></div>' +
      '<div class="grille g2" style="margin-top:8px"><a href="autotest.html" class="petit-b" style="text-align:center;padding:10px">Ouvrir l\'auto-test</a><button class="danger petit-b" data-act="dev-reset">Réinitialiser les données fictives</button></div>';
  }
  function devAfficher() { var p = $('#dev-panel'); if (!p) { p = document.createElement('div'); p.id = 'dev-panel'; document.body.appendChild(p); } p.innerHTML = devHtml(); }
  function devApres(texte) { if (texte) toast(texte); devAfficher(); }
  function devErr(e) { toast(msg(e), true); devAfficher(); }
  Object.assign(ACTIONS, {
    'dev-ouvrir': devAfficher, 'dev-fermer': function () { var p = $('#dev-panel'); if (p) p.remove(); },
    'dev-prix': function () { api.dev.proprietaire('owner_set_price', { variante_id: $('#dv-var').value, prix: num($('#dv-prix').value) }).then(function () { devApres('Prix modifié par le propriétaire (les anciennes factures ne changent pas).'); }, devErr); },
    'dev-stock': function () { api.dev.proprietaire('owner_adjust_stock', { variante_id: $('#dv-var').value, delta: num($('#dv-delta').value), motif: 'Ajustement de démonstration' }).then(function () { devApres('Stock ajusté.'); }, devErr); },
    'dev-autre': function () { api.dev.comme($('#dv-cpt').value, 'validate_sale', { idempotency_key: O.uuid(), lignes: [{ variante_id: $('#dv-var').value, quantite: 1 }] }).then(function (r) { devApres('Vente ' + r.numero + ' enregistrée par l\'autre vendeur.'); }, devErr); },
    'dev-approuver': function (el) { api.dev.proprietaire(el.dataset.t === 'annulation' ? 'owner_approve_cancellation' : 'owner_approve_return', { demande_id: el.dataset.id }).then(function () { devApres('Demande approuvée par le propriétaire.'); }, devErr); },
    'dev-refuser': function (el) { api.dev.proprietaire('owner_refuse_request', { demande_id: el.dataset.id, commentaire: 'Refusé (démonstration)' }).then(function () { devApres('Demande refusée.'); }, devErr); },
    'dev-compte': function (el) { api.dev.proprietaire('owner_set_account', { compte_id: el.dataset.id, actif: el.dataset.a === '1' }).then(function () { devApres('Compte modifié.'); }, devErr); },
    'dev-pin': function (el) { api.dev.reinitialiserPin(el.dataset.id).then(function () { devApres('PIN réinitialisé : le vendeur devra en créer un nouveau.'); }); },
    'dev-panne': function () { R.serveur._panne = R.serveur._panne ? null : 'apres_mouvements'; devApres(R.serveur._panne ? 'Panne simulée ACTIVÉE : la prochaine validation échouera au milieu de la transaction et sera annulée.' : 'Panne simulée désactivée.'); },
    'dev-inv': function () { var a = api.dev.invariants(); toast(a.length ? 'ANOMALIES : ' + a.join(' ; ') : 'Aucune anomalie : stock, ventes, factures et paiements sont cohérents.', !!a.length); },
    'dev-reset': function () { if (!confirm('Réinitialiser toutes les données fictives et les PIN ?')) return; api.dev.reinitialiser().then(function () { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('reseau-vendeurs-brouillon') === 0) localStorage.removeItem(k); }); var p = $('#dev-panel'); if (p) p.remove(); sortir('Données de démonstration réinitialisées.'); }); }
  });
})();
