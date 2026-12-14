/* Couche MÉTIER — extension V3.2.4 (DEV-08). Même forme que serveur.js : fn(db, ctx, charge, maintenant).
   Ajoute : permissions expliquées, modules activables, appareils et sessions, appairage, réservation de stock,
   devis, duplication de vente, rapport personnel, favoris, clients avancés (segments, historique, fusion),
   suivi des demandes de retour, audit personnel. Chaque fonction a son équivalent SQL dans la migration 016
   (Supabase/a-valider/016_v324_parite.sql). Règles inchangées : l'identité vient de la session, jamais de la charge. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var E = R.erreur, C = R.calculs, P = R.permissions, O = R.outils, S = R.serveur;
  var F = S.fonctions, L = S.lectures;

  function pad(n, l) { return String(n).padStart(l, '0'); }
  function trouver(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i]; return null; }
  function iso(d) { return d.toISOString(); }
  function texte(v, max, nom, obligatoire, min) {
    var s = (v == null ? '' : String(v)).trim();
    if (obligatoire && s.length < (min || 1)) throw E('donnee_invalide', nom + ' est obligatoire' + (min > 1 ? ' (' + min + ' caractères minimum).' : '.'));
    if (s.length > max) throw E('donnee_invalide', nom + ' est trop long (' + max + ' caractères maximum).');
    return s;
  }
  function arrondi(x) { return Math.round(x); }
  function compte(db, ctx) { return trouver(db.comptes, ctx.compteId); }
  function mienne(db, ctx, f) { return ctx.role === 'owner' || f.vendeur_compte_id === ctx.compteId; }
  function aud(db, now, ctx, action, type, id, motif) { S.auditer(db, now, ctx, action, type, id, 'ok', motif); }

  /* ---------- modules : vérification appliquée par api.js AVANT chaque opération ---------- */
  S.modulesDuCompte = function (db, ctx) {
    var c = compte(db, ctx), ids = S.MODULES.map(function (m) { return m.id; });
    return ctx.role === 'owner' ? ids : (c && Array.isArray(c.modules) ? c.modules : ids);
  };
  S.verifierModule = function (db, ctx, nom) {
    var m = S.MODULE_DE[nom]; if (!m || ctx.role === 'owner') return;
    if (S.modulesDuCompte(db, ctx).indexOf(m) === -1) {
      var def = S.MODULES.filter(function (x) { return x.id === m; })[0];
      throw E('module_inactif', 'Le module « ' + (def ? def.nom : m) + ' » n\'est pas activé pour votre compte. Demandez son activation au propriétaire.', { module: m });
    }
  };

  /* ---------- autorisations expliquées (ligne 16) ---------- */
  var LIBELLES = {
    'catalogue.lire': 'Consulter le catalogue et le stock', 'stock.lire': 'Voir les quantités disponibles', 'vente.creer': 'Enregistrer une vente',
    'vente.lire.propre': 'Voir mes ventes', 'facture.lire.propre': 'Voir mes factures', 'client.lire.propre': 'Voir mes clients et les clients communs',
    'client.creer': 'Créer un client', 'client.modifier.propre': 'Modifier mes clients', 'paiement.creer.propre': 'Encaisser sur mes factures',
    'paiement.lire.propre': 'Voir mes paiements', 'creance.lire.propre': 'Suivre mes créances', 'annulation.demander': 'Demander l\'annulation d\'une vente',
    'retour.demander': 'Demander un retour', 'tableau.propre': 'Voir mon tableau de bord', 'compte.lire': 'Voir mon compte', 'audit.lire.propre': 'Voir mon historique',
    'objectif.lire.propre': 'Voir mon objectif', 'caisse.propre': 'Tenir ma caisse', 'frais.propre': 'Déclarer mes frais de tournée', 'tournee.propre': 'Planifier mes visites',
    'rapport.propre': 'Produire mon rapport', 'devis.propre': 'Faire des devis', 'appareil.propre': 'Gérer mes appareils', 'favori.propre': 'Marquer des produits favoris',
    'autorisation.lire': 'Lire mes autorisations', 'changement.demander': 'Demander une correction au siège', 'client.avance': 'Segments, historique et fusion de clients', 'reservation.propre': 'Réserver du stock pendant la saisie'
  };
  var CONTROLES_MODULE = { 'objectif.lire.propre': 'terrain', 'caisse.propre': 'terrain', 'frais.propre': 'terrain', 'tournee.propre': 'terrain', 'rapport.propre': 'rapports',
    'devis.propre': 'devis', 'retour.demander': 'retours', 'client.avance': 'clients_plus' };
  var RESERVE_PROPRIO = [
    ['Fixer ou modifier un prix (P1 à P4)', 'Réservé au propriétaire : les prix officiels viennent du siège.'],
    ['Ajuster le stock', 'Réservé au propriétaire : le stock est la somme de mouvements tracés.'],
    ['Approuver une annulation, un retour ou un frais', 'Réservé au propriétaire : le vendeur demande, le siège décide.'],
    ['Gérer les comptes, modules, appareils et paliers', 'Réservé au propriétaire.'],
    ['Voir le coût d\'achat', 'Jamais communiqué aux vendeurs.']
  ];
  L.get_my_permissions = true;
  F.get_my_permissions = function (db, ctx, p, now) {
    P.exiger(ctx, 'autorisation.lire');
    var mods = S.modulesDuCompte(db, ctx), pal = S.paliersAutorises(db, ctx);
    var perms = (P.matrice[ctx.role] || []).filter(function (x) { return x !== '*'; }).map(function (code) {
      var m = CONTROLES_MODULE[code], actif = !m || mods.indexOf(m) !== -1;
      return { code: code, libelle: LIBELLES[code] || code, autorise: actif, raison: actif ? 'Autorisé par votre rôle de vendeur.' : 'Module « ' + m + ' » désactivé par le propriétaire.' };
    });
    return { role: ctx.role, vendeur_no: ctx.sellerNo, paliers_autorises: pal.map(function (x) { return 'P' + x; }),
      modules: S.MODULES.map(function (m) { return { id: m.id, nom: m.nom, description: m.description, actif: mods.indexOf(m.id) !== -1 }; }),
      permissions: perms, reservees_au_proprietaire: RESERVE_PROPRIO.map(function (x) { return { libelle: x[0], raison: x[1] }; }),
      appairage_obligatoire: !!db.parametres.appairage_obligatoire };
  };
  L.owner_list_accounts = true;
  F.owner_list_accounts = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    return db.comptes.filter(function (c) { return c.role === 'seller'; }).map(function (c) {
      return { id: c.id, seller_no: c.seller_no, nom_affichage: c.nom_affichage, actif: c.actif, paliers_autorises: c.paliers_autorises || [1], modules: c.modules || [],
        appareils: (db.appareils || []).filter(function (a) { return a.compte_id === c.id; }).length };
    });
  };
  L.owner_list_prices = true;
  F.owner_list_prices = function (db, ctx, p, now) {
    P.exiger(ctx, 'prix.modifier');
    return db.variantes.map(function (v) {
      var pr = trouver(db.produits, v.produit_id), r = { variante_id: v.id, produit: pr ? pr.nom : '', libelle: v.libelle, historique: [] };
      S.PALIERS.forEach(function (k) { r['P' + k] = S.prixPalierExact(db, v.id, now, k); });
      db.prix.filter(function (x) { return x.variante_id === v.id; }).sort(function (a, b) { return b.seq - a.seq; }).slice(0, 12)
        .forEach(function (x) { r.historique.push({ palier: x.palier || 1, prix: x.prix, date_effet: x.date_effet }); });
      return r;
    });
  };

  /* ---------- produits : photo, services, favoris (lignes 3 et 4) ---------- */
  F.owner_set_product = function (db, ctx, p, now) {
    P.exiger(ctx, 'prix.modifier');
    var pr = trouver(db.produits, p && p.produit_id);
    if (!pr) throw E('introuvable', 'Produit introuvable.');
    if (p.photo !== undefined) pr.photo = S.photoValide(p.photo, 'La photo du produit');
    if (p.description !== undefined) pr.description = texte(p.description, 500, 'La description', false);
    if (pr.type === 'service') {
      if (p.duree_min !== undefined) { var d = p.duree_min === null || p.duree_min === '' ? null : Math.round(Number(p.duree_min)); if (d !== null && (!isFinite(d) || d < 1 || d > 1440)) throw E('donnee_invalide', 'Durée invalide (1 à 1440 minutes).'); pr.duree_min = d; }
      if (p.conditions !== undefined) pr.conditions = texte(p.conditions, 400, 'Les conditions', false);
      if (p.vendeurs_autorises !== undefined) {
        var ids = Array.isArray(p.vendeurs_autorises) ? p.vendeurs_autorises : [];
        ids.forEach(function (id) { var c = trouver(db.comptes, id); if (!c || c.role !== 'seller') throw E('donnee_invalide', 'Vendeur inconnu dans la disponibilité du service.'); });
        pr.vendeurs_autorises = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
      }
    }
    aud(db, now, ctx, 'produit.modifier', 'produit', pr.id, pr.nom);
    return { produit_id: pr.id };
  };
  F.toggle_favorite = function (db, ctx, p, now) {
    P.exiger(ctx, 'favori.propre');
    var pr = trouver(db.produits, p && p.produit_id);
    if (!pr || !pr.actif) throw E('introuvable', 'Produit introuvable.');
    var l = (db.favoris[ctx.compteId] = db.favoris[ctx.compteId] || []), i = l.indexOf(pr.id);
    if (i === -1) l.push(pr.id); else l.splice(i, 1);
    return { produit_id: pr.id, favori: i === -1 };
  };

  /* ---------- réservation temporaire de stock (ligne 6) ---------- */
  function purger(db, now) { db.reservations = (db.reservations || []).filter(function (r) { return new Date(r.expire).getTime() > now.getTime(); }); }
  F.reserve_stock = function (db, ctx, p, now) {
    P.exiger(ctx, 'reservation.propre');
    var v = trouver(db.variantes, p && p.variante_id), pr = v && trouver(db.produits, v.produit_id);
    if (!v || !v.actif || !pr || !pr.actif) throw E('variante_invalide', "Un article n'existe plus ou n'est plus en vente.");
    purger(db, now);
    db.reservations = db.reservations.filter(function (r) { return !(r.compte_id === ctx.compteId && r.variante_id === v.id); });
    if (pr.type !== 'produit') return { variante_id: v.id, quantite: 0, suivi: false };
    var q = Math.round(Number(p.quantite) * 1000) / 1000;
    if (q === 0) return { variante_id: v.id, quantite: 0, suivi: true };
    if (!C.quantiteValide(q, pr.quantite_entiere, R.config.maxQuantite)) throw E('quantite_invalide', 'Quantité invalide pour « ' + pr.nom + ' ».');
    var libre = Math.max(0, C.stockDisponible(db.mouvements, v.id) - S.reserveAutres(db, ctx, v.id, now));
    if (q > libre) throw E('stock_insuffisant', 'Stock insuffisant pour « ' + pr.nom + ' (' + v.libelle + ') » : ' + O.nombreFr(libre) + ' ' + pr.unite + ' disponible(s).', { variante_id: v.id, disponible: libre });
    var expire = new Date(now.getTime() + S.RESERVATION_MIN * 60000);
    db.reservations.push({ id: O.uuid(), compte_id: ctx.compteId, variante_id: v.id, quantite: q, expire: iso(expire) });
    return { variante_id: v.id, quantite: q, expire: iso(expire), suivi: true };
  };
  F.release_reservations = function (db, ctx, p, now) {
    P.exiger(ctx, 'reservation.propre');
    var ids = p && Array.isArray(p.variante_ids) ? p.variante_ids : null, avant = (db.reservations || []).length;
    db.reservations = (db.reservations || []).filter(function (r) { return !(r.compte_id === ctx.compteId && (!ids || ids.indexOf(r.variante_id) !== -1)); });
    return { liberees: avant - db.reservations.length };
  };
  L.list_my_reservations = true;
  F.list_my_reservations = function (db, ctx, p, now) {
    P.exiger(ctx, 'reservation.propre');
    return (db.reservations || []).filter(function (r) { return r.compte_id === ctx.compteId && new Date(r.expire).getTime() > now.getTime(); });
  };

  /* ---------- devis, transformation en facture, duplication (ligne 7) ---------- */
  function lignesDevis(db, ctx, p, now, pal) {
    if (!Array.isArray(p.lignes) || !p.lignes.length) throw E('panier_vide', 'Le devis est vide.');
    if (p.lignes.length > R.config.maxLignesParVente) throw E('donnee_invalide', 'Trop de lignes dans un même devis.');
    var fusion = {}, ordre = [];
    p.lignes.forEach(function (l) {
      if (!l || typeof l.variante_id !== 'string') throw E('variante_invalide', 'Article invalide dans le devis.');
      var rem = arrondi(Number(l.remise || 0)); if (!isFinite(rem) || rem < 0) throw E('remise_invalide', 'Remise invalide.');
      if (!fusion[l.variante_id]) { fusion[l.variante_id] = { q: 0, rem: 0 }; ordre.push(l.variante_id); }
      fusion[l.variante_id].q += Number(l.quantite); fusion[l.variante_id].rem += rem;
    });
    return ordre.map(function (vid) {
      var v = trouver(db.variantes, vid), pr = v && trouver(db.produits, v.produit_id);
      if (!v || !v.actif || !pr || !pr.actif) throw E('variante_invalide', "Un article n'existe plus ou n'est plus en vente.", { variante_id: vid });
      var q = Math.round(fusion[vid].q * 1000) / 1000, pu = S.prixOfficiel(db, vid, now, pal);
      if (!C.quantiteValide(q, pr.quantite_entiere, R.config.maxQuantite)) throw E('quantite_invalide', 'Quantité invalide pour « ' + pr.nom + ' ».');
      if (pu == null) throw E('prix_absent', 'Aucun prix officiel pour « ' + pr.nom + ' ».');
      if (fusion[vid].rem > C.plafondRemise(q, pu, v.remise_max_pct)) throw E('remise_non_autorisee', 'La remise dépasse le maximum autorisé pour « ' + pr.nom + ' ».');
      return { variante_id: vid, produit_nom: pr.nom, variante_libelle: v.libelle, unite: pr.unite, quantite: q, prix_unitaire: pu, remise: fusion[vid].rem, total_ligne: C.totalLigne(q, pu, fusion[vid].rem) };
    });
  }
  function vueDevis(d, now) {
    var expire = d.statut === 'ouvert' && new Date(d.valide_jusqua).getTime() < now.getTime();
    return { id: d.id, numero: d.numero, date: d.date, valide_jusqua: d.valide_jusqua, statut: expire ? 'expire' : d.statut, palier: d.palier, client_id: d.client_id, client_nom: d.client_nom,
      lignes: d.lignes, total: d.total, note: d.note || '', facture_id: d.facture_id || null, facture_numero: d.facture_numero || null };
  }
  F.create_quote = function (db, ctx, p, now) {
    P.exiger(ctx, 'devis.propre'); P.exiger(ctx, 'vente.creer');
    p = p || {};
    var pal = S.palierDemande(db, ctx, p), lignes = lignesDevis(db, ctx, p, now, pal), client = null;
    if (p.client_id) { client = trouver(db.clients, p.client_id); if (!client || !(ctx.role === 'owner' || client.cree_par_compte_id === ctx.compteId || client.partage_commun)) throw E('client_invalide', 'Client introuvable ou non autorisé.'); }
    var jours = p.validite_jours == null ? 15 : Math.round(Number(p.validite_jours));
    if (!isFinite(jours) || jours < 1 || jours > 90) throw E('donnee_invalide', 'Validité du devis : 1 à 90 jours.');
    var par = db.parametres, t = C.totauxFacture(lignes, par.frais_defaut, par.taxe_pct);
    db.compteurs.devis += 1;
    var d = { id: O.uuid(), numero: 'DV-' + now.getFullYear() + '-' + pad(db.compteurs.devis, 6), vendeur_compte_id: ctx.compteId, seller_no: ctx.sellerNo, client_id: client ? client.id : null,
      client_nom: client ? client.nom : 'Client à préciser', date: iso(now), valide_jusqua: iso(O.ajouterJours(now, jours)), statut: 'ouvert', palier: pal, lignes: lignes, total: t.total,
      note: texte(p.note, 300, 'La note', false), facture_id: null, facture_numero: null };
    db.devis.push(d);
    aud(db, now, ctx, 'devis.creer', 'devis', d.id, d.numero);
    return vueDevis(d, now);
  };
  L.list_my_quotes = true;
  F.list_my_quotes = function (db, ctx, p, now) {
    P.exiger(ctx, 'devis.propre');
    return db.devis.filter(function (d) { return mienne(db, ctx, d); }).map(function (d) { return vueDevis(d, now); }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  F.cancel_quote = function (db, ctx, p, now) {
    P.exiger(ctx, 'devis.propre');
    var d = trouver(db.devis, p && p.devis_id);
    if (!d || !mienne(db, ctx, d)) throw E('introuvable', 'Devis introuvable.');
    if (d.statut !== 'ouvert') throw E('devis_non_ouvert', 'Ce devis n\'est plus ouvert.');
    d.statut = 'annule'; aud(db, now, ctx, 'devis.annuler', 'devis', d.id, d.numero);
    return vueDevis(d, now);
  };
  F.convert_quote = function (db, ctx, p, now) {
    P.exiger(ctx, 'devis.propre');
    var d = trouver(db.devis, p && p.devis_id);
    if (!d || !mienne(db, ctx, d)) throw E('introuvable', 'Devis introuvable.');
    if (d.statut === 'converti') { var f0 = trouver(db.factures, d.facture_id); return { devis_id: d.id, facture_id: d.facture_id, numero: f0 ? f0.numero : d.facture_numero, total: f0 ? f0.total : d.total, ecart: 0, rejoue: true }; }
    if (d.statut !== 'ouvert') throw E('devis_non_ouvert', 'Ce devis n\'est plus ouvert.');
    if (new Date(d.valide_jusqua).getTime() < now.getTime()) throw E('devis_expire', 'Ce devis a expiré le ' + O.dateLocale(new Date(d.valide_jusqua)) + '. Refaites-en un nouveau.');
    var res = F.validate_sale(db, ctx, { idempotency_key: 'conv-' + d.id, palier: d.palier, client_id: d.client_id, paiement: p.paiement || null, echeance: p.echeance || null,
      lignes: d.lignes.map(function (l) { return { variante_id: l.variante_id, quantite: l.quantite, remise: l.remise }; }) }, now);
    d.statut = 'converti'; d.facture_id = res.facture_id; d.facture_numero = res.numero; d.converti_le = iso(now);
    aud(db, now, ctx, 'devis.convertir', 'devis', d.id, d.numero + ' → ' + res.numero);
    return { devis_id: d.id, facture_id: res.facture_id, sale_id: res.sale_id, numero: res.numero, total: res.total, ecart: res.total - d.total, encaisse: res.encaisse, solde: res.solde, rejoue: false };
  };
  L.duplicate_sale = true;
  F.duplicate_sale = function (db, ctx, p, now) {
    P.exiger(ctx, 'devis.propre');
    var v = trouver(db.ventes, p && p.sale_id);
    if (!v || !mienne(db, ctx, v)) throw E('introuvable', 'Vente introuvable.');
    var lignes = [], absents = [];
    v.lignes.forEach(function (l) {
      var va = trouver(db.variantes, l.variante_id), pr = va && trouver(db.produits, va.produit_id);
      if (!va || !va.actif || !pr || !pr.actif) { absents.push(l.produit_nom + ' (' + l.variante_libelle + ')'); return; }
      lignes.push({ variante_id: l.variante_id, quantite: l.quantite, remise: 0 });
    });
    return { lignes: lignes, client_id: v.client_id, palier: v.lignes[0] && v.lignes[0].palier || 1, indisponibles: absents };
  };

  /* ---------- suivi des demandes et des remboursements (ligne 9) ---------- */
  L.list_my_requests = true;
  F.list_my_requests = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.lire.propre');
    return db.demandes.filter(function (d) { return ctx.role === 'owner' || d.vendeur_compte_id === ctx.compteId; }).map(function (d) {
      var v = trouver(db.ventes, d.sale_id), f = v && trouver(db.factures, v.facture_id), suivi = d.statut;
      if (d.statut === 'approuvee' && d.type === 'retour') suivi = d.rembourse_mga > 0 ? 'rembourse' : 'sans_remboursement';
      return { id: d.id, type: d.type, statut: d.statut, suivi: suivi, motif: d.motif, date: d.date, date_traitement: d.date_traitement || null, commentaire: d.commentaire || '',
        facture_numero: f ? f.numero : null, sale_id: d.sale_id, lignes: d.lignes, a_photo: !!d.photo, montant_retour: d.montant_retour, rembourse_mga: d.rembourse_mga || 0 };
    }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  L.get_request_photo = true;
  F.get_request_photo = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.lire.propre');
    var d = trouver(db.demandes, p && p.demande_id);
    if (!d || !(ctx.role === 'owner' || d.vendeur_compte_id === ctx.compteId)) throw E('introuvable', 'Demande introuvable.');
    return { photo: d.photo || '' };
  };

  /* ---------- rapport personnel avec comparaison de périodes (ligne 2) ---------- */
  function bornes(periode, now, p) {
    var j = O.debutJour(now), fin = O.ajouterJours(j, 1), debut, prevDebut, prevFin;
    if (periode === 'jour') { debut = j; prevDebut = O.ajouterJours(j, -1); prevFin = j; }
    else if (periode === 'semaine') { debut = O.ajouterJours(j, -6); prevDebut = O.ajouterJours(j, -13); prevFin = debut; }
    else if (periode === 'mois') {
      debut = new Date(j.getFullYear(), j.getMonth(), 1); prevDebut = new Date(j.getFullYear(), j.getMonth() - 1, 1);
      var jours = Math.round((j - debut) / 86400000) + 1, finMoisPrec = debut; prevFin = O.ajouterJours(prevDebut, jours); if (prevFin > finMoisPrec) prevFin = finMoisPrec;
    } else if (periode === 'perso') {
      var d1 = new Date(String(p.du) + 'T00:00:00'), d2 = new Date(String(p.au) + 'T00:00:00');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.du)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.au)) || isNaN(d1) || isNaN(d2) || d2 < d1) throw E('donnee_invalide', 'Période invalide.');
      if (Math.round((d2 - d1) / 86400000) > 731) throw E('donnee_invalide', 'Période trop longue (2 ans maximum).');
      debut = d1; fin = O.ajouterJours(d2, 1); var n = Math.round((fin - debut) / 86400000); prevDebut = O.ajouterJours(debut, -n); prevFin = debut;
    } else { debut = new Date(2000, 0, 1); prevDebut = null; prevFin = null; }
    return { debut: debut, fin: fin, prevDebut: prevDebut, prevFin: prevFin };
  }
  function agreger(db, ctx, d0, d1) {
    var fs = db.factures.filter(function (f) { return f.vendeur_compte_id === ctx.compteId && new Date(f.date) >= d0 && new Date(f.date) < d1; });
    var valides = fs.filter(function (f) { return !f.annulee; }), ca = 0, retours = 0, prod = {}, cli = {}, jour = {};
    valides.forEach(function (f) {
      var net = C.totalNet(f); ca += net; retours += f.retourne_mga || 0;
      var v = trouver(db.ventes, f.sale_id), c = trouver(db.clients, f.client_id), nom = c ? c.nom : 'Client inconnu';
      cli[f.client_id] = cli[f.client_id] || { client: nom, ca: 0, nb: 0 }; cli[f.client_id].ca += net; cli[f.client_id].nb += 1;
      var k = O.dateLocale(new Date(f.date)); jour[k] = (jour[k] || 0) + net;
      if (v) v.lignes.forEach(function (l) {
        var q = l.quantite - (l.retourne_qte || 0); if (q <= 0) return;
        var cle = l.produit_nom; prod[cle] = prod[cle] || { produit: cle, unite: l.unite, quantite: 0, ca: 0 };
        prod[cle].quantite = Math.round((prod[cle].quantite + q) * 1000) / 1000; prod[cle].ca += Math.round(l.total_ligne * q / l.quantite);
      });
    });
    var ids = {}; fs.forEach(function (f) { ids[f.id] = 1; });
    var encaisse = 0, modes = {};
    db.paiements.forEach(function (x) {
      if (!ids[x.facture_id] || x.statut !== 'valide') return;
      encaisse += x.montant_mga; var m = x.mode || 'Autre'; modes[m] = (modes[m] || 0) + x.montant_mga;
    });
    var du = 0; valides.forEach(function (f) { du += Math.max(0, C.solde(f, C.encaisse(db.paiements, f.id))); });
    var tri = function (o, c) { return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b[c] - a[c]; }).slice(0, 10); };
    return { ca: ca, nb_ventes: valides.length, panier_moyen: valides.length ? Math.round(ca / valides.length) : 0, encaisse: encaisse, reste_a_encaisser: du, retours_mga: retours,
      nb_annulees: fs.length - valides.length, par_produit: tri(prod, 'ca'), par_client: tri(cli, 'ca'),
      par_jour: Object.keys(jour).sort().map(function (k) { return { jour: k, total: jour[k] }; }),
      par_mode: Object.keys(modes).map(function (k) { return { mode: k, total: modes[k] }; }) };
  }
  function variation(a, b) { return b ? Math.round((a - b) * 1000 / b) / 10 : null; }
  L.get_my_report = true;
  F.get_my_report = function (db, ctx, p, now) {
    P.exiger(ctx, 'rapport.propre');
    p = p || {}; var periode = p.periode || 'mois';
    if (['jour', 'semaine', 'mois', 'tout', 'perso'].indexOf(periode) === -1) throw E('donnee_invalide', 'Période inconnue.');
    var b = bornes(periode, now, p), cur = agreger(db, ctx, b.debut, b.fin), prev = b.prevDebut ? agreger(db, ctx, b.prevDebut, b.prevFin) : null;
    var lib = function (d) { return O.dateLocale(d); };
    return { periode: periode, du: lib(b.debut), au: lib(O.ajouterJours(b.fin, -1)), precedent_du: b.prevDebut ? lib(b.prevDebut) : null, precedent_au: b.prevDebut ? lib(O.ajouterJours(b.prevFin, -1)) : null,
      vendeur: ctx.nom, vendeur_no: ctx.sellerNo, genere_le: iso(now), courant: cur, precedent: prev,
      variation: prev ? { ca_pct: variation(cur.ca, prev.ca), nb_ventes_pct: variation(cur.nb_ventes, prev.nb_ventes), panier_moyen_pct: variation(cur.panier_moyen, prev.panier_moyen), encaisse_pct: variation(cur.encaisse, prev.encaisse) } : null };
  };

  /* ---------- clients avancés : segments libres, historique consolidé, fusion (ligne 8) ---------- */
  function clientPropre(db, ctx, id) {
    var c = trouver(db.clients, id);
    if (!c || c.fusionne_vers || !(ctx.role === 'owner' || c.cree_par_compte_id === ctx.compteId)) throw E('introuvable', 'Client introuvable ou non modifiable.');
    return c;
  }
  F.set_client_segments = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.avance');
    var c = clientPropre(db, ctx, p && p.client_id), seg = Array.isArray(p.segments) ? p.segments : [];
    if (seg.length > 10) throw E('donnee_invalide', '10 segments au maximum par client.');
    var net = []; seg.forEach(function (s) { var x = texte(s, 24, 'Un segment', true, 2); if (net.map(function (y) { return y.toLowerCase(); }).indexOf(x.toLowerCase()) === -1) net.push(x); });
    var m = (db.segments[ctx.compteId] = db.segments[ctx.compteId] || {}); if (net.length) m[c.id] = net; else delete m[c.id];
    aud(db, now, ctx, 'client.segments', 'client', c.id, net.join(', '));
    return { client_id: c.id, segments: net };
  };
  L.list_my_segments = true;
  F.list_my_segments = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.avance');
    var m = db.segments[ctx.compteId] || {}, compte = {}, parClient = {};
    Object.keys(m).forEach(function (cid) { var c = trouver(db.clients, cid); if (!c || c.fusionne_vers) return; parClient[cid] = m[cid]; m[cid].forEach(function (s) { compte[s] = (compte[s] || 0) + 1; }); });
    return { segments: Object.keys(compte).sort().map(function (s) { return { segment: s, nb_clients: compte[s] }; }), par_client: parClient };
  };
  L.get_client_timeline = true;
  F.get_client_timeline = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.avance');
    var c = clientPropre(db, ctx, p && p.client_id), ev = [];
    db.factures.forEach(function (f) { if (f.client_id === c.id && f.vendeur_compte_id === ctx.compteId) ev.push({ date: f.date, type: f.annulee ? 'facture_annulee' : 'facture', libelle: 'Facture ' + f.numero, montant: C.totalNet(f) }); });
    var ids = {}; db.factures.forEach(function (f) { if (f.client_id === c.id && f.vendeur_compte_id === ctx.compteId) ids[f.id] = f.numero; });
    db.paiements.forEach(function (x) { if (ids[x.facture_id] && x.statut === 'valide') ev.push({ date: x.date, type: x.montant_mga >= 0 ? 'paiement' : 'remboursement', libelle: (x.montant_mga >= 0 ? 'Paiement ' : 'Remboursement ') + ids[x.facture_id] + ' (' + (x.mode || '—') + ')', montant: x.montant_mga }); });
    (db.visites || []).forEach(function (v) {
      if (Number(v.seller_no) !== Number(ctx.sellerNo)) return;
      if (v.client_id === c.id || String(v.client || '').trim().toLowerCase() === c.nom.trim().toLowerCase()) ev.push({ date: v.date + (v.date.length === 10 ? 'T12:00:00' : ''), type: 'visite', libelle: 'Visite (' + v.statut + ')' + (v.objet ? ' — ' + v.objet : ''), note: v.notes || '', montant: null });
    });
    db.devis.forEach(function (d) { if (d.client_id === c.id && d.vendeur_compte_id === ctx.compteId) ev.push({ date: d.date, type: 'devis', libelle: 'Devis ' + d.numero + ' (' + d.statut + ')', montant: d.total }); });
    ev.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return { client: { id: c.id, nom: c.nom, telephone: c.telephone || '', notes: c.notes || '' }, segments: (db.segments[ctx.compteId] || {})[c.id] || [], evenements: ev.slice(0, 200) };
  };
  F.merge_clients = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.avance');
    var garder = clientPropre(db, ctx, p && p.garder_id), perdu = clientPropre(db, ctx, p && p.fusionner_id);
    if (garder.id === perdu.id) throw E('donnee_invalide', 'Choisissez deux clients différents.');
    if (garder.id === 'cli-comptoir' || perdu.id === 'cli-comptoir') throw E('donnee_invalide', 'Le client comptoir ne peut pas être fusionné.');
    var n = 0;
    db.ventes.forEach(function (v) { if (v.client_id === perdu.id) { v.client_id = garder.id; n++; } });
    db.factures.forEach(function (f) { if (f.client_id === perdu.id) f.client_id = garder.id; });
    db.devis.forEach(function (d) { if (d.client_id === perdu.id) { d.client_id = garder.id; d.client_nom = garder.nom; } });
    (db.visites || []).forEach(function (v) { if (v.client_id === perdu.id) v.client_id = garder.id; });
    var m = (db.segments[ctx.compteId] = db.segments[ctx.compteId] || {}), u = (m[garder.id] || []).slice();
    (m[perdu.id] || []).forEach(function (s) { if (u.indexOf(s) === -1) u.push(s); }); if (u.length) m[garder.id] = u.slice(0, 10); delete m[perdu.id];
    if (perdu.notes && garder.notes.indexOf(perdu.notes) === -1) garder.notes = (garder.notes ? garder.notes + '\n' : '') + '[Fusion de « ' + perdu.nom + ' »] ' + perdu.notes;
    if (!garder.telephone && perdu.telephone) garder.telephone = perdu.telephone;
    perdu.fusionne_vers = garder.id; perdu.fusionne_le = iso(now);
    aud(db, now, ctx, 'client.fusionner', 'client', garder.id, perdu.nom + ' → ' + garder.nom);
    return { client_id: garder.id, ventes_rattachees: n };
  };

  /* ---------- appareils, sessions et appairage (ligne 17) ---------- */
  function cleCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  S.enregistrerAppareil = function (db, compteId, info, now) {
    info = info || {};
    var id = String(info.appareil_id || '');
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) throw E('appareil_invalide', "Identifiant d'appareil invalide.");
    var cid = compteId + '/' + id, a = trouver(db.appareils, cid);
    if (!a) {
      if (db.parametres.appairage_obligatoire) throw E('appareil_non_appaire', "Cet appareil n'est pas appairé. Demandez un code d'appairage au propriétaire.");
      a = { id: cid, appareil_id: id, compte_id: compteId, nom: '', plateforme: '', cree: iso(now), appaire: false, statut: 'actif', dernier_vu: iso(now), deconnexion_a: null, nb_connexions: 0 };
      db.appareils.push(a);
    }
    if (a.statut === 'bloque') throw E('appareil_bloque', 'Cet appareil a été bloqué par le propriétaire.');
    a.dernier_vu = iso(now); a.nb_connexions += 1;
    if (info.nom) a.nom = String(info.nom).slice(0, 40); if (info.plateforme) a.plateforme = String(info.plateforme).slice(0, 40);
    return a;
  };
  /* État d'une session liée à un appareil : 'ok', 'bloque', 'deconnecte' (déconnexion à distance) ou 'absent'. */
  S.etatAppareil = function (db, cid, creeMs) {
    var a = trouver(db.appareils || [], cid);
    if (!a) return 'absent';
    if (a.statut === 'bloque') return 'bloque';
    if (a.deconnexion_a && creeMs <= new Date(a.deconnexion_a).getTime()) return 'deconnecte';
    return 'ok';
  };
  S.appairer = function (db, p, now) {
    p = p || {};
    var essais = (db.modules_journal = db.modules_journal || []);
    var recents = essais.filter(function (x) { return x.type === 'code_faux' && now.getTime() - new Date(x.date).getTime() < 300000; }).length;
    /* Les refus sont RENVOYÉS (et non levés) pour que le compteur d'essais soit enregistré : une erreur annulerait la transaction. */
    if (recents >= 5) return { erreur: E('trop_d_essais', "Trop de codes erronés. Réessayez dans 5 minutes.") };
    var code = cleCode(p.code), c = null;
    db.codes_appairage.forEach(function (x) { if (!x.utilise && x.code === code && new Date(x.expire).getTime() > now.getTime()) c = x; });
    if (!c) { essais.push({ type: 'code_faux', date: iso(now) }); if (essais.length > 50) essais.splice(0, essais.length - 50); return { erreur: E('code_appairage_invalide', "Code d'appairage invalide, expiré ou déjà utilisé.") }; }
    var compteId = c.compte_id, info = { appareil_id: p.appareil_id, nom: p.nom, plateforme: p.plateforme };
    var id = String(info.appareil_id || '');
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) throw E('appareil_invalide', "Identifiant d'appareil invalide.");
    var cid = compteId + '/' + id, a = trouver(db.appareils, cid);
    if (a && a.statut === 'bloque') throw E('appareil_bloque', 'Cet appareil a été bloqué par le propriétaire.');
    if (!a) { a = { id: cid, appareil_id: id, compte_id: compteId, nom: '', plateforme: '', cree: iso(now), statut: 'actif', dernier_vu: iso(now), deconnexion_a: null, nb_connexions: 0 }; db.appareils.push(a); }
    a.appaire = true; a.appaire_le = iso(now); a.nom = String(info.nom || a.nom || '').slice(0, 40); a.plateforme = String(info.plateforme || a.plateforme || '').slice(0, 40);
    c.utilise = true; c.utilise_le = iso(now); c.appareil_id = id;
    return { compte_id: compteId, appareil_id: id };
  };
  L.list_my_devices = true;
  F.list_my_devices = function (db, ctx, p, now) {
    P.exiger(ctx, 'appareil.propre');
    return db.appareils.filter(function (a) { return a.compte_id === ctx.compteId; }).map(function (a) {
      return { id: a.id, appareil_id: a.appareil_id, nom: a.nom || 'Appareil sans nom', plateforme: a.plateforme, statut: a.statut, appaire: !!a.appaire, cree: a.cree, dernier_vu: a.dernier_vu,
        nb_connexions: a.nb_connexions, courant: !!(p && p.appareil_id && p.appareil_id === a.appareil_id) };
    }).sort(function (a, b) { return new Date(b.dernier_vu) - new Date(a.dernier_vu); });
  };
  F.revoke_my_device = function (db, ctx, p, now) {
    P.exiger(ctx, 'appareil.propre');
    var a = trouver(db.appareils, p && p.id);
    if (!a || a.compte_id !== ctx.compteId) throw E('introuvable', 'Appareil introuvable.');
    if (p.appareil_courant && p.appareil_courant === a.appareil_id) throw E('appareil_courant', "C'est l'appareil que vous utilisez : utilisez « Se déconnecter ».");
    a.deconnexion_a = iso(now);
    aud(db, now, ctx, 'appareil.deconnecter', 'appareil', a.id, a.nom || a.appareil_id);
    return { id: a.id, deconnexion_a: a.deconnexion_a };
  };
  L.owner_list_devices = true;
  F.owner_list_devices = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    return db.appareils.map(function (a) {
      var c = trouver(db.comptes, a.compte_id);
      return { id: a.id, appareil_id: a.appareil_id, compte_id: a.compte_id, seller_no: c ? c.seller_no : null, vendeur: c ? c.nom_affichage : '—', nom: a.nom || 'Appareil sans nom', plateforme: a.plateforme,
        statut: a.statut, appaire: !!a.appaire, dernier_vu: a.dernier_vu, nb_connexions: a.nb_connexions, deconnexion_a: a.deconnexion_a };
    }).sort(function (a, b) { return new Date(b.dernier_vu) - new Date(a.dernier_vu); });
  };
  F.owner_set_device_status = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var a = trouver(db.appareils, p && p.id);
    if (!a) throw E('introuvable', 'Appareil introuvable.');
    var act = p.action;
    if (['bloquer', 'debloquer', 'deconnecter'].indexOf(act) === -1) throw E('donnee_invalide', 'Action inconnue.');
    if (act === 'bloquer') { a.statut = 'bloque'; a.deconnexion_a = iso(now); }
    else if (act === 'debloquer') a.statut = 'actif';
    else a.deconnexion_a = iso(now);
    a.motif = texte(p.motif, 200, 'Le motif', false);
    aud(db, now, ctx, 'appareil.' + act, 'appareil', a.id, a.motif);
    return { id: a.id, statut: a.statut, deconnexion_a: a.deconnexion_a };
  };
  F.owner_create_pairing_code = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var c = trouver(db.comptes, p && p.compte_id);
    if (!c || c.role !== 'seller') throw E('introuvable', 'Compte vendeur introuvable.');
    var alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = '', a = new Uint8Array(8); (window.crypto || globalThis.crypto).getRandomValues(a);
    for (var i = 0; i < 8; i++) code += alphabet[a[i] % alphabet.length];
    var expire = new Date(now.getTime() + 24 * 3600 * 1000);
    db.codes_appairage = db.codes_appairage.filter(function (x) { return !x.utilise && new Date(x.expire).getTime() > now.getTime(); }).concat([{ id: O.uuid(), compte_id: c.id, code: code, expire: iso(expire), utilise: false, cree: iso(now) }]);
    aud(db, now, ctx, 'appairage.creer', 'compte', c.id, 'code valable 24 h');
    return { code: code.slice(0, 4) + '-' + code.slice(4), compte_id: c.id, expire: iso(expire) };
  };
  F.owner_set_pairing_policy = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    db.parametres.appairage_obligatoire = !!(p && p.obligatoire);
    aud(db, now, ctx, 'appairage.politique', 'parametres', null, db.parametres.appairage_obligatoire ? 'obligatoire' : 'facultatif');
    return { appairage_obligatoire: db.parametres.appairage_obligatoire };
  };

  /* ---------- audit personnel exportable (ligne 18) ---------- */
  L.get_my_audit = true;
  F.get_my_audit = function (db, ctx, p, now) {
    P.exiger(ctx, 'audit.lire.propre');
    var depuis = p && p.depuis ? new Date(p.depuis) : null, lim = Math.min(Math.max(Math.round(Number(p && p.limite) || 500), 1), 2000);
    return db.audit.filter(function (a) { return a.compte_id === ctx.compteId && (!depuis || new Date(a.date) >= depuis); }).slice(-lim).reverse()
      .map(function (a) { return { date: a.date, action: a.action, resultat: a.resultat, objet_type: a.objet_type, objet_id: a.objet_id, motif: a.motif }; });
  };

  /* ---------- partage d'une facture par lien (WhatsApp / SMS) — ligne 10 ---------- */
  /* Le lien contient un jeton aléatoire de 192 bits, valable 7 jours et révocable. Il ne révèle ni coût d'achat, ni autre vente.
     En démonstration le lien ne s'ouvre que sur cet appareil ; il devient public quand la base Supabase est branchée (fonction get_shared_invoice). */
  F.create_share_link = function (db, ctx, p, now) {
    P.exiger(ctx, 'facture.lire.propre');
    var f = trouver(db.factures, p && p.facture_id);
    if (!f || !mienne(db, ctx, f)) throw E('introuvable', 'Facture introuvable.');
    var a = new Uint8Array(24); (window.crypto || globalThis.crypto).getRandomValues(a);
    var token = Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    var expire = O.ajouterJours(now, 7);
    db.partages = (db.partages || []).filter(function (x) { return !(x.facture_id === f.id && x.compte_id === ctx.compteId) && new Date(x.expire).getTime() > now.getTime(); });
    db.partages.push({ token: token, facture_id: f.id, compte_id: ctx.compteId, expire: iso(expire), revoque: false, cree: iso(now) });
    aud(db, now, ctx, 'facture.partager', 'facture', f.id, f.numero);
    return { token: token, expire: iso(expire), chemin: '#/partage/' + token };
  };
  F.revoke_share_link = function (db, ctx, p, now) {
    P.exiger(ctx, 'facture.lire.propre');
    var n = 0; (db.partages || []).forEach(function (x) { if (x.facture_id === (p && p.facture_id) && x.compte_id === ctx.compteId && !x.revoque) { x.revoque = true; n++; } });
    return { revoques: n };
  };
  /* Lecture publique par jeton (sans session) : seule porte d'entrée sans identité, volontairement étroite. */
  S.facturePartagee = function (db, token, now) {
    var x = (db.partages || []).filter(function (y) { return y.token === String(token || ''); })[0];
    if (!x || x.revoque || new Date(x.expire).getTime() < now.getTime()) throw E('lien_invalide', 'Ce lien est invalide, expiré ou révoqué.');
    var f = trouver(db.factures, x.facture_id), v = trouver(db.ventes, f.sale_id), c = trouver(db.clients, f.client_id);
    return { numero: f.numero, date: f.date, entreprise: db.parametres.entreprise_nom, client: c ? c.nom : '', annulee: !!f.annulee, total: C.totalNet(f), encaisse: C.encaisse(db.paiements, f.id), solde: C.solde(f, C.encaisse(db.paiements, f.id)),
      lignes: v.lignes.map(function (l) { return { produit: l.produit_nom, variante: l.variante_libelle, quantite: l.quantite, unite: l.unite, prix_unitaire: l.prix_unitaire, total_ligne: l.total_ligne }; }), expire: x.expire };
  };

  /* ---------- demandes de correction au siège (change_request) : le vendeur DEMANDE, le propriétaire DÉCIDE ---------- */
  var SUJETS = ['profil', 'entreprise', 'catalogue', 'prix', 'autre'];
  function vueChg(c) { return { id: c.id, sujet: c.sujet, message: c.message, statut: c.statut, reponse: c.reponse || '', date: c.date, date_traitement: c.date_traitement || null, seller_no: c.seller_no }; }
  F.request_change = function (db, ctx, p, now) {
    P.exiger(ctx, 'changement.demander');
    p = p || {};
    if (SUJETS.indexOf(p.sujet) === -1) throw E('donnee_invalide', 'Choisissez le sujet de la demande.');
    var message = texte(p.message, 500, 'Le message', true, 5);
    var ouvertes = db.changements.filter(function (c) { return c.compte_id === ctx.compteId && c.statut === 'en_attente'; }).length;
    if (ouvertes >= 5) throw E('trop_de_demandes', 'Vous avez déjà 5 demandes en attente : attendez la réponse du siège.');
    var c = { id: O.uuid(), compte_id: ctx.compteId, seller_no: ctx.sellerNo, sujet: p.sujet, message: message, statut: 'en_attente', reponse: '', date: iso(now), date_traitement: null };
    db.changements.push(c); aud(db, now, ctx, 'changement.demander', 'changement', c.id, c.sujet);
    return vueChg(c);
  };
  L.list_my_changes = true;
  F.list_my_changes = function (db, ctx, p, now) {
    P.exiger(ctx, 'changement.demander');
    return db.changements.filter(function (c) { return c.compte_id === ctx.compteId; }).map(vueChg).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  L.owner_list_changes = true;
  F.owner_list_changes = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    return db.changements.map(function (c) { var a = trouver(db.comptes, c.compte_id), v = vueChg(c); v.vendeur = a ? a.nom_affichage : '—'; return v; }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  F.owner_resolve_change = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var c = trouver(db.changements, p && p.id);
    if (!c) throw E('introuvable', 'Demande introuvable.');
    if (c.statut !== 'en_attente') throw E('deja_traitee', 'Cette demande a déjà reçu une réponse.');
    if (['traitee', 'refusee'].indexOf(p.decision) === -1) throw E('donnee_invalide', 'Décision inconnue.');
    c.statut = p.decision; c.reponse = texte(p.reponse, 300, 'La réponse', false); c.date_traitement = iso(now);
    aud(db, now, ctx, 'changement.' + p.decision, 'changement', c.id, c.sujet);
    return vueChg(c);
  };

  /* ---------- réinitialisation demandée (vendeur) et décidée (propriétaire) — DEV-17 ---------- */
  function vueReinit(r) { return { id: r.id, statut: r.statut, motif: r.motif, date: r.cree, reponse: r.reponse || '', accuse: !!r.accuse }; }
  F.request_reset = function (db, ctx, p, now) {
    P.exiger(ctx, 'preferences.demander');
    var motif = texte(p && p.motif, 200, 'Le motif', true, 5);
    if (db.reinitialisations.some(function (r) { return r.compte_id === ctx.compteId && r.statut === 'en_attente'; })) throw E('demande_deja_en_attente', 'Une demande est déjà en attente du propriétaire.');
    var r = { id: O.uuid(), compte_id: ctx.compteId, seller_no: ctx.sellerNo, motif: motif, statut: 'en_attente', cree: iso(now), reponse: '', accuse: false };
    db.reinitialisations.push(r); aud(db, now, ctx, 'reinit.demander', 'compte', ctx.compteId, motif);
    return vueReinit(r);
  };
  L.list_my_resets = true;
  F.list_my_resets = function (db, ctx, p, now) {
    P.exiger(ctx, 'preferences.demander');
    return db.reinitialisations.filter(function (r) { return r.compte_id === ctx.compteId; }).map(vueReinit).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  F.ack_reset = function (db, ctx, p, now) {
    P.exiger(ctx, 'preferences.demander');
    var r = trouver(db.reinitialisations, p && p.id);
    if (!r || r.compte_id !== ctx.compteId || r.statut !== 'approuvee') throw E('introuvable', 'Réinitialisation introuvable.');
    r.accuse = true; return vueReinit(r);
  };
  L.owner_list_resets = true;
  F.owner_list_resets = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    return db.reinitialisations.map(function (r) { var a = trouver(db.comptes, r.compte_id); var v = vueReinit(r); v.vendeur = a ? a.nom_affichage : '—'; v.seller_no = r.seller_no; return v; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  F.owner_decide_reset = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var r = trouver(db.reinitialisations, p && p.id);
    if (!r) throw E('introuvable', 'Demande introuvable.');
    if (r.statut !== 'en_attente') throw E('deja_traitee', 'Cette demande a déjà reçu une réponse.');
    if (['approuvee', 'refusee'].indexOf(p.decision) === -1) throw E('donnee_invalide', 'Décision inconnue.');
    r.statut = p.decision; r.reponse = texte(p.note, 300, 'La note', false); r.decidee = iso(now);
    aud(db, now, ctx, 'reinit.' + p.decision, 'compte', r.compte_id, r.motif);
    return vueReinit(r);
  };

  /* ---------- codes-barres par référence (027) ---------- */
  function codeDepuisId(id) { var h = 0, s = String(id); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return 'RV' + ('0000000000' + h.toString(16).toUpperCase()).slice(-10); }
  F.owner_set_barcode = function (db, ctx, p) {
    P.exiger(ctx, 'compte.gerer');
    var v = trouver(db.variantes, p && p.variante_id);
    if (!v) throw E('introuvable', 'Référence introuvable.');
    if (v.code_barre) return { variante_id: v.id, code: v.code_barre, nouveau: false };
    v.code_barre = codeDepuisId(v.id);
    return { variante_id: v.id, code: v.code_barre, nouveau: true };
  };
  L.list_seller_codes = true;
  F.list_seller_codes = function (db, ctx) {
    P.exiger(ctx, 'preferences.demander');
    return db.variantes.filter(function (v) { return v.code_barre; }).map(function (v) {
      var pr = trouver(db.produits, v.produit_id);
      return { code: v.code_barre, variante_id: v.id, produit: pr ? pr.nom : '', variante: v.libelle };
    });
  };
  L.find_variant_by_code = true;
  F.find_variant_by_code = function (db, ctx, p) {
    P.exiger(ctx, 'preferences.demander');
    var code = String(p && p.code || '').trim().toUpperCase();
    var v = db.variantes.filter(function (x) { return x.code_barre === code; })[0];
    if (!v) throw E('code_inconnu', 'Code inconnu.');
    var pr = trouver(db.produits, v.produit_id);
    return { variante_id: v.id, produit: pr ? pr.nom : '', variante: v.libelle };
  };
  /* ---------- messagerie texte propriétaire ↔ vendeur (021) ---------- */
  function auteurMessage(db, m) {
    var c = trouver(db.comptes, m.compte_id), prof = (db.profils || {})[m.compte_id] || {};
    return { id: m.id, vendeur: m.vendeur, expediteur: m.expediteur, texte: m.texte, date: m.date,
      auteur: m.expediteur === 'owner' ? 'Propriétaire' : (c ? c.nom_affichage : 'Vendeur'),
      auteur_numero: m.expediteur === 'owner' ? 1 : (c ? c.seller_no : null), avatar: prof.avatar || null };
  }
  F.set_my_avatar = function (db, ctx, p, now) {
    var img = p && p.image ? String(p.image) : '';
    if (img && (img.indexOf('data:image/jpeg;base64,') !== 0 && img.indexOf('data:image/png;base64,') !== 0 || img.length > 40000)) throw E('photo_invalide', 'La photo doit être une image réduite (JPEG ou PNG, 30 Ko au plus).');
    db.profils = db.profils || {};
    db.profils[ctx.compteId] = Object.assign({}, db.profils[ctx.compteId] || {}, { avatar: img || null });
    return { ok: true };
  };
  /* Fiche complète (024) : chacun modifie la sienne ; le propriétaire voit toutes les fiches, classées. */
  function champsProfil(p) {
    function lim(v, max, nom) { var s = (v == null ? '' : String(v)).trim(); if (s.length > max) throw E('donnee_invalide', nom + ' est trop long.'); return s || null; }
    var naiss = p && p.date_naissance ? String(p.date_naissance).trim() : null;
    if (naiss && !/^\d{4}-\d{2}-\d{2}$/.test(naiss)) throw E('donnee_invalide', 'La date de naissance est invalide.');
    return { prenom: lim(p && p.prenom, 40, 'Le prénom'), nom_complet: lim(p && p.nom_complet, 80, 'Le nom'), adresse: lim(p && p.adresse, 200, 'L’adresse'), ville: lim(p && p.ville, 80, 'La ville'),
      telephone: lim(p && p.telephone, 20, 'Le téléphone'), date_naissance: naiss, lieu_naissance: lim(p && p.lieu_naissance, 80, 'Le lieu de naissance') };
  }
  F.set_my_profile = function (db, ctx, p, now) {
    db.profils = db.profils || {};
    db.profils[ctx.compteId] = Object.assign({}, db.profils[ctx.compteId] || {}, champsProfil(p));
    aud(db, now, ctx, 'profil.modifier', 'compte', ctx.compteId, '');
    return { ok: true };
  };
  F.get_my_profile = function (db, ctx) { return Object.assign({}, (db.profils || {})[ctx.compteId] || {}); };
  /* Équipe : chaque membre ne voit que le prénom et le numéro des autres. */
  L.list_team_prenoms = true;
  L.get_my_profile = true;
  F.list_team_prenoms = function (db, ctx) {
    var prof = db.profils || {};
    var lignes = [{ ordre: 0, numero: 1, role: 'owner', id: ctx.compteId }];
    db.comptes.forEach(function (c) { if (c.role === 'owner' || c.seller_no === 1) return; lignes.push({ ordre: 1, numero: c.seller_no, role: 'seller', id: c.id }); });
    lignes.sort(function (a, b) { return a.ordre - b.ordre || a.numero - b.numero; });
    return lignes.map(function (l) { return { role: l.role, numero: l.numero, prenom: (prof[l.id] || {}).prenom || null, moi: l.id === ctx.compteId }; });
  };
  F.list_profiles = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var prof = db.profils || {};
    var lignes = [{ ordre: 0, numero: 1, role: 'owner', nom_affichage: 'Propriétaire', fiche: prof[ctx.compteId] || {} }];
    db.comptes.forEach(function (c) { if (c.role === 'owner' || c.seller_no === 1) return; lignes.push({ ordre: 1, numero: c.seller_no, role: 'seller', nom_affichage: c.nom_affichage, fiche: prof[c.id] || {} }); });
    lignes.sort(function (a, b) { return a.ordre - b.ordre || a.numero - b.numero; });
    return lignes.map(function (l) { return Object.assign({ role: l.role, numero: l.numero, nom_affichage: l.nom_affichage }, l.fiche); });
  };
  function estProprietaire(ctx) { try { P.exiger(ctx, 'compte.gerer'); return true; } catch (e) { return false; } }
  F.send_chat = function (db, ctx, p, now) {
    var txt = texte(p && p.texte, 2000, 'Le message', true, 1);
    var owner = estProprietaire(ctx), vendeur, groupe = !!(p && p.groupe);
    if (groupe) { if (!owner) P.exiger(ctx, 'preferences.demander'); vendeur = 0; }
    else if (owner) {
      vendeur = Number(p && p.vendeur);
      if (!db.comptes.some(function (c) { return c.seller_no === vendeur; })) throw E('introuvable', 'Vendeur introuvable.');
    } else { P.exiger(ctx, 'preferences.demander'); vendeur = ctx.sellerNo; }
    var m = { id: O.uuid(), vendeur: vendeur, expediteur: owner ? 'owner' : 'seller', texte: txt, date: iso(now), compte_id: ctx.compteId };
    db.messages.push(m);
    return auteurMessage(db, m);
  };
  L.list_chat = true;
  F.list_chat = function (db, ctx, p, now) {
    var owner = estProprietaire(ctx), vendeur, groupe = !!(p && p.groupe);
    if (groupe) { if (!owner) P.exiger(ctx, 'preferences.demander'); vendeur = 0; }
    else if (owner) { vendeur = Number(p && p.vendeur); if (!vendeur) throw E('donnee_invalide', 'Vendeur manquant.'); }
    else { P.exiger(ctx, 'preferences.demander'); vendeur = ctx.sellerNo; }
    var depuis = p && p.depuis ? new Date(p.depuis) : null;
    return db.messages.filter(function (m) { return m.vendeur === vendeur && (!depuis || new Date(m.date) > depuis); })
      .slice(-200).map(function (m) { return auteurMessage(db, m); });
  };

  /* ---------- invariants supplémentaires ---------- */
  var inv = S.verifierInvariants;
  S.verifierInvariants = function (db) {
    var a = inv(db);
    db.comptes.forEach(function (c) { if (c.role === 'seller' && (!Array.isArray(c.paliers_autorises) || !c.paliers_autorises.length)) a.push('Compte sans palier de prix : ' + c.id); });
    var nums = {}; (db.devis || []).forEach(function (d) { if (nums[d.numero]) a.push('Numéro de devis dupliqué : ' + d.numero); nums[d.numero] = 1; if (d.statut === 'converti' && !trouver(db.factures, d.facture_id)) a.push('Devis converti sans facture : ' + d.numero); });
    db.variantes.forEach(function (v) {
      var pr = trouver(db.produits, v.produit_id); if (!pr || pr.type !== 'produit') return;
      var total = 0; (db.reservations || []).forEach(function (r) { if (r.variante_id === v.id) { if (r.quantite <= 0) a.push('Réservation vide : ' + v.id); } });
    });
    return a;
  };
})();
