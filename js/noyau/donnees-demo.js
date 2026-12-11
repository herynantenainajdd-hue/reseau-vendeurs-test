/* Données FICTIVES de démonstration (aucune donnée réelle). Elles sont créées avec les mêmes
   fonctions métier que l'application (donc stock, factures et paiements restent cohérents). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var S = R.serveur, O = R.outils;

  R.donneesDemo = {
    creer: function () {
      var db = S.creerBase(), base = R.horloge.maintenant(), ancienne = R.horloge._fixe;
      function jour(n, h) { var d = O.ajouterJours(O.debutJour(base), -n); d.setHours(h || 10, 0, 0, 0); return d; }
      var debut = jour(10, 8).toISOString();

      db.comptes.push({ id: 'cpt-1', seller_no: 1, nom_affichage: 'Propriétaire', role: 'owner', actif: true });
      [2, 3, 4, 5].forEach(function (n) { db.comptes.push({ id: 'cpt-' + n, seller_no: n, nom_affichage: 'Vendeur ' + n, role: 'seller', actif: true }); });

      function produit(id, nom, sku, cat, unite, type, entiere, seuil, desc) {
        db.produits.push({ id: id, nom: nom, sku: sku, code_barres: '', description: desc, categorie: cat, unite: unite, type: type, quantite_entiere: entiere, actif: true, seuil_alerte: seuil });
      }
      function variante(id, pid, lib, attrs, sku, cout, prix, remise, stock, actif) {
        db.variantes.push({ id: id, produit_id: pid, libelle: lib, attributs: attrs, sku: sku, actif: actif !== false, cout_achat: cout, remise_max_pct: remise });
        db.compteurs.prix += 1;
        db.prix.push({ id: 'prx-' + id, variante_id: id, prix: prix, date_effet: debut, cree_par: 'cpt-1', seq: db.compteurs.prix });
        if (stock) db.mouvements.push({ id: 'mvt-init-' + id, variante_id: id, produit_id: pid, quantite: stock, type: 'initial', date: debut, compte_id: 'cpt-1', motif: 'Stock initial de démonstration', transaction_id: null });
      }
      produit('prd-riz', 'Riz local', 'RIZ', 'Alimentaire', 'kg', 'produit', false, 20, 'Riz blanc local vendu au kilo, trois qualités.');
      variante('var-riz-a', 'prd-riz', 'Qualité A', { qualite: 'A' }, 'RIZ-A', 2800, 3400, 3, 100);
      variante('var-riz-b', 'prd-riz', 'Qualité B', { qualite: 'B' }, 'RIZ-B', 2450, 3000, 3, 80);
      variante('var-riz-c', 'prd-riz', 'Qualité C', { qualite: 'C' }, 'RIZ-C', 2150, 2700, 3, 60);
      variante('var-riz-d', 'prd-riz', 'Qualité D (retirée)', { qualite: 'D' }, 'RIZ-D', 1900, 2300, 0, 0, false);
      produit('prd-huile', 'Huile alimentaire', 'HUI', 'Alimentaire', 'pièce', 'produit', true, 5, 'Huile végétale, deux conditionnements.');
      variante('var-huile-1', 'prd-huile', 'Bouteille 1 L', { format: '1 L' }, 'HUI-1L', 5400, 6500, 0, 24);
      variante('var-huile-5', 'prd-huile', 'Bidon 5 L', { format: '5 L' }, 'HUI-5L', 26000, 30000, 0, 12);
      produit('prd-savon', 'Savon de ménage', 'SAV', 'Hygiène', 'pièce', 'produit', true, 3, 'Savon de ménage en pain ou en carton.');
      variante('var-savon-pain', 'prd-savon', 'Pain 200 g', { format: '200 g' }, 'SAV-P', 800, 1200, 0, 60);
      variante('var-savon-carton', 'prd-savon', 'Carton de 24', { format: 'carton' }, 'SAV-C', 19000, 26000, 5, 8);
      produit('prd-tshirt', 'T-shirt (friperie)', 'TSH', 'Vêtements', 'pièce', 'produit', true, 3, 'T-shirt de seconde main, taille et couleur au choix.');
      variante('var-tsh-m-noir', 'prd-tshirt', 'M · Noir', { taille: 'M', couleur: 'Noir' }, 'TSH-M-N', 4500, 8000, 0, 15);
      variante('var-tsh-l-blanc', 'prd-tshirt', 'L · Blanc', { taille: 'L', couleur: 'Blanc' }, 'TSH-L-B', 4500, 8000, 0, 10);
      produit('prd-livraison', 'Livraison à domicile', 'LIV', 'Services', 'service', 'service', true, 0, 'Prestation de livraison (aucun stock).');
      variante('var-liv-std', 'prd-livraison', 'Standard', { delai: 'standard' }, 'LIV-S', 0, 10000, 0, 0);
      variante('var-liv-exp', 'prd-livraison', 'Express', { delai: 'express' }, 'LIV-E', 0, 20000, 0, 0);

      db.clients.push({ id: 'cli-comptoir', nom: 'Client comptoir', telephone: '', adresse: '', notes: 'Client commun pour les ventes sans nom.', cree_par_compte_id: 'cpt-1', partage_commun: true, date: debut });
      db.clients.push({ id: 'cli-s2', nom: 'Mme Rasoa', telephone: '034 00 000 02', adresse: 'Analakely', notes: '', cree_par_compte_id: 'cpt-2', partage_commun: false, date: debut });
      db.clients.push({ id: 'cli-s3', nom: 'M. Randria', telephone: '033 00 000 03', adresse: 'Ivandry', notes: '', cree_par_compte_id: 'cpt-3', partage_commun: false, date: debut });
      db.clients.push({ id: 'cli-s4', nom: 'Épicerie Fanja', telephone: '032 00 000 04', adresse: 'Antsirabe', notes: '', cree_par_compte_id: 'cpt-4', partage_commun: false, date: debut });

      function ctx(n) { return { compteId: 'cpt-' + n, role: 'seller', sellerNo: n, nom: 'Vendeur ' + n }; }
      var k = 0;
      function vente(n, quand, lignes, client, paiement, echeanceJours) {
        k += 1; R.horloge.fixer(quand);
        var p = { idempotency_key: 'demo-seed-vente-' + String(k).padStart(4, '0'), lignes: lignes, client_id: client, paiement: paiement || null };
        if (echeanceJours) p.echeance = O.ajouterJours(quand, echeanceJours).toISOString();
        S.fonctions.validate_sale(db, ctx(n), p, quand);
      }
      vente(2, jour(4), [{ variante_id: 'var-riz-a', quantite: 5 }, { variante_id: 'var-huile-1', quantite: 2 }], 'cli-s2', { montant: 30000, mode: 'Espèces' });
      vente(2, jour(4, 15), [{ variante_id: 'var-savon-carton', quantite: 1 }], 'cli-s2', { montant: 10000, mode: 'Mobile Money', reference: 'MM-DEMO-001' }, 2);
      vente(2, jour(1), [{ variante_id: 'var-tsh-m-noir', quantite: 2 }], 'cli-comptoir', { montant: 16000, mode: 'Espèces' });
      vente(3, jour(3), [{ variante_id: 'var-riz-b', quantite: 12.5 }], 'cli-s3', { montant: 37500, mode: 'Espèces' });
      vente(3, jour(0, 9), [{ variante_id: 'var-huile-5', quantite: 1 }, { variante_id: 'var-liv-std', quantite: 1 }], 'cli-s3', null, 15);
      vente(4, jour(2), [{ variante_id: 'var-savon-pain', quantite: 20 }], 'cli-s4', { montant: 24000, mode: 'Espèces' });
      R.horloge._fixe = ancienne;
      /* V3.2.4 : prix par palier P1–P4, paliers autorisés par vendeur, fiche des services, vignettes fictives. */
      S.migrer(db);
      function palier(vid, pal, prix) { db.compteurs.prix += 1; db.prix.push({ id: 'prx-p' + pal + '-' + vid, variante_id: vid, prix: prix, palier: pal, date_effet: debut, cree_par: 'cpt-1', seq: db.compteurs.prix }); }
      palier('var-riz-a', 2, 3200); palier('var-riz-a', 3, 3000); palier('var-riz-a', 4, 2900); palier('var-huile-1', 2, 6200); palier('var-huile-1', 3, 6000);
      palier('var-tsh-m-noir', 2, 7500); palier('var-liv-std', 2, 9000);
      var pal = { 'cpt-2': [1, 2], 'cpt-3': [1], 'cpt-4': [1, 2, 3], 'cpt-5': [1] };
      db.comptes.forEach(function (c) { if (pal[c.id]) c.paliers_autorises = pal[c.id]; });
      function vignette(fond, lettre) { var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="14" fill="' + fond + '"/><text x="48" y="62" font-size="44" text-anchor="middle" fill="#fff" font-family="sans-serif">' + lettre + '</text></svg>'; return 'data:image/svg+xml;base64,' + btoa(svg); }
      [['prd-riz', '#2f7d5b', 'R'], ['prd-huile', '#b9822c', 'H'], ['prd-savon', '#3b7ea1', 'S'], ['prd-tshirt', '#7a4f9b', 'T'], ['prd-livraison', '#b04a3a', 'L']].forEach(function (x) { db.produits.filter(function (p) { return p.id === x[0]; })[0].photo = vignette(x[1], x[2]); });
      var liv = db.produits.filter(function (p) { return p.id === 'prd-livraison'; })[0]; liv.duree_min = 120; liv.conditions = 'Livraison dans Antananarivo ville ; supplément hors zone à convenir avec le client.';
      return db;
    }
  };
})();
