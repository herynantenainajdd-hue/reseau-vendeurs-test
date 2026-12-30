/* ======================================================================
   ADAPTATEUR DE DONNÉES RÉELLES — DEV-87
   Relie le moteur des 600 fonctions (fonctions-600.js) aux vraies données
   des 4 logiciels :
     • N3 Boutique : catalogue P/STOCK/SOLD, commandes ORDERS, panier mb_cart
     • N4 Livraison : commandes ORDERS normalisées (statut, zones, preuves)
     • N2/N1 : repli sur les mêmes clés locales / socle fédérateur
   Aucune donnée n'est envoyée à l'extérieur : calcul 100 % local, et les
   opérations restent déterministes. Si les données sont absentes, le moteur
   continue avec son contexte de démo et le rapport l'indique clairement.
   ====================================================================== */
(function () {
  'use strict';
  if (window.__DONNEES_REELLES__) return;
  window.__DONNEES_REELLES__ = true;

  /* ------------------------------- utilitaires -------------------------- */
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d == null ? 0 : d); }
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  function r0(v) { return Math.round(num(v)); }
  function str(v) { return v == null ? '' : String(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function safeGlobal(n) {
    try { return (new Function('try{return typeof ' + n + '!=="undefined"?' + n + ':null}catch(e){return null}'))(); }
    catch (e) { return null; }
  }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function appCourante() {
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('/boutique') >= 0 || p.indexOf('03-logiciel-3') >= 0) return 'N3';
    if (p.indexOf('/livreur') >= 0 || p.indexOf('livraison') >= 0 || p.indexOf('04-logiciel-4') >= 0) return 'N4';
    if (p.indexOf('/vendeurs') >= 0 || p.indexOf('/application') >= 0 || p.indexOf('02-logiciel-2') >= 0) return 'N2';
    return 'N1';
  }
  function normNom(s) { return str(s).toLowerCase().trim().replace(/\s+/g, ' '); }

  /* ----------------------------- lecture N3 ---------------------------- */
  function lireCatalogue() {
    var out = [];
    var P = safeGlobal('P'), STOCK = safeGlobal('STOCK'), SOLD = safeGlobal('SOLD');
    if (Array.isArray(P) && P.length) {
      P.forEach(function (it) {
        if (!it || !it.n) return;
        var id = String(it.id != null ? it.id : it.n);
        out.push({
          id: id, nom: str(it.n), prix: num(it.p), unite: str(it.u || 'pièce'),
          categorie: str(it.cat || 'Catalogue'),
          stock: STOCK && STOCK[id] != null ? num(STOCK[id]) : 0,
          vendu: SOLD && SOLD[id] != null ? num(SOLD[id]) : num(it.c)
        });
      });
    }
    if (!out.length) {
      var raw = lsGet('socle_dev31_boutique_catalogue');
      if (Array.isArray(raw)) {
        raw.forEach(function (it) {
          if (!it || !(it.nom || it.name)) return;
          out.push({
            id: String(it.id || it.nom), nom: str(it.nom || it.name),
            prix: num(it.prixP1 || it.prix_p1 || it.prix || it.price),
            unite: str(it.unite || it.unit || 'pièce'),
            categorie: str(it.categorie || it.category || 'Catalogue'),
            stock: num(it.stock != null ? it.stock : it.qte),
            vendu: num(it.soldQty != null ? it.soldQty : it.sold)
          });
        });
      }
    }
    if (!out.length) {
      var m = lsGet('mkt15_v1');
      if (m && Array.isArray(m.products)) {
        m.products.forEach(function (it) {
          if (!it || !(it.nom || it.name)) return;
          out.push({
            id: String(it.id || it.nom), nom: str(it.nom || it.name),
            prix: num(it.prix || it.prixVente || it.price),
            unite: str(it.unite || it.unit || 'pièce'),
            categorie: str(it.categorie || it.category || 'Catalogue'),
            stock: num(it.stock != null ? it.stock : it.qte), vendu: 0
          });
        });
      }
    }
    // dédoublonnage par nom (le premier occurrence gagne)
    var vus = {};
    return out.filter(function (it) {
      var k = normNom(it.nom);
      if (!k || vus[k]) return false;
      vus[k] = 1; return true;
    });
  }

  function lirePanier() {
    var cart = lsGet('mb_cart');
    var lignes = [];
    if (Array.isArray(cart)) {
      cart.forEach(function (l) {
        if (!l) return;
        lignes.push({ nom: str(l.nom || l.name || l.n), qte: num(l.qte || l.quantity || 1), prix: num(l.prix || l.price) });
      });
    } else if (cart && typeof cart === 'object') {
      Object.keys(cart).forEach(function (k) {
        var l = cart[k];
        if (l && typeof l === 'object') lignes.push({ nom: str(l.nom || l.name || k), qte: num(l.qte || l.quantity || 1), prix: num(l.prix || l.price) });
        else if (num(l) > 0) lignes.push({ nom: k, qte: num(l), prix: 0 });
      });
    }
    return lignes;
  }

  /* ----------------------------- lecture commandes --------------------- */
  function lireCommandes() {
    var O = safeGlobal('ORDERS');
    if (!Array.isArray(O)) return [];
    return O.map(function (o) {
      o = o || {};
      return {
        ref: str(o.ref || o.id), date: str(o.date || o.created_at || ''),
        client: str(o.client || o.client_nom || o.nom), tel: str(o.tel),
        adresse: str(o.adresse), zone: str(o.zone),
        statutOp: str(o.statutOp || o.statut_op || ''),
        statut: str(o.statut || o.statut_op || ''),
        total: num(o.total), sousTotal: num(o.sousTotal || o.sous_total),
        fraisLivraison: num(o.fraisLivraison != null ? o.fraisLivraison : o.frais_livraison),
        depot50: num(o.depot50 != null ? o.depot50 : o.depot_50),
        solde50: num(o.solde50 != null ? o.solde50 : o.solde_50),
        preuve: str(o.preuveLivraison || o.preuve_livraison_url || ''),
        operateur: str(o.operateurMm || o.operateur_mm || ''),
        lignes: arr(o.lignes || o.items).map(function (l) {
          return { nom: str(l.nom || l.name || l.produit || l.product_name), qte: num(l.qte || l.quantity || 1), prix: num(l.prix || l.price || l.prix_unit), poidsUnitaire: num(l.poidsUnitaire) };
        }),
        lat: num(o.lat || o.latitude, NaN), lng: num(o.lng || o.longitude, NaN)
      };
    });
  }

  /* --------------------------- construction contexte ------------------- */
  function contexteN3() {
    var cat = lireCatalogue();
    var orders = lireCommandes();
    var panier = lirePanier();
    var syncMode = safeGlobal('SYNC_MODE');
    var sourceReelle = syncMode === 'live' || !!lsGet('socle_dev31_boutique_catalogue') || !!lsGet('mkt15_v1');

    var stockParProduit = cat.map(function (it) {
      var venteJour = it.vendu > 0 ? it.vendu / 30 : 0; // estimation sur 30 j si ventes connues
      var seuil = Math.max(5, Math.ceil(venteJour * 3 + 10)); // délai 3 j + sécurité 10
      return {
        nom: it.nom, qte: it.stock, stock: it.stock, seuil: seuil,
        prix: it.prix, vendu: it.vendu, unite: it.unite, categorie: it.categorie,
        cout: null // le coût d'achat n'est pas exposé par N3 ; les calculs de marge restent sur N1
      };
    });

    var parCat = {};
    cat.forEach(function (it) {
      var k = it.categorie || 'Catalogue';
      parCat[k] = parCat[k] || { categorie: k, montant: 0, qte: 0 };
      parCat[k].montant += it.vendu * it.prix;
      parCat[k].qte += it.vendu;
    });
    // compléter par les commandes réelles si présentes
    orders.forEach(function (o) {
      if (o.lignes.length) o.lignes.forEach(function (l) {
        var k = 'Commandes';
        parCat[k] = parCat[k] || { categorie: k, montant: 0, qte: 0 };
        parCat[k].montant += l.qte * l.prix; parCat[k].qte += l.qte;
      });
    });
    var rows = Object.keys(parCat).map(function (k) { return parCat[k]; });

    var caCmd = orders.reduce(function (a, o) { return a + o.total; }, 0);
    var caVente = cat.reduce(function (a, it) { return a + it.vendu * it.prix; }, 0);
    var ca = caCmd || caVente;
    var nbCmd = orders.length;
    var stockUnites = cat.reduce(function (a, it) { return a + it.stock; }, 0);
    var valeurVente = cat.reduce(function (a, it) { return a + it.stock * it.prix; }, 0);

    return {
      app: 'N3', source: sourceReelle ? 'Stock réel Supabase / N°1' : 'Catalogue de démonstration intégré (P_DEFAUT)',
      sourceReelle: sourceReelle, date: new Date().toISOString(),
      stockParProduit: stockParProduit, rows: rows,
      lignes: panier.length ? panier : [],
      ca: r2(ca), commandes: nbCmd,
      panierMoyen: nbCmd ? r2(caCmd / nbCmd) : 0,
      stock: stockUnites, valeurStockVente: r2(valeurVente),
      visiteurs: 0,
      _catalogue: cat, _orders: orders, _panier: panier
    };
  }

  function contexteN4() {
    var orders = lireCommandes();
    var cat = lireCatalogue();
    var actives = orders.filter(function (o) { return !/LIVRAISON_OK|ANNULEE|livree|annulee/i.test(o.statutOp); });
    var lignes = [];
    actives.forEach(function (o) { o.lignes.forEach(function (l) { lignes.push(l); }); });

    var zones = {};
    orders.forEach(function (o) {
      var z = o.zone || 'Non précisée';
      zones[z] = zones[z] || { zone: z, commandes: 0, total: 0, frais: 0 };
      zones[z].commandes++; zones[z].total += o.total; zones[z].frais += o.fraisLivraison;
    });

    var pointsTournee = [{ lat: -18.8792, lng: 47.5079, nom: 'Dépôt' }];
    orders.forEach(function (o) { if (isFinite(o.lat) && isFinite(o.lng)) pointsTournee.push({ lat: o.lat, lng: o.lng, nom: o.ref || o.client }); });
    var geoReelle = pointsTournee.length > 1;

    return {
      app: 'N4', source: orders.length ? 'Commandes Supabase (N°4)' : 'Aucune commande chargée',
      sourceReelle: orders.length > 0, date: new Date().toISOString(),
      commandes: orders.length, ca: r2(orders.reduce(function (a, o) { return a + o.total; }, 0)),
      fraisLivraison: r2(orders.reduce(function (a, o) { return a + o.fraisLivraison; }, 0)),
      soldeAPercevoir: r2(actives.reduce(function (a, o) { return a + o.solde50; }, 0)),
      stockParProduit: cat.map(function (it) { return { nom: it.nom, qte: it.stock, seuil: 5, prix: it.prix }; }),
      lignes: lignes.length ? lignes : undefined,
      pointsTournee: geoReelle ? pointsTournee : undefined,
      _geoReelle: geoReelle, _zones: Object.keys(zones).map(function (k) { return zones[k]; }),
      _orders: orders, _actives: actives
    };
  }

  function contextePour(app) {
    app = app || appCourante();
    try {
      if (app === 'N3') return contexteN3();
      if (app === 'N4') return contexteN4();
      if (app === 'N2') {
        // N2 partage le même socle local ; on sert le catalogue/commandes disponibles.
        var c3 = contexteN3(); c3.app = 'N2'; return c3;
      }
      var c1 = contexteN3(); c1.app = 'N1'; return c1;
    } catch (e) {
      return { app: app, erreurContexte: String(e && e.message || e) };
    }
  }

  /* ------------------------------ rapports ----------------------------- */
  function moteur() { return window.FONCTIONS_600 || null; }
  function op(nom, ctx, params) {
    var M = moteur();
    if (M && M.OPS && typeof M.OPS[nom] === 'function') {
      try { return M.OPS[nom](ctx, params || {}); } catch (e) { return { erreur: String(e.message || e) }; }
    }
    return { erreur: 'moteur_indisponible' };
  }

  function rapportN3() {
    var c = contexteN3();
    var alertes = [];
    c.stockParProduit.forEach(function (p) {
      if (p.qte <= 0) alertes.push({ niveau: 'critique', texte: 'Rupture : ' + p.nom });
      else if (p.qte <= p.seuil) alertes.push({ niveau: 'attention', texte: 'Stock faible (' + p.qte + ' / seuil ' + p.seuil + ') : ' + p.nom });
    });
    if (c._panier.length) {
      var verif = op('verifierStockCommande', c);
      if (Array.isArray(verif)) verif.filter(function (v) { return !v.ok; }).forEach(function (v) {
        alertes.push({ niveau: 'critique', texte: 'Panier : ' + v.produit + ' demandé ' + v.demande + ', stock ' + v.stock });
      });
    }
    if (!c._catalogue.length) alertes.push({ niveau: 'info', texte: 'Aucun catalogue local détecté : connecte N3 au stock Supabase (N°1) ou publie le catalogue depuis N1.' });

    var kpis = [
      { label: 'Produits au catalogue', valeur: c._catalogue.length },
      { label: 'Unités en stock', valeur: c.stock },
      { label: 'Valeur stock (prix de vente)', valeur: r2(c.valeurStockVente).toLocaleString('fr-FR') + ' MGA' },
      { label: 'Commandes', valeur: c.commandes },
      { label: 'CA commandes / estimé', valeur: c.ca.toLocaleString('fr-FR') + ' MGA' },
      { label: 'Panier moyen', valeur: c.panierMoyen ? c.panierMoyen.toLocaleString('fr-FR') + ' MGA' : '—' }
    ];

    var analyses = [
      { titre: 'Classement des catégories par chiffre d’affaires', op: 'classement', params: { limite: 5 }, ctx: c },
      { titre: 'Regroupement des ventes par catégorie', op: 'grouperPar', params: { champ: 'categorie' }, ctx: c },
      { titre: 'Total du panier courant (livraison incluse)', op: 'totalPanier', params: {}, ctx: c },
      { titre: 'Vérification stock du panier / des commandes', op: 'verifierStockCommande', params: {}, ctx: c },
      { titre: 'Badge de disponibilité par produit (échantillon)', op: 'stockBadge', params: {}, ctx: Object.assign({}, c, c.stockParProduit[0] || {}) }
    ];
    return { app: 'N3', titre: 'Rapport intelligent — Boutique N°3', kpis: kpis, alertes: alertes, analyses: analyses, contexte: c };
  }

  function rapportN4() {
    var c = contexteN4();
    var alertes = [];
    var statuts = {};
    c._orders.forEach(function (o) {
      var k = o.statutOp || 'INCONNU';
      statuts[k] = (statuts[k] || 0) + 1;
      if (/ATTENTE_VERIF|EN_DOUTE/i.test(k)) alertes.push({ niveau: 'attention', texte: o.ref + ' : en attente de vérification de paiement (dépôt 50 %).' });
      if (/PRET_A_LIVRER|EN_ROUTE|ASSIGN/i.test(k) && !o.preuve) alertes.push({ niveau: 'info', texte: o.ref + ' : livraison en cours sans preuve photo/signature.' });
      if (/ANNULEE/i.test(k)) alertes.push({ niveau: 'info', texte: o.ref + ' : commande annulée.' });
    });
    if (!c._orders.length) alertes.push({ niveau: 'info', texte: 'Aucune commande chargée. Connecte N4 à Supabase ou vérifie la connexion réseau ; le rapport reste disponible hors ligne dès que les commandes sont en mémoire.' });

    var kpis = [
      { label: 'Commandes', valeur: c.commandes },
      { label: 'En cours / à traiter', valeur: c._actives.length },
      { label: 'Total commandes', valeur: c.ca.toLocaleString('fr-FR') + ' MGA' },
      { label: 'Solde à percevoir (actives)', valeur: c.soldeAPercevoir.toLocaleString('fr-FR') + ' MGA' },
      { label: 'Frais de livraison', valeur: c.fraisLivraison.toLocaleString('fr-FR') + ' MGA' },
      { label: 'Zones livrées', valeur: c._zones.length }
    ];

    var sansCommandes = !c._orders.length;
    var analyses = [
      { titre: 'Frais de livraison estimés (barème 3 000 + 300/km)', op: 'fraisLivraison', params: { base: 3000, parKm: 300 }, ctx: c, indisponible: sansCommandes, raison: 'Aucune commande chargée' },
      { titre: 'Poids total du colis (lignes actives)', op: 'calculerPoidsColis', params: {}, ctx: c, indisponible: sansCommandes, raison: 'Aucune commande chargée' },
      { titre: 'Tournée optimisée (uniquement avec coordonnées GPS)', op: 'optimiserTournee', params: {}, ctx: c, indisponible: sansCommandes || !c._geoReelle, raison: sansCommandes ? 'Aucune commande' : 'Coordonnées GPS absentes' },
      { titre: 'Coût estimé de tournée (carburant + temps)', op: 'coutTournee', params: {}, ctx: c, indisponible: sansCommandes || !c._geoReelle, raison: sansCommandes ? 'Aucune commande' : 'Coordonnées GPS absentes' },
      { titre: 'Preuve de livraison (échantillon)', op: 'preuveLivraison', params: {}, ctx: Object.assign({}, c, c._orders[0] || {}), indisponible: sansCommandes, raison: 'Aucune commande chargée' },
      { titre: 'Qualité de service (ponctualité/note par défaut)', op: 'scoreQualiteLivraison', params: {}, ctx: c, indisponible: sansCommandes, raison: 'Aucune commande chargée' }
    ];
    return { app: 'N4', titre: 'Rapport intelligent — Livraison N°4', kpis: kpis, alertes: alertes, analyses: analyses, contexte: c };
  }

  function rapport(app) {
    app = app || appCourante();
    if (app === 'N4') return rapportN4();
    return rapportN3();
  }

  /* --------------------------------- UI -------------------------------- */
  var cssInjecte = false;
  function injecterCss() {
    if (cssInjecte || document.getElementById('dr-css')) return;
    cssInjecte = true;
    var st = document.createElement('style');
    st.id = 'dr-css';
    st.textContent = [
      '#dr-fab{position:fixed;left:14px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:99998;min-width:52px;height:52px;padding:0 16px;border-radius:26px;border:0;cursor:pointer;font-size:14px;font-weight:800;color:#fff;background:linear-gradient(135deg,#7c3aed,#a855f7);box-shadow:0 8px 24px rgba(124,58,237,.42);display:flex;align-items:center;gap:7px}',
      '#dr-fab:hover{transform:translateY(-2px)}',
      '.dr-ov{position:fixed;inset:0;background:rgba(4,12,24,.58);z-index:99999;display:none;padding:14px;overflow:auto}',
      '.dr-ov.on{display:block}',
      '.dr-modal{max-width:960px;margin:18px auto;background:#f6f8f7;color:#102a22;border:1px solid #dfe9e5;border-radius:18px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.35)}',
      '.dr-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:16px 20px;background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff}',
      '.dr-head h3{margin:0;font-size:18px}.dr-head p{margin:4px 0 0;font-size:12.5px;opacity:.92}',
      '.dr-close{background:rgba(255,255,255,.2);border:0;color:#fff;width:34px;height:34px;border-radius:10px;font-size:15px;cursor:pointer;flex:0 0 auto}',
      '.dr-body{padding:16px 20px 22px}',
      '.dr-src{font-size:12px;color:#5a7269;margin:0 0 12px}',
      '.dr-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:14px}',
      '.dr-kpi{background:#fff;border:1px solid #e2ece8;border-radius:14px;padding:12px 14px}',
      '.dr-kpi b{display:block;font-size:18px;color:#0d6b4f;line-height:1.25}.dr-kpi span{font-size:11.5px;color:#5a7269}',
      '.dr-alertes{display:flex;flex-direction:column;gap:7px;margin-bottom:16px}',
      '.dr-alerte{display:flex;gap:9px;align-items:flex-start;font-size:13px;border-radius:11px;padding:9px 12px;border:1px solid #e2ece8;background:#fff}',
      '.dr-alerte .dot{width:9px;height:9px;border-radius:50%;margin-top:6px;flex:0 0 auto;background:#94a3b8}',
      '.dr-alerte.critique{background:#fdecec;border-color:#f3c2c2;color:#8f1d1d}.dr-alerte.critique .dot{background:#dc2626}',
      '.dr-alerte.attention{background:#fef6e0;border-color:#f0d98c;color:#8a5a00}.dr-alerte.attention .dot{background:#d97706}',
      '.dr-alerte.info{background:#eaf2ff;border-color:#c4d8f5;color:#1e40af}.dr-alerte.info .dot{background:#2563eb}',
      '.dr-sec-titre{font-size:14px;font-weight:800;margin:16px 0 9px}',
      '.dr-analyses{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}',
      '.dr-an{background:#fff;border:1px solid #e2ece8;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:9px}',
      '.dr-an h4{margin:0;font-size:13.5px;line-height:1.35}.dr-an button{border:0;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:800;cursor:pointer;background:#7c3aed;color:#fff;min-height:40px}',
      '.dr-an button:disabled{background:#cbd5e1;cursor:not-allowed}',
      '.dr-out{display:none;background:#0b1220;color:#b8f0d0;border-radius:9px;padding:9px 11px;font-family:ui-monospace,Menlo,monospace;font-size:11.5px;white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto;margin:0}',
      '.dr-out.on{display:block}.dr-out.err{color:#fca5a5}',
      '.dr-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:16px}',
      '.dr-btn{border:1px solid #0d6b4f;background:#0d6b4f;color:#fff;border-radius:10px;padding:10px 15px;font-size:13px;font-weight:800;cursor:pointer;min-height:42px}',
      '.dr-btn.ghost{background:transparent;color:#0d6b4f}',
      '@media(max-width:640px){.dr-modal{margin:6px;max-height:96vh}.dr-body{padding:14px}.dr-kpis{grid-template-columns:repeat(2,1fr)}.dr-analyses{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function echapper(s) { return str(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function ouvrir() {
    injecterCss();
    var app = appCourante();
    var r = rapport(app);
    var ov = document.getElementById('dr-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'dr-overlay'; ov.className = 'dr-ov';
      ov.innerHTML = '<div class="dr-modal" role="dialog" aria-modal="true" aria-label="Rapport intelligent"><div class="dr-head"><div><h3 id="dr-titre"></h3><p id="dr-sub"></p></div><button class="dr-close" id="dr-close" aria-label="Fermer">✕</button></div><div class="dr-body" id="dr-body"></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('on'); });
      ov.querySelector('#dr-close').onclick = function () { ov.classList.remove('on'); };
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ov.classList.remove('on'); });
    }
    ov.querySelector('#dr-titre').textContent = r.titre;
    ov.querySelector('#dr-sub').textContent = 'Calcul 100 % local · ' + (r.contexte.source || 'données locales') + ' · DEV-87';
    var body = ov.querySelector('#dr-body');

    var html = '<p class="dr-src">Source : ' + echapper(r.contexte.source || 'locale') +
      ' · ' + (r.contexte._catalogue ? r.contexte._catalogue.length + ' produit(s)' : '') +
      (r.contexte._orders ? ' · ' + r.contexte._orders.length + ' commande(s)' : '') +
      ' · ' + new Date().toLocaleString('fr-FR') + '</p>';
    html += '<div class="dr-kpis">' + r.kpis.map(function (k) {
      return '<div class="dr-kpi"><b>' + echapper(k.valeur) + '</b><span>' + echapper(k.label) + '</span></div>';
    }).join('') + '</div>';

    html += '<div class="dr-alertes">' + (r.alertes.length ? r.alertes.map(function (a) {
      return '<div class="dr-alerte ' + a.niveau + '"><span class="dot"></span><span>' + echapper(a.texte) + '</span></div>';
    }).join('') : '<div class="dr-alerte info"><span class="dot"></span><span>Aucune alerte détectée sur les données chargées.</span></div>') + '</div>';

    html += '<div class="dr-sec-titre">Analyses du moteur 600 fonctions</div><div class="dr-analyses">';
    r.analyses.forEach(function (a, i) {
      html += '<div class="dr-an"><h4>' + echapper(a.titre) + '</h4>' +
        (a.indisponible ? '<button disabled>' + echapper(a.raison || 'Données insuffisantes') + '</button>' : '<button data-i="' + i + '">▶ Exécuter</button>') +
        '<pre class="dr-out" id="dr-out-' + i + '"></pre></div>';
    });
    html += '</div>';

    html += '<div class="dr-actions">' +
      '<button class="dr-btn" id="dr-moteur">🧩 Ouvrir les fonctions N°' + app.slice(1) + ' (' + (app === 'N3' ? '200' : '200') + ')</button>' +
      '<button class="dr-btn ghost" id="dr-refresh">⟳ Actualiser</button>' +
      '<button class="dr-btn ghost" id="dr-cloud-log">☁ Historiser (066)</button>' +
      '<button class="dr-btn ghost" id="dr-export">⬇ Exporter le rapport JSON</button>' +
      '</div><div id="dr-history" style="margin-top:12px;font-size:12px;color:var(--mut,#64748b)"></div>';
    body.innerHTML = html;

    body.querySelectorAll('.dr-an button[data-i]').forEach(function (btn) {
      btn.onclick = function () {
        var a = r.analyses[Number(btn.dataset.i)];
        var out = document.getElementById('dr-out-' + btn.dataset.i);
        var res = op(a.op, a.ctx, a.params);
        out.className = 'dr-out on' + (res && res.erreur ? ' err' : '');
        out.textContent = res && res.erreur ? 'ERREUR : ' + res.erreur : JSON.stringify(res, null, 2);
      };
    });
    body.querySelector('#dr-moteur').onclick = function () {
      ov.classList.remove('on');
      var M = moteur();
      if (M && M.filtrer) M.filtrer(app);
      else if (M && M.open) M.open();
    };
    body.querySelector('#dr-refresh').onclick = function () { ouvrir(); };
    var cloudBtn = body.querySelector('#dr-cloud-log');
    var histBox = body.querySelector('#dr-history');
    function lireSessionSb() {
      try {
        var s = window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel;
        var url = (s && s.url) || '';
        var key = (s && s.clePublique) || '';
        var tok = '';
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i) || '';
          if (k.indexOf('auth-token') >= 0 || k === 'supabase.auth.token') {
            var v = JSON.parse(localStorage.getItem(k) || 'null');
            if (v && (v.access_token || (v.currentSession && v.currentSession.access_token))) {
              tok = v.access_token || v.currentSession.access_token; break;
            }
          }
        }
        return (url && key && tok) ? { url: url, key: key, token: tok } : null;
      } catch (e) { return null; }
    }
    function afficherHistoriqueLocal(msg) {
      try {
        var hist = JSON.parse(localStorage.getItem('rapports_ia_hist_v1') || '[]');
        var rows = hist.slice(0, 5).map(function (h) {
          return '<div style="padding:4px 0;border-bottom:1px dashed rgba(148,163,184,.35)"><b>' + echapper(h.app || app) + '</b> · ' + echapper(new Date(h.date).toLocaleString('fr-FR')) + ' · ' + echapper(h.source || 'local') + '</div>';
        }).join('');
        histBox.innerHTML = (msg ? '<div style="margin-bottom:4px;font-weight:700">' + echapper(msg) + '</div>' : '') + (rows || '<span>Aucun rapport historisé pour le moment.</span>');
      } catch (e) {}
    }
    afficherHistoriqueLocal('');
    if (cloudBtn) cloudBtn.onclick = function () {
      var sb = lireSessionSb();
      if (!sb) { afficherHistoriqueLocal('Mode local uniquement (connectez-vous à Supabase pour synchroniser ai_report_runs).'); return; }
      cloudBtn.disabled = true; cloudBtn.textContent = '⏳ Envoi…';
      fetch(sb.url + '/rest/v1/rpc/ai_report_log_run', {
        method: 'POST',
        headers: { apikey: sb.key, Authorization: 'Bearer ' + sb.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_app: app, p_run_type: 'rapport', p_source_label: str(r.contexte.source || 'local'), p_summary: { kpis: r.kpis, alertes: r.alertes.length } })
      }).then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return fetch(sb.url + '/rest/v1/rpc/ai_report_list_runs', {
          method: 'POST',
          headers: { apikey: sb.key, Authorization: 'Bearer ' + sb.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_app: app, p_limit: 5 })
        });
      }).then(function (resp2) {
        return resp2.ok ? resp2.json() : [];
      }).then(function (list) {
        cloudBtn.disabled = false; cloudBtn.textContent = '✓ Historisé';
        if (Array.isArray(list) && list.length) {
          histBox.innerHTML = '<div style="margin-bottom:4px;font-weight:700;color:#15803d">Historique Supabase (ai_report_runs) :</div>' +
            list.map(function (it) {
              return '<div style="padding:4px 0;border-bottom:1px dashed rgba(148,163,184,.35)"><b>' + echapper(it.app) + '</b> · ' + echapper(new Date(it.created_at).toLocaleString('fr-FR')) + ' · ' + echapper(it.source_label || '') + '</div>';
            }).join('');
        } else {
          afficherHistoriqueLocal('Rapport enregistré sur Supabase ✓');
        }
      }).catch(function (e) {
        cloudBtn.disabled = false; cloudBtn.textContent = '☁ Historiser (066)';
        afficherHistoriqueLocal('Hors ligne ou droits insuffisants : ' + e.message);
      });
    };
    body.querySelector('#dr-export').onclick = function () {
      try {
        var blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'rapport-intelligent-' + app + '-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { alert('Export impossible : ' + e.message); }
    };

    ov.classList.add('on');
    try {
      var entry = { app: app, date: new Date().toISOString(), source: str(r.contexte.source || 'local'), kpis: r.kpis };
      localStorage.setItem('rapports_ia_v1', JSON.stringify(entry));
      var histArr = JSON.parse(localStorage.getItem('rapports_ia_hist_v1') || '[]');
      if (!Array.isArray(histArr)) histArr = [];
      histArr.unshift(entry);
      localStorage.setItem('rapports_ia_hist_v1', JSON.stringify(histArr.slice(0, 20)));
    } catch (e) {}
  }

  function outilsFlottantsAutorises() {
    try {
      if (/(?:^|[?&])outils=1(?:&|$)/.test(location.search || '')) return true;
      var da = (document.body && document.body.getAttribute('data-app')) || '';
      if (da) return da === 'n1';
      var p = (location.pathname || '').toLowerCase();
      if (p.indexOf('/boutique') >= 0 || p.indexOf('03-logiciel-3') >= 0) return false;
      if (p.indexOf('/livreur') >= 0 || p.indexOf('livraison') >= 0 || p.indexOf('04-logiciel-4') >= 0) return false;
      if (p.indexOf('/vendeurs') >= 0 || p.indexOf('/application') >= 0 || p.indexOf('02-logiciel-2') >= 0) return false;
      return true;
    } catch (e) { return false; }
  }
  function monter() {
    if (!outilsFlottantsAutorises()) return;
    if (document.getElementById('dr-fab')) return;
    injecterCss();
    var fab = document.createElement('button');
    fab.id = 'dr-fab'; fab.type = 'button';
    fab.title = 'Rapport intelligent sur les données réelles';
    fab.setAttribute('aria-label', 'Ouvrir le rapport intelligent');
    fab.innerHTML = '⚡ <span>Rapport</span>';
    fab.onclick = ouvrir;
    document.body.appendChild(fab);
  }

  window.DONNEES_REELLES = {
    appCourante: appCourante,
    contextePour: contextePour,
    rapport: rapport,
    ouvrir: ouvrir,
    lireCatalogue: lireCatalogue,
    lireCommandes: lireCommandes,
    lirePanier: lirePanier
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monter);
  else monter();
})();
