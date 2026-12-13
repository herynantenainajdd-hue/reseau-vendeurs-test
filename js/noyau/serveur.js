/* Couche MÉTIER ("serveur simulé").
   Chaque fonction a la forme  fn(db, ctx, charge, maintenant)  et correspond à une future fonction
   serveur (RPC Supabase). Règles : l'identité (ctx) vient de la session, JAMAIS de la charge utile ;
   les prix, totaux et stocks sont recalculés ici ; toute écriture se fait dans UNE transaction
   (tout ou rien, voir stockage.js). Aucune lecture n'expose le coût d'achat à un vendeur. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var E = R.erreur, C = R.calculs, P = R.permissions, O = R.outils, CFG = R.config;
  var S = (R.serveur = { _panne: null, fonctions: {}, lectures: {} });

  /* ---------- structure de base ---------- */
  S.creerBase = function () {
    return {
      schema_version: 1,
      workspace: { id: 'ws-demo', nom: 'Espace de démonstration (FICTIF)' },
      parametres: {
        est_fictif: true, entreprise_nom: 'Entreprise de démonstration', entreprise_contact: 'Antananarivo, Madagascar',
        taux: { EUR: 4800, USD: 4500, CNY: 640 }, taxe_pct: 0, frais_defaut: 0,
        echeance_defaut_jours: 30, vendeur_voit_creances: true
      },
      comptes: [], produits: [], variantes: [], prix: [], mouvements: [], clients: [],
      ventes: [], factures: [], paiements: [], demandes: [], audit: [],
      idempotence: {}, compteurs: { facture: 0, prix: 0, devis: 0 },
      appareils: [], reservations: [], devis: [], favoris: {}, segments: {}, codes_appairage: [], modules_journal: [], partages: [], changements: [], reinitialisations: [], messages: []
    };
  };
  /* Catalogue des modules activables compte par compte (ligne 20 de la grille de parité). Les fonctions
     de base (catalogue, ventes, paiements, créances, tableau de bord) ne sont jamais désactivables. */
  S.MODULES = [
    { id: 'terrain', nom: 'Terrain', description: 'Objectifs, caisse personnelle, frais de tournée et visites.' },
    { id: 'rapports', nom: 'Rapports', description: 'Rapport personnel, comparaison de périodes, exports Excel et PDF.' },
    { id: 'devis', nom: 'Devis', description: 'Devis, transformation en facture, duplication d\'une vente.' },
    { id: 'retours', nom: 'Retours', description: 'Demandes de retour avec photo, retour partiel et suivi du remboursement.' },
    { id: 'clients_plus', nom: 'Clients avancés', description: 'Segments libres, historique de visites par client, fusion de doublons.' }
  ];
  S.MODULE_DE = {
    get_my_objective: 'terrain', get_my_cash: 'terrain', open_cash_session: 'terrain', close_cash_session: 'terrain', list_my_expenses: 'terrain', submit_expense: 'terrain',
    list_my_visits: 'terrain', save_visit: 'terrain', get_my_report: 'rapports', create_quote: 'devis', list_my_quotes: 'devis', convert_quote: 'devis', cancel_quote: 'devis',
    duplicate_sale: 'devis', request_return: 'retours', set_client_segments: 'clients_plus', get_client_timeline: 'clients_plus', merge_clients: 'clients_plus'
  };
  S.PALIERS = [1, 2, 3, 4];
  S.migrer = function (db) {
    var v0 = db.schema_version || 1;
    db.schema_version = 2;
    ['appareils', 'reservations', 'devis', 'codes_appairage', 'modules_journal', 'partages', 'changements', 'reinitialisations', 'messages'].forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
    ['favoris', 'segments'].forEach(function (k) { if (!db[k] || typeof db[k] !== 'object') db[k] = {}; });
    if (!db.compteurs) db.compteurs = { facture: 0, prix: 0, devis: 0 };
    if (!db.compteurs.devis) db.compteurs.devis = 0;
    if (db.parametres && db.parametres.appairage_obligatoire == null) db.parametres.appairage_obligatoire = false;
    (db.comptes || []).forEach(function (c) {
      if (c.role !== 'seller') return;
      if (!Array.isArray(c.paliers_autorises) || !c.paliers_autorises.length) c.paliers_autorises = [1];
      if (!Array.isArray(c.modules)) c.modules = S.MODULES.map(function (m) { return m.id; });
    });
    return db;
  };

  /* ---------- aides internes ---------- */
  function pad(n, l) { return String(n).padStart(l, '0'); }
  function trouver(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i]; return null; }
  function iso(d) { return d.toISOString(); }
  function texte(v, max, nom, obligatoire, min) {
    var s = (v == null ? '' : String(v)).trim();
    if (obligatoire && s.length < (min || 1)) throw E('donnee_invalide', nom + ' est obligatoire' + (min > 1 ? ' (' + min + ' caractères minimum).' : '.'));
    if (s.length > max) throw E('donnee_invalide', nom + ' est trop long (' + max + ' caractères maximum).');
    return s;
  }
  function auditer(db, now, ctx, action, type, id, resultat, motif) {
    db.audit.push({ id: O.uuid(), date: iso(now), compte_id: ctx ? ctx.compteId : null, seller_no: ctx ? ctx.sellerNo : null,
      action: action, objet_type: type || null, objet_id: id || null, resultat: resultat, motif: motif || null });
  }
  S.auditer = auditer;

  /* Prix officiel d'un palier (P1 à P4). Si le palier demandé n'a pas de prix pour cet article, le prix P1 s'applique
     (jamais un prix libre). Le palier est un attribut du COMPTE (voir paliers_autorises) : l'interface ne fixe aucun prix. */
  function prixPalierExact(db, varianteId, now, palier) {
    var meilleur = null;
    db.prix.forEach(function (x) {
      if (x.variante_id !== varianteId || (x.palier || 1) !== palier || new Date(x.date_effet).getTime() > now.getTime()) return;
      if (!meilleur || new Date(x.date_effet) > new Date(meilleur.date_effet) || (x.date_effet === meilleur.date_effet && x.seq > meilleur.seq)) meilleur = x;
    });
    return meilleur ? meilleur.prix : null;
  }
  function prixOfficiel(db, varianteId, now, palier) {
    palier = palier || 1;
    var x = prixPalierExact(db, varianteId, now, palier);
    return x != null || palier === 1 ? x : prixPalierExact(db, varianteId, now, 1);
  }
  S.prixOfficiel = prixOfficiel; S.prixPalierExact = prixPalierExact;
  function compteDe(db, ctx) { return trouver(db.comptes, ctx.compteId); }
  function paliersAutorises(db, ctx) {
    if (ctx.role === 'owner') return S.PALIERS.slice();
    var c = compteDe(db, ctx); return c && Array.isArray(c.paliers_autorises) && c.paliers_autorises.length ? c.paliers_autorises.slice().sort() : [1];
  }
  function palierDemande(db, ctx, p) {
    var ok = paliersAutorises(db, ctx), x = p && p.palier != null && p.palier !== '' ? Math.round(Number(p.palier)) : ok[0];
    if (ok.indexOf(x) === -1) throw E('palier_non_autorise', "Ce palier de prix n'est pas autorisé pour votre compte.", { palier: x });
    return x;
  }
  S.paliersAutorises = paliersAutorises; S.palierDemande = palierDemande;
  /* Réservation temporaire de stock : quantité tenue par UN vendeur pendant la saisie (durée limitée). */
  S.RESERVATION_MIN = 10;
  function reserveAutres(db, ctx, varianteId, now) {
    var s = 0; (db.reservations || []).forEach(function (r) { if (r.variante_id === varianteId && r.compte_id !== ctx.compteId && new Date(r.expire).getTime() > now.getTime()) s += r.quantite; });
    return Math.round(s * 1000) / 1000;
  }
  S.reserveAutres = reserveAutres;
  /* Photo (retour ou produit) : image encodée en base64 dans la requête, taille limitée ; rien d'autre n'est accepté. */
  S.photoValide = function (v, nom) {
    if (v == null || v === '') return '';
    if (typeof v !== 'string' || v.length > 220000 || !/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+\/]+={0,2}$/.test(v)) throw E('photo_invalide', (nom || 'La photo') + ' doit être une image (PNG, JPEG ou WebP) de 150 Ko au plus.');
    return v;
  };

  function mouvement(db, now, ctx, variante, qte, type, motif, refId) {
    db.mouvements.push({ id: O.uuid(), variante_id: variante.id, produit_id: variante.produit_id,
      quantite: Math.round(qte * 1000) / 1000, type: type, date: iso(now), compte_id: ctx.compteId, motif: motif || null, transaction_id: refId || null });
  }
  S.mouvement = mouvement;

  function vueVariante(db, v, p, now, ctx, palier) {
    var service = p.type === 'service';
    var dispo = service ? null : C.stockDisponible(db.mouvements, v.id);
    var reserve = service || !ctx ? 0 : reserveAutres(db, ctx, v.id, now);
    var libre = service ? null : Math.max(0, Math.round((dispo - reserve) * 1000) / 1000);
    var st = C.statutStock(libre, p.seuil_alerte, service);
    var pal = {};
    (ctx ? paliersAutorises(db, ctx) : [1]).forEach(function (k) { var x = prixOfficiel(db, v.id, now, k); if (x != null) pal['P' + k] = x; });
    return { id: v.id, libelle: v.libelle, attributs: v.attributs || {}, sku: v.sku, prix: prixOfficiel(db, v.id, now, palier || 1), palier: palier || 1, prix_paliers: pal, devise: 'MGA',
      stock_disponible: libre, stock_reserve_autres: reserve, statut: st.code, statut_libelle: st.libelle, remise_max_pct: v.remise_max_pct || 0 };
  }

  function clientVisible(db, ctx, c) {
    if (c.fusionne_vers) return false;
    return ctx.role === 'owner' || c.cree_par_compte_id === ctx.compteId || !!c.partage_commun;
  }
  function creerClient(db, ctx, d, now) {
    var c = { id: O.uuid(), nom: texte(d && d.nom, 80, 'Le nom du client', true, 2), telephone: texte(d && d.telephone, 30, 'Le téléphone', false),
      adresse: texte(d && d.adresse, 120, "L'adresse", false), notes: texte(d && d.notes, 300, 'Les notes', false),
      cree_par_compte_id: ctx.compteId, partage_commun: false, date: iso(now) };
    db.clients.push(c);
    auditer(db, now, ctx, 'client.creer', 'client', c.id, 'ok');
    return c;
  }

  function factureAcces(db, ctx, id) {
    var f = trouver(db.factures, id);
    if (!f || (ctx.role !== 'owner' && f.vendeur_compte_id !== ctx.compteId)) throw E('introuvable', 'Facture introuvable.');
    return f;
  }
  function venteAcces(db, ctx, id) {
    var v = trouver(db.ventes, id);
    if (!v || (ctx.role !== 'owner' && v.vendeur_compte_id !== ctx.compteId)) throw E('introuvable', 'Vente introuvable.');
    return v;
  }
  function nomCompte(db, id) { var c = trouver(db.comptes, id); return c ? c.nom_affichage : '—'; }

  function vueFacture(db, f, now) {
    var vente = trouver(db.ventes, f.sale_id), client = trouver(db.clients, f.client_id) || { nom: '—' };
    var enc = C.encaisse(db.paiements, f.id), st = C.statutFacture(f, enc, now), net = C.totalNet(f);
    var pays = db.paiements.filter(function (p) { return p.facture_id === f.id; }).map(function (p) {
      return { id: p.id, date: p.date, type: p.type, montant: p.montant, devise: p.devise, taux_mga: p.taux_mga, montant_mga: p.montant_mga, mode: p.mode, reference: p.reference };
    });
    var sol = C.solde(f, enc);
    return { id: f.id, numero: f.numero, sale_id: f.sale_id, date: f.date, echeance: f.echeance, seller_no: f.seller_no, vendeur_nom: nomCompte(db, f.vendeur_compte_id),
      client: { id: client.id, nom: client.nom, telephone: client.telephone || '' }, lignes: O.clone(vente.lignes),
      sous_total_brut: f.sous_total_brut, remises: f.remises, frais: f.frais, taxe_pct: f.taxe_pct, taxes: f.taxes, total: f.total,
      retourne_mga: f.retourne_mga, total_net: net, encaisse: enc, solde: Math.max(0, sol), a_rembourser: f.annulee ? 0 : Math.max(0, -sol),
      statut: st.code, statut_libelle: st.libelle, en_retard: st.enRetard, annulee: !!f.annulee, motif_annulation: f.motif_annulation || null,
      paiements: pays, demandes: db.demandes.filter(function (d) { return d.sale_id === f.sale_id; }).map(function (d) {
        return { id: d.id, type: d.type, statut: d.statut, motif: d.motif, date: d.date, commentaire: d.commentaire || null, lignes: d.lignes || null };
      }) };
  }
  function lignesResume(db, f, now) {
    var v = vueFacture(db, f, now);
    return { id: f.id, sale_id: f.sale_id, numero: f.numero, date: f.date, seller_no: f.seller_no, vendeur_nom: v.vendeur_nom, client_id: f.client_id, client_nom: v.client.nom,
      total: f.total, total_net: v.total_net, encaisse: v.encaisse, solde: v.solde, statut: v.statut, statut_libelle: v.statut_libelle, en_retard: v.en_retard,
      annulee: v.annulee, echeance: f.echeance,
      articles: v.lignes.map(function (l) { return l.produit_nom + (l.variante_libelle ? ' (' + l.variante_libelle + ')' : '') + ' ×' + O.nombreFr(l.quantite); }).join(', ') };
  }
  function dansPeriode(dateIso, debut) { return !debut || new Date(dateIso).getTime() >= debut.getTime(); }

  /* ---------- LECTURES (vendeur) ---------- */
  S.lectures.get_seller_available_catalogue = true;
  S.fonctions.get_seller_available_catalogue = function (db, ctx, p, now) {
    P.exiger(ctx, 'catalogue.lire');
    var res = [], pal = palierDemande(db, ctx, p), fav = (db.favoris && db.favoris[ctx.compteId]) || [];
    db.produits.forEach(function (pr) {
      if (!pr.actif) return;
      /* disponibilité par vendeur (services) : liste vide ou absente = tous les vendeurs */
      if (ctx.role !== 'owner' && Array.isArray(pr.vendeurs_autorises) && pr.vendeurs_autorises.length && pr.vendeurs_autorises.indexOf(ctx.compteId) === -1) return;
      var vs = db.variantes.filter(function (v) { return v.produit_id === pr.id && v.actif; }).map(function (v) { return vueVariante(db, v, pr, now, ctx, pal); });
      if (!vs.length) return;
      res.push({ id: pr.id, nom: pr.nom, sku: pr.sku, code_barres: pr.code_barres || '', description: pr.description || '', categorie: pr.categorie,
        unite: pr.unite, type: pr.type, quantite_entiere: !!pr.quantite_entiere, photo: pr.photo || '', favori: fav.indexOf(pr.id) !== -1,
        duree_min: pr.type === 'service' ? (pr.duree_min || null) : null, conditions: pr.type === 'service' ? (pr.conditions || '') : '', variantes: vs });
    });
    return { produits: res, palier: pal, paliers_autorises: paliersAutorises(db, ctx), genere_le: iso(now) };
  };

  S.lectures.get_parametres_vente = true;
  S.fonctions.get_parametres_vente = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.creer');
    var x = db.parametres;
    return { devise_travail: 'MGA', devises: CFG.devises, modes: CFG.modesPaiement, taux: x.taux, taxe_pct: x.taxe_pct, frais_defaut: x.frais_defaut,
      echeance_defaut_jours: x.echeance_defaut_jours, entreprise_nom: x.entreprise_nom, entreprise_contact: x.entreprise_contact, est_fictif: !!x.est_fictif,
      vendeur_voit_creances: !!x.vendeur_voit_creances };
  };

  S.lectures.get_my_dashboard = true;
  S.fonctions.get_my_dashboard = function (db, ctx, p, now) {
    P.exiger(ctx, 'tableau.propre');
    var periode = (p && p.periode) || 'mois', debut = C.debutPeriode(periode, now);
    var miennes = db.factures.filter(function (f) { return f.vendeur_compte_id === ctx.compteId; });
    var valides = miennes.filter(function (f) { return !f.annulee && dansPeriode(f.date, debut); });
    var ca = 0, qtes = {}, ventes = valides.length;
    valides.forEach(function (f) {
      ca += C.totalNet(f);
      trouver(db.ventes, f.sale_id).lignes.forEach(function (l) { var q = l.quantite - (l.retourne_qte || 0); if (q > 0) qtes[l.unite] = Math.round(((qtes[l.unite] || 0) + q) * 1000) / 1000; });
    });
    var recus = 0, ids = {}; miennes.forEach(function (f) { ids[f.id] = 1; });
    db.paiements.forEach(function (x) { if (ids[x.facture_id] && x.statut === 'valide' && dansPeriode(x.date, debut)) recus += x.montant_mga; });
    var creances = 0, nbCreances = 0, nbRetard = 0;
    miennes.forEach(function (f) {
      if (f.annulee) return;
      var s = C.solde(f, C.encaisse(db.paiements, f.id));
      if (s > 0) { creances += s; nbCreances++; if (f.echeance && new Date(f.echeance) < now) nbRetard++; }
    });
    var parJour = [], i;
    for (i = 6; i >= 0; i--) {
      var j0 = O.debutJour(O.ajouterJours(now, -i)), j1 = O.ajouterJours(j0, 1), t = 0;
      miennes.forEach(function (f) { var d = new Date(f.date); if (!f.annulee && d >= j0 && d < j1) t += C.totalNet(f); });
      parJour.push({ jour: O.dateLocale(j0), total: t });
    }
    var stockBas = 0;
    db.variantes.forEach(function (v) {
      var pr = trouver(db.produits, v.produit_id);
      if (!v.actif || !pr || !pr.actif || pr.type !== 'produit') return;
      var d = C.stockDisponible(db.mouvements, v.id); if (d <= (pr.seuil_alerte || 0)) stockBas++;
    });
    var enAttente = db.demandes.filter(function (d) { return d.vendeur_compte_id === ctx.compteId && d.statut === 'en_attente'; }).length;
    return { periode: periode, nb_ventes: ventes, ca_personnel: ca, quantites_par_unite: qtes, paiements_recus: recus, creances: creances, nb_creances: nbCreances,
      nb_creances_en_retard: nbRetard, nb_annulees: miennes.filter(function (f) { return f.annulee && dansPeriode(f.date, debut); }).length, par_jour: parJour,
      alertes: { articles_stock_bas: stockBas, creances_en_retard: nbRetard, demandes_en_attente: enAttente } };
  };

  function listeFactures(db, ctx, p, now, tous) {
    p = p || {};
    var debut = C.debutPeriode(p.periode || 'tout', now), q = (p.recherche || '').toLowerCase();
    return db.factures.filter(function (f) {
      if (!tous && f.vendeur_compte_id !== ctx.compteId) return false;
      if (!dansPeriode(f.date, debut)) return false;
      if (p.vendeur_no && f.seller_no !== p.vendeur_no) return false;
      return true;
    }).map(function (f) { return lignesResume(db, f, now); }).filter(function (r) {
      if (p.statut && p.statut !== 'tous' && r.statut !== p.statut) return false;
      if (q && (r.numero + ' ' + r.client_nom + ' ' + r.articles).toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }
  S.lectures.list_my_sales = true;
  S.fonctions.list_my_sales = function (db, ctx, p, now) { P.exiger(ctx, 'vente.lire.propre'); return listeFactures(db, ctx, p, now, false); };
  S.lectures.list_my_invoices = true;
  S.fonctions.list_my_invoices = function (db, ctx, p, now) { P.exiger(ctx, 'facture.lire.propre'); return listeFactures(db, ctx, p, now, false); };
  S.lectures.owner_list_all_sales = true;
  S.fonctions.owner_list_all_sales = function (db, ctx, p, now) { P.exiger(ctx, 'vente.lire.tous'); return listeFactures(db, ctx, p, now, true); };

  S.lectures.get_invoice = true;
  S.fonctions.get_invoice = function (db, ctx, p, now) {
    P.exiger(ctx, 'facture.lire.propre');
    return vueFacture(db, factureAcces(db, ctx, p && p.facture_id), now);
  };
  S.lectures.get_sale = true;
  S.fonctions.get_sale = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.lire.propre');
    var v = venteAcces(db, ctx, p && p.sale_id);
    return vueFacture(db, trouver(db.factures, v.facture_id), now);
  };

  S.lectures.list_my_payments = true;
  S.fonctions.list_my_payments = function (db, ctx, p, now) {
    P.exiger(ctx, 'paiement.lire.propre');
    var debut = C.debutPeriode((p && p.periode) || 'tout', now), mode = p && p.mode;
    var liste = db.paiements.filter(function (x) {
      var f = trouver(db.factures, x.facture_id);
      return f && f.vendeur_compte_id === ctx.compteId && dansPeriode(x.date, debut) && (!mode || mode === 'tous' || x.mode === mode);
    }).map(function (x) {
      var f = trouver(db.factures, x.facture_id), c = trouver(db.clients, f.client_id) || { nom: '—' };
      return { id: x.id, date: x.date, type: x.type, montant: x.montant, devise: x.devise, montant_mga: x.montant_mga, mode: x.mode, reference: x.reference,
        facture_id: f.id, facture_numero: f.numero, client_nom: c.nom };
    }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    var total = 0; liste.forEach(function (x) { total += x.montant_mga; });
    return { paiements: liste, total_mga: total };
  };

  S.lectures.list_my_receivables = true;
  S.fonctions.list_my_receivables = function (db, ctx, p, now) {
    P.exiger(ctx, 'creance.lire.propre');
    if (ctx.role !== 'owner' && !db.parametres.vendeur_voit_creances) throw E('permission_refusee', "La consultation des créances n'est pas activée pour votre compte.");
    var l = db.factures.filter(function (f) {
      return f.vendeur_compte_id === ctx.compteId && !f.annulee && C.solde(f, C.encaisse(db.paiements, f.id)) > 0;
    }).map(function (f) { return lignesResume(db, f, now); }).sort(function (a, b) {
      return new Date(a.echeance || '2999-01-01') - new Date(b.echeance || '2999-01-01');
    });
    var tot = 0; l.forEach(function (x) { tot += x.solde; });
    return { creances: l, total: tot };
  };

  S.lectures.list_my_clients = true;
  S.fonctions.list_my_clients = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.lire.propre');
    return db.clients.filter(function (c) { return clientVisible(db, ctx, c); }).map(function (c) {
      var propre = ctx.role === 'owner' || c.cree_par_compte_id === ctx.compteId;
      var r = { id: c.id, nom: c.nom, telephone: c.telephone || '', partage: !!c.partage_commun, propre: propre };
      if (propre) {
        r.adresse = c.adresse || ''; r.notes = c.notes || '';
        var fs = db.factures.filter(function (f) { return f.client_id === c.id && f.vendeur_compte_id === ctx.compteId && !f.annulee; });
        r.nb_achats = fs.length; r.total_facture = 0; r.du = 0;
        fs.forEach(function (f) { r.total_facture += C.totalNet(f); r.du += C.solde(f, C.encaisse(db.paiements, f.id)); });
      }
      return r;
    }).sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); });
  };
  S.lectures.get_client = true;
  S.fonctions.get_client = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.lire.propre');
    var c = trouver(db.clients, p && p.client_id);
    if (!c || !clientVisible(db, ctx, c)) throw E('introuvable', 'Client introuvable.');
    var propre = ctx.role === 'owner' || c.cree_par_compte_id === ctx.compteId;
    if (!propre) return { id: c.id, nom: c.nom, telephone: c.telephone || '', partage: true, propre: false, factures: [] };
    return { id: c.id, nom: c.nom, telephone: c.telephone || '', adresse: c.adresse || '', notes: c.notes || '', partage: !!c.partage_commun, propre: true,
      factures: db.factures.filter(function (f) { return f.client_id === c.id && f.vendeur_compte_id === ctx.compteId; }).map(function (f) { return lignesResume(db, f, now); })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); }) };
  };

  S.lectures.get_account = true;
  S.fonctions.get_account = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.lire');
    var c = trouver(db.comptes, ctx.compteId);
    return { id: c.id, seller_no: c.seller_no, nom_affichage: c.nom_affichage, role: c.role, actif: c.actif, devise_travail: 'MGA',
      creances_visibles: !!db.parametres.vendeur_voit_creances };
  };
  S.lectures.get_my_activity = true;
  S.fonctions.get_my_activity = function (db, ctx, p, now) {
    P.exiger(ctx, 'audit.lire.propre');
    return db.audit.filter(function (a) { return a.compte_id === ctx.compteId; }).slice(-40).reverse().map(function (a) {
      return { date: a.date, action: a.action, resultat: a.resultat, objet_id: a.objet_id, motif: a.motif };
    });
  };

  /* ---------- ÉCRITURES (vendeur) ---------- */
  S.fonctions.create_client = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.creer');
    var c = creerClient(db, ctx, p || {}, now);
    return { id: c.id, nom: c.nom };
  };


  S.fonctions.update_client = function (db, ctx, p, now) {
    P.exiger(ctx, 'client.modifier.propre');
    var c = trouver(db.clients, p && p.client_id);
    if (!c || (ctx.role !== 'owner' && c.cree_par_compte_id !== ctx.compteId)) throw E('introuvable', 'Client introuvable.');
    var tel = texte(p.telephone, 30, 'Le téléphone', false);
    if (tel && !/^[0-9 +().-]+$/.test(tel)) throw E('donnee_invalide', 'Le téléphone ne doit contenir que des chiffres, des espaces et + - ( ).');
    c.nom = texte(p.nom, 80, 'Le nom du client', true, 2); c.telephone = tel; c.adresse = texte(p.adresse, 120, "L'adresse", false); c.notes = texte(p.notes, 300, 'Les notes', false);
    auditer(db, now, ctx, 'client.modifier', 'client', c.id, 'ok');
    return { id: c.id, nom: c.nom };
  };

  /* Encaissement groupé : le montant est réparti sur les factures impayées du client, de la plus ancienne à la plus récente. */
  S.fonctions.record_client_payment = function (db, ctx, p, now) {
    P.exiger(ctx, 'paiement.creer.propre'); p = p || {};
    var cle = cleIdempotence(p), empreinte = O.canonique({ c: p.client_id, m: p.montant, mo: p.mode, r: p.reference || '', d: p.devise || 'MGA' });
    var prec = db.idempotence[cle];
    if (prec) {
      if (prec.compte_id !== ctx.compteId || prec.type !== 'paiement_client') throw E('cle_idempotence_invalide', "Clé d'opération déjà utilisée.");
      if (prec.empreinte !== empreinte) throw E('cle_idempotence_conflit', "Cette clé d'opération a déjà servi pour un autre encaissement.");
      var r0 = O.clone(prec.resultat); r0.rejoue = true; return r0;
    }
    var client = trouver(db.clients, p.client_id);
    if (!client || !clientVisible(db, ctx, client)) throw E('client_invalide', 'Client introuvable ou non autorisé.');
    if (p.devise && p.devise !== 'MGA') throw E('paiement_invalide', "L'encaissement groupé se fait en ariary : pour une devise étrangère, encaissez facture par facture.");
    var dues = db.factures.filter(function (f) { return f.client_id === client.id && f.vendeur_compte_id === ctx.compteId && !f.annulee; })
      .map(function (f) { return { f: f, solde: C.solde(f, C.encaisse(db.paiements, f.id)) }; }).filter(function (x) { return x.solde > 0; })
      .sort(function (a, b) { return new Date(a.f.date) - new Date(b.f.date); });
    var totalDu = 0; dues.forEach(function (x) { totalDu += x.solde; });
    if (totalDu <= 0) throw E('deja_soldee', 'Ce client ne doit plus rien.');
    var pay = validerPaiement(db, p, totalDu), reste = pay.montant_mga, aff = [];
    dues.forEach(function (x) {
      if (reste <= 0) return;
      var part = Math.min(reste, x.solde);
      enregistrerPaiement(db, ctx, x.f.id, { montant: part, devise: 'MGA', taux_mga: 1, montant_mga: part, mode: pay.mode, reference: pay.reference }, now);
      aff.push({ facture_id: x.f.id, numero: x.f.numero, montant: part }); reste -= part;
    });
    var res = { client_id: client.id, encaisse: pay.montant_mga, affectations: aff, reste_du: totalDu - pay.montant_mga, rejoue: false };
    db.idempotence[cle] = { type: 'paiement_client', compte_id: ctx.compteId, empreinte: empreinte, resultat: res, date: iso(now) };
    return res;
  };

  /* Registre détaillé : une ligne par article vendu, reliée à sa facture. */
  S.lectures.list_my_sale_lines = true;
  S.fonctions.list_my_sale_lines = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.lire.propre');
    var res = [];
    listeFactures(db, ctx, p, now, false).forEach(function (r) {
      trouver(db.ventes, r.sale_id).lignes.forEach(function (l) {
        res.push({ date: r.date, facture_id: r.id, numero: r.numero, client_nom: r.client_nom, produit_nom: l.produit_nom, variante_libelle: l.variante_libelle, unite: l.unite,
          quantite: l.quantite, retourne_qte: l.retourne_qte, prix_net: Math.round(l.total_ligne / l.quantite), total_ligne: l.total_ligne, statut: r.statut, statut_libelle: r.statut_libelle });
      });
    });
    return res;
  };

  function cleIdempotence(p) {
    var cle = String((p && p.idempotency_key) || '');
    if (cle.length < 16 || cle.length > 80) throw E('cle_idempotence_invalide', "Clé d'opération manquante ou invalide : la vente n'a pas été enregistrée.");
    return cle;
  }

  S.fonctions.validate_sale = function (db, ctx, p, now) {
    P.exiger(ctx, 'vente.creer');
    p = p || {};
    var cle = cleIdempotence(p), pal = palierDemande(db, ctx, p);
    var empreinte = O.canonique({ l: (p.lignes || []).map(function (l) { return [l.variante_id, l.quantite, l.remise || 0]; }).sort(), c: p.client_id || null,
      n: p.nouveau_client || null, pay: p.paiement || null, e: p.echeance || null, pa: pal });
    var prec = db.idempotence[cle];
    if (prec) {
      if (prec.compte_id !== ctx.compteId || prec.type !== 'vente') throw E('cle_idempotence_invalide', "Clé d'opération déjà utilisée.");
      if (prec.empreinte !== empreinte) throw E('cle_idempotence_conflit', "Cette clé d'opération a déjà servi pour une vente différente.");
      var r = O.clone(prec.resultat); r.rejoue = true; return r;
    }
    if (!Array.isArray(p.lignes) || !p.lignes.length) throw E('panier_vide', 'Le panier est vide.');
    if (p.lignes.length > CFG.maxLignesParVente) throw E('donnee_invalide', 'Trop de lignes dans une même vente.');

    /* 1. lignes : variantes valides, prix OFFICIEL recalculé, quantités, remises, stock */
    var fusion = {}, ordre = [];
    p.lignes.forEach(function (l) {
      if (!l || typeof l.variante_id !== 'string') throw E('variante_invalide', 'Article invalide dans le panier.');
      var q = Number(l.quantite), rem = Math.round(Number(l.remise || 0));
      if (!isFinite(rem) || rem < 0) throw E('remise_invalide', 'Remise invalide.');
      if (!fusion[l.variante_id]) { fusion[l.variante_id] = { q: 0, rem: 0 }; ordre.push(l.variante_id); }
      fusion[l.variante_id].q += q; fusion[l.variante_id].rem += rem;
    });
    var lignes = [], saleId = O.uuid();
    ordre.forEach(function (vid) {
      var v = trouver(db.variantes, vid), pr = v && trouver(db.produits, v.produit_id);
      if (!v || !v.actif || !pr || !pr.actif) throw E('variante_invalide', "Un article n'existe plus ou n'est plus en vente.", { variante_id: vid });
      var q = Math.round(fusion[vid].q * 1000) / 1000;
      if (!C.quantiteValide(q, pr.quantite_entiere, CFG.maxQuantite)) throw E('quantite_invalide', 'Quantité invalide pour « ' + pr.nom + ' ».', { variante_id: vid });
      var pu = prixOfficiel(db, vid, now, pal);
      if (pu == null || pu < 0) throw E('prix_absent', 'Aucun prix officiel pour « ' + pr.nom + ' ».', { variante_id: vid });
      var rem = fusion[vid].rem;
      if (rem > C.plafondRemise(q, pu, v.remise_max_pct)) throw E('remise_non_autorisee', 'La remise dépasse le maximum autorisé pour « ' + pr.nom + ' ».', { variante_id: vid });
      var suivi = pr.type === 'produit';
      if (suivi) {
        var dispo = Math.max(0, C.stockDisponible(db.mouvements, vid) - reserveAutres(db, ctx, vid, now));
        if (q > dispo) throw E('stock_insuffisant', 'Stock insuffisant pour « ' + pr.nom + ' (' + v.libelle + ') » : ' + O.nombreFr(dispo) + ' ' + pr.unite + ' disponible(s).', { variante_id: vid, disponible: dispo });
      }
      lignes.push({ id: O.uuid(), produit_id: pr.id, variante_id: vid, produit_nom: pr.nom, variante_libelle: v.libelle, unite: pr.unite, quantite: q,
        prix_unitaire: pu, palier: pal, remise: rem, total_ligne: C.totalLigne(q, pu, rem), retourne_qte: 0, stock_suivi: suivi });
    });

    /* 2. totaux recalculés ici ; le total vu par le vendeur doit correspondre */
    var par = db.parametres, t = C.totauxFacture(lignes, par.frais_defaut, par.taxe_pct);
    if (p.total_attendu != null && Number(p.total_attendu) !== t.total) {
      throw E('prix_modifie', 'Les prix ont changé depuis votre panier. Vérifiez le nouveau total : ' + O.mga(t.total) + '.', { total_serveur: t.total });
    }

    /* 3. client */
    var client;
    if (p.client_id) {
      client = trouver(db.clients, p.client_id);
      if (!client || !clientVisible(db, ctx, client)) throw E('client_invalide', 'Client introuvable ou non autorisé.');
    } else if (p.nouveau_client) { client = creerClient(db, ctx, p.nouveau_client, now); }
    else { client = trouver(db.clients, 'cli-comptoir'); }

    /* 4. paiement initial (facultatif) */
    var pay = null;
    if (p.paiement && Number(p.paiement.montant) > 0) pay = validerPaiement(db, p.paiement, t.total);
    var restant = t.total - (pay ? pay.montant_mga : 0), echeance = null;
    if (restant > 0) {
      var e = p.echeance ? (/^\d{4}-\d{2}-\d{2}$/.test(String(p.echeance)) ? new Date(p.echeance + 'T23:59:00') : new Date(p.echeance)) : O.ajouterJours(now, par.echeance_defaut_jours);
      if (isNaN(e.getTime()) || e.getTime() < O.debutJour(now).getTime() || e.getTime() > O.ajouterJours(now, 366).getTime()) throw E('echeance_invalide', "La date d'échéance est invalide.");
      echeance = iso(e);
    }

    /* 5. écritures (atomiques : voir stockage.transaction) */
    lignes.forEach(function (l) { if (l.stock_suivi) mouvement(db, now, ctx, trouver(db.variantes, l.variante_id), -l.quantite, 'vente', null, saleId); });
    db.reservations = (db.reservations || []).filter(function (r) { return !(r.compte_id === ctx.compteId && ordre.indexOf(r.variante_id) !== -1); });
    if (S._panne === 'apres_mouvements') throw E('panne_simulee', 'Panne simulée au milieu de la transaction.');
    db.compteurs.facture += 1;
    var factureId = O.uuid(), numero = 'RV-' + now.getFullYear() + '-' + pad(db.compteurs.facture, 6);
    db.ventes.push({ id: saleId, vendeur_compte_id: ctx.compteId, seller_no: ctx.sellerNo, client_id: client.id, date: iso(now), statut: 'validee',
      lignes: lignes, facture_id: factureId, idempotency_key: cle });
    db.factures.push({ id: factureId, numero: numero, sale_id: saleId, vendeur_compte_id: ctx.compteId, seller_no: ctx.sellerNo, client_id: client.id,
      date: iso(now), echeance: echeance, sous_total_brut: t.sous_total_brut, remises: t.remises, frais: t.frais, taxe_pct: par.taxe_pct, taxes: t.taxes,
      total: t.total, retourne_mga: 0, annulee: false });
    if (pay) enregistrerPaiement(db, ctx, factureId, pay, now);
    var res = { sale_id: saleId, facture_id: factureId, numero: numero, total: t.total, encaisse: pay ? pay.montant_mga : 0, solde: restant, rejoue: false };
    db.idempotence[cle] = { type: 'vente', compte_id: ctx.compteId, empreinte: empreinte, resultat: res, date: iso(now) };
    auditer(db, now, ctx, 'vente.valider', 'vente', saleId, 'ok', numero);
    return res;
  };

  function validerPaiement(db, d, plafondMga) {
    var montant = Number(d.montant), devise = d.devise || 'MGA', mode = d.mode;
    if (!isFinite(montant) || montant <= 0) throw E('paiement_invalide', 'Montant de paiement invalide.');
    if (CFG.devises.indexOf(devise) === -1) throw E('paiement_invalide', 'Devise non reconnue.');
    if (CFG.modesPaiement.indexOf(mode) === -1) throw E('paiement_invalide', 'Mode de paiement non reconnu.');
    var taux = devise === 'MGA' ? 1 : db.parametres.taux[devise];
    if (!taux) throw E('paiement_invalide', 'Aucun taux enregistré pour cette devise.');
    var mga = C.convertirEnMga(montant, devise, taux);
    if (mga <= 0) throw E('paiement_invalide', 'Montant de paiement invalide.');
    if (mga > plafondMga) throw E('paiement_depasse', 'Le paiement dépasse le montant dû (' + O.mga(plafondMga) + ').', { solde: plafondMga });
    return { montant: montant, devise: devise, taux_mga: taux, montant_mga: mga, mode: mode, reference: texte(d.reference, 60, 'La référence', false) };
  }
  function enregistrerPaiement(db, ctx, factureId, pay, now) {
    var f = trouver(db.factures, factureId);
    var x = { id: O.uuid(), facture_id: factureId, sale_id: f.sale_id, vendeur_compte_id: f.vendeur_compte_id, type: 'paiement', montant: pay.montant, devise: pay.devise,
      taux_mga: pay.taux_mga, montant_mga: pay.montant_mga, mode: pay.mode, reference: pay.reference, date: iso(now), enregistre_par_compte_id: ctx.compteId, statut: 'valide' };
    db.paiements.push(x);
    auditer(db, now, ctx, 'paiement.enregistrer', 'paiement', x.id, 'ok', f.numero);
    return x;
  }
  function enregistrerRemboursement(db, ctx, f, montantMga, motif, now) {
    var x = { id: O.uuid(), facture_id: f.id, sale_id: f.sale_id, vendeur_compte_id: f.vendeur_compte_id, type: 'remboursement', montant: montantMga, devise: 'MGA', taux_mga: 1,
      montant_mga: -montantMga, mode: 'Remboursement', reference: motif, date: iso(now), enregistre_par_compte_id: ctx.compteId, statut: 'valide' };
    db.paiements.push(x);
    auditer(db, now, ctx, 'remboursement.enregistrer', 'paiement', x.id, 'ok', f.numero);
  }

  S.fonctions.record_payment = function (db, ctx, p, now) {
    P.exiger(ctx, 'paiement.creer.propre');
    p = p || {};
    var cle = cleIdempotence(p);
    var empreinte = O.canonique({ f: p.facture_id, m: p.montant, d: p.devise || 'MGA', mo: p.mode, r: p.reference || '' });
    var prec = db.idempotence[cle];
    if (prec) {
      if (prec.compte_id !== ctx.compteId || prec.type !== 'paiement') throw E('cle_idempotence_invalide', "Clé d'opération déjà utilisée.");
      if (prec.empreinte !== empreinte) throw E('cle_idempotence_conflit', "Cette clé d'opération a déjà servi pour un autre paiement.");
      var r = O.clone(prec.resultat); r.rejoue = true; return r;
    }
    var f = factureAcces(db, ctx, p.facture_id);
    if (f.annulee) throw E('facture_annulee', 'Cette facture est annulée : aucun paiement possible.');
    var solde = C.solde(f, C.encaisse(db.paiements, f.id));
    if (solde <= 0) throw E('deja_soldee', 'Cette facture est déjà soldée.');
    var pay = validerPaiement(db, p, solde);
    var x = enregistrerPaiement(db, ctx, f.id, pay, now);
    var res = { paiement_id: x.id, facture_id: f.id, numero: f.numero, solde: solde - pay.montant_mga, rejoue: false };
    db.idempotence[cle] = { type: 'paiement', compte_id: ctx.compteId, empreinte: empreinte, resultat: res, date: iso(now) };
    return res;
  };

  S.fonctions.request_cancellation = function (db, ctx, p, now) {
    P.exiger(ctx, 'annulation.demander');
    var v = venteAcces(db, ctx, p && p.sale_id), motif = texte(p.motif, 300, 'Le motif', true, 5);
    if (v.statut === 'annulee') throw E('deja_annulee', 'Cette vente est déjà annulée.');
    if (db.demandes.some(function (d) { return d.sale_id === v.id && d.type === 'annulation' && d.statut === 'en_attente'; })) throw E('demande_deja_en_cours', "Une demande d'annulation est déjà en attente.");
    var d = { id: O.uuid(), type: 'annulation', sale_id: v.id, vendeur_compte_id: v.vendeur_compte_id, lignes: null, motif: motif, statut: 'en_attente', date: iso(now) };
    db.demandes.push(d);
    auditer(db, now, ctx, 'annulation.demander', 'vente', v.id, 'ok', motif);
    return { demande_id: d.id, statut: d.statut };
  };

  function quantiteEnAttente(db, saleId, varianteId) {
    var s = 0;
    db.demandes.forEach(function (d) {
      if (d.sale_id === saleId && d.type === 'retour' && d.statut === 'en_attente') d.lignes.forEach(function (l) { if (l.variante_id === varianteId) s += l.quantite; });
    });
    return s;
  }
  S.fonctions.request_return = function (db, ctx, p, now) {
    P.exiger(ctx, 'retour.demander');
    var v = venteAcces(db, ctx, p && p.sale_id), motif = texte(p.motif, 300, 'Le motif', true, 5);
    if (v.statut === 'annulee') throw E('deja_annulee', 'Cette vente est annulée : aucun retour possible.');
    if (!Array.isArray(p.lignes) || !p.lignes.length) throw E('donnee_invalide', 'Aucun article à retourner.');
    var res = [];
    p.lignes.forEach(function (x) {
      var l = v.lignes.filter(function (y) { return y.variante_id === x.variante_id; })[0], q = Number(x.quantite);
      if (!l) throw E('variante_invalide', 'Cet article ne fait pas partie de la vente.');
      var restant = l.quantite - l.retourne_qte - quantiteEnAttente(db, v.id, l.variante_id);
      var pr = trouver(db.produits, l.produit_id);
      if (!C.quantiteValide(q, pr.quantite_entiere, CFG.maxQuantite) || q > restant + 1e-9) throw E('quantite_invalide', 'Quantité de retour invalide pour « ' + l.produit_nom + ' ».');
      res.push({ variante_id: l.variante_id, quantite: q });
    });
    var d = { id: O.uuid(), type: 'retour', sale_id: v.id, vendeur_compte_id: v.vendeur_compte_id, lignes: res, motif: motif, statut: 'en_attente', date: iso(now), photo: S.photoValide(p.photo, 'La photo du retour'), montant_retour: null, rembourse_mga: 0 };
    db.demandes.push(d);
    auditer(db, now, ctx, 'retour.demander', 'vente', v.id, 'ok', motif);
    return { demande_id: d.id, statut: d.statut };
  };

  /* ---------- TERRAIN : objectifs, caisse personnelle, frais, tournée (DEV-07) ---------- */
  function moisDebut(now) { return C.debutPeriode('mois', now); }
  function mesFactures(db, ctx, debut) {
    return db.factures.filter(function (f) { return f.vendeur_compte_id === ctx.compteId && !f.annulee && dansPeriode(f.date, debut); });
  }
  S.lectures.get_my_objective = true;
  S.fonctions.get_my_objective = function (db, ctx, p, now) {
    P.exiger(ctx, 'objectif.lire.propre');
    var debut = moisDebut(now), cle = O.dateLocale(debut);
    var o = (db.objectifs || []).filter(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo) && x.period_start === cle; })[0];
    var fs = mesFactures(db, ctx, debut), ca = 0;
    fs.forEach(function (f) { ca += C.totalNet(f); });
    var cible = o ? Number(o.target_amount || 0) : 0, taux = o ? Number(o.commission_pct || 0) : 0;
    var fin = new Date(debut.getFullYear(), debut.getMonth() + 1, 0);
    return { seller_no: ctx.sellerNo, period_start: cle, period_end: O.dateLocale(fin), target_amount: cible,
      commission_pct: taux, ca_mois: ca, nb_ventes: fs.length,
      progress_pct: cible > 0 ? Math.round(Math.min(100, ca / cible * 100) * 10) / 10 : 0,
      commission_due: Math.round(ca * taux) / 100, remaining: Math.max(0, cible - ca),
      days_left: Math.max(0, Math.ceil((O.debutJour(O.ajouterJours(now, 1)) - now) / 86400000)),
      defined: !!o };
  };
  S.fonctions.owner_set_objective = function (db, ctx, p, now) {
    P.exiger(ctx, 'prix.modifier');
    var no = Number(p && p.seller_no), cible = Number(p && p.target), taux = Number(p && p.commission);
    if (!(no >= 2 && no <= 5)) throw E('vendeur_invalide', 'Vendeur invalide.');
    if (!isFinite(cible) || cible < 0) throw E('objectif_invalide', 'Objectif invalide.');
    if (!isFinite(taux) || taux < 0 || taux > 100) throw E('commission_invalide', 'Commission invalide.');
    var debut = p && p.period_start ? new Date(p.period_start + 'T00:00:00') : moisDebut(now), cle = O.dateLocale(debut);
    var fin = O.dateLocale(new Date(debut.getFullYear(), debut.getMonth() + 1, 0));
    db.objectifs = db.objectifs || [];
    var o = db.objectifs.filter(function (x) { return Number(x.seller_no) === no && x.period_start === cle; })[0];
    if (!o) { o = { id: O.uuid(), seller_no: no, period_start: cle }; db.objectifs.push(o); }
    o.period_end = fin; o.target_amount = cible; o.commission_pct = taux; o.updated_at = iso(now);
    auditer(db, now, ctx, 'objectif.definir', 'vendeur', String(no), 'ok', cible + ' / ' + taux + '%');
    return { seller_no: no, period_start: cle, period_end: fin, target_amount: cible, commission_pct: taux };
  };
  S.lectures.get_my_cash = true;
  S.fonctions.get_my_cash = function (db, ctx, p, now) {
    P.exiger(ctx, 'caisse.propre');
    var jour = O.dateLocale(now);
    db.caisses = db.caisses || [];
    var s = db.caisses.filter(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo) && x.date === jour; }).sort(function (a, b) { return new Date(b.opened_at) - new Date(a.opened_at); })[0];
    var ids = {}; db.factures.forEach(function (f) { if (f.vendeur_compte_id === ctx.compteId) ids[f.id] = 1; });
    var cash = 0;
    db.paiements.forEach(function (x) { if (ids[x.facture_id] && x.statut === 'valide' && x.mode === 'Espèces' && O.dateLocale(new Date(x.date)) === jour) cash += Number(x.montant_mga || 0); });
    if (!s) return { open: false, session: null, cash_today: cash };
    var attendu = s.expected_amount != null ? s.expected_amount : s.opening_amount + cash;
    return { open: s.status === 'open', cash_today: cash, session: { id: s.id, status: s.status, opening_amount: s.opening_amount,
      expected_amount: attendu, counted_amount: s.counted_amount, difference_amount: s.difference_amount, opened_at: s.opened_at, closed_at: s.closed_at, note: s.note } };
  };
  S.fonctions.open_cash_session = function (db, ctx, p, now) {
    P.exiger(ctx, 'caisse.propre');
    var montant = Number(p && p.opening);
    if (!isFinite(montant) || montant < 0) throw E('montant_invalide', 'Montant invalide.');
    db.caisses = db.caisses || [];
    if (db.caisses.some(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo) && x.status === 'open'; })) throw E('caisse_deja_ouverte', 'Une caisse est déjà ouverte.');
    db.caisses.push({ id: O.uuid(), seller_no: ctx.sellerNo, date: O.dateLocale(now), status: 'open', opening_amount: montant,
      expected_amount: null, counted_amount: null, difference_amount: null, opened_at: iso(now), closed_at: null, note: texte(p.note, 300, 'La note', false, 0) });
    auditer(db, now, ctx, 'caisse.ouvrir', 'caisse', null, 'ok', String(montant));
    return S.fonctions.get_my_cash(db, ctx, {}, now);
  };
  S.fonctions.close_cash_session = function (db, ctx, p, now) {
    P.exiger(ctx, 'caisse.propre');
    var compte = Number(p && p.counted);
    if (!isFinite(compte) || compte < 0) throw E('montant_invalide', 'Montant invalide.');
    db.caisses = db.caisses || [];
    var s = db.caisses.filter(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo) && x.status === 'open'; })[0];
    if (!s) throw E('caisse_non_ouverte', 'Aucune caisse ouverte.');
    var etat = S.fonctions.get_my_cash(db, ctx, {}, now), attendu = etat.cash_today + s.opening_amount;
    s.status = 'closed'; s.expected_amount = attendu; s.counted_amount = compte; s.difference_amount = compte - attendu;
    s.closed_at = iso(now); s.note = texte(p.note, 300, 'La note', false, 0) || s.note;
    auditer(db, now, ctx, 'caisse.cloturer', 'caisse', s.id, 'ok', 'attendu ' + attendu + ', compté ' + compte);
    return S.fonctions.get_my_cash(db, ctx, {}, now);
  };
  S.lectures.list_my_expenses = true;
  S.fonctions.list_my_expenses = function (db, ctx, p, now) {
    P.exiger(ctx, 'frais.propre');
    return (db.frais || []).filter(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo); })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); })
      .map(function (x) { return { id: x.id, categorie: x.category, description: x.description, montant: x.amount, date: x.date, statut: x.status, motif: x.review_note }; });
  };
  S.fonctions.submit_expense = function (db, ctx, p, now) {
    P.exiger(ctx, 'frais.propre');
    var cat = texte(p && p.category, 60, 'La catégorie', true, 2);
    var desc = texte(p && p.description, 300, 'La description', true, 3);
    var montant = Number(p && p.amount);
    if (!isFinite(montant) || montant <= 0) throw E('montant_invalide', 'Montant invalide.');
    db.frais = db.frais || [];
    var x = { id: O.uuid(), seller_no: ctx.sellerNo, seller_compte_id: ctx.compteId, category: cat, description: desc,
      amount: montant, date: iso(now), status: 'pending', review_note: null };
    db.frais.push(x);
    auditer(db, now, ctx, 'frais.soumettre', 'frais', x.id, 'ok', String(montant));
    return { id: x.id, status: 'pending' };
  };
  S.lectures.list_my_visits = true;
  S.fonctions.list_my_visits = function (db, ctx, p, now) {
    P.exiger(ctx, 'tournee.propre');
    return (db.visites || []).filter(function (x) { return Number(x.seller_no) === Number(ctx.sellerNo); })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); })
      .slice(0, 100);
  };
  S.fonctions.save_visit = function (db, ctx, p, now) {
    P.exiger(ctx, 'tournee.propre');
    var client = texte(p && p.client, 160, 'Le client', true, 2);
    var statut = (p && p.statut) || 'planifiee';
    if (['planifiee', 'faite', 'annulee'].indexOf(statut) === -1) throw E('statut_invalide', 'Statut invalide.');
    db.visites = db.visites || [];
    var id = p && p.id, v = id ? db.visites.filter(function (x) { return x.id === id && Number(x.seller_no) === Number(ctx.sellerNo); })[0] : null;
    if (!v) { v = { id: O.uuid(), seller_no: ctx.sellerNo, created_at: iso(now) }; db.visites.push(v); }
    v.client = client; v.date = (p && p.date) || O.dateLocale(now); v.objet = texte(p && p.objet, 200, "L'objet", false, 0);
    v.notes = texte(p && p.notes, 1000, 'Les notes', false, 0); v.statut = statut; v.suite = (p && p.suite) || null; v.updated_at = iso(now);
    auditer(db, now, ctx, 'tournee.enregistrer', 'visite', v.id, 'ok', client);
    return { id: v.id };
  };

  /* ---------- FONCTIONS RÉSERVÉES AU PROPRIÉTAIRE (testées ici ; interface dans le Logiciel N°1) ---------- */
  S.fonctions.owner_set_price = function (db, ctx, p, now) {
    P.exiger(ctx, 'prix.modifier');
    var v = trouver(db.variantes, p && p.variante_id), prix = Math.round(Number(p && p.prix)), pal = p && p.palier != null ? Math.round(Number(p.palier)) : 1;
    if (!v || !isFinite(prix) || prix < 0) throw E('donnee_invalide', 'Prix ou variante invalide.');
    if (S.PALIERS.indexOf(pal) === -1) throw E('donnee_invalide', 'Palier de prix invalide (P1 à P4).');
    if (pal > 1 && prixPalierExact(db, v.id, now, 1) == null) throw E('prix_absent', 'Définissez d\'abord le prix P1 de cet article.');
    db.compteurs.prix += 1;
    db.prix.push({ id: O.uuid(), variante_id: v.id, prix: prix, palier: pal, date_effet: iso(p.date_effet ? new Date(p.date_effet) : now), cree_par: ctx.compteId, seq: db.compteurs.prix });
    auditer(db, now, ctx, 'prix.modifier', 'variante', v.id, 'ok', 'P' + pal + ' = ' + prix);
    return { variante_id: v.id, prix: prix, palier: pal };
  };
  S.fonctions.owner_adjust_stock = function (db, ctx, p, now) {
    P.exiger(ctx, 'stock.ajuster');
    var v = trouver(db.variantes, p && p.variante_id), pr = v && trouver(db.produits, v.produit_id), delta = Number(p && p.delta);
    var motif = texte(p && p.motif, 300, 'Le motif', true, 5), type = p.type === 'achat' ? 'achat' : 'ajustement';
    if (!v || pr.type !== 'produit' || !isFinite(delta) || delta === 0) throw E('donnee_invalide', 'Ajustement invalide.');
    if (C.stockDisponible(db.mouvements, v.id) + delta < 0) throw E('stock_insuffisant', "L'ajustement rendrait le stock négatif.");
    mouvement(db, now, ctx, v, delta, type, motif, null);
    auditer(db, now, ctx, 'stock.' + type, 'variante', v.id, 'ok', motif);
    return { variante_id: v.id, stock: C.stockDisponible(db.mouvements, v.id) };
  };
  function demandeATraiter(db, id, type) {
    var d = trouver(db.demandes, id);
    if (!d || d.type !== type) throw E('introuvable', 'Demande introuvable.');
    if (d.statut !== 'en_attente') throw E('demande_deja_traitee', 'Cette demande a déjà été traitée.');
    return d;
  }
  S.fonctions.owner_approve_cancellation = function (db, ctx, p, now) {
    P.exiger(ctx, 'annulation.approuver');
    var d = demandeATraiter(db, p && p.demande_id, 'annulation'), v = trouver(db.ventes, d.sale_id), f = trouver(db.factures, v.facture_id);
    if (f.annulee) throw E('deja_annulee', 'Cette vente est déjà annulée.');
    v.lignes.forEach(function (l) {
      var restant = Math.round((l.quantite - l.retourne_qte) * 1000) / 1000;
      if (l.stock_suivi && restant > 0) mouvement(db, now, ctx, trouver(db.variantes, l.variante_id), restant, 'annulation', d.motif, v.id);
    });
    var enc = C.encaisse(db.paiements, f.id);
    if (enc > 0) enregistrerRemboursement(db, ctx, f, enc, 'Annulation ' + f.numero, now);
    f.annulee = true; f.date_annulation = iso(now); f.motif_annulation = d.motif; v.statut = 'annulee';
    d.statut = 'approuvee'; d.traite_par = ctx.compteId; d.date_traitement = iso(now);
    auditer(db, now, ctx, 'annulation.approuver', 'vente', v.id, 'ok', d.motif);
    return { sale_id: v.id, numero: f.numero };
  };
  S.fonctions.owner_approve_return = function (db, ctx, p, now) {
    P.exiger(ctx, 'retour.approuver');
    var d = demandeATraiter(db, p && p.demande_id, 'retour'), v = trouver(db.ventes, d.sale_id), f = trouver(db.factures, v.facture_id);
    if (f.annulee) throw E('deja_annulee', 'Cette vente est annulée.');
    var montant = 0;
    d.lignes.forEach(function (x) {
      var l = v.lignes.filter(function (y) { return y.variante_id === x.variante_id; })[0];
      if (l.quantite - l.retourne_qte < x.quantite - 1e-9) throw E('quantite_invalide', 'Quantité déjà retournée.');
      l.retourne_qte = Math.round((l.retourne_qte + x.quantite) * 1000) / 1000;
      if (l.stock_suivi) mouvement(db, now, ctx, trouver(db.variantes, l.variante_id), x.quantite, 'retour', d.motif, v.id);
      var m = Math.round(l.total_ligne * x.quantite / l.quantite); montant += m + Math.round(m * f.taxe_pct / 100);
    });
    f.retourne_mga += montant;
    var enc = C.encaisse(db.paiements, f.id), net = C.totalNet(f);
    if (enc > net) enregistrerRemboursement(db, ctx, f, enc - net, 'Retour ' + f.numero, now);
    d.statut = 'approuvee'; d.traite_par = ctx.compteId; d.date_traitement = iso(now); d.montant_retour = montant;
    d.rembourse_mga = Math.max(0, enc - net);
    auditer(db, now, ctx, 'retour.approuver', 'vente', v.id, 'ok', d.motif);
    return { sale_id: v.id, montant_retour: montant };
  };
  S.fonctions.owner_refuse_request = function (db, ctx, p, now) {
    P.exiger(ctx, 'annulation.approuver');
    var d = trouver(db.demandes, p && p.demande_id);
    if (!d || d.statut !== 'en_attente') throw E('demande_deja_traitee', 'Demande introuvable ou déjà traitée.');
    d.statut = 'refusee'; d.traite_par = ctx.compteId; d.date_traitement = iso(now); d.commentaire = texte(p.commentaire, 200, 'Le commentaire', false);
    auditer(db, now, ctx, 'demande.refuser', 'demande', d.id, 'ok', d.commentaire);
    return { demande_id: d.id };
  };
  S.fonctions.owner_set_account = function (db, ctx, p, now) {
    P.exiger(ctx, 'compte.gerer');
    var c = trouver(db.comptes, p && p.compte_id);
    if (!c || c.role === 'owner') throw E('introuvable', 'Compte introuvable.');
    if (typeof p.actif === 'boolean') c.actif = p.actif;
    if (p.nom_affichage != null) c.nom_affichage = texte(p.nom_affichage, 40, 'Le prénom affiché', true, 2);
    if (p.paliers_autorises != null) {
      var pa = Array.isArray(p.paliers_autorises) ? p.paliers_autorises.map(function (x) { return Math.round(Number(x)); }) : [];
      pa = pa.filter(function (x, i) { return pa.indexOf(x) === i; }).sort();
      if (!pa.length || pa.some(function (x) { return S.PALIERS.indexOf(x) === -1; })) throw E('donnee_invalide', 'Paliers de prix invalides (au moins un palier de P1 à P4).');
      c.paliers_autorises = pa;
    }
    if (p.modules != null) {
      var ids = S.MODULES.map(function (m) { return m.id; });
      if (!Array.isArray(p.modules) || p.modules.some(function (m) { return ids.indexOf(m) === -1; })) throw E('donnee_invalide', 'Module inconnu.');
      c.modules = p.modules.filter(function (m, i) { return p.modules.indexOf(m) === i; });
    }
    auditer(db, now, ctx, 'compte.modifier', 'compte', c.id, 'ok');
    return { id: c.id, actif: c.actif, nom_affichage: c.nom_affichage, paliers_autorises: c.paliers_autorises, modules: c.modules };
  };
  S.fonctions.owner_get_stock = function (db, ctx, p, now) {
    P.exiger(ctx, 'stock.ajuster');
    return db.variantes.map(function (v) { return { variante_id: v.id, stock: C.stockDisponible(db.mouvements, v.id), cout_achat: v.cout_achat }; });
  };
  S.lectures.owner_list_all_sales = true; S.lectures.owner_get_stock = true;

  /* ---------- INVARIANTS : une vente ne doit jamais exister sans son mouvement de stock, etc. ---------- */
  S.verifierInvariants = function (db) {
    var a = [], nums = {}, cles = {};
    db.variantes.forEach(function (v) {
      var pr = trouver(db.produits, v.produit_id);
      if (pr && pr.type === 'produit' && C.stockDisponible(db.mouvements, v.id) < 0) a.push('Stock négatif : ' + v.id);
    });
    db.factures.forEach(function (f) { if (nums[f.numero]) a.push('Numéro de facture dupliqué : ' + f.numero); nums[f.numero] = 1; });
    db.ventes.forEach(function (v) {
      if (cles[v.idempotency_key]) a.push('Clé d\'idempotence dupliquée'); cles[v.idempotency_key] = 1;
      var f = trouver(db.factures, v.facture_id);
      if (!f) { a.push('Vente sans facture : ' + v.id); return; }
      var t = C.totauxFacture(v.lignes, f.frais, f.taxe_pct);
      if (t.total !== f.total) a.push('Total de facture incohérent : ' + f.numero);
      v.lignes.forEach(function (l) {
        if (!l.stock_suivi) return;
        var sorties = 0;
        db.mouvements.forEach(function (m) { if (m.transaction_id === v.id && m.variante_id === l.variante_id && m.type === 'vente') sorties += m.quantite; });
        if (Math.abs(sorties + l.quantite) > 1e-9) a.push('Vente sans mouvement de stock correspondant : ' + f.numero);
      });
      var enc = C.encaisse(db.paiements, f.id);
      if (f.annulee) { if (enc !== 0) a.push('Facture annulée non soldée : ' + f.numero); }
      else if (enc < 0 || enc > C.totalNet(f)) a.push('Encaissement incohérent : ' + f.numero);
    });
    db.mouvements.forEach(function (m) { if (m.type === 'vente' && !trouver(db.ventes, m.transaction_id)) a.push('Mouvement de vente sans vente'); });
    return a;
  };
})();
