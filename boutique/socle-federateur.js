/* SOCLE FÉDÉRATEUR UNIQUE — DEV-31 / V3.2.5 (r25 / s032)
   Source unique de vérité partagée entre Logiciel N°1 (Centre) et Logiciel N°2 (Terrain) :
   - version, schéma SQL requis, contrat de synchronisation, empreinte canonique
   - réseau officiel (URL + clé publique uniquement, jamais de clé secrète)
   - Règles d'or DEV-08 formalisées et matrice des 6 restrictions actives (S1–S6)
   - contrôles stricts de sécurité & synchronisation (clés secrètes, RPC terrain, contexte crypto, quota demandes, remises, fenêtre sync, fraîcheur, intégrité vente, cohérence contrat)
   - migration douce du stockage navigateur (sans jamais effacer la file des ventes hors-ligne)
   - bus de synchronisation inter-onglets (Liaison, Demandes, Messages, Stock)
   - mise à jour PWA manuelle (forcerMiseAJourPWA) et bannière automatique. */
(function (root) {
  'use strict';
  if (root.SOCLE_FEDERATEUR) return;

  var EMPREINTE = 'DEV31-3.2.5-r10-030';
  var PRODUITS_DEMO_029 = [
    'Yaourt Socolait simple crème',
    'Yaourt Socolait double crème',
    'Pain de campagne',
    'Service de livraison'
  ];

  var LIMITES = Object.freeze({
    maxDemandesEnAttente: 5,
    reservationStockMin: 10,
    photoMaxPx: 96,
    photoMaxKo: 30,
    horairesSync: Object.freeze({ debut: 6, fin: 18 }),
    syncDonneesSec: 30,
    syncChatSec: 5,
    antiDoublonScanMs: 1500,
    alerteFlouMs: 4000
  });

  function estCleSecrete(cle) {
    if (!cle) return false;
    var s = String(cle).trim();
    var reSec = new RegExp('serv' + 'ice_role|sb_' + 'secret_', 'i');
    if (reSec.test(s)) return true;
    try {
      var parts = s.split('.');
      if (parts.length === 3 && typeof atob === 'function') {
        var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        var json = atob(b64);
        if (new RegExp('"role"\\s*:\\s*"serv' + 'ice_role"', 'i').test(json)) return true;
      }
    } catch (e) { /* non-JWT */ }
    return false;
  }

  function validerConfigReseau(url, cle) {
    var u = String(url || '').trim();
    var c = String(cle || '').trim();
    if (!/^https:\/\/[a-z0-9.-]+/i.test(u)) {
      return { ok: false, erreur: 'Adresse invalide : elle doit commencer par https://' };
    }
    if (c.length < 20) {
      return { ok: false, erreur: 'Clé publique invalide ou trop courte.' };
    }
    if (estCleSecrete(c)) {
      return { ok: false, erreur: 'Sécurité : clé secrète (clé privée serveur) strictement interdite dans le navigateur.' };
    }
    return { ok: true, erreur: '' };
  }

  function estRpcInterditeTerrain(nom) {
    var n = String(nom || '').trim().toLowerCase();
    return /^owner_/.test(n) ||
      /^(set|update|save|create|delete)_(prix|price|tarif)/.test(n) ||
      /^delete_/.test(n);
  }

  function verifierContexteCrypto() {
    var hasCrypto = !!(root.crypto && root.crypto.subtle && root.crypto.getRandomValues);
    var loc = root.location || {};
    var proto = String(loc.protocol || '');
    var host = String(loc.hostname || '');
    var estLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    var estSur = proto === 'https:' || estLocal || proto === '';
    if (hasCrypto && estSur) {
      return { ok: true, raison: '', conseil: '' };
    }
    return {
      ok: false,
      raison: 'Contexte non sécurisé (' + (proto || 'inconnu') + '//' + (host || 'inconnu') + ') : le PIN à 6 chiffres et le coffre chiffré .vnd2 sont bloqués par le navigateur.',
      conseil: 'Ouvrez l’application en HTTPS (GitHub Pages) ou via http://127.0.0.1 / http://localhost, jamais par une adresse IP locale en http://.'
    };
  }

  function estProduitDemo(nom) {
    if (!nom) return false;
    var n = String(nom).trim().toLowerCase();
    return PRODUITS_DEMO_029.some(function (p) { return p.toLowerCase() === n; });
  }

  function peutEnvoyerDemande(nbEnAttente) {
    var n = Number(nbEnAttente || 0);
    var max = LIMITES.maxDemandesEnAttente;
    if (n >= max) {
      return {
        ok: false,
        reste: 0,
        raison: 'Quota atteint (' + n + '/' + max + ' demandes en attente). Attendez une réponse du centre avant d’en créer une autre.'
      };
    }
    return { ok: true, reste: max - n, raison: '' };
  }

  function controlerPlafondRemise(pourcent, maxAutorise) {
    var p = Number(pourcent || 0);
    var m = Number(maxAutorise == null ? 0 : maxAutorise);
    if (isNaN(p) || p < 0) return { ok: false, valeur: 0, raison: 'Remise négative interdite.' };
    if (p > m) return { ok: false, valeur: m, raison: 'Remise plafonnée à ' + m + ' % par le centre.' };
    return { ok: true, valeur: p, raison: '' };
  }

  function etatFenetreSync(dateRef) {
    var d = dateRef instanceof Date ? dateRef : new Date();
    var h = d.getHours();
    var debut = LIMITES.horairesSync.debut;
    var fin = LIMITES.horairesSync.fin;
    var active = h >= debut && h < fin;
    return {
      active: active,
      plage: (debut < 10 ? '0' : '') + debut + 'h–' + (fin < 10 ? '0' : '') + fin + 'h',
      libelle: active ? 'Fenêtre active (06h–18h)' : 'Veille nocturne (hors 06h–18h)'
    };
  }

  function verifierFraicheurSync(isoDate, dateRef) {
    if (!isoDate) return { etat: 'inconnu', ok: false, libelle: 'Jamais synchronisé' };
    var t = new Date(isoDate).getTime();
    var ref = (dateRef instanceof Date ? dateRef : new Date()).getTime();
    if (!isFinite(t)) return { etat: 'inconnu', ok: false, libelle: 'Date de sync invalide' };
    var min = Math.max(0, Math.round((ref - t) / 60000));
    if (min <= 5) return { etat: 'frais', ok: true, libelle: 'Frais (' + min + ' min)' };
    if (min <= 30) return { etat: 'a_rafraichir', ok: true, libelle: 'À rafraîchir (' + min + ' min)' };
    return { etat: 'perime', ok: false, libelle: 'Ancien (' + min + ' min) — actualisez' };
  }

  function verifierCoherenceContrat(contrat) {
    if (!contrat || contrat._erreur) {
      return { ok: false, schema: '', version: '', raison: 'Contrat serveur inaccessible (vérifiez la connexion ou la migration 030).' };
    }
    var sch = String(contrat.schema || '');
    var ver = String(contrat.version || '');
    if (!sch || sch < '030') {
      return { ok: false, schema: sch, version: ver, raison: 'Schéma serveur ' + (sch || 'inconnu') + ' inférieur à 030 : exécutez la migration 030.' };
    }
    if (ver && ver !== '3.2.5') {
      return { ok: false, schema: sch, version: ver, raison: 'Version serveur (' + ver + ') différente du socle local (3.2.5) : actualisez l’application.' };
    }
    return { ok: true, schema: sch, version: ver || '3.2.5', raison: '' };
  }

  function verifierIntegriteVente(charge) {
    if (!charge || typeof charge !== 'object') {
      return { ok: false, raison: 'Données de vente vides.' };
    }
    if (!charge.idempotency_key) {
      return { ok: false, raison: 'Clé d’idempotence manquante.' };
    }
    if (charge.total != null && Number(charge.total) < 0) {
      return { ok: false, raison: 'Total négatif interdit.' };
    }
    if (Array.isArray(charge.lignes)) {
      if (charge.lignes.length === 0) return { ok: false, raison: 'Une vente doit contenir au moins une ligne.' };
      for (var i = 0; i < charge.lignes.length; i++) {
        var ln = charge.lignes[i] || {};
        if (ln.quantite != null && Number(ln.quantite) <= 0) return { ok: false, raison: 'Quantité invalide (≤ 0).' };
        if (ln.remise != null && Number(ln.remise) < 0) return { ok: false, raison: 'Remise négative interdite.' };
      }
    }
    return { ok: true, raison: '' };
  }

  /* Purge uniquement le cache catalogue (rv-cache-*) pour forcer la lecture serveur,
     SANS JAMAIS effacer la file des ventes hors-ligne (rv-file-envoi-v1). */
  function purgerCacheCatalogueNavigateur() {
    var nb = 0;
    try {
      var ls = root.localStorage;
      if (!ls) return 0;
      var cles = [];
      for (var i = 0; i < ls.length; i++) cles.push(ls.key(i));
      cles.forEach(function (k) {
        if (k && k.indexOf('rv-cache-') === 0) { ls.removeItem(k); nb++; }
      });
    } catch (e) { /* stockage indisponible */ }
    return nb;
  }

  function migrerStockageNavigateur() {
    try {
      var ls = root.localStorage;
      if (!ls) return { migre: false, empreinte: EMPREINTE };
      var prec = ls.getItem('socle.empreinte') || '';
      if (prec !== EMPREINTE) {
        purgerCacheCatalogueNavigateur();
        ls.setItem('socle.empreinte', EMPREINTE);
        ls.setItem('socle.maj_le', new Date().toISOString());
        return { migre: true, precedente: prec, empreinte: EMPREINTE };
      }
      return { migre: false, empreinte: EMPREINTE };
    } catch (e) {
      return { migre: false, empreinte: EMPREINTE };
    }
  }
  migrerStockageNavigateur();

  /* Bus léger de synchronisation inter-onglets (Liaison, Demandes, Messages, Stock). */
  var CANAL_SYNC = 'socle-dev31-sync';
  var canalBc = null;
  try {
    if (typeof root.BroadcastChannel === 'function') canalBc = new root.BroadcastChannel(CANAL_SYNC);
  } catch (e) { canalBc = null; }

  function diffuserEvenementSync(type, detail) {
    var msg = { type: String(type || 'sync'), detail: detail || {}, date: new Date().toISOString() };
    try {
      if (canalBc) canalBc.postMessage(msg);
      if (root.dispatchEvent && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('socle:sync', { detail: msg }));
      }
    } catch (e) { /* silencieux */ }
  }

  function surEvenementSync(cb) {
    if (typeof cb !== 'function') return function () {};
    var hBc = function (ev) { cb(ev && ev.data ? ev.data : {}); };
    var hDom = function (ev) { cb(ev && ev.detail ? ev.detail : {}); };
    try {
      if (canalBc) canalBc.addEventListener('message', hBc);
      if (root.addEventListener) root.addEventListener('socle:sync', hDom);
    } catch (e) { /* silencieux */ }
    return function () {
      try {
        if (canalBc) canalBc.removeEventListener('message', hBc);
        if (root.removeEventListener) root.removeEventListener('socle:sync', hDom);
      } catch (e) { /* silencieux */ }
    };
  }


  function detecterProfilAppareil() {
    var ua = (root.navigator && root.navigator.userAgent) ? String(root.navigator.userAgent) : '';
    var w = Number(root.innerWidth || (root.document && root.document.documentElement && root.document.documentElement.clientWidth) || 1024);
    var tactile = !!(root.navigator && (root.navigator.maxTouchPoints > 0 || 'ontouchstart' in root));
    var estAndroid = /Android/i.test(ua);
    var estTablette = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (estAndroid && !/Mobile/i.test(ua)) || (tactile && w >= 680 && w <= 1100);
    var estMobile = !estTablette && (estAndroid || /iPhone|iPod|Mobile/i.test(ua) || w < 680);
    var type = estTablette ? 'tablette' : (estMobile ? 'android' : 'ordinateur');
    var classe = type === 'android' ? 'app-mobile' : (type === 'tablette' ? 'app-tablette' : 'app-bureau');
    var libelle = type === 'android' ? 'Android / Téléphone (tactile)' : (type === 'tablette' ? 'Tablette (tactile large)' : 'Ordinateur (bureau)');
    return { type: type, tactile: tactile || estMobile || estTablette, largeur: w, classe: classe, libelle: libelle };
  }

  function appliquerAdaptationAppareil() {
    try {
      var doc = root.document;
      if (!doc || !doc.documentElement) return detecterProfilAppareil();
      var prof = detecterProfilAppareil();
      var de = doc.documentElement;
      de.classList.remove('app-mobile', 'app-tablette', 'app-bureau');
      de.classList.add(prof.classe);
      de.setAttribute('data-appareil', prof.type);
      if (!doc.getElementById('socle-adapt-css')) {
        var st = doc.createElement('style');
        st.id = 'socle-adapt-css';
        st.textContent = [
          '.app-mobile button, .app-mobile input, .app-mobile select, .app-tablette button, .app-tablette input, .app-tablette select { min-height: 42px; }',
          '.app-mobile input[type="checkbox"], .app-tablette input[type="checkbox"] { min-height: 22px; width: 22px; height: 22px; }',
          '.app-bureau .p323-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }',
          '.app-tablette .p323-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }'
        ].join('\n');
        if (doc.head) doc.head.appendChild(st);
      }
      return prof;
    } catch (e) {
      return detecterProfilAppareil();
    }
  }

  function verifierModeJourNuit(dateRef) {
    var d = dateRef instanceof Date ? dateRef : new Date();
    var h = d.getHours();
    var heureJour = h >= 6 && h < 18;
    var attr = '';
    try {
      if (root.document && root.document.documentElement) {
        attr = root.document.documentElement.getAttribute('data-theme') || root.document.documentElement.getAttribute('data-th') || '';
      }
    } catch (e) { /* sans DOM */ }
    var sysDark = false;
    try {
      if (root.matchMedia) sysDark = !!root.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) { /* sans matchMedia */ }
    var mode = (attr === 'dark') ? 'nuit' : (attr === 'light' ? 'jour' : (heureJour && !sysDark ? 'jour' : (!heureJour ? 'nuit' : 'jour')));
    var coherent = (attr === 'dark' && !heureJour) || (attr === 'light' && heureJour) || !attr || attr === 'auto';
    return {
      mode: mode,
      heure: h,
      heureJour: heureJour,
      attribut: attr || 'auto',
      coherent: coherent,
      libelle: (mode === 'jour' ? '☀️ Mode Jour' : '🌙 Mode Nuit') + (attr && attr !== 'auto' ? ' (manuel)' : ' (auto ' + (heureJour ? '06h–18h' : '18h–06h') + ')')
    };
  }

  appliquerAdaptationAppareil();
  try {
    if (root.addEventListener) root.addEventListener('resize', appliquerAdaptationAppareil);
  } catch (e) { /* sans DOM */ }


  var KEY_BOUTIQUE_CATALOGUE = 'socle_dev31_boutique_catalogue';
  var KEY_BOUTIQUE_STOCK = 'socle_dev31_boutique_stock';
  var KEY_BOUTIQUE_SOLD = 'socle_dev31_boutique_sold';

  function extrairePrixP1N1(p) {
    if (!p) return 0;
    if (Array.isArray(p.prices)) {
      var row = [2, 1, 0].map(function (c) { return p.prices[c]; }).find(function (x) {
        return Array.isArray(x) && x.some(function (v) { return Number(v) > 0; });
      });
      if (row) {
        var p1 = Number(row[0] || 0);
        if (p1 > 0) return p1;
        var firstPos = row.find(function (v) { return Number(v) > 0; });
        if (firstPos) return Number(firstPos);
      }
    }
    return Number(p.prixP1 || p.prix_p1 || p.price || p.unit_price || 0);
  }

  function publierCatalogueBoutique(state) {
    if (!state || !Array.isArray(state.products)) return [];
    var soldByPid = {};
    var soldByName = {};
    (state.invoices || []).forEach(function (iv) {
      if (!iv || iv.deleted || iv.status === 'annulee' || iv.status === 'brouillon') return;
      (iv.lines || []).forEach(function (ln) {
        if (!ln) return;
        var q = Math.max(0, Number(ln.qty || ln.q || 0));
        if (!q) return;
        if (ln.pid != null) soldByPid[String(ln.pid)] = (soldByPid[String(ln.pid)] || 0) + q;
        var nm = String(ln.name || ln.nom || '').trim().toLowerCase();
        if (nm) soldByName[nm] = (soldByName[nm] || 0) + q;
      });
    });

    var stockMap = {};
    var soldMap = {};
    var items = state.products.map(function (p, idx) {
      var id = p.id != null ? String(p.id) : ('n1_' + (idx + 1));
      var nom = String(p.name || p.nom || 'Produit').trim();
      var nmKey = nom.toLowerCase();
      var stock = Math.max(0, Number(p.stock || 0));
      var minStock = Math.max(0, Number(p.minStock || 0));
      var prixP1 = extrairePrixP1N1(p);
      var prodSalesQty = Array.isArray(p.sales)
        ? p.sales.reduce(function (a, s) { return a + Math.max(0, Number((s && (s.qty || s.q)) || 0)); }, 0)
        : 0;
      var invQty = Math.max(soldByPid[id] || 0, soldByName[nmKey] || 0);
      var soldQty = Math.max(invQty, prodSalesQty);

      stockMap[id] = stock;
      if (nmKey) stockMap[nmKey] = stock;
      soldMap[id] = soldQty;
      if (nmKey) soldMap[nmKey] = soldQty;

      return {
        id: id,
        nom: nom,
        unit: String(p.unit || 'pièce'),
        categorie: String(p.cls || p.category || 'Catalogue'),
        stock: stock,
        minStock: minStock,
        prixP1: prixP1,
        soldQty: soldQty,
        updatedAt: Date.now()
      };
    });

    try {
      localStorage.setItem(KEY_BOUTIQUE_CATALOGUE, JSON.stringify(items));
      localStorage.setItem(KEY_BOUTIQUE_STOCK, JSON.stringify(stockMap));
      localStorage.setItem(KEY_BOUTIQUE_SOLD, JSON.stringify(soldMap));
    } catch (e) {}
    diffuserEvenementSync('boutique_catalogue_sync', { count: items.length, at: Date.now() });
    return items;
  }

  function lireCatalogueBoutique() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_BOUTIQUE_CATALOGUE) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (e) {}
    try {
      var direct = JSON.parse(localStorage.getItem('mkt15_v1') || 'null');
      if (direct && Array.isArray(direct.products) && direct.products.length) {
        return publierCatalogueBoutique(direct);
      }
    } catch (e) {}
    return [];
  }


  /* === Synchronisation réelle Supabase (Migration 031) — localStorage = cache hors-ligne uniquement === */
  function synchroniserParametresDepuisSupabase(rpcCaller, workspaceId) {
    if (typeof rpcCaller !== 'function' || !workspaceId) return Promise.resolve(null);
    return Promise.resolve(rpcCaller('get_network_shared_settings', { p_workspace: workspaceId })).then(function (data) {
      if (!data || typeof data !== 'object') return null;
      if (data.modele_facture && typeof data.modele_facture === 'object' && Object.keys(data.modele_facture).length) {
        sauverModeleFacture(data.modele_facture);
      }
      if (data.lecture_code && typeof data.lecture_code === 'object' && Object.keys(data.lecture_code).length) {
        sauverReglagesLecture(data.lecture_code);
      }
      if (data.langue_defaut && I18N && I18N[data.langue_defaut]) {
        try { root.localStorage && root.localStorage.setItem('socle_dev31_lang', data.langue_defaut); } catch (e) {}
      }
      diffuserEvenementSync('parametres_reseau_sync', { at: Date.now() });
      return data;
    }).catch(function () { return null; });
  }

  function publierParametresVersSupabase(rpcCaller, workspaceId, payload) {
    if (typeof rpcCaller !== 'function' || !workspaceId) return Promise.resolve(null);
    var body = {
      p_workspace: workspaceId,
      p_payload: Object.assign({
        modele_facture: lireModeleFacture(),
        lecture_code: lireReglagesLecture()
      }, payload || {})
    };
    return Promise.resolve(rpcCaller('owner_set_network_shared_settings', body)).then(function (data) {
      diffuserEvenementSync('parametres_reseau_sync', { at: Date.now(), source: 'N1' });
      return data;
    });
  }

  function forcerMiseAJourPWA() {
    try {
      purgerCacheCatalogueNavigateur();
      var nav = root.navigator;
      if (nav && nav.serviceWorker && nav.serviceWorker.getRegistrations) {
        return nav.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all((regs || []).map(function (r) { return r.update().catch(function () { return null; }); }));
        }).then(function () {
          if (root.location && root.location.reload) root.location.reload();
        });
      }
      if (root.location && root.location.reload) root.location.reload();
    } catch (e) {
      if (root.location && root.location.reload) root.location.reload();
    }
    return Promise.resolve();
  }

  function activerAlerteMiseAJourSW() {
    try {
      var nav = root.navigator;
      var doc = root.document;
      if (!nav || !nav.serviceWorker || !doc) return;
      var dejaVu = !!nav.serviceWorker.controller;
      nav.serviceWorker.addEventListener('controllerchange', function () {
        if (!dejaVu) { dejaVu = true; return; }
        if (doc.getElementById('socle-maj-banner')) return;
        var b = doc.createElement('div');
        b.id = 'socle-maj-banner';
        b.setAttribute('role', 'status');
        b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:14px;z-index:9999;background:#1d6b45;color:#fff;padding:10px 14px;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);font:500 14px/1.35 system-ui,sans-serif';
        b.innerHTML = '<span>Nouvelle mise à jour prête (V3.2.5).</span><button type="button" style="background:#fff;color:#1d6b45;border:0;border-radius:7px;padding:6px 12px;font-weight:700;cursor:pointer">Actualiser</button>';
        b.querySelector('button').addEventListener('click', function () { root.location.reload(); });
        if (doc.body) doc.body.appendChild(b);
      });
    } catch (e) { /* environnement sans DOM complet */ }
  }
  activerAlerteMiseAJourSW();


  var I18N = Object.freeze({
    fr: Object.freeze({
      accueil: 'Accueil', tableauBord: 'Tableau de bord', liaison: 'Liaison réseau', monLien: 'Mon lien avec le centre',
      vendre: 'Vendre · factures', devis: 'Devis', rapports: 'Rapports',
      stock: 'Catalogue & stock', scanner: 'Scanner un produit',
      clients: 'Clients & créances', segments: 'Segments & fusion',
      terrain: 'Objectifs, caisse & tournée',
      prix: 'Prix P1–P4', demandes: 'Demandes & messages', vendeurs: 'Vendeurs', appareils: 'Appareils',
      equipe: 'Équipe', messages: 'Messages', profils: 'Profils', monProfil: 'Mon profil',
      autorisations: 'Autorisations & appareils', reglages: 'Paramètres & préférences',
      donnees: 'Mes données (exports, sauvegarde)', application: 'Application & aide',
      grpPilotage: '01 · Pilotage', grpVendre: '02 · Vendre', grpProduits: '03 · Produits',
      grpClients: '04 · Clients', grpTerrain: '05 · Terrain', grpEspace: '06 · Mon espace',
      verrouiller: 'Verrouiller', deconnecter: 'Se déconnecter', fermer: 'Fermer', plus: 'Plus',
      actualiser: 'Actualiser', rafraichirPull: 'Tirer vers le bas pour actualiser',
      majPrete: 'Nouvelle mise à jour prête (V3.2.5).',
      codes: 'Studio QR Code & Codes-barres', messagerie: 'Messagerie Équipe Pro',
      groupe: 'Groupe équipe', nonLus: 'Non lus', enLigne: 'En ligne', tous: 'Tous',
      modeJour: 'Mode Jour', modeNuit: 'Mode Nuit', langue: 'Langue',
      publierCoches: 'Publier les prix cochés (Vendeurs N°1–N°5)',
      enregistrer: 'Enregistrer', annuler: 'Annuler', rechercher: 'Rechercher', envoyer: 'Envoyer'
    }),
    mg: Object.freeze({
      accueil: 'Fandraisana', tableauBord: 'Tabilao fandraisana', liaison: 'Fifandraisana tambajotra', monLien: 'Ny fifandraisako amin’ny foibe',
      vendre: 'Mivarotra · faktiora', devis: 'Tolotra vidiny', rapports: 'Tatitra',
      stock: 'Katalaogy & tahiry', scanner: 'Hizaha kaody vokatra',
      clients: 'Mpanjifa & trosa', segments: 'Sokajy & fanakambanana',
      terrain: 'Tanjona, kesy & dia',
      prix: 'Vidiny P1–P4', demandes: 'Fangatahana & hafatra', vendeurs: 'Mpivarotra', appareils: 'Fitaovana',
      equipe: 'Ekipa', messages: 'Hafatra', profils: 'Mombamomba', monProfil: 'Ny mombamomba ahy',
      autorisations: 'Alalana & fitaovana', reglages: 'Fandrindrana & safidy',
      donnees: 'Ny angon-drakitra (fanondranana, tahiry)', application: 'Rindranasa & fanampiana',
      grpPilotage: '01 · Fitantanana', grpVendre: '02 · Fivarotana', grpProduits: '03 · Vokatra',
      grpClients: '04 · Mpanjifa', grpTerrain: '05 · Saha', grpEspace: '06 · Ny toerako',
      verrouiller: 'Hidio', deconnecter: 'Hivoaka', fermer: 'Hidio', plus: 'Hafa',
      actualiser: 'Havaozina', rafraichirPull: 'Tariho midina hanavao',
      majPrete: 'Misy fanavaozana vaovao vonona (V3.2.5).',
      codes: 'Studio Kaody QR & Kaody bara', messagerie: 'Hafatra Ekipa Matihanina',
      groupe: 'Vondrona ekipa', nonLus: 'Tsy mbola voavaky', enLigne: 'Mavitrika', tous: 'Rehetra',
      modeJour: 'Maody Atoandro', modeNuit: 'Maody Alina', langue: 'Fiteny',
      publierCoches: 'Avoahy ny vidiny voamarika (Mpivarotra N°1–N°5)',
      enregistrer: 'Tehirizo', annuler: 'Ajanona', rechercher: 'Hikaroka', envoyer: 'Alefaso'
    }),
    en: Object.freeze({
      accueil: 'Home', tableauBord: 'Dashboard', liaison: 'Network Link', monLien: 'My link with HQ',
      vendre: 'Sell · Invoices', devis: 'Quotes', rapports: 'Reports',
      stock: 'Catalog & Stock', scanner: 'Scan a product',
      clients: 'Customers & Receivables', segments: 'Segments & Merge',
      terrain: 'Targets, Till & Route',
      prix: 'Prices P1–P4', demandes: 'Requests & Messages', vendeurs: 'Sellers', appareils: 'Devices',
      equipe: 'Team', messages: 'Messages', profils: 'Profiles', monProfil: 'My Profile',
      autorisations: 'Permissions & Devices', reglages: 'Settings & Preferences',
      donnees: 'My Data (Exports, Backup)', application: 'App & Help',
      grpPilotage: '01 · Control', grpVendre: '02 · Selling', grpProduits: '03 · Products',
      grpClients: '04 · Customers', grpTerrain: '05 · Field', grpEspace: '06 · My Space',
      verrouiller: 'Lock', deconnecter: 'Sign out', fermer: 'Close', plus: 'More',
      actualiser: 'Refresh', rafraichirPull: 'Pull down to refresh',
      majPrete: 'New update ready (V3.2.5).',
      codes: 'QR Code & Barcode Studio', messagerie: 'Pro Team Messaging',
      groupe: 'Team Group', nonLus: 'Unread', enLigne: 'Online', tous: 'All',
      modeJour: 'Day Mode', modeNuit: 'Night Mode', langue: 'Language',
      publierCoches: 'Publish checked prices (Sellers #1–#5)',
      enregistrer: 'Save', annuler: 'Cancel', rechercher: 'Search', envoyer: 'Send'
    })
  });

  function tr(cle, lang) {
    var l = (lang || 'fr').toLowerCase();
    if (!I18N[l]) l = 'fr';
    return (I18N[l] && I18N[l][cle]) || (I18N.fr && I18N.fr[cle]) || cle;
  }


  var MODELE_FACTURE_DEFAUT = Object.freeze({
    name: 'Mon Entreprise',
    slogan: '',
    logo: 'ME',
    logoImg: '',
    addr: '',
    phone: '',
    email: '',
    nif: '',
    stat: '',
    rcs: '',
    color: '#0D6B4F',
    format: 'A4',
    title: 'FACTURE',
    prefix: 'FAC',
    echDays: 15,
    cur: 'MGA',
    tvaLabel: 'TVA',
    showTva: true,
    showRemise: true,
    showStamp: true,
    showPayments: true,
    showWords: true,
    showSign: true,
    payInfo: 'Espèces · Mobile Money (MVola, Orange Money, Airtel Money) · Virement',
    conditions: 'Règlement à réception ou selon l’échéance indiquée.',
    footer: 'Merci pour votre confiance.'
  });

  function lireModeleFacture(override) {
    var base = {};
    Object.keys(MODELE_FACTURE_DEFAUT).forEach(function (k) { base[k] = MODELE_FACTURE_DEFAUT[k]; });
    try {
      var s = root.localStorage;
      var brut = s && s.getItem('socle_dev31_modele_facture');
      if (brut) {
        var parsed = JSON.parse(brut);
        if (parsed && typeof parsed === 'object') {
          Object.keys(MODELE_FACTURE_DEFAUT).forEach(function (k) {
            if (parsed[k] !== undefined && parsed[k] !== null) base[k] = parsed[k];
          });
        }
      }
    } catch (e) {}
    if (override && typeof override === 'object') {
      if (override.entreprise_nom && (!base.name || base.name === 'Mon Entreprise')) base.name = override.entreprise_nom;
      if (override.entreprise_contact && !base.phone && !base.addr) base.addr = override.entreprise_contact;
      Object.keys(MODELE_FACTURE_DEFAUT).forEach(function (k) {
        if (override[k] !== undefined && override[k] !== null && override[k] !== '') base[k] = override[k];
      });
    }
    return base;
  }

  function sauverModeleFacture(cfg) {
    var cur = lireModeleFacture();
    if (cfg && typeof cfg === 'object') {
      Object.keys(MODELE_FACTURE_DEFAUT).forEach(function (k) {
        if (cfg[k] !== undefined && cfg[k] !== null) cur[k] = cfg[k];
      });
    }
    try {
      if (root.localStorage) root.localStorage.setItem('socle_dev31_modele_facture', JSON.stringify(cur));
    } catch (e) {}
    diffuserEvenementSync('modele_facture', { name: cur.name, format: cur.format, prefix: cur.prefix });
    return cur;
  }

  function montantEnLettres(n, devise) {
    var v = Math.round(Math.abs(Number(n) || 0));
    var dev = devise === 'EUR' ? 'euros' : devise === 'USD' ? 'dollars' : 'ariary';
    if (v === 0) return 'zéro ' + dev;
    var u = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
    var d = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
    function c999(x) {
      var out = [];
      var c = Math.floor(x / 100), r = x % 100;
      if (c === 1) out.push('cent');
      else if (c > 1) out.push(u[c] + ' cent' + (r === 0 ? 's' : ''));
      if (r < 20) { if (r > 0) out.push(u[r]); }
      else {
        var d1 = Math.floor(r / 10), u1 = r % 10;
        if (d1 === 7 || d1 === 9) {
          out.push(d[d1] + (u1 === 1 && d1 === 7 ? ' et ' : '-') + u[10 + u1]);
        } else {
          if (u1 === 0) out.push(d[d1] + (d1 === 8 ? 's' : ''));
          else if (u1 === 1 && d1 < 8) out.push(d[d1] + ' et un');
          else out.push(d[d1] + '-' + u[u1]);
        }
      }
      return out.join(' ');
    }
    var parts = [];
    var ml = Math.floor(v / 1000000), m = Math.floor((v % 1000000) / 1000), r = v % 1000;
    if (ml > 0) parts.push(c999(ml) + ' million' + (ml > 1 ? 's' : ''));
    if (m === 1) parts.push('mille');
    else if (m > 1) parts.push(c999(m) + ' mille');
    if (r > 0) parts.push(c999(r));
    return parts.join(' ').replace(/\s+/g, ' ').trim() + ' ' + dev;
  }


  var LECTURE_CODE_DEFAUT = Object.freeze({
    formats: Object.freeze(['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']),
    bip: true,
    garderQuantite: false,
    quantiteDefaut: 1,
    antiDoublonMs: 1500,
    intervalMs: 350,
    facingMode: 'environment',
    cameraId: '',
    prefixeQr: 'MA2P:'
  });

  function lireReglagesLecture() {
    var out = {
      formats: LECTURE_CODE_DEFAUT.formats.slice(),
      bip: LECTURE_CODE_DEFAUT.bip,
      garderQuantite: LECTURE_CODE_DEFAUT.garderQuantite,
      quantiteDefaut: LECTURE_CODE_DEFAUT.quantiteDefaut,
      antiDoublonMs: LECTURE_CODE_DEFAUT.antiDoublonMs,
      intervalMs: LECTURE_CODE_DEFAUT.intervalMs,
      facingMode: LECTURE_CODE_DEFAUT.facingMode,
      cameraId: LECTURE_CODE_DEFAUT.cameraId,
      prefixeQr: LECTURE_CODE_DEFAUT.prefixeQr
    };
    try {
      var s = root.localStorage;
      if (!s) return out;
      var brut = s.getItem('socle_dev31_lecture_code');
      if (brut) {
        var p = JSON.parse(brut);
        if (p && typeof p === 'object') {
          if (typeof p.bip === 'boolean') out.bip = p.bip;
          if (typeof p.garderQuantite === 'boolean') out.garderQuantite = p.garderQuantite;
          if (Number(p.quantiteDefaut) >= 1 && Number(p.quantiteDefaut) <= 999) out.quantiteDefaut = Math.round(Number(p.quantiteDefaut));
          if (typeof p.cameraId === 'string') out.cameraId = p.cameraId;
        }
      } else {
        var rb = s.getItem('rv.scan.bip'), rg = s.getItem('rv.scan.garder');
        if (rb !== null) out.bip = rb === '1';
        if (rg !== null) out.garderQuantite = rg === '1';
      }
    } catch (e) {}
    return out;
  }

  function sauverReglagesLecture(patch) {
    var cur = lireReglagesLecture();
    if (patch && typeof patch === 'object') {
      if (typeof patch.bip === 'boolean') cur.bip = patch.bip;
      if (typeof patch.garderQuantite === 'boolean') cur.garderQuantite = patch.garderQuantite;
      if (Number(patch.quantiteDefaut) >= 1 && Number(patch.quantiteDefaut) <= 999) cur.quantiteDefaut = Math.round(Number(patch.quantiteDefaut));
      if (typeof patch.cameraId === 'string') cur.cameraId = patch.cameraId;
    }
    try {
      if (root.localStorage) {
        root.localStorage.setItem('socle_dev31_lecture_code', JSON.stringify(cur));
        root.localStorage.setItem('rv.scan.bip', cur.bip ? '1' : '0');
        root.localStorage.setItem('rv.scan.garder', cur.garderQuantite ? '1' : '0');
      }
    } catch (e) {}
    diffuserEvenementSync('lecture_code', { bip: cur.bip, garderQuantite: cur.garderQuantite, quantiteDefaut: cur.quantiteDefaut });
    return cur;
  }

  function creerDetecteurCodes() {
    if (typeof root.BarcodeDetector === 'undefined') return Promise.resolve(null);
    var wanted = LECTURE_CODE_DEFAUT.formats.slice();
    if (typeof root.BarcodeDetector.getSupportedFormats === 'function') {
      return root.BarcodeDetector.getSupportedFormats().then(function (supported) {
        var fmts = wanted.filter(function (f) { return supported.indexOf(f) !== -1; });
        if (!fmts.length) return null;
        return new root.BarcodeDetector({ formats: fmts });
      }).catch(function () {
        try { return new root.BarcodeDetector({ formats: ['code_128', 'qr_code'] }); } catch (e) { return null; }
      });
    }
    try { return Promise.resolve(new root.BarcodeDetector({ formats: wanted })); }
    catch (e) {
      try { return Promise.resolve(new root.BarcodeDetector({ formats: ['code_128', 'qr_code'] })); } catch (e2) { return Promise.resolve(null); }
    }
  }

  root.SOCLE_FEDERATEUR = Object.freeze({
    version: '3.2.5',
    revision: 10,
    schemaRequis: '030',
    syncContract: '3.2',
    empreinte: EMPREINTE,
    reseauOfficiel: Object.freeze({
      url: 'https://dyjnkmpqxmcdelhgtllx.supabase.co',
      clePublique: 'sb_publishable_g5oBiucWle7hdUB3_SJUlw_fVgpricu'
    }),
    limites: LIMITES,
    reglesOr: Object.freeze([
      Object.freeze({ id: 'R1', titre: 'Souveraineté du Centre', regle: 'Seul le Logiciel N°1 crée, modifie ou publie un prix (P1–P4), un produit, un stock ou un compte. Le Logiciel N°2 demande et exécute, jamais l’inverse.' }),
      Object.freeze({ id: 'R2', titre: 'Vérité Serveur', regle: 'Aucune remise ni total calculé côté client ne fait foi ; le serveur recalcule les montants et attribue les numéros de facture.' }),
      Object.freeze({ id: 'R3', titre: 'Zéro Perte Terrain', regle: 'Toute vente validée hors-ligne est conservée localement avec clé d’idempotence et rejouée dans l’ordre au retour du réseau, même en cas de conflit de stock.' }),
      Object.freeze({ id: 'R4', titre: 'Séparation Démo / Réel', regle: 'Aucune donnée réelle ne transite sans bascule explicite du propriétaire et validation de l’Audit Pré-Production (0 produit démo 029, rotation des accès test).' }),
      Object.freeze({ id: 'R5', titre: 'Minimalisme & Confidentialité', regle: 'Seul le prénom et le numéro sont visibles entre vendeurs ; le code PIN et les clés secrètes ne traversent jamais le réseau.' })
    ]),
    restrictions: Object.freeze([
      Object.freeze({ id: 'S1', titre: 'Prix verrouillés sur le terrain', regle: 'Aucune création ni modification de prix P1–P4 depuis le Logiciel N°2.' }),
      Object.freeze({ id: 'S2', titre: 'Zéro clé secrète côté client', regle: 'Toute clé privée serveur est rejetée immédiatement par le navigateur.' }),
      Object.freeze({ id: 'S3', titre: 'Pare-feu RPC terrain', regle: 'Les fonctions owner_*, *_prix* et delete_* sont bloquées sur N°2 avant tout appel réseau.' }),
      Object.freeze({ id: 'S4', titre: 'Contexte chiffré obligatoire', regle: 'Le PIN à 6 chiffres et le coffre .vnd2 exigent HTTPS ou localhost/127.0.0.1.' }),
      Object.freeze({ id: 'S5', titre: 'Quota anti-saturation', regle: 'Maximum 5 demandes en attente simultanées par vendeur pour garder la boîte de réception fluide.' }),
      Object.freeze({ id: 'S6', titre: 'File hors-ligne non bloquante', regle: 'Un conflit de stock isole la vente concernée sans jamais bloquer les ventes suivantes.' })
    ]),
    produitsDemo029: Object.freeze(PRODUITS_DEMO_029),
    estCleSecrete: estCleSecrete,
    validerConfigReseau: validerConfigReseau,
    estRpcInterditeTerrain: estRpcInterditeTerrain,
    verifierContexteCrypto: verifierContexteCrypto,
    estProduitDemo: estProduitDemo,
    peutEnvoyerDemande: peutEnvoyerDemande,
    controlerPlafondRemise: controlerPlafondRemise,
    etatFenetreSync: etatFenetreSync,
    verifierFraicheurSync: verifierFraicheurSync,
    verifierCoherenceContrat: verifierCoherenceContrat,
    verifierIntegriteVente: verifierIntegriteVente,
    purgerCacheCatalogueNavigateur: purgerCacheCatalogueNavigateur,
    migrerStockageNavigateur: migrerStockageNavigateur,
    diffuserEvenementSync: diffuserEvenementSync,
    surEvenementSync: surEvenementSync,
    detecterProfilAppareil: detecterProfilAppareil,
    appliquerAdaptationAppareil: appliquerAdaptationAppareil,
    verifierModeJourNuit: verifierModeJourNuit,
    i18n: I18N,
    tr: tr,
    modeleFactureDefaut: MODELE_FACTURE_DEFAUT,
    lireModeleFacture: lireModeleFacture,
    sauverModeleFacture: sauverModeleFacture,
    montantEnLettres: montantEnLettres,
    lectureCodeDefaut: LECTURE_CODE_DEFAUT,
    lireReglagesLecture: lireReglagesLecture,
    sauverReglagesLecture: sauverReglagesLecture,
    creerDetecteurCodes: creerDetecteurCodes,
    publierCatalogueBoutique: publierCatalogueBoutique,
    lireCatalogueBoutique: lireCatalogueBoutique,
    synchroniserParametresDepuisSupabase: synchroniserParametresDepuisSupabase,
    publierParametresVersSupabase: publierParametresVersSupabase,
    forcerMiseAJourPWA: forcerMiseAJourPWA
  });
})(typeof window !== 'undefined' ? window : globalThis);
