/* Couche PERMISSIONS — matrice rôle → actions. Appliquée par la couche "serveur".
   Une permission masquée dans l'interface ne protège rien : ce contrôle doit être
   reproduit en base (RLS + fonctions) lors de l'intégration Supabase. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var P = (R.permissions = {});

  P.matrice = {
    owner: ['*'],
    seller: [
      'catalogue.lire', 'stock.lire',
      'vente.creer', 'vente.lire.propre', 'facture.lire.propre',
      'client.lire.propre', 'client.creer', 'client.modifier.propre',
      'paiement.creer.propre', 'paiement.lire.propre', 'creance.lire.propre',
      'annulation.demander', 'retour.demander',
      'tableau.propre', 'compte.lire', 'audit.lire.propre',
      'objectif.lire.propre', 'caisse.propre', 'frais.propre', 'tournee.propre',
      'rapport.propre', 'devis.propre', 'appareil.propre', 'favori.propre', 'autorisation.lire', 'client.avance', 'reservation.propre', 'preferences.demander', 'changement.demander'
    ]
  };
  P.peut = function (role, action) {
    var l = P.matrice[role] || [];
    return l.indexOf('*') !== -1 || l.indexOf(action) !== -1;
  };
  P.exiger = function (ctx, action) {
    if (!ctx || !P.peut(ctx.role, action)) {
      throw R.erreur('permission_refusee', "Cette action n'est pas autorisée pour ce compte.", { action: action });
    }
  };
})();
