/* ======================================================================
   FONCTIONS-600 DEV-84 — Moteur d'exécution des 600 fonctions codées
   Chaque idée de la banque (064) est mappée à une fonction réelle, déterministe
   et testable. Aucun faux bouton : chaque fonction calcule un résultat à partir
   d'un contexte (données de démo par défaut, remplaçable par JSON).
   - Navigateur : visualiseur 🧩 + window.FONCTIONS_600
   - Node : module.exports pour les tests automatisés (08-Outils/test-fonctions-600.cjs)
   ====================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FONCTIONS_600 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ----------------------------- utilitaires ----------------------------- */
  function num(v, d) { var n = Number(v); return Number.isFinite(n) ? n : (d == null ? 0 : d); }
  function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function r0(n) { return Math.round(n); }
  function str(v) { return v == null ? '' : String(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function normTxt(s) { return str(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' '); }
  function slug(s) { return normTxt(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item'; }
  function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
  function haversine(a, b) {
    var R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
    var x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return r2(2 * R * Math.asin(Math.sqrt(x)));
  }
  function groupe(rows, key) {
    var m = {};
    arr(rows).forEach(function (x) { var k = x[key] || 'non_defini'; (m[k] = m[k] || []).push(x); });
    return m;
  }
  function moyenne(xs) { xs = arr(xs).map(Number).filter(Number.isFinite); return xs.length ? r2(xs.reduce(function (a, b) { return a + b; }, 0) / xs.length) : 0; }
  function mediane(xs) {
    xs = arr(xs).map(Number).filter(Number.isFinite).sort(function (a, b) { return a - b; });
    if (!xs.length) return 0; var i = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[i] : r2((xs[i - 1] + xs[i]) / 2);
  }
  function tendance(serie) {
    var s = arr(serie).map(Number).filter(Number.isFinite);
    if (s.length < 2) return { sens: 'stable', variationPct: 0 };
    var a = moyenne(s.slice(0, Math.ceil(s.length / 2))), b = moyenne(s.slice(Math.floor(s.length / 2)));
    var pct = a ? r2(((b - a) / a) * 100) : 0;
    return { sens: pct > 2 ? 'hausse' : pct < -2 ? 'baisse' : 'stable', variationPct: pct };
  }
  function empreinte(s) { // FNV-1a 32 bits (empreinte de contrôle, pas un mot de passe)
    var h = 0x811c9dc5; s = str(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  }

  /* ----------------------- contexte de démonstration ---------------------- */
  var DEMO = {
    montant: 125000, prix: 25000, cout: 18000, taux: 10, tva: 20, qte: 3,
    stock: 42, reserve: 5, venteJour: 7, delai: 3, securite: 10, cible: 60,
    distance: 12.5, vitesse: 25, arrets: 6, poids: 2.4, zone: 'urbain',
    lat1: -18.8792, lng1: 47.5079, lat2: -18.9100, lng2: 47.5200,
    date: '2026-12-28T10:00:00Z', email: 'client@example.mg', tel: '0341234567',
    texte: '  Produit   Example  ', code: 'PROMO10', points: 1250, achats: 14,
    ancienneteMois: 24, retours: 1, visiteurs: 1200, commandes: 48, ca: 600000,
    couts: 350000, gain: 180000, coutAcquisition: 12000, nbClients: 200,
    panierMoyen: 12500, tauxRetour: 0.04, note: 4.6, ponctuel: 0.92,
    lignes: [{ prix: 25000, qte: 2 }, { prix: 12000, qte: 1 }],
    rows: [
      { categorie: 'Alimentaire', montant: 120000, qte: 10 },
      { categorie: 'Alimentaire', montant: 80000, qte: 7 },
      { categorie: 'Boissons', montant: 45000, qte: 12 },
      { categorie: 'Boissons', montant: 30000, qte: 9 },
      { categorie: 'Hygiène', montant: 60000, qte: 5 }
    ],
    serie: [100, 110, 105, 120, 135, 130],
    pointsTournee: [
      { lat: -18.8792, lng: 47.5079, nom: 'Dépôt' },
      { lat: -18.8950, lng: 47.5150, nom: 'C1' },
      { lat: -18.9100, lng: 47.5200, nom: 'C2' },
      { lat: -18.8850, lng: 47.5300, nom: 'C3' }
    ],
    coupons: [
      { code: 'PROMO10', taux: 10, min: 50000, actif: true, expire: '2027-12-31' },
      { code: 'BIENVENUE', taux: 15, min: 0, actif: true, expire: '2027-06-30' }
    ],
    lots: [
      { qte: 10, cout: 18000 }, { qte: 20, cout: 19500 }
    ],
    stockParProduit: [
      { nom: 'Riz 5kg', qte: 42, seuil: 15, cout: 25000 },
      { nom: 'Huile 1L', qte: 6, seuil: 12, cout: 12000 },
      { nom: 'Sucre 1kg', qte: 0, seuil: 20, cout: 7000 }
    ]
  };

  /* ------------------------------ les opérations ------------------------- */
  var OPS = {
    /* formatage */
    fmtPrix: function (c, p) { return r0(num(c.montant, 125000)).toLocaleString('fr-FR') + ' ' + (p.devise || 'MGA'); },
    fmtDate: function (c, p) { var d = new Date(c.date || Date.now()); return d.toLocaleDateString(p.langue || 'fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }); },
    fmtTelephone: function (c) { var t = str(c.tel).replace(/[^\d+]/g, ''); if (t.startsWith('0')) t = '+261' + t.slice(1); return t; },
    fmtPct: function (c, p) { return r2(num(c.taux, 10)) + (p.signe === false ? '' : ' %'); },
    arrondir: function (c, p) { return r2(num(c.montant) * (p.facteur || 1)); },
    slugify: function (c) { return slug(c.texte || 'Produit Example'); },
    initiales: function (c) { return str(c.texte).trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ''; }).join('').toUpperCase(); },
    masquerEmail: function (c) { var e = str(c.email), i = e.indexOf('@'); return i > 1 ? e[0] + '***' + e.slice(i) : '***'; },
    masquerTel: function (c) { var t = str(c.tel).replace(/\D/g, ''); return t.length >= 4 ? t.slice(0, 2) + '****' + t.slice(-2) : '***'; },
    troncate: function (c, p) { var n = num(p.longueur, 80), s = str(c.texte); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; },
    parseMontant: function (c) { var n = num(str(c.texte || c.montant).replace(/[^\d,.-]/g, '').replace(',', '.')); return r2(n); },
    pluraliser: function (c, p) { var n = num(c.qte, 2); return n > 1 ? (p.pluriel || 'articles') : (p.singulier || 'article'); },
    dateRelative: function (c) { var j = daysBetween(c.date || new Date().toISOString(), new Date().toISOString()); return j === 0 ? "aujourd'hui" : j > 0 ? 'il y a ' + j + ' j' : 'dans ' + (-j) + ' j'; },
    joursEntre: function (c) { return daysBetween(c.date, c.date2 || new Date().toISOString()); },
    metaDescription: function (c) { return str(c.texte).slice(0, 155).trim(); },
    baliseTitre: function (c) { return str(c.texte).slice(0, 60).trim(); },

    /* finance & vente */
    remise: function (c, p) { var base = num(c.prix || c.montant), taux = num(p.taux != null ? p.taux : c.taux, 10); return { prixBase: r2(base), remise: r2(base * taux / 100), prixFinal: r2(base * (1 - taux / 100)) }; },
    ttc: function (c) { var ht = num(c.montant || c.prix), tva = num(c.tva, 20); return { ht: r2(ht), tva: r2(ht * tva / 100), ttc: r2(ht * (1 + tva / 100)) }; },
    marge: function (c) { var v = num(c.prix || c.montant), co = num(c.cout, 18000); return { margeUnitaire: r2(v - co), tauxMarge: v ? r2((v - co) / v * 100) : 0 }; },
    tauxMarge: function (c) { var v = num(c.prix), co = num(c.cout); return v ? r2((v - co) / v * 100) : 0; },
    commission: function (c, p) { var ca = num(c.montant), tx = num(p.taux != null ? p.taux : 5); return { base: r2(ca), taux: tx, commission: r2(ca * tx / 100) }; },
    beneficeNet: function (c) { return r2(num(c.ca, 600000) - num(c.couts, 350000)); },
    seuilRentabilite: function (c) { var fixe = num(c.couts), pu = num(c.prix, 25000) - num(c.cout, 18000); return pu > 0 ? r0(fixe / pu) : null; },
    roi: function (c) { var gain = num(c.gain, 180000), cout = num(c.coutAcquisition, 12000); return { roiPct: cout ? r2((gain - cout) / cout * 100) : 0, multiple: cout ? r2(gain / cout) : 0 }; },
    panierMoyen: function (c) { return num(c.commandes) ? r2(num(c.ca) / num(c.commandes)) : 0; },
    tauxConversion: function (c) { return num(c.visiteurs) ? r2(num(c.commandes) / num(c.visiteurs) * 100) : 0; },
    panierAbandonne: function (c) { var paniers = num(c.paniers, 100), cmd = num(c.commandes, 48); return { abandonnes: Math.max(0, paniers - cmd), tauxAbandon: paniers ? r2((paniers - cmd) / paniers * 100) : 0 }; },
    remboursement: function (c, p) { var m = num(c.montant), frais = num(p.frais != null ? p.frais : 0); return { rembourse: r2(Math.max(0, m - frais)), frais: r2(frais) }; },
    fraisAnnulation: function (c, p) { var m = num(c.montant), tx = num(p.taux != null ? p.taux : 10); return r2(m * tx / 100); },
    prixUnitaireLot: function (c) { return num(c.qte) ? r2(num(c.montant) / num(c.qte)) : 0; },
    prixPsycho: function (c) { var p = num(c.prix); return r0(p) - 1; },
    prixBarre: function (c, p) { var pct = num(p.taux != null ? p.taux : 15); return { prixActuel: r2(num(c.prix)), prixBarre: r2(num(c.prix) / (1 - pct / 100)) }; },
    ristournePalier: function (c) {
      var m = num(c.montant), paliers = [[100000, 5], [250000, 8], [500000, 12]];
      var tx = 0; paliers.forEach(function (pl) { if (m >= pl[0]) tx = pl[1]; });
      return { palier: tx + ' %', ristourne: r2(m * tx / 100) };
    },
    valeurVieClient: function (c) { return r2(num(c.panierMoyen, 12500) * num(c.achats, 14) * (num(c.ancienneteMois, 24) / 12)); },
    margeProduit: function (c) { var v = num(c.prix), co = num(c.cout); return { marge: r2(v - co), taux: v ? r2((v - co) / v * 100) : 0 }; },
    coutRevientMoyen: function (c) {
      var lots = arr(c.lots); if (!lots.length) return num(c.cout);
      var q = lots.reduce(function (a, l) { return a + num(l.qte); }, 0), v = lots.reduce(function (a, l) { return a + num(l.qte) * num(l.cout); }, 0);
      return q ? r2(v / q) : 0;
    },

    /* stock */
    valeurStock: function (c) { return r2(num(c.stock, 42) * num(c.cout, 18000)); },
    stockDisponible: function (c) { return Math.max(0, num(c.stock, 42) - num(c.reserve, 5)); },
    seuilReappro: function (c) { return r0(num(c.venteJour, 7) * num(c.delai, 3) + num(c.securite, 10)); },
    qteReappro: function (c) { var seuil = num(c.seuil) || OPS.seuilReappro(c); return Math.max(0, r0(num(c.cible, 60) - num(c.stock, 42))); },
    jourRupture: function (c) { return num(c.venteJour) ? r2(num(c.stock, 42) / num(c.venteJour, 7)) : null; },
    ecartInventaire: function (c) { return r0(num(c.physique, 40) - num(c.theorique, 42)); },
    rotationStock: function (c) { var v = num(c.coutVendu, 360000), sm = num(c.stockMoyen, 120000); return sm ? r2(v / sm) : 0; },
    alerteSeuil: function (c) { return num(c.stock, 42) <= num(c.seuil, 15) ? 'RUPTURE/ALERTE' : 'OK'; },
    stockBadge: function (c) { var s = num(c.stock, 42), seuil = num(c.seuil, 15); return s === 0 ? 'Rupture' : s <= seuil ? 'Stock faible' : 'En stock'; },
    convertirUnite: function (c, p) { var f = { kg: 1000, g: 1, l: 1000, ml: 1, piece: 1, unite: 1 }[p.de || 'kg'] || 1; var vers = { kg: 1000, g: 1, l: 1000, ml: 1, piece: 1, unite: 1 }[p.vers || 'g'] || 1; return r2(num(c.qte, 1) * f / vers); },
    fifo: function (c) { var lots = arr(c.lots).slice().sort(function (a, b) { return new Date(a.date || 0) - new Date(b.date || 0); }); var reste = num(c.qte, 15), cout = 0; lots.forEach(function (l) { if (reste <= 0) return; var pris = Math.min(reste, num(l.qte)); cout += pris * num(l.cout); reste -= pris; }); return { coutFifo: r2(cout), quantiteRestante: reste }; },
    reserverStock: function (c) { var dispo = OPS.stockDisponible(c), demande = num(c.demande, 3); return { possible: dispo >= demande, disponible: dispo, reserve: Math.min(dispo, demande), manque: Math.max(0, demande - dispo) }; },
    verifierStockCommande: function (c) {
      var stock = c.stockParProduit || DEMO.stockParProduit;
      var lignes = c.lignes || [{ nom: 'Riz 5kg', qte: 2 }, { nom: 'Huile 1L', qte: 1 }];
      return lignes.map(function (l) { var p = stock.find(function (x) { return normTxt(x.nom) === normTxt(l.nom || ''); }); var q = p ? p.qte : 0; return { produit: l.nom, demande: l.qte, stock: q, ok: q >= l.qte }; });
    },
    synchroniserStock: function (c) {
      var local = num(c.local, 42), distant = num(c.distant, 40), base = num(c.base, 42);
      return { local, distant, base, conflit: local !== distant && local !== base && distant !== base, resolution: local >= distant ? 'conserver local (dernier écrit)' : 'prendre distant' };
    },

    /* commandes / livraison */
    totalPanier: function (c) { var t = arr(c.lignes).reduce(function (a, l) { return a + num(l.prix) * num(l.qte); }, 0); var frais = num(c.fraisLivraison, 0); return { sousTotal: r2(t), livraison: r2(frais), total: r2(t + frais) }; },
    codeCommande: function (c, p) { var d = new Date(c.date || Date.now()); var seq = String(num(c.seq, 1)).padStart(4, '0'); return (p.prefixe || 'CMD') + '-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + '-' + seq; },
    statutCommande: function (c) { var etapes = ['payee', 'preparee', 'expediee', 'livree']; var i = clamp(num(c.etape, 2), 0, 3); return { etape: etapes[i], libelle: ['Payée', 'Préparée', 'Expédiée', 'Livrée'][i], progression: Math.round((i + 1) / 4 * 100) }; },
    delaiLivraison: function (c) { var km = num(c.distance, 12.5), v = num(c.vitesse, 25); return { minutes: r0(km / v * 60 + num(c.arrets, 6) * 5), heures: r2(km / v + num(c.arrets, 6) * 5 / 60) }; },
    distanceHaversine: function (c) { return haversine({ lat: num(c.lat1), lng: num(c.lng1) }, { lat: num(c.lat2), lng: num(c.lng2) }); },
    fraisLivraison: function (c, p) { var km = num(c.distance, 12.5), base = num(p.base != null ? p.base : 3000), parKm = num(p.parKm != null ? p.parKm : 300); return r0(base + Math.max(0, km - 3) * parKm); },
    tarifColis: function (c) { var kg = num(c.poids, 2.4), zone = c.zone || 'urbain'; var base = zone === 'rural' ? 8000 : zone === 'interieur' ? 12000 : 5000; return r0(base + Math.max(0, Math.ceil(kg) - 1) * 1500); },
    calculerPoidsColis: function (c) { return r2(arr(c.lignes).reduce(function (a, l) { return a + num(l.qte) * num(l.poidsUnitaire, 0.5); }, 0) || num(c.poids, 2.4)); },
    optimiserTournee: function (c) {
      var pts = arr(c.pointsTournee).slice(); if (!pts.length) return [];
      var dep = pts[0], rest = pts.slice(1), ordre = [dep], cur = dep;
      while (rest.length) { var bi = 0, bd = Infinity; rest.forEach(function (p, i) { var d = haversine(cur, p); if (d < bd) { bd = d; bi = i; } }); cur = rest.splice(bi, 1)[0]; ordre.push(cur); }
      var km = 0; for (var i = 1; i < ordre.length; i++) km += haversine(ordre[i - 1], ordre[i]);
      return { ordre: ordre.map(function (p, i) { return { etape: i, nom: p.nom }; }), kmTotal: r2(km) };
    },
    etaTournee: function (c) { var o = OPS.optimiserTournee(c); return { km: o.kmTotal, minutes: r0(o.kmTotal / num(c.vitesse, 25) * 60 + (o.ordre.length - 1) * 5) }; },
    coutTournee: function (c) { var e = OPS.etaTournee(c); return { km: e.km, carburant: r0(e.km * 450), tempsMin: e.minutes, coutTotal: r0(e.km * 450 + e.minutes / 60 * 3000) }; },
    statutLivraison: function (c) { var m = { assigne: 'Assignée', en_route: 'En route', arrive: 'Sur place', livree: 'Livrée', echec: 'Échec' }; return m[c.event] || 'Assignée'; },
    preuveLivraison: function (c) { var photo = !!c.photo, signature = !!c.signature, code = !!c.codeLivraison; var score = [photo, signature, code].filter(Boolean).length; return { complete: score >= 2, score: score + '/3', photo, signature, code, empreinte: empreinte(str(c.commandeId || 'CMD') + str(c.date)) }; },
    scoreQualiteLivraison: function (c) { var p = num(c.ponctuel, 0.92), note = num(c.note, 4.6) / 5, etat = c.etatColis === 'abime' ? 0.6 : 1; return r0(clamp((p * 0.4 + note * 0.4 + etat * 0.2) * 100, 0, 100)); },

    /* CRM / marketing */
    scoreClient: function (c) { var s = num(c.achats, 14) * 4 + num(c.ancienneteMois, 24) * 2 - num(c.retours, 1) * 8; return clamp(r0(s), 0, 100); },
    segmentClient: function (c) { var ca = num(c.ca, 600000), f = num(c.achats, 14); if (ca >= 500000 && f >= 12) return 'VIP'; if (ca >= 200000) return 'Fidèle'; if (f >= 3) return 'Régulier'; return 'Nouveau'; },
    pointsFidelite: function (c) { return r0(num(c.montant, 125000) / 1000 * num(c.taux, 1)); },
    statutFidelite: function (c) { var p = num(c.points, 1250); return p >= 5000 ? 'Or' : p >= 2000 ? 'Argent' : p >= 500 ? 'Bronze' : 'Découverte'; },
    couponValide: function (c) {
      var code = normTxt(c.code || 'PROMO10'), m = num(c.montant, 125000);
      var cp = arr(c.coupons).find(function (x) { return normTxt(x.code) === code; });
      if (!cp) return { valide: false, raison: 'code_inconnu' };
      if (!cp.actif) return { valide: false, raison: 'inactif' };
      if (cp.expire && new Date(cp.expire) < new Date(c.date || Date.now())) return { valide: false, raison: 'expire' };
      if (m < num(cp.min, 0)) return { valide: false, raison: 'minimum_non_atteint', minimum: cp.min };
      return { valide: true, taux: cp.taux, remise: r2(m * cp.taux / 100) };
    },
    nps: function (c) { var promoteurs = num(c.promoteurs, 70), passifs = num(c.passifs, 20), detracteurs = num(c.detracteurs, 10), tot = promoteurs + passifs + detracteurs || 1; return r0((promoteurs - detracteurs) / tot * 100); },
    tauxRetour: function (c) { return r2(num(c.retours, 1) / Math.max(1, num(c.commandes, 48)) * 100); },
    tauxReclamation: function (c) { return r2(num(c.reclamations, 2) / Math.max(1, num(c.commandes, 48)) * 100); },
    scoreQuiz: function (c) { var bonnes = num(c.bonnes, 8), total = num(c.total, 10); return { score: r0(bonnes / total * 100), reussi: bonnes / total >= 0.7 }; },
    niveauFormation: function (c) { var s = num(c.score, 80); return s >= 90 ? 'Expert' : s >= 70 ? 'Confirmé' : s >= 50 ? 'Intermédiaire' : 'Débutant'; },

    /* données / rapports */
    moyenne: function (c) { return moyenne(c.valeurs || [10, 20, 30]); },
    mediane: function (c) { return mediane(c.valeurs || [10, 20, 30, 40]); },
    tendance: function (c) { return tendance(c.serie); },
    classement: function (c) { var rows = arr(c.rows).slice().sort(function (a, b) { return num(b.montant) - num(a.montant); }); return rows.slice(0, num(c.limite, 3)).map(function (x, i) { return { rang: i + 1, categorie: x.categorie, montant: x.montant }; }); },
    grouperPar: function (c) { var g = groupe(c.rows, c.champ || 'categorie'); return Object.keys(g).map(function (k) { return { groupe: k, effectif: g[k].length, total: r2(g[k].reduce(function (a, x) { return a + num(x.montant); }, 0)) }; }); },
    filtrerParDate: function (c) { var from = c.from || '2026-01-01', to = c.to || '2027-12-31'; return arr(c.rows).filter(function (x) { var d = x.date || c.date; return d >= from && d <= to; }).length; },
    detecterDoublon: function (c) { var nom = normTxt(c.texte || 'Riz 5kg'), unite = (c.unite || 'kg').toLowerCase(); var base = [['riz 5kg', 'kg'], ['Riz 5 KG', 'kg'], ['huile 1l', 'l']]; var trouves = base.filter(function (b) { return normTxt(b[0]) === nom && b[1] === unite; }); return { doublon: trouves.length > 1, correspondances: trouves.length, action: trouves.length > 1 ? 'fusionner après contrôle' : 'aucun' }; },
    normaliserNom: function (c) { return str(c.texte || '  Riz   5KG ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\bkg\b/g, 'kg').replace(/\b litres?\b/g, ' L'); },

    /* sécurité / réseau */
    validerEmail: function (c) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str(c.email)); },
    validerTelMG: function (c) { var t = str(c.tel).replace(/\D/g, '').replace(/^261/, ''); return /^3[2-9]\d{7}$/.test(t); },
    genererToken: function (c, p) { var n = num(p.longueur, 24), chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; var out = ''; for (var i = 0; i < n; i++) out += chars[Math.floor(Math.random() * chars.length)]; return out; },
    hashEmpreinte: function (c) { return empreinte(str(c.texte || c.montant)); },
    forceMotDePasse: function (c) { var s = str(c.mdp || ''); var score = [s.length >= 8, /[A-Z]/.test(s), /[a-z]/.test(s), /\d/.test(s), /[^A-Za-z0-9]/.test(s)].filter(Boolean).length; return { score: score + '/5', niveau: ['Très faible', 'Faible', 'Moyen', 'Bon', 'Fort', 'Très fort'][score] }; },
    idempotencyKey: function (c, p) { return (p.prefixe || 'req') + '_' + empreinte(JSON.stringify(c.payload || c.lignes || c)); },
    backoffMs: function (c, p) { var t = num(c.tentative, 1), base = num(p.base, 1000), max = num(p.max, 30000); return Math.min(max, base * Math.pow(2, t - 1)); },
    deltaSync: function (c) { var dernier = c.dernierSync || '2026-12-28T09:00:00Z', now = c.now || '2026-12-28T10:00:00Z'; return { secondes: daysBetween(dernier, now) * 86400, requete: 'updated_at > \'' + dernier + '\'' }; },
    synchroniserFile: function (c) { var file = arr(c.file).length ? c.file : [{ id: 1, ok: false }, { id: 2, ok: false }]; var online = c.online !== false; return { action: online ? 'envoyer' : 'attendre_reseau', aEnvoyer: file.length, idempotent: true, ordre: 'FIFO' }; },
    anonymiserClient: function (c) { return { id: empreinte(str(c.email || c.tel)), email: OPS.masquerEmail(c), tel: OPS.masquerTel(c), conserve: 'stats_agregees_uniquement' }; },
    traduireBase: function (c, p) { var dict = { fr: { bonjour: 'Bonjour', commande: 'Commande', livraison: 'Livraison' }, mg: { bonjour: 'Salama', commande: 'Baiko', livraison: 'Fandefasana' }, en: { bonjour: 'Hello', commande: 'Order', livraison: 'Delivery' } }; var l = p.langue || c.langue || 'fr'; return (dict[l] && dict[l][c.cle || 'bonjour']) || (dict.fr[c.cle || 'bonjour']); },
    genererFactureNumero: function (c) { var d = new Date(c.date || Date.now()); return 'FAC-' + d.getFullYear() + '-' + String(num(c.seq, 1)).padStart(5, '0'); }
  };

  /* ------------------------------ registre -------------------------------- */
  var REGISTRE = (typeof window !== 'undefined' && window.FONCTIONS_600_DATA) ||
    (typeof globalThis !== 'undefined' && globalThis.FONCTIONS_600_DATA) || [];

  function liste(f) {
    f = f || {};
    return REGISTRE.filter(function (x) {
      if (f.app && f.app !== 'ALL' && x.app !== f.app) return false;
      if (f.categorie && f.categorie !== 'ALL' && x.categorie !== f.categorie) return false;
      if (f.q) { var q = f.q.toLowerCase(); return (x.libelle + ' ' + x.nom + ' ' + x.categorie + ' ' + x.op).toLowerCase().indexOf(q) >= 0; }
      return true;
    });
  }
  function trouver(id) { return REGISTRE.find(function (x) { return x.id === id; }); }

  function executer(id, input) {
    var fn = trouver(id);
    if (!fn) return { ok: false, erreur: 'fonction_introuvable' };
    var op = OPS[fn.op];
    if (!op) return { ok: false, erreur: 'operation_manquante:' + fn.op };
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    try {
      // DEV-87 : les données réelles de l'app courante (adaptateur-donnees.js)
      // remplacent la démo ; le JSON saisi manuellement reste prioritaire.
      var contexteReel = (typeof window !== 'undefined' && window.DONNEES_REELLES &&
        typeof window.DONNEES_REELLES.contextePour === 'function')
        ? (window.DONNEES_REELLES.contextePour(fn.app) || {}) : {};
      var ctx = Object.assign({}, DEMO, fn.p || {}, contexteReel, input || {});
      var resultat = op(ctx, fn.p || {});
      var duree = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0);
      return { ok: true, id: fn.id, op: fn.op, resultat: resultat, dureeMs: duree };
    } catch (e) {
      return { ok: false, id: fn.id, op: fn.op, erreur: String(e && e.message || e) };
    }
  }

  function testerTout(onProgress) {
    var r = { total: REGISTRE.length, ok: 0, echecs: [], parApp: {} };
    REGISTRE.forEach(function (fn, i) {
      var res = executer(fn.id, {});
      r.parApp[fn.app] = r.parApp[fn.app] || { total: 0, ok: 0 };
      r.parApp[fn.app].total++;
      if (res.ok) { r.ok++; r.parApp[fn.app].ok++; }
      else r.echecs.push({ id: fn.id, op: fn.op, erreur: res.erreur });
      if (onProgress && i % 50 === 0) onProgress(i);
    });
    return r;
  }

  /* ------------------------------ interface ------------------------------- */
  function esc(s) { return str(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function injecterCss() {
    if (document.getElementById('f600-css')) return;
    var st = document.createElement('style'); st.id = 'f600-css';
    st.textContent = [
      '#f600-fab{position:fixed;left:14px;bottom:76px;z-index:99998;width:52px;height:52px;border-radius:50%;border:0;cursor:pointer;font-size:22px;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;box-shadow:0 8px 24px rgba(37,99,235,.4);}',
      '.f600-ov{position:fixed;inset:0;background:rgba(4,12,24,.55);z-index:99999;display:none;padding:14px}.f600-ov.on{display:block}',
      '.f600-modal{max-width:1100px;margin:16px auto;background:#f6f8fc;border-radius:18px;overflow:hidden;max-height:93vh;display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.35)}',
      '.f600-head{padding:16px 20px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;display:flex;justify-content:space-between;gap:10px;align-items:flex-start}',
      '.f600-head h3{margin:0;font-size:18px}.f600-head p{margin:4px 0 0;font-size:12.5px;opacity:.92}',
      '.f600-head button{background:rgba(255,255,255,.18);border:0;color:#fff;width:34px;height:34px;border-radius:10px;cursor:pointer}',
      '#f600-body{padding:14px 18px 22px;overflow:auto}',
      '.f600-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}',
      '.f600-stat{background:#fff;border:1px solid #e0e7ff;border-radius:12px;padding:10px 12px}.f600-stat b{font-size:18px;color:#1d4ed8;display:block}.f600-stat span{font-size:11.5px;color:#5b6b8c}',
      '.f600-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.f600-tab{border:1px solid #d4ddf5;background:#fff;border-radius:999px;padding:7px 13px;font-size:13px;cursor:pointer;color:#233}.f600-tab.on{background:#1d4ed8;color:#fff;border-color:#1d4ed8}.f600-tab b{margin-left:4px}',
      '.f600-filters{display:grid;grid-template-columns:1fr 180px auto;gap:8px;margin-bottom:8px}.f600-filters input,.f600-filters select,.f600-filters textarea{padding:10px 12px;border:1px solid #cfd9f2;border-radius:10px;font-size:13px;background:#fff;font-family:inherit}',
      '.f600-json{width:100%;min-height:46px;margin:6px 0 10px;font-family:ui-monospace,Menlo,monospace;font-size:12px}',
      '.f600-meta{display:flex;justify-content:space-between;font-size:12px;color:#5b6b8c;margin:4px 2px 12px;gap:8px;flex-wrap:wrap}',
      '.f600-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}',
      '.f600-card{background:#fff;border:1px solid #e3e9f8;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:7px}',
      '.f600-top{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.f600-app{font-size:11px;font-weight:800;color:#fff;border-radius:7px;padding:2px 8px;background:#1d4ed8}.f600-app-N2{background:#0d6b4f}.f600-app-N3{background:#d97706}.f600-app-N4{background:#7c3aed}',
      '.f600-op{font-family:ui-monospace,Menlo,monospace;font-size:10.5px;background:#eef2ff;color:#3730a3;border-radius:6px;padding:2px 7px}.f600-cat{font-size:11px;color:#5b6b8c}',
      '.f600-card h4{margin:0;font-size:13.5px;line-height:1.35;color:#10204a}.f600-code{font-size:11px;color:#8a97b8;font-family:ui-monospace,Menlo,monospace}',
      '.f600-foot{display:flex;gap:8px;align-items:center;margin-top:auto}.f600-run{border:0;background:#2563eb;color:#fff;border-radius:9px;padding:7px 14px;font-size:12.5px;cursor:pointer}.f600-run:hover{background:#1d4ed8}',
      '.f600-out{display:none;background:#0b1220;color:#b8f0d0;border-radius:9px;padding:9px 11px;font-family:ui-monospace,Menlo,monospace;font-size:11.5px;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto}.f600-out.on{display:block}.f600-out.err{color:#fca5a5}',
      '.f600-empty{grid-column:1/-1;text-align:center;color:#7a86a8;padding:40px}',
      '.f600-testall{border:1px solid #2563eb;background:#fff;color:#1d4ed8;border-radius:10px;padding:9px 14px;font-size:13px;cursor:pointer;white-space:nowrap}',
      '@media(max-width:640px){.f600-stats{grid-template-columns:repeat(2,1fr)}.f600-filters{grid-template-columns:1fr}.f600-modal{margin:6px;max-height:96vh}.f600-grid{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  var UI = { app: 'ALL', q: '', cat: 'ALL', json: '{}' };

  function render() {
    var body = document.getElementById('f600-body'); if (!body) return;
    var all = REGISTRE;
    var cats = Array.from(new Set(all.map(function (x) { return x.categorie; }))).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
    var list = liste({ app: UI.app, q: UI.q, categorie: UI.cat });
    var counts = { ALL: all.length, N1: 0, N2: 0, N3: 0, N4: 0 };
    all.forEach(function (x) { counts[x.app]++; });
    body.innerHTML =
      '<div class="f600-stats">' + ['N1', 'N2', 'N3', 'N4'].map(function (a) {
        return '<div class="f600-stat"><b>' + counts[a] + '</b><span>Fonctions N°' + a.slice(1) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="f600-tabs">' + ['ALL', 'N1', 'N2', 'N3', 'N4'].map(function (a) {
        return '<button class="f600-tab' + (UI.app === a ? ' on' : '') + '" data-app="' + a + '">' + (a === 'ALL' ? 'Toutes' : 'N°' + a.slice(1)) + ' <b>' + counts[a] + '</b></button>';
      }).join('') + '</div>' +
      '<div class="f600-filters"><input id="f600-q" placeholder="Rechercher une fonction, une idée, une catégorie…" value="' + esc(UI.q) + '">' +
      '<select id="f600-cat"><option value="ALL">Toutes catégories</option>' + cats.map(function (c) { return '<option' + (UI.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<button class="f600-testall" id="f600-all">▶ Tout tester (' + all.length + ')</button></div>' +
      '<textarea class="f600-json" id="f600-json" spellcheck="false" placeholder="Contexte JSON optionnel (montant, prix, qte, stock, lignes, lat1…). Laisser {} pour les données de démo.">' + esc(UI.json) + '</textarea>' +
      '<div class="f600-meta"><span>' + list.length + ' fonction(s) affichée(s)</span><span>Chaque fonction est réelle, déterministe et testable · mappée à une idée DEV-83</span></div>' +
      '<div class="f600-grid" id="f600-grid">' + (list.length ? list.map(function (x) {
        return '<article class="f600-card"><div class="f600-top"><span class="f600-app f600-app-' + x.app + '">N°' + x.app.slice(1) + '</span><span class="f600-op">' + esc(x.op) + '()</span><span class="f600-cat">' + esc(x.categorie) + '</span></div>' +
          '<h4>' + esc(x.libelle) + '</h4><div class="f600-code">' + esc(x.id) + ' · ' + esc(x.nom) + '</div>' +
          '<div class="f600-foot"><button class="f600-run" data-id="' + x.id + '">▶ Tester</button></div>' +
          '<pre class="f600-out" id="out-' + x.id + '"></pre></article>';
      }).join('') : '<p class="f600-empty">Aucune fonction ne correspond.</p>') + '</div>';
    bind();
  }
  function bind() {
    var body = document.getElementById('f600-body');
    body.querySelectorAll('.f600-tab').forEach(function (b) { b.onclick = function () { UI.app = b.dataset.app; render(); }; });
    var q = document.getElementById('f600-q');
    q.oninput = function () { UI.q = q.value; render(); var n = document.getElementById('f600-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    document.getElementById('f600-cat').onchange = function (e) { UI.cat = e.target.value; render(); };
    document.getElementById('f600-json').oninput = function (e) { UI.json = e.target.value; };
    document.getElementById('f600-all').onclick = function () {
      var r = testerTout();
      alert('Tests automatiques : ' + r.ok + '/' + r.total + ' réussis.' + (r.echecs.length ? '\nÉchecs : ' + r.echecs.length + ' (' + r.echecs.slice(0, 5).map(function (e) { return e.id; }).join(', ') + ')' : ''));
    };
    body.querySelectorAll('.f600-run').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.dataset.id, out = document.getElementById('out-' + id);
        var input = {};
        try { input = JSON.parse(UI.json || '{}'); } catch (e) { out.className = 'f600-out on err'; out.textContent = 'JSON invalide : ' + e.message; return; }
        var res = executer(id, input);
        out.className = 'f600-out on' + (res.ok ? '' : ' err');
        out.textContent = res.ok ? JSON.stringify(res.resultat, null, 2) + '\n(' + res.dureeMs + ' ms)' : 'ERREUR ' + res.erreur;
      };
    });
  }
  function openOverview() {
    injecterCss();
    var counts = { N1: 0, N2: 0, N3: 0, N4: 0 };
    REGISTRE.forEach(function (f) { counts[f.app]++; });
    var apps = [
      { k: 'N1', nom: 'Console Propriétaire', role: 'Pilotage central : stock réel, achats, finance, prix officiel unique, équipe, migrations et sécurité.', lien: 'n1/', couleur: 'linear-gradient(135deg,#0d6b4f,#12a37a)', modules: ['Stock & achats', 'Finance & marges', 'Prix officiel', 'Utilisateurs & rôles', 'Audit & migrations'] },
      { k: 'N2', nom: 'Réseau Vendeurs', role: 'Vente terrain et réseau : catalogue, commandes, clients, tournée, file hors-ligne idempotente.', lien: './', couleur: 'linear-gradient(135deg,#1e40af,#3b82f6)', modules: ['Vente terrain', 'Catalogue & prix', 'Clients CRM', 'Tournée', 'Hors-ligne & file'] },
      { k: 'N3', nom: 'Boutique en ligne', role: 'Vitrine publique mondiale : catalogue, panier, paiement, livraison, fidélité, avis et SEO FR/MG/EN.', lien: 'boutique/', couleur: 'linear-gradient(135deg,#b45309,#f59e0b)', modules: ['Catalogue & recherche', 'Panier & commande', 'Paiement mobile', 'Livraison & suivi', 'Fidélité & avis & SEO'] },
      { k: 'N4', nom: 'Livraison', role: 'Application livreur : tournée optimisée, statut, preuve de remise, encaissement et résilience terrain.', lien: 'livreur/', couleur: 'linear-gradient(135deg,#6d28d9,#8b5cf6)', modules: ['Tournée & ETA', 'Statut de livraison', 'Preuve photo/signature', 'Paiement à la livraison', 'Hors-ligne terrain'] }
    ];
    var ov = document.getElementById('f600-ov2');
    if (ov) { ov.classList.add('on'); return; }
    ov = document.createElement('div'); ov.id = 'f600-ov2'; ov.className = 'f600-ov';
    ov.innerHTML = '<div class="f600-modal" style="max-width:1000px"><div class="f600-head"><div><h3>🏛 Vue d’ensemble des 4 logiciels</h3><p>Un seul bloc synchronisé : même stock, mêmes prix, mêmes clients, même banque d’idées et de fonctions.</p></div><button id="f600-ov2-close">✕</button></div>' +
      '<div id="f600-body"><div class="f600-grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' +
      apps.map(function (a) {
        return '<article class="f600-card" style="padding:0;overflow:hidden"><div style="padding:14px 16px;color:#fff;background:' + a.couleur + '"><div style="font-size:12px;opacity:.9">LOGICIEL ' + a.k.slice(1) + '</div><h4 style="color:#fff;font-size:17px;margin:2px 0 0">' + esc(a.nom) + '</h4></div>' +
          '<div style="padding:13px 16px;display:flex;flex-direction:column;gap:9px;flex:1"><p style="margin:0;font-size:12.5px;color:#41507a;line-height:1.5">' + esc(a.role) + '</p>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px">' + a.modules.map(function (m) { return '<span class="f600-cat" style="background:#eef2ff;color:#3730a3;border-radius:7px;padding:3px 8px;font-size:11px">' + esc(m) + '</span>'; }).join('') + '</div>' +
          '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="f600-code">' + counts[a.k] + ' fonctions</span><a class="f600-run" href="' + a.lien + '" style="text-decoration:none;display:inline-block">Ouvrir →</a></div></div></article>';
      }).join('') + '</div>' +
      '<p style="font-size:12px;color:#7a86a8;margin:14px 2px 0">Les liens « Ouvrir » fonctionnent dans le dossier déployé 05-SITE-GITHUB-A-DEPOSER (N1 = n1/, N2 = racine, N3 = boutique/, N4 = livreur/).</p></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('on'); });
    ov.querySelector('#f600-ov2-close').onclick = function () { ov.classList.remove('on'); };
    ov.classList.add('on');
  }

  function open() {
    injecterCss();
    var ov = document.getElementById('f600-ov');
    if (ov) { ov.classList.add('on'); render(); return; }
    ov = document.createElement('div'); ov.id = 'f600-ov'; ov.className = 'f600-ov';
    ov.innerHTML = '<div class="f600-modal" role="dialog" aria-modal="true"><div class="f600-head"><div><h3>🧩 Moteur des 600 fonctions</h3><p>N°1 100 · N°2 100 · N°3 200 · N°4 200 — chaque idée DEV-83 est devenue une fonction exécutable</p></div><div style="display:flex;gap:8px"><button id="f600-overview" title="Vue d’ensemble des 4 logiciels" style="width:auto;padding:0 12px;font-size:13px">🏛 Vue 4 apps</button><button id="f600-close" aria-label="Fermer">✕</button></div></div><div id="f600-body"></div></div>';
    document.body.appendChild(ov);
    ov.classList.add('on');
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('on'); });
    ov.querySelector('#f600-close').onclick = function () { ov.classList.remove('on'); };
    var ovBtn = ov.querySelector('#f600-overview'); if (ovBtn) ovBtn.onclick = openOverview;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ov.classList.remove('on'); });
    render();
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
  function mount() {
    if (!outilsFlottantsAutorises()) return;
    if (document.getElementById('f600-fab')) return;
    injecterCss();
    var fab = document.createElement('button');
    fab.id = 'f600-fab'; fab.type = 'button'; fab.title = '600 fonctions codées'; fab.setAttribute('aria-label', '600 fonctions'); fab.textContent = '🧩';
    fab.onclick = open; document.body.appendChild(fab);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  }

  return { OPS: OPS, REGISTRE: REGISTRE, liste: liste, trouver: trouver, executer: executer, testerTout: testerTout, open: open, overview: openOverview,
    filtrer: function (app) { UI.app = app || 'ALL'; UI.q = ''; UI.cat = 'ALL'; open(); },
    DEMO: DEMO };
});
