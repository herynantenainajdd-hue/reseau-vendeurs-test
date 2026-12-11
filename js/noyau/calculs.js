/* Couche CALCULS — fonctions pures, sans accès aux données ni à l'interface.
   Montants en ariary entiers (MGA). Quantités : 3 décimales maximum. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var C = (R.calculs = {});

  C.brutLigne = function (q, pu) { return Math.round(q * pu); };
  /* Total de ligne = quantité × prix unitaire − remise */
  C.totalLigne = function (q, pu, remise) { return C.brutLigne(q, pu) - Math.round(remise || 0); };
  C.plafondRemise = function (q, pu, pct) { return Math.floor(C.brutLigne(q, pu) * (pct || 0) / 100); };

  C.totauxFacture = function (lignes, frais, taxePct) {
    var brut = 0, remises = 0, i;
    for (i = 0; i < lignes.length; i++) { brut += C.brutLigne(lignes[i].quantite, lignes[i].prix_unitaire); remises += Math.round(lignes[i].remise || 0); }
    var net = brut - remises;
    var taxes = Math.round(net * (taxePct || 0) / 100);
    var f = Math.round(frais || 0);
    return { sous_total_brut: brut, remises: remises, sous_total_net: net, frais: f, taxes: taxes, total: net + f + taxes };
  };

  /* Encaissé net = paiements valides − remboursements (montants MGA signés). */
  C.encaisse = function (paiements, factureId) {
    var s = 0;
    for (var i = 0; i < paiements.length; i++) {
      var p = paiements[i];
      if (p.facture_id === factureId && p.statut === 'valide') s += p.montant_mga;
    }
    return s;
  };
  C.totalNet = function (facture) { return facture.total - (facture.retourne_mga || 0); };
  C.solde = function (facture, encaisse) { return facture.annulee ? 0 : C.totalNet(facture) - encaisse; };

  /* Statut de base + indicateur de retard. */
  C.statutFacture = function (facture, encaisse, now) {
    if (facture.annulee) return { code: 'annulee', libelle: 'Annulée', enRetard: false };
    var solde = C.solde(facture, encaisse);
    var code = solde <= 0 ? 'payee' : (encaisse > 0 ? 'partielle' : 'non_payee');
    var libelle = { payee: 'Payée', partielle: 'Partiellement payée', non_payee: 'Non payée' }[code];
    var enRetard = solde > 0 && !!facture.echeance && new Date(facture.echeance).getTime() < now.getTime();
    return { code: code, libelle: libelle, enRetard: enRetard };
  };

  C.stockDisponible = function (mouvements, varianteId) {
    var s = 0;
    for (var i = 0; i < mouvements.length; i++) if (mouvements[i].variante_id === varianteId) s += mouvements[i].quantite;
    return Math.round(s * 1000) / 1000;
  };

  C.statutStock = function (dispo, seuil, estService) {
    if (estService) return { code: 'service', libelle: 'Service' };
    if (dispo <= 0) return { code: 'epuise', libelle: 'Épuisé' };
    if (dispo <= (seuil || 0)) return { code: 'faible', libelle: 'Stock faible' };
    return { code: 'disponible', libelle: 'Disponible' };
  };

  C.debutPeriode = function (periode, now) {
    var j = new Date(now); j.setHours(0, 0, 0, 0);
    if (periode === 'jour') return j;
    if (periode === 'semaine') { j.setDate(j.getDate() - 6); return j; }
    if (periode === 'mois') { j.setDate(1); return j; }
    return null; /* 'tout' */
  };

  C.convertirEnMga = function (montant, devise, taux) {
    if (devise === 'MGA') return Math.round(montant);
    return Math.round(montant * taux);
  };

  C.quantiteValide = function (q, entiere, max) {
    if (typeof q !== 'number' || !isFinite(q) || q <= 0 || q > max) return false;
    if (entiere) return Number.isInteger(q);
    return Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6;
  };
})();
