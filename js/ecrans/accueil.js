/* ÉCRAN « Tableau de bord » — chiffres de la période, alertes, raccourcis. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function nbPanier() { return U.nbPanier ? U.nbPanier() : 0; } function sortir(m) { return U.sortir(m); }

  VUES.accueil = function () {
    return Promise.all([appel('get_my_dashboard', { periode: etat.f.per }), chargerCatalogue().catch(function () { return null; })]).then(function (r) {
      var d = r[0], max = Math.max.apply(null, d.par_jour.map(function (x) { return x.total; }).concat([1])), al = d.alertes, a = '';
      if (nbPanier()) a += '<div class="alerte">🛒 Vente en cours : ' + nbPanier() + ' article(s) dans votre panier. <button class="petit-b sec" data-act="aller" data-vue="vente">Reprendre</button></div>';
      if (al.creances_en_retard) a += '<div class="alerte rouge">⏳ ' + al.creances_en_retard + ' créance(s) en retard. <button class="petit-b sec" data-act="aller" data-vue="creances">Voir</button></div>';
      if (al.articles_stock_bas) a += '<div class="alerte">📊 ' + al.articles_stock_bas + ' article(s) à stock faible ou épuisé. <button class="petit-b sec" data-act="aller" data-vue="stock">Voir le stock</button></div>';
      if (al.demandes_en_attente) a += '<div class="alerte">🕓 ' + al.demandes_en_attente + ' demande(s) d\'annulation ou de retour en attente d\'accord du propriétaire.</div>';
      var qts = Object.keys(d.quantites_par_unite).map(function (u) { return O.nombreFr(d.quantites_par_unite[u]) + ' ' + h(u); }).join(' · ') || '—';
      var jour = R.horloge.maintenant().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      return '<div class="carte"><h2>' + (R.horloge.maintenant().getHours() >= 5 && R.horloge.maintenant().getHours() < 18 ? 'Bonjour' : 'Bonsoir') + (U.nomDe(etat.compte.id, etat.compte.nom_affichage) ? ', ' + h(U.nomDe(etat.compte.id, etat.compte.nom_affichage)) : '') + '</h2><div class="muted petit">' + h(jour) + ' · montants en ariary (MGA)</div><div class="gras" style="margin-top:8px">Vos ventes aujourd’hui : ' + mga((d.par_jour[d.par_jour.length - 1] || {}).total || 0) + '</div></div>' +
        '<div class="grille g4" style="margin-bottom:14px"><button class="raccourci" data-act="aller" data-vue="vente"><span class="ic">🛒</span>Nouvelle vente</button><button class="raccourci" data-act="aller" data-vue="catalogue"><span class="ic">📦</span>Catalogue</button>' +
        '<button class="raccourci" data-act="aller" data-vue="creances"><span class="ic">⏳</span>Mes créances</button><button class="raccourci" data-act="aller" data-vue="factures"><span class="ic">📄</span>Mes factures</button></div>' +
        '<div class="carte" style="margin-bottom:14px"><h3>🔗 Mon lien avec le centre</h3><div class="muted petit">Ce que le centre vous envoie (prix, catalogue, stock) et ce que vous lui renvoyez (ventes, demandes, appareils).</div><div style="margin-top:8px"><button class="petit-b" data-act="aller" data-vue="lien">Voir le lien</button></div></div>' + a +
        puces('per', ['jour', 'semaine', 'mois', 'tout'], etat.f.per, periodeLib) +
        '<div class="grille g4" style="margin-bottom:14px"><div class="kpi"><span>Ventes</span><b>' + d.nb_ventes + '</b></div><div class="kpi"><span>Total personnel</span><b>' + mga(d.ca_personnel) + '</b></div>' +
        '<div class="kpi"><span>Paiements reçus</span><b>' + mga(d.paiements_recus) + '</b></div><div class="kpi"><span>Créances à encaisser</span><b>' + mga(d.creances) + '</b></div></div>' +
        '<div class="carte"><h3>Quantités vendues (' + periodeLib(etat.f.per).toLowerCase() + ')</h3><div class="gras">' + qts + '</div>' + (d.nb_annulees ? '<div class="petit muted">' + d.nb_annulees + ' vente(s) annulée(s)</div>' : '') + '</div>' +
        '<div class="carte"><h3>Mes ventes des 7 derniers jours</h3><div class="barres">' + d.par_jour.map(function (x) {
          var lib = new Date(x.jour + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'short' });
          return '<div title="' + mga(x.total) + '"><i style="height:' + Math.round(x.total / max * 70) + 'px"></i>' + h(lib) + '</div>';
        }).join('') + '</div></div>';
    });
  }
})();
