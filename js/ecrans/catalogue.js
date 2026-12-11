/* ÉCRAN « Catalogue & stock » — fiches produits (avec ajout au panier) et tableau du stock, dans la même page. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function nbPanier() { return U.nbPanier ? U.nbPanier() : 0; } function sortir(m) { return U.sortir(m); }

  U.SUR_ALLER.catalogue = function (p) { if (p === 'stock') etat.f.vueCat = 'stock'; else if (p === 'fiches') etat.f.vueCat = 'fiches'; };

  function fiches(prods) {
    var f = etat.f, q = f.q.toLowerCase(), cats = ['Tout'], html = '';
    prods.forEach(function (p) { if (cats.indexOf(p.categorie) === -1) cats.push(p.categorie); });
    var liste = prods.filter(function (p) { return (f.cat === 'Tout' || p.categorie === f.cat) && (!q || (p.nom + ' ' + p.sku + ' ' + p.description + ' ' + p.variantes.map(function (v) { return v.libelle + ' ' + v.sku; }).join(' ')).toLowerCase().indexOf(q) !== -1); });
    html += puces('cat', cats, f.cat);
    if (!liste.length) html += vide('Aucun produit ne correspond à votre recherche.');
    liste.forEach(function (p) {
      html += '<details class="carte produit" data-pid="' + p.id + '"' + (f.ouverts[p.id] ? ' open' : '') + '><summary>' + (p.photo ? '<img class="vignette" src="' + p.photo + '" alt="" width="40" height="40">' : '') + '<div><b>' + h(p.nom) + '</b>' + (p.favori ? ' ⭐' : '') + '<div class="petit muted">' + h(p.categorie) + ' · ' + h(p.sku) + ' · ' + p.variantes.length + ' variante(s)</div></div><span>▾</span></summary>' +
        '<p class="petit muted">' + h(p.description) + '</p>' + (U.ficheExtra ? U.ficheExtra(p) : '') + p.variantes.map(function (v) {
          var libre = v.statut === 'epuise';
          return '<div class="variante"><div><b>' + h(v.libelle) + '</b> <span class="muted petit">' + h(v.sku) + '</span><br>' + nb(v.prix) + ' <span class="muted petit">/ ' + h(p.unite) + '</span> ' + badge(v.statut, v.statut_libelle) +
            (v.stock_disponible != null ? ' <span class="petit muted">' + O.nombreFr(v.stock_disponible) + ' ' + h(p.unite) + ' disponible(s)</span>' : '') + (v.remise_max_pct ? '<br><span class="petit muted">Remise autorisée jusqu\'à ' + v.remise_max_pct + ' %</span>' : '') + '</div>' +
            '<div class="ajout"><input id="q-' + v.id + '" inputmode="decimal" value="1" aria-label="Quantité"><button data-act="ajouter" data-vid="' + v.id + '"' + (libre ? ' disabled' : '') + '>Ajouter</button></div></div>';
        }).join('') + '</details>';
    });
    return html;
  }
  function tableau(prods) {
    var f = etat.f, q = f.q.toLowerCase(), lignes = [];
    prods.forEach(function (p) { p.variantes.forEach(function (v) { if ((!f.dispo || v.statut !== 'epuise') && (f.sts !== 'alertes' || v.statut === 'faible' || v.statut === 'epuise') && (!q || (p.nom + ' ' + v.libelle + ' ' + v.sku).toLowerCase().indexOf(q) !== -1)) lignes.push({ p: p, v: v }); }); });
    return '<div class="carte"><div class="puces"><button class="' + (f.sts !== 'alertes' ? 'actif' : '') + '" data-act="filtre" data-k="sts" data-v="tous">Tous les articles</button><button class="' + (f.sts === 'alertes' ? 'actif' : '') + '" data-act="filtre" data-k="sts" data-v="alertes">Stock faible ou épuisé</button></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" style="width:auto;min-height:0" data-ch="f" data-k="dispo"' + (f.dispo ? ' checked' : '') + '> Masquer les articles épuisés</label>' +
      (lignes.length ? '<div class="stk-head"><span>Article</span><span>Prix</span><span>Stock</span><span>Statut</span><span></span></div>' + lignes.map(function (x) {
        return '<div class="stk-row"><span><b>' + h(x.p.nom) + '</b> <span class="muted">' + h(x.v.libelle) + '</span><div class="petit muted">' + h(x.v.sku) + '</div></span><span>' + nb(x.v.prix) + '</span><span class="nb">' + (x.v.stock_disponible == null ? '—' : O.nombreFr(x.v.stock_disponible) + ' ' + h(x.p.unite)) + '</span><span>' + badge(x.v.statut, x.v.statut_libelle) + '</span>' +
          '<span class="droite">' + (x.v.statut === 'epuise' ? '' : '<button class="sec petit-b" data-act="ajout-rapide" data-vid="' + x.v.id + '">＋ Vendre</button>') + '</span></div>';
      }).join('') : vide('Aucun article à afficher.')) + '</div>';
  }
  VUES.catalogue = function () {
    return chargerCatalogue().then(function (prods) {
      var f = etat.f, nbArt = 0, bas = 0, epuise = 0;
      prods.forEach(function (p) { p.variantes.forEach(function (v) { nbArt++; if (v.statut === 'faible') bas++; if (v.statut === 'epuise') epuise++; }); });
      return '<div class="carte"><h2>Catalogue &amp; stock</h2><p class="muted petit">Prix officiels fixés par le propriétaire ; le stock est en lecture seule et revérifié à chaque vente. ' + nbArt + ' article(s)' + (bas ? ' · <span class="ko">' + bas + ' à stock faible</span>' : '') + (epuise ? ' · <span class="ko">' + epuise + ' épuisé(s)</span>' : '') + '.</p>' +
        '<input id="rech-cat" type="search" placeholder="Rechercher un produit, une référence…" value="' + h(f.q) + '" data-in="f" data-k="q"></div>' +
        puces('vueCat', ['fiches', 'stock'], f.vueCat, function (v) { return v === 'fiches' ? '📦 Fiches produits' : '📊 Tableau du stock'; }) + (f.vueCat === 'stock' ? tableau(prods) : fiches(prods));
    });
  };
  Object.assign(ACTIONS, { ajouter: function (el) { var vid = el.dataset.vid; if (U.ajouterAuPanier(vid, num($('#q-' + vid).value))) { /* le badge du panier est déjà mis à jour */ } } });
})();
