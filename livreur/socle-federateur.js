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

/* === DEV-56 : Connecteur Cloud Sync 041 (app_cloud_kv, fx_rates_live, cloud_sync_devices) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__cloud041) return;
  SF.__cloud041 = true;

  function detectType() {
    var w = window.innerWidth || 1024;
    var ua = (navigator.userAgent || '').toLowerCase();
    if (/android/.test(ua)) return w >= 768 ? 'tablette' : 'android';
    if (/iphone|ipad|ipod/.test(ua)) return /ipad/.test(ua) ? 'tablette' : 'ios';
    if (w < 680) return 'android';
    if (w < 1024) return 'tablette';
    return 'ordinateur';
  }

  SF.cloudKvGet = function (rpcFn, workspace, app, key, scope) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ found: false, value: null });
    return rpcFn('cloud_kv_get', { p_workspace: workspace, p_app: app || 'SHARED', p_key: key, p_scope: scope || 'USER' })
      .catch(function () { return { found: false, value: null }; });
  };

  SF.cloudKvSet = function (rpcFn, workspace, app, key, value, scope) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ ok: false });
    return rpcFn('cloud_kv_set', { p_workspace: workspace, p_app: app || 'SHARED', p_key: key, p_value: value, p_scope: scope || 'USER' })
      .catch(function () { return { ok: false }; });
  };

  SF.cloudKvList = function (rpcFn, workspace, app, scope) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({});
    return rpcFn('cloud_kv_list', { p_workspace: workspace, p_app: app || 'SHARED', p_scope: scope || 'USER' })
      .catch(function () { return {}; });
  };

  SF.cloudPublishFx = function (rpcFn, workspace, mgaRates, slotKey, slotLabel, source) {
    if (typeof rpcFn !== 'function' || !workspace || !mgaRates) return Promise.resolve({ ok: false });
    if (!(Number(mgaRates.EUR) > 0) || !(Number(mgaRates.USD) > 0)) return Promise.resolve({ ok: false });
    return rpcFn('owner_fx_rates_set', {
      p_workspace: workspace,
      p_mga_per_eur: Number(mgaRates.EUR),
      p_mga_per_usd: Number(mgaRates.USD),
      p_mga_per_cny: Number(mgaRates.CNY || 0),
      p_slot_key: String(slotKey || ''),
      p_slot_label: String(slotLabel || ''),
      p_source: String(source || 'open.er-api.com')
    }).catch(function () { return { ok: false }; });
  };

  SF.cloudFetchFxPublic = function (supabaseUrl, anonKey, workspace) {
    if (!supabaseUrl || !anonKey) return Promise.resolve({ found: false });
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    var body = workspace ? { p_workspace: workspace } : {};
    return fetch(String(supabaseUrl).replace(/\/+$/, '') + '/rest/v1/rpc/public_fx_rates_get', {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.ok ? r.json() : { found: false };
    }).catch(function () {
      if (timer) clearTimeout(timer);
      return { found: false };
    });
  };

  SF.cloudHeartbeat = function (rpcFn, workspace, app, appVersion) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ ok: false });
    var label = (detectType() + ' · ' + (navigator.platform || 'web')).slice(0, 120);
    return rpcFn('cloud_sync_heartbeat', {
      p_workspace: workspace,
      p_app: app || 'N1',
      p_device_label: label,
      p_device_type: detectType(),
      p_app_version: String(appVersion || 'DEV-56')
    }).catch(function () { return { ok: false }; });
  };
})();

/* === DEV-58 : Connecteur Bloc de Béton 043 (Outbox, Migration Lot Cloud, Registre & Audit) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__cloud043) return;
  SF.__cloud043 = true;

  SF.cloudBulkMigrate = function (rpcFn, workspace, app, entries, scope) {
    if (typeof rpcFn !== 'function' || !workspace || !entries || typeof entries !== 'object') {
      return Promise.resolve({ ok: false, migrated: 0, skipped: 0 });
    }
    return rpcFn('cloud_kv_bulk_migrate', {
      p_workspace: workspace,
      p_app: app || 'SHARED',
      p_entries: entries,
      p_scope: scope || 'USER'
    }).catch(function () { return { ok: false, migrated: 0, skipped: 0 }; });
  };

  SF.cloudSyncOutboxPush = function (rpcFn, workspace, app, eventType, idempotencyKey, payload) {
    if (typeof rpcFn !== 'function' || !workspace || !eventType || !idempotencyKey) {
      return Promise.resolve({ ok: false });
    }
    return rpcFn('sync_outbox_push', {
      p_workspace: workspace,
      p_app: app || 'SHARED',
      p_event_type: String(eventType),
      p_idempotency_key: String(idempotencyKey),
      p_payload: payload && typeof payload === 'object' ? payload : {}
    }).catch(function () { return { ok: false }; });
  };

  SF.cloudRegistryGet = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ modules: [] });
    return rpcFn('sync_registry_get', { p_workspace: workspace })
      .catch(function () { return { modules: [] }; });
  };

  SF.cloudBlocBetonCheck = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_bloc_beton_check_043', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-59 : Traductions indispensables (FR/MG/EN) + Migration auto localStorage → Cloud === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev59) return;
  SF.__dev59 = true;

  var EXT = Object.freeze({
  "fr": {
    "liaisonUnifiee": "Liaison unifiée",
    "liaisonN1N2": "N°1 ⇄ N°2 · Vendeurs",
    "liaisonN1N3": "N°1 ⇄ N°3 · Boutique",
    "liaisonN1N4": "N°1 ⇄ N°4 · Livreur",
    "boutiqueFil": "Communauté",
    "boutiqueCatalogue": "Catalogue",
    "boutiquePanier": "Panier",
    "boutiqueAvis": "Avis",
    "boutiqueApropos": "À propos",
    "commentaires": "Commentaires",
    "reactions": "Réactions",
    "reagir": "Réagir",
    "commenter": "Commenter",
    "ecrireCommentaire": "Écrire un commentaire…",
    "repondre": "Répondre",
    "voirPlus": "Voir plus",
    "ajouterAuPanier": "Ajouter au panier",
    "ruptureStock": "Rupture de stock",
    "enStock": "En stock",
    "vendus": "vendus",
    "populaire": "Populaire",
    "aucunCommentaire": "Aucun commentaire pour le moment",
    "aucuneReaction": "Aucune réaction pour le moment",
    "reglagesBoutique": "Réglages de la Boutique N°3",
    "mentionsLegales": "Mentions légales (NIF / STAT / RCS)",
    "zonesLivraison": "Zones de livraison",
    "ajouterZone": "Ajouter une zone",
    "supprimerZone": "Supprimer la zone",
    "fraisLivraison": "Frais de livraison",
    "paiementNote": "Instructions de paiement",
    "sauvegarderReglages": "Enregistrer les réglages",
    "reglagesEnregistres": "Réglages synchronisés sur les 4 logiciels",
    "livreurStatut": "Statut de livraison",
    "depot5050": "Dépôt 50/50",
    "acompte": "Acompte (50 %)",
    "soldeRestant": "Solde restant",
    "livraisonEnCours": "Livraison en cours",
    "livraisonEffectuee": "Livraison effectuée",
    "livraisonAnnulee": "Livraison annulée",
    "auditImmuable": "Journal d’audit immuable",
    "verifierPaiement": "Vérifier le paiement",
    "confirmerRemise": "Confirmer la remise",
    "transIdDuplique": "Référence Mobile Money déjà utilisée",
    "motifObligatoire": "Motif obligatoire",
    "syncDevisesAuto": "Synchro devises auto (08h00 & 16h00)",
    "prochaineSyncDevises": "Prochaine mise à jour des taux",
    "tauxMisAJour": "Taux de change mis à jour",
    "syncEnCours": "Synchronisation en cours…",
    "syncReussie": "Synchronisation réussie",
    "horsLigneFileAttente": "Hors ligne — mis en file sécurisée",
    "cloudSynchroOk": "Cloud synchronisé",
    "cloudMigrationLot": "Migration locale → Cloud",
    "cloudMigrationTerminee": "Migration cloud terminée",
    "cloudMigrerMaintenant": "Migrer vers le cloud",
    "blocBetonAudit": "Audit Bloc de Béton (043)",
    "blocBetonOk": "Bloc de béton : INTÈGRE & OK",
    "blocBetonVerifier": "Audit : éléments à vérifier",
    "tablesRls": "Tables protégées RLS",
    "journauxImmuables": "Journaux immuables",
    "chaineSha256": "Chaîne d’intégrité SHA-256",
    "chaineIntegre": "Chaîne intacte",
    "chaineBrisee": "Alerte : rupture détectée",
    "outboxEnAttente": "Événements en attente (outbox)",
    "appareilsConnectes": "Appareils synchronisés",
    "cleInvalide": "Clé de configuration invalide",
    "tailleMaxDepassee": "Taille maximale dépassée (64 Ko)",
    "quotaAtteint": "Quota de clés atteint (200)",
    "tropDeRequetes": "Trop de requêtes — réessayez plus tard",
    "versionObsolete": "Mise à jour requise pour ce logiciel",
    "securiteActive": "Sécurité renforcée active",
    "donneeCloudPrioritaire": "Les données du cloud sont prioritaires",
    "modeSombre": "Mode sombre"
  },
  "mg": {
    "liaisonUnifiee": "Fifandraisana mitambatra",
    "liaisonN1N2": "N°1 ⇄ N°2 · Mpivarotra",
    "liaisonN1N3": "N°1 ⇄ N°3 · Tranombarotra",
    "liaisonN1N4": "N°1 ⇄ N°4 · Mpanatitra",
    "boutiqueFil": "Fiaraha-monina",
    "boutiqueCatalogue": "Katalaogy",
    "boutiquePanier": "Harona",
    "boutiqueAvis": "Hevitra",
    "boutiqueApropos": "Momba anay",
    "commentaires": "Fanamarihana",
    "reactions": "Fihetseham-po",
    "reagir": "Hampiseho hevitra",
    "commenter": "Hanome fanamarihana",
    "ecrireCommentaire": "Manorata fanamarihana…",
    "repondre": "Mamaly",
    "voirPlus": "Hijery misimisy kokoa",
    "ajouterAuPanier": "Ampidirina ao anaty harona",
    "ruptureStock": "Lany tahiry",
    "enStock": "Misy tahiry",
    "vendus": "lafo",
    "populaire": "Malaza",
    "aucunCommentaire": "Tsy misy fanamarihana aloha",
    "aucuneReaction": "Tsy misy fihetseham-po aloha",
    "reglagesBoutique": "Fanamboarana Tranombarotra N°3",
    "mentionsLegales": "Antontan-taratasy ara-dalàna (NIF / STAT / RCS)",
    "zonesLivraison": "Faritra fanaterana",
    "ajouterZone": "Hanampy faritra",
    "supprimerZone": "Hamafa faritra",
    "fraisLivraison": "Saram-panaterana",
    "paiementNote": "Toromarika fandoavam-bola",
    "sauvegarderReglages": "Tehirizo ny fanamboarana",
    "reglagesEnregistres": "Voa-sync amin’ny rindranasa 4 ny fanamboarana",
    "livreurStatut": "Toetran’ny fanaterana",
    "depot5050": "Fandoavana 50/50",
    "acompte": "Volan-tsoroka (50 %)",
    "soldeRestant": "Sisa aloa",
    "livraisonEnCours": "Eo am-panaterana",
    "livraisonEffectuee": "Voatitra soa aman-tsara",
    "livraisonAnnulee": "Nofoanana ny fanaterana",
    "auditImmuable": "Diary fanamarinana tsy azo ovaina",
    "verifierPaiement": "Hamarino ny fandoavam-bola",
    "confirmerRemise": "Hamafiso ny fanolorana",
    "transIdDuplique": "Efa nampiasaina io kaody Mobile Money io",
    "motifObligatoire": "Antony tsy maintsy ampidirina",
    "syncDevisesAuto": "Fanavaozana sandam-bola (08h00 & 16h00)",
    "prochaineSyncDevises": "Fanavaozana sandam-bola manaraka",
    "tauxMisAJour": "Voaova ny sandam-bola",
    "syncEnCours": "Eo am-pampifanarahana…",
    "syncReussie": "Tontosa ny fampifanarahana",
    "horsLigneFileAttente": "Tsy misy internet — voatahiry anaty laharana azo antoka",
    "cloudSynchroOk": "Voa-sync amin’ny cloud",
    "cloudMigrationLot": "Famindrana eto an-toerana → Cloud",
    "cloudMigrationTerminee": "Vita ny famindrana amin’ny cloud",
    "cloudMigrerMaintenant": "Afindrao amin’ny cloud",
    "blocBetonAudit": "Fanamarinana Bloc de Béton (043)",
    "blocBetonOk": "Bloc de béton : MATANJAKA & OK",
    "blocBetonVerifier": "Fanamarinana : misy tokony hojerena",
    "tablesRls": "Tabilao voaaro RLS",
    "journauxImmuables": "Diary tsy azo ovaina",
    "chaineSha256": "Rohy fanamarinana SHA-256",
    "chaineIntegre": "Rohy tsy vaky",
    "chaineBrisee": "Fampitandremana : misy fahasimbana",
    "outboxEnAttente": "Hetsika miandry (outbox)",
    "appareilsConnectes": "Fitaovana mifandray",
    "cleInvalide": "Lakile fanamboarana tsy mety",
    "tailleMaxDepassee": "Nihoatra ny habe farany ambony (64 Ko)",
    "quotaAtteint": "Feno ny fetran’ny lakile (200)",
    "tropDeRequetes": "Be loatra ny fangatahana — andramo afaka kelikely",
    "versionObsolete": "Mila fanavaozana ity rindranasa ity",
    "securiteActive": "Fiarovana matanjaka mandeha",
    "donneeCloudPrioritaire": "Ny angona amin’ny cloud no lohalaharana",
    "modeSombre": "Maody maizina"
  },
  "en": {
    "liaisonUnifiee": "Unified Link",
    "liaisonN1N2": "N°1 ⇄ N°2 · Sellers",
    "liaisonN1N3": "N°1 ⇄ N°3 · Store",
    "liaisonN1N4": "N°1 ⇄ N°4 · Delivery",
    "boutiqueFil": "Community",
    "boutiqueCatalogue": "Catalog",
    "boutiquePanier": "Cart",
    "boutiqueAvis": "Reviews",
    "boutiqueApropos": "About",
    "commentaires": "Comments",
    "reactions": "Reactions",
    "reagir": "React",
    "commenter": "Comment",
    "ecrireCommentaire": "Write a comment…",
    "repondre": "Reply",
    "voirPlus": "See more",
    "ajouterAuPanier": "Add to cart",
    "ruptureStock": "Out of stock",
    "enStock": "In stock",
    "vendus": "sold",
    "populaire": "Popular",
    "aucunCommentaire": "No comments yet",
    "aucuneReaction": "No reactions yet",
    "reglagesBoutique": "Store N°3 Settings",
    "mentionsLegales": "Legal details (NIF / STAT / RCS)",
    "zonesLivraison": "Delivery zones",
    "ajouterZone": "Add zone",
    "supprimerZone": "Delete zone",
    "fraisLivraison": "Delivery fee",
    "paiementNote": "Payment instructions",
    "sauvegarderReglages": "Save settings",
    "reglagesEnregistres": "Settings synced across all 4 apps",
    "livreurStatut": "Delivery status",
    "depot5050": "50/50 Deposit",
    "acompte": "Deposit (50%)",
    "soldeRestant": "Remaining balance",
    "livraisonEnCours": "Out for delivery",
    "livraisonEffectuee": "Delivered",
    "livraisonAnnulee": "Delivery cancelled",
    "auditImmuable": "Immutable audit log",
    "verifierPaiement": "Verify payment",
    "confirmerRemise": "Confirm handover",
    "transIdDuplique": "Mobile Money reference already used",
    "motifObligatoire": "Reason required",
    "syncDevisesAuto": "Auto FX sync (08:00 & 16:00)",
    "prochaineSyncDevises": "Next exchange rate update",
    "tauxMisAJour": "Exchange rates updated",
    "syncEnCours": "Syncing…",
    "syncReussie": "Sync complete",
    "horsLigneFileAttente": "Offline — queued safely",
    "cloudSynchroOk": "Cloud synced",
    "cloudMigrationLot": "Local → Cloud migration",
    "cloudMigrationTerminee": "Cloud migration complete",
    "cloudMigrerMaintenant": "Migrate to cloud",
    "blocBetonAudit": "Bloc de Béton Audit (043)",
    "blocBetonOk": "Bloc de béton: INTACT & OK",
    "blocBetonVerifier": "Audit: items to review",
    "tablesRls": "RLS-protected tables",
    "journauxImmuables": "Immutable logs",
    "chaineSha256": "SHA-256 integrity chain",
    "chaineIntegre": "Chain intact",
    "chaineBrisee": "Alert: chain break detected",
    "outboxEnAttente": "Pending events (outbox)",
    "appareilsConnectes": "Synced devices",
    "cleInvalide": "Invalid configuration key",
    "tailleMaxDepassee": "Maximum size exceeded (64 KB)",
    "quotaAtteint": "Key quota reached (200)",
    "tropDeRequetes": "Too many requests — try again later",
    "versionObsolete": "Update required for this app",
    "securiteActive": "Enhanced security active",
    "donneeCloudPrioritaire": "Cloud data takes priority",
    "modeSombre": "Dark mode"
  }
});
  SF.i18nExt = EXT;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    if (!EXT[l] && !(SF.i18n && SF.i18n[l])) l = 'fr';
    return (EXT[l] && EXT[l][cle])
      || (SF.i18n && SF.i18n[l] && SF.i18n[l][cle])
      || (EXT.fr && EXT.fr[cle])
      || (SF.i18n && SF.i18n.fr && SF.i18n.fr[cle])
      || cle;
  };

  // Collecte sécurisée des clés localStorage non sensibles pour migration en lot vers app_cloud_kv
  var RE_SENSITIVE = /(^sb-|supabase|token|secret|password|passwd|auth|session|jwt|apikey|api_key|service_role|private)/i;
  var RE_VALID_KEY = /^[a-zA-Z0-9_.:-]{1,120}$/;

  SF.cloudCollectSafeLocal = function (maxKeys) {
    var entries = {};
    var count = 0;
    var limit = Math.min(Number(maxKeys) || 150, 180);
    if (typeof localStorage === 'undefined') return entries;
    try {
      for (var i = 0; i < localStorage.length && count < limit; i++) {
        var k = localStorage.key(i);
        if (!k || !RE_VALID_KEY.test(k) || RE_SENSITIVE.test(k)) continue;
        var raw = localStorage.getItem(k);
        if (raw == null || raw === '') continue;
        if (raw.length > 60000) continue; // Respect strict du plafond 64 Ko serveur (042)
        try {
          entries[k] = JSON.parse(raw);
        } catch (_) {
          entries[k] = raw;
        }
        count++;
      }
    } catch (_) {}
    return entries;
  };

  SF.cloudAutoMigrateLocal = function (rpcFn, workspace, app, opts) {
    opts = opts || {};
    if (typeof rpcFn !== 'function' || !workspace || typeof SF.cloudBulkMigrate !== 'function') {
      return Promise.resolve({ ok: false, skipped: true });
    }
    var flagKey = '__dev59_migrated_' + String(app || 'SHARED') + '_' + String(workspace).slice(0, 8);
    try {
      if (!opts.force && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(flagKey) === '1') {
        return Promise.resolve({ ok: true, alreadyDone: true, migrated: 0, skipped: 0 });
      }
    } catch (_) {}
    var entries = SF.cloudCollectSafeLocal(opts.maxKeys || 150);
    var keys = Object.keys(entries);
    if (!keys.length) return Promise.resolve({ ok: true, migrated: 0, skipped: 0 });
    return SF.cloudBulkMigrate(rpcFn, workspace, app || 'SHARED', entries, opts.scope || 'USER')
      .then(function (res) {
        if (res && res.ok && typeof sessionStorage !== 'undefined') {
          try { sessionStorage.setItem(flagKey, '1'); } catch (_) {}
        }
        return res;
      });
  };
})();

/* === DEV-60 : Dictionnaire complémentaire FR/MG/EN (48 clés) & liaison unifiée SF.tr === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev60) return;
  SF.__dev60 = true;

  var D60 = Object.freeze({
  "fr": {
    "payerMobileMoney": "Payer par Mobile Money",
    "mvola": "MVola",
    "orangeMoney": "Orange Money",
    "airtelMoney": "Airtel Money",
    "especes": "Espèces à la livraison",
    "referenceTransaction": "Référence de transaction",
    "validerCommande": "Valider la commande",
    "commandeConfirmee": "Commande confirmée",
    "commandeAnnulee": "Commande annulée",
    "votreNom": "Votre nom complet",
    "votreTelephone": "Votre numéro de téléphone",
    "votreAdresse": "Votre adresse de livraison",
    "numeroLivreur": "Numéro du livreur",
    "totalAPayer": "Total à payer",
    "sousTotal": "Sous-total",
    "frais": "Frais",
    "remise": "Remise",
    "tva": "TVA",
    "quantite": "Quantité",
    "prixUnitaire": "Prix unitaire",
    "copier": "Copier",
    "copie": "Copié",
    "telecharger": "Télécharger",
    "exporter": "Exporter",
    "importer": "Importer",
    "imprimer": "Imprimer",
    "partager": "Partager",
    "supprimer": "Supprimer",
    "modifier": "Modifier",
    "confirmer": "Confirmer",
    "oui": "Oui",
    "non": "Non",
    "retour": "Retour",
    "suivant": "Suivant",
    "precedent": "Précédent",
    "chargement": "Chargement…",
    "aucunResultat": "Aucun résultat",
    "erreurReseau": "Erreur réseau — vérifiez votre connexion",
    "reessayer": "Réessayer",
    "obligatoire": "Obligatoire",
    "optionnel": "Optionnel",
    "aujourdHui": "Aujourd’hui",
    "hier": "Hier",
    "demain": "Demain",
    "semaine": "Semaine",
    "mois": "Mois",
    "annee": "Année",
    "toutVoir": "Tout voir"
  },
  "mg": {
    "payerMobileMoney": "Aloavy amin’ny Mobile Money",
    "mvola": "MVola",
    "orangeMoney": "Orange Money",
    "airtelMoney": "Airtel Money",
    "especes": "Volavola rehefa tonga ny entana",
    "referenceTransaction": "Kaody fanamarinana fandoavam-bola",
    "validerCommande": "Hamafiso ny kaomandy",
    "commandeConfirmee": "Voaamarina ny kaomandy",
    "commandeAnnulee": "Nofoanana ny kaomandy",
    "votreNom": "Ny anaranao feno",
    "votreTelephone": "Ny laharana findainao",
    "votreAdresse": "Ny adiresy fanaterana",
    "numeroLivreur": "Laharan’ny mpanatitra",
    "totalAPayer": "Totaly aloa",
    "sousTotal": "Totaly vonjimaika",
    "frais": "Sara",
    "remise": "Fihenam-bidy",
    "tva": "TVA",
    "quantite": "Isa",
    "prixUnitaire": "Vidiny iray",
    "copier": "Adika",
    "copie": "Voadika",
    "telecharger": "Alaina",
    "exporter": "Avoaka",
    "importer": "Ampidirina",
    "imprimer": "Atonta",
    "partager": "Zaraina",
    "supprimer": "Fafana",
    "modifier": "Ovaina",
    "confirmer": "Hamafisina",
    "oui": "Eny",
    "non": "Tsia",
    "retour": "Miverina",
    "suivant": "Manaraka",
    "precedent": "Teo aloha",
    "chargement": "Eo am-pamakiana…",
    "aucunResultat": "Tsy misy vokatra",
    "erreurReseau": "Olana tambajotra — jereo ny internet-nao",
    "reessayer": "Andramo indray",
    "obligatoire": "Tsy maintsy fenoina",
    "optionnel": "Tsy voatery",
    "aujourdHui": "Anio",
    "hier": "Omaly",
    "demain": "Rahampitso",
    "semaine": "Herinandro",
    "mois": "Volana",
    "annee": "Taona",
    "toutVoir": "Jereo daholo"
  },
  "en": {
    "payerMobileMoney": "Pay with Mobile Money",
    "mvola": "MVola",
    "orangeMoney": "Orange Money",
    "airtelMoney": "Airtel Money",
    "especes": "Cash on delivery",
    "referenceTransaction": "Transaction reference",
    "validerCommande": "Place order",
    "commandeConfirmee": "Order confirmed",
    "commandeAnnulee": "Order cancelled",
    "votreNom": "Your full name",
    "votreTelephone": "Your phone number",
    "votreAdresse": "Your delivery address",
    "numeroLivreur": "Driver phone number",
    "totalAPayer": "Total due",
    "sousTotal": "Subtotal",
    "frais": "Fee",
    "remise": "Discount",
    "tva": "VAT",
    "quantite": "Quantity",
    "prixUnitaire": "Unit price",
    "copier": "Copy",
    "copie": "Copied",
    "telecharger": "Download",
    "exporter": "Export",
    "importer": "Import",
    "imprimer": "Print",
    "partager": "Share",
    "supprimer": "Delete",
    "modifier": "Edit",
    "confirmer": "Confirm",
    "oui": "Yes",
    "non": "No",
    "retour": "Back",
    "suivant": "Next",
    "precedent": "Previous",
    "chargement": "Loading…",
    "aucunResultat": "No results",
    "erreurReseau": "Network error — check your connection",
    "reessayer": "Try again",
    "obligatoire": "Required",
    "optionnel": "Optional",
    "aujourdHui": "Today",
    "hier": "Yesterday",
    "demain": "Tomorrow",
    "semaine": "Week",
    "mois": "Month",
    "annee": "Year",
    "toutVoir": "See all"
  }
});
  SF.i18nDev60 = D60;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    if (!D60[l] && !(SF.i18nExt && SF.i18nExt[l]) && !(SF.i18n && SF.i18n[l])) l = 'fr';
    return (D60[l] && D60[l][cle])
      || (SF.i18nExt && SF.i18nExt[l] && SF.i18nExt[l][cle])
      || (SF.i18n && SF.i18n[l] && SF.i18n[l][cle])
      || (D60.fr && D60.fr[cle])
      || (SF.i18nExt && SF.i18nExt.fr && SF.i18nExt.fr[cle])
      || (SF.i18n && SF.i18n.fr && SF.i18n.fr[cle])
      || cle;
  };
})();

/* === DEV-61 : 64 clés exactes Boutique N°3 & Livreur N°4 (FR/MG/EN = 192 traductions) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev61) return;
  SF.__dev61 = true;

  var D61 = Object.freeze({
  "fr": {
    "n3Connexion": "Connexion",
    "n3SeConnecter": "Se connecter",
    "n3Sinscrire": "S’inscrire",
    "n3MonCompte": "Mon compte",
    "n3MonPanier": "Mon panier",
    "n3Continuer": "Continuer",
    "n3Email": "Adresse e-mail",
    "n3EmailVerrouille": "Adresse e-mail (verrouillée)",
    "n3MotDePasse": "Mot de passe",
    "n3Prenom": "Prénom",
    "n3NomCompletOblig": "Nom complet *",
    "n3TelOblig": "Téléphone (ex: 034 00 000 00) *",
    "n3FokontanyOblig": "Ville / Quartier (Fokontany) *",
    "n3Emplacement": "Emplacement / Ville",
    "n3Coordonnees": "Coordonnées",
    "n3Presentation": "Présentation",
    "n3RechercherProduit": "Rechercher un produit…",
    "n3ActualiserStock": "Actualiser le stock et les prix",
    "n3ModeJourNuit": "Mode Jour / Nuit",
    "n3NavBoutique": "Navigation boutique",
    "n3AccueilBoutique": "Accueil Ma Boutique",
    "n3AdminCentral": "Administration centralisée",
    "n3SyncN1N2": "Synchronisation avec Logiciel N°1 & N°2",
    "n3PaiementLivraison": "Paiement & Livraison",
    "n3Mvola5050": "MVola (50 % / 50 %)",
    "n3Orange5050": "Orange Money (50 % / 50 %)",
    "n3Airtel5050": "Airtel Money (50 % / 50 %)",
    "n3NomExpMM": "Nom expéditeur Mobile Money",
    "n3NumExpMM": "Numéro expéditeur Mobile Money",
    "n3NoteLivreur": "Note pour le livreur (facultatif)",
    "n3FermerRecu": "Fermer le reçu",
    "n3ContacterWA": "Contacter sur WhatsApp",
    "n3ModifierCouverture": "Modifier la photo de couverture",
    "n3ModifierProfil": "Modifier la photo de profil",
    "n3PartagerBoutique": "Que souhaitez-vous partager avec la boutique ?",
    "n3RepondreA": "Répondre à",
    "n3CGV": "Conditions Générales de Vente (CGV)",
    "n3Confidentialite": "Politique de Confidentialité",
    "n3PolLivraison": "Politique de Livraison",
    "n3PolRetour": "Politique de Retour & Remboursement",
    "n3Remboursement": "Remboursement",
    "n3ColisEndommage": "Colis endommagé",
    "n3Exclusions": "Exclusions",
    "n3SecuriteProtection": "Sécurité & Protection",
    "n3DelaiConditions": "Délai & Conditions",
    "n3PreparationDelais": "Préparation & Délais",
    "n3ResponsableFinalites": "Responsable & Finalités",
    "n3InternationalDouanes": "International & Douanes",
    "n3Legal1": "1. Éditeur & Identité légale",
    "n3Legal2": "2. Prix & Devise",
    "n3Legal3": "3. Commande & Paiement",
    "n3Legal4": "4. Droit de retour & Garanties",
    "n3Legal5": "5. Droit applicable",
    "n4EmailSupabase": "E-mail Supabase (ex: livreur@domaine.mg)",
    "n4MdpSupabase": "Mot de passe Supabase",
    "n4MotifDoute": "Motif si doute / doublon...",
    "n4MettreEnDoute": "⚠ Mettre en doute",
    "n4CloturerOk": "✓ Clôturer Livraison OK",
    "n4Depot50Verifie": "✓ Dépôt 50 % vérifié (→ N°1)",
    "n4ExportCsv": "⬇ Export CSV",
    "n4PretALivrer": "📦 Marquer Prêt à livrer",
    "n4BonLivraison": "🖨 Bon de livraison",
    "n4Imprimer": "🖨 Imprimer",
    "n4Synchronise": "Données synchronisées"
  },
  "mg": {
    "n3Connexion": "Fidirana",
    "n3SeConnecter": "Hiditra",
    "n3Sinscrire": "Hisoratra anarana",
    "n3MonCompte": "Ny kaontiko",
    "n3MonPanier": "Ny haronako",
    "n3Continuer": "Hanohy",
    "n3Email": "Adiresy mailaka",
    "n3EmailVerrouille": "Adiresy mailaka (voahidy)",
    "n3MotDePasse": "Teny miafina",
    "n3Prenom": "Fanampin’anarana",
    "n3NomCompletOblig": "Anarana feno *",
    "n3TelOblig": "Finday (ohatra: 034 00 000 00) *",
    "n3FokontanyOblig": "Tanàna / Fokontany *",
    "n3Emplacement": "Toerana / Tanàna",
    "n3Coordonnees": "Fifandraisana",
    "n3Presentation": "Fampahafantarana",
    "n3RechercherProduit": "Hitady vokatra…",
    "n3ActualiserStock": "Havaozy ny tahiry sy ny vidiny",
    "n3ModeJourNuit": "Maody Andro / Alina",
    "n3NavBoutique": "Fitetezana tranombarotra",
    "n3AccueilBoutique": "Fandraisana Tranombarotra",
    "n3AdminCentral": "Fitantanana foibe",
    "n3SyncN1N2": "Fampifanarahana amin’ny Rindranasa N°1 & N°2",
    "n3PaiementLivraison": "Fandoavam-bola & Fanaterana",
    "n3Mvola5050": "MVola (50 % / 50 %)",
    "n3Orange5050": "Orange Money (50 % / 50 %)",
    "n3Airtel5050": "Airtel Money (50 % / 50 %)",
    "n3NomExpMM": "Anaran’ny mpandefa Mobile Money",
    "n3NumExpMM": "Laharan’ny mpandefa Mobile Money",
    "n3NoteLivreur": "Fanamarihana ho an’ny mpanatitra (tsy voatery)",
    "n3FermerRecu": "Hidio ny rosia",
    "n3ContacterWA": "Hifandray amin’ny WhatsApp",
    "n3ModifierCouverture": "Hanova sarin’ny fonony",
    "n3ModifierProfil": "Hanova sarin’ny mombamomba",
    "n3PartagerBoutique": "Inona no tianao hozaraina amin’ny tranombarotra ?",
    "n3RepondreA": "Mamaly an’i",
    "n3CGV": "Fepetra Ankapoben’ny Fivarotana (CGV)",
    "n3Confidentialite": "Politikan’ny Tsiambaratelo",
    "n3PolLivraison": "Politikan’ny Fanaterana",
    "n3PolRetour": "Politikan’ny Famerenana & Fampodiam-bola",
    "n3Remboursement": "Fampodiam-bola",
    "n3ColisEndommage": "Entana simba",
    "n3Exclusions": "Tsy tafiditra",
    "n3SecuriteProtection": "Fiarovana & Fanomezan-toky",
    "n3DelaiConditions": "Fe-potoana & Fepetra",
    "n3PreparationDelais": "Fanomanana & Fe-potoana",
    "n3ResponsableFinalites": "Tompon’andraikitra & Tanjona",
    "n3InternationalDouanes": "Iraisam-pirenena & Fadin-tseranana",
    "n3Legal1": "1. Mpamoaka & Momba ny lalàna",
    "n3Legal2": "2. Vidiny & Sandam-bola",
    "n3Legal3": "3. Kaomandy & Fandoavam-bola",
    "n3Legal4": "4. Zon’ny famerenana & Fiantohana",
    "n3Legal5": "5. Lalàna ampiharina",
    "n4EmailSupabase": "Mailaka Supabase (ohatra: livreur@domaine.mg)",
    "n4MdpSupabase": "Teny miafina Supabase",
    "n4MotifDoute": "Antony raha misy fisalasalana / dika mitovy...",
    "n4MettreEnDoute": "⚠ Ataovy misy fisalasalana",
    "n4CloturerOk": "✓ Farano Fanaterana OK",
    "n4Depot50Verifie": "✓ Voaamarina petra-bola 50 % (→ N°1)",
    "n4ExportCsv": "⬇ Avoaka CSV",
    "n4PretALivrer": "📦 Vonona hatitra",
    "n4BonLivraison": "🖨 Taratasy fanaterana",
    "n4Imprimer": "🖨 Atonta",
    "n4Synchronise": "Voa-sync ny angona"
  },
  "en": {
    "n3Connexion": "Sign in",
    "n3SeConnecter": "Log in",
    "n3Sinscrire": "Sign up",
    "n3MonCompte": "My account",
    "n3MonPanier": "My cart",
    "n3Continuer": "Continue",
    "n3Email": "Email address",
    "n3EmailVerrouille": "Email address (locked)",
    "n3MotDePasse": "Password",
    "n3Prenom": "First name",
    "n3NomCompletOblig": "Full name *",
    "n3TelOblig": "Phone (e.g. 034 00 000 00) *",
    "n3FokontanyOblig": "City / District (Fokontany) *",
    "n3Emplacement": "Location / City",
    "n3Coordonnees": "Contact details",
    "n3Presentation": "About",
    "n3RechercherProduit": "Search a product…",
    "n3ActualiserStock": "Refresh stock and prices",
    "n3ModeJourNuit": "Light / Dark Mode",
    "n3NavBoutique": "Store navigation",
    "n3AccueilBoutique": "My Store Home",
    "n3AdminCentral": "Centralized administration",
    "n3SyncN1N2": "Sync with Software N°1 & N°2",
    "n3PaiementLivraison": "Payment & Delivery",
    "n3Mvola5050": "MVola (50% / 50%)",
    "n3Orange5050": "Orange Money (50% / 50%)",
    "n3Airtel5050": "Airtel Money (50% / 50%)",
    "n3NomExpMM": "Mobile Money sender name",
    "n3NumExpMM": "Mobile Money sender number",
    "n3NoteLivreur": "Note for the driver (optional)",
    "n3FermerRecu": "Close receipt",
    "n3ContacterWA": "Contact on WhatsApp",
    "n3ModifierCouverture": "Edit cover photo",
    "n3ModifierProfil": "Edit profile photo",
    "n3PartagerBoutique": "What would you like to share with the store?",
    "n3RepondreA": "Reply to",
    "n3CGV": "Terms of Sale",
    "n3Confidentialite": "Privacy Policy",
    "n3PolLivraison": "Shipping Policy",
    "n3PolRetour": "Return & Refund Policy",
    "n3Remboursement": "Refund",
    "n3ColisEndommage": "Damaged package",
    "n3Exclusions": "Exclusions",
    "n3SecuriteProtection": "Security & Protection",
    "n3DelaiConditions": "Timeframe & Conditions",
    "n3PreparationDelais": "Preparation & Lead times",
    "n3ResponsableFinalites": "Controller & Purposes",
    "n3InternationalDouanes": "International & Customs",
    "n3Legal1": "1. Publisher & Legal identity",
    "n3Legal2": "2. Pricing & Currency",
    "n3Legal3": "3. Orders & Payment",
    "n3Legal4": "4. Right of return & Warranties",
    "n3Legal5": "5. Governing law",
    "n4EmailSupabase": "Supabase email (e.g. driver@domain.mg)",
    "n4MdpSupabase": "Supabase password",
    "n4MotifDoute": "Reason if flagged / duplicate...",
    "n4MettreEnDoute": "⚠ Flag order",
    "n4CloturerOk": "✓ Close Delivery OK",
    "n4Depot50Verifie": "✓ 50% Deposit verified (→ N°1)",
    "n4ExportCsv": "⬇ Export CSV",
    "n4PretALivrer": "📦 Mark Ready to deliver",
    "n4BonLivraison": "🖨 Delivery slip",
    "n4Imprimer": "🖨 Print",
    "n4Synchronise": "Data synced"
  }
});
  SF.i18nDev61 = D61;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    if (!D61[l] && !(SF.i18nDev60 && SF.i18nDev60[l]) && !(SF.i18nExt && SF.i18nExt[l]) && !(SF.i18n && SF.i18n[l])) l = 'fr';
    return (D61[l] && D61[l][cle])
      || (SF.i18nDev60 && SF.i18nDev60[l] && SF.i18nDev60[l][cle])
      || (SF.i18nExt && SF.i18nExt[l] && SF.i18nExt[l][cle])
      || (SF.i18n && SF.i18n[l] && SF.i18n[l][cle])
      || (D61.fr && D61.fr[cle])
      || (SF.i18nDev60 && SF.i18nDev60.fr && SF.i18nDev60.fr[cle])
      || (SF.i18nExt && SF.i18nExt.fr && SF.i18nExt.fr[cle])
      || (SF.i18n && SF.i18n.fr && SF.i18n.fr[cle])
      || cle;
  };
})();

/* === DEV-62 : 36 clés N°1 (FR/MG/EN) + Connecteurs Catalogue 800 & Santé Maître (044) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev62) return;
  SF.__dev62 = true;

  var D62 = Object.freeze({
  "fr": {
    "n1AjouterZone": "+ Ajouter la zone",
    "n1Acteur": "Acteur",
    "n1Action": "Action",
    "n1Actions": "Actions",
    "n1Actif": "Actif",
    "n1Inactif": "Inactif",
    "n1Active": "Active",
    "n1Inactive": "Inactive",
    "n1Activer": "Activer",
    "n1Desactiver": "Désactiver",
    "n1ActualiserN3": "Actualiser N°3",
    "n1ActualiserN4": "Actualiser N°4",
    "n1AdresseSiege": "Adresse / Siège social",
    "n1Auteur": "Auteur",
    "n1BoutiqueEnLigne": "Boutique en ligne",
    "n1BoiteUnifiee": "Boîte unifiée",
    "n1BoiteRecepUnifiee": "Boîte de réception unifiée",
    "n1Canal": "Canal",
    "n1ConsoleReseau": "Console réseau complète",
    "n1ControleMM5050": "Contrôle Mobile Money 50/50",
    "n1ControlerStock": "Contrôler le Stock",
    "n1CopierDiag": "Copier le diagnostic",
    "n1DevisePrincipale": "Devise principale",
    "n1DelaiEstime": "Délai estimé",
    "n1Depot50": "Dépôt 50%",
    "n1EmailContact": "E-mail de contact",
    "n1EnregControle040": "Enregistrer un contrôle (040)",
    "n1ForcerMajAppli": "Forcer mise à jour appli",
    "n1FraisAr": "Frais (Ar)",
    "n1GererPrix": "Gérer Prix P1–P4",
    "n1Likes": "Likes",
    "n1Livreur5050": "Livreur & 50/50",
    "n1NomBoutique": "Nom de la boutique",
    "n1NomZone": "Nom de la zone",
    "n1OuvrirN1N3": "Ouvrir N°1 ⇄ N°3",
    "n1OuvrirN1N4": "Ouvrir N°1 ⇄ N°4"
  },
  "mg": {
    "n1AjouterZone": "+ Hanampy faritra",
    "n1Acteur": "Mpanao",
    "n1Action": "Hetsika",
    "n1Actions": "Hetsika",
    "n1Actif": "Mandeha",
    "n1Inactif": "Mikatona",
    "n1Active": "Mandeha",
    "n1Inactive": "Mikatona",
    "n1Activer": "Alefaso",
    "n1Desactiver": "Akatony",
    "n1ActualiserN3": "Havaozy N°3",
    "n1ActualiserN4": "Havaozy N°4",
    "n1AdresseSiege": "Adiresy / Foibe",
    "n1Auteur": "Mpanoratra",
    "n1BoutiqueEnLigne": "Tranombarotra an-tserasera",
    "n1BoiteUnifiee": "Boaty mitambatra",
    "n1BoiteRecepUnifiee": "Boaty fandraisana mitambatra",
    "n1Canal": "Fantsona",
    "n1ConsoleReseau": "Console tambajotra feno",
    "n1ControleMM5050": "Fanamarinana Mobile Money 50/50",
    "n1ControlerStock": "Hamarino ny Tahiry",
    "n1CopierDiag": "Adika ny tatitra fitiliana",
    "n1DevisePrincipale": "Sandam-bola fototra",
    "n1DelaiEstime": "Fe-potoana vinavinaina",
    "n1Depot50": "Petra-bola 50%",
    "n1EmailContact": "Mailaka fifandraisana",
    "n1EnregControle040": "Tehirizo ny fanamarinana (040)",
    "n1ForcerMajAppli": "Manery fanavaozana appli",
    "n1FraisAr": "Sara (Ar)",
    "n1GererPrix": "Fitantanana Vidiny P1–P4",
    "n1Likes": "Tiako",
    "n1Livreur5050": "Mpanatitra & 50/50",
    "n1NomBoutique": "Anaran’ny tranombarotra",
    "n1NomZone": "Anaran’ny faritra",
    "n1OuvrirN1N3": "Sokafy N°1 ⇄ N°3",
    "n1OuvrirN1N4": "Sokafy N°1 ⇄ N°4"
  },
  "en": {
    "n1AjouterZone": "+ Add zone",
    "n1Acteur": "Actor",
    "n1Action": "Action",
    "n1Actions": "Actions",
    "n1Actif": "Active",
    "n1Inactif": "Inactive",
    "n1Active": "Active",
    "n1Inactive": "Inactive",
    "n1Activer": "Enable",
    "n1Desactiver": "Disable",
    "n1ActualiserN3": "Refresh N°3",
    "n1ActualiserN4": "Refresh N°4",
    "n1AdresseSiege": "Address / Head office",
    "n1Auteur": "Author",
    "n1BoutiqueEnLigne": "Online store",
    "n1BoiteUnifiee": "Unified inbox",
    "n1BoiteRecepUnifiee": "Unified inbox",
    "n1Canal": "Channel",
    "n1ConsoleReseau": "Full network console",
    "n1ControleMM5050": "Mobile Money 50/50 check",
    "n1ControlerStock": "Check Stock",
    "n1CopierDiag": "Copy diagnostics",
    "n1DevisePrincipale": "Primary currency",
    "n1DelaiEstime": "Estimated lead time",
    "n1Depot50": "50% Deposit",
    "n1EmailContact": "Contact email",
    "n1EnregControle040": "Save check (040)",
    "n1ForcerMajAppli": "Force app update",
    "n1FraisAr": "Fee (Ar)",
    "n1GererPrix": "Manage Prices P1–P4",
    "n1Likes": "Likes",
    "n1Livreur5050": "Delivery & 50/50",
    "n1NomBoutique": "Store name",
    "n1NomZone": "Zone name",
    "n1OuvrirN1N3": "Open N°1 ⇄ N°3",
    "n1OuvrirN1N4": "Open N°1 ⇄ N°4"
  }
});
  SF.i18nDev62 = D62;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    if (!D62[l] && !(SF.i18nDev61 && SF.i18nDev61[l]) && !(SF.i18nDev60 && SF.i18nDev60[l]) && !(SF.i18nExt && SF.i18nExt[l]) && !(SF.i18n && SF.i18n[l])) l = 'fr';
    return (D62[l] && D62[l][cle])
      || (SF.i18nDev61 && SF.i18nDev61[l] && SF.i18nDev61[l][cle])
      || (SF.i18nDev60 && SF.i18nDev60[l] && SF.i18nDev60[l][cle])
      || (SF.i18nExt && SF.i18nExt[l] && SF.i18nExt[l][cle])
      || (SF.i18n && SF.i18n[l] && SF.i18n[l][cle])
      || (D62.fr && D62.fr[cle])
      || (SF.i18nDev61 && SF.i18nDev61.fr && SF.i18nDev61.fr[cle])
      || (SF.i18nDev60 && SF.i18nDev60.fr && SF.i18nDev60.fr[cle])
      || (SF.i18nExt && SF.i18nExt.fr && SF.i18nExt.fr[cle])
      || (SF.i18n && SF.i18n.fr && SF.i18n.fr[cle])
      || cle;
  };

  SF.cloudPrefSetBatch = function (rpcFn, workspace, app, entries, scope) {
    if (typeof rpcFn !== 'function' || !workspace || !entries || typeof entries !== 'object') {
      return Promise.resolve({ ok: false, saved: 0, skipped: 0 });
    }
    return rpcFn('cloud_pref_set_batch', {
      p_workspace: workspace,
      p_app: app || 'SHARED',
      p_entries: entries,
      p_scope: scope || 'USER'
    }).catch(function () { return { ok: false, saved: 0, skipped: 0 }; });
  };

  SF.ownerFeatureCatalogSet = function (rpcFn, workspace, code, enabled, status) {
    if (typeof rpcFn !== 'function' || !workspace || !code) return Promise.resolve({ ok: false });
    return rpcFn('owner_feature_catalog_set', {
      p_workspace: workspace,
      p_code: String(code),
      p_enabled: Boolean(enabled),
      p_status: status || null
    }).catch(function () { return { ok: false }; });
  };

  SF.ownerMasterStatus044 = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_suite_master_status_044', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-63 : 20 clés N°1 (FR/MG/EN) + Signalement Sécurité & Audit 1 300 (045) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev63) return;
  SF.__dev63 = true;

  var D63 = Object.freeze({
  "fr": {
    "n1HistTransp": "Historique et transparence",
    "n1Chiffrement": "Chiffrement des données",
    "n1CodesQR": "Codes-barres & QR codes",
    "n1CompProduits": "Comparatif des produits",
    "n1Fabrication": "Fabrication et coût de revient",
    "n1Fournisseurs": "Fournisseurs",
    "n1InvPhysique": "Inventaire physique",
    "n1SyntheseCmd": "Synthèse de toutes les commandes",
    "n1AnnulerModif": "Annuler la modification",
    "n1Vider": "Vider",
    "n1CreerEntrer": "Créer et entrer",
    "n1Entrer": "Entrer",
    "n1Paye": "payé",
    "n1Impaye": "impayé",
    "n1SignalementSec": "Signalement sécurité envoyé",
    "n1Audit1300Ok": "Bloc de béton 1 300 modules : OK",
    "n1ModulesActifs": "Modules actifs",
    "n1ModulesSec": "Verrous sécurité",
    "n1ModulesFeat": "Idées fonctionnelles",
    "n1Vague2": "Vague 2 active"
  },
  "mg": {
    "n1HistTransp": "Tantara sy mangarahara",
    "n1Chiffrement": "Fanafenana ny angona",
    "n1CodesQR": "Kaody barres & QR codes",
    "n1CompProduits": "Fampitahana ny vokatra",
    "n1Fabrication": "Famokarana sy vidin-tahiry",
    "n1Fournisseurs": "Mpamatsy entana",
    "n1InvPhysique": "Fanisana tahiry mivantana",
    "n1SyntheseCmd": "Famintinana ny kaomandy rehetra",
    "n1AnnulerModif": "Hanafoana ny fanovana",
    "n1Vider": "Fafao daholo",
    "n1CreerEntrer": "Mamorona ary midira",
    "n1Entrer": "Midira",
    "n1Paye": "voaloa",
    "n1Impaye": "tsy mbola voaloa",
    "n1SignalementSec": "Nalefa ny tatitra fiarovana",
    "n1Audit1300Ok": "Bloc de béton 1 300 maody : OK",
    "n1ModulesActifs": "Maody mandeha",
    "n1ModulesSec": "Hidy fiarovana",
    "n1ModulesFeat": "Hevitra fampiasa",
    "n1Vague2": "Andiany faha-2 mandeha"
  },
  "en": {
    "n1HistTransp": "History and transparency",
    "n1Chiffrement": "Data encryption",
    "n1CodesQR": "Barcodes & QR codes",
    "n1CompProduits": "Product comparison",
    "n1Fabrication": "Manufacturing and unit cost",
    "n1Fournisseurs": "Suppliers",
    "n1InvPhysique": "Physical inventory",
    "n1SyntheseCmd": "All orders summary",
    "n1AnnulerModif": "Cancel edit",
    "n1Vider": "Clear",
    "n1CreerEntrer": "Create and enter",
    "n1Entrer": "Enter",
    "n1Paye": "paid",
    "n1Impaye": "unpaid",
    "n1SignalementSec": "Security alert submitted",
    "n1Audit1300Ok": "Bloc de béton 1,300 modules: OK",
    "n1ModulesActifs": "Active modules",
    "n1ModulesSec": "Security locks",
    "n1ModulesFeat": "Feature ideas",
    "n1Vague2": "Wave 2 active"
  }
});
  SF.i18nDev63 = D63;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    var dicts = [D63, SF.i18nDev62, SF.i18nDev61, SF.i18nDev60, SF.i18nExt, SF.i18n];
    for (var i = 0; i < dicts.length; i++) {
      if (dicts[i] && dicts[i][l] && dicts[i][l][cle]) return dicts[i][l][cle];
    }
    for (var j = 0; j < dicts.length; j++) {
      if (dicts[j] && dicts[j].fr && dicts[j].fr[cle]) return dicts[j].fr[cle];
    }
    return cle;
  };

  SF.securityEventReport = function (rpcFn, workspace, app, eventType, severity, detail) {
    if (typeof rpcFn !== 'function' || !workspace || !eventType) return Promise.resolve({ ok: false });
    return rpcFn('security_event_report', {
      p_workspace: workspace,
      p_app: app || 'SHARED',
      p_event_type: String(eventType),
      p_severity: severity || 'INFO',
      p_detail: detail && typeof detail === 'object' ? detail : {}
    }).catch(function () { return { ok: false }; });
  };

  SF.ownerSuiteStatus045 = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_suite_status_045', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-64 : 24 clés FR/MG/EN + Maintenance Auto & Audit 1 800 (046) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev64) return;
  SF.__dev64 = true;

  var D64 = Object.freeze({
  "fr": {
    "n1MaintPurge": "Nettoyage sécurisé effectué",
    "n1MaintLancer": "Lancer la maintenance",
    "n1Audit1800Ok": "Bloc de béton 1 800 modules : OK",
    "n1ZeroTrust": "Sécurité Zero-Trust active",
    "n1JournauxIntacts": "Journaux immuables intacts",
    "n1PointRelais": "Point relais / Retrait boutique",
    "n1CreneauHoraire": "Créneau horaire",
    "n1SuiviEtape1": "Commande reçue",
    "n1SuiviEtape2": "Préparation en cours",
    "n1SuiviEtape3": "En route vers vous",
    "n1SuiviEtape4": "Livrée avec succès",
    "n1ClientFidele": "Client fidèle",
    "n1PointsFidelite": "Points de fidélité",
    "n1CodeParrainage": "Code de parrainage",
    "n1ListeEnvies": "Liste d’envies",
    "n1AlerteStock": "Alerte retour en stock",
    "n1NouveauBadge": "Nouveau",
    "n1DernieresPieces": "Dernières pièces",
    "n1AchatVerifie": "Achat vérifié",
    "n1AcheterEncore": "Acheter de nouveau",
    "n1TauxMarge": "Taux de marge",
    "n1ClotureMensuelle": "Clôture mensuelle",
    "n1Tresorerie": "Trésorerie",
    "n1SauvegardeComplete": "Sauvegarde complète"
  },
  "mg": {
    "n1MaintPurge": "Vita soa aman-tsara ny fanadiovana",
    "n1MaintLancer": "Atombohy ny fikojakojana",
    "n1Audit1800Ok": "Bloc de béton 1 800 maody : OK",
    "n1ZeroTrust": "Fiarovana Zero-Trust mandeha",
    "n1JournauxIntacts": "Tsy voakitika ny diary tsy azo ovaina",
    "n1PointRelais": "Toerana fakana entana",
    "n1CreneauHoraire": "Fotoana fanaterana",
    "n1SuiviEtape1": "Voaray ny kaomandy",
    "n1SuiviEtape2": "Eo am-panomanana",
    "n1SuiviEtape3": "Efa an-dalana",
    "n1SuiviEtape4": "Tafaterika soa aman-tsara",
    "n1ClientFidele": "Mpanjifa mahatoky",
    "n1PointsFidelite": "Tebo fankasitrahana",
    "n1CodeParrainage": "Kaody fanasana namana",
    "n1ListeEnvies": "Lisitry ny vokatra tiana",
    "n1AlerteStock": "Fampandrenesana rehefa misy tahiry",
    "n1NouveauBadge": "Vaovao",
    "n1DernieresPieces": "Sisa farany",
    "n1AchatVerifie": "Fividianana voamarina",
    "n1AcheterEncore": "Hividy indray",
    "n1TauxMarge": "Tahan’ny tombony",
    "n1ClotureMensuelle": "Famaranana volana",
    "n1Tresorerie": "Tahirim-bola",
    "n1SauvegardeComplete": "Fitehirizana feno"
  },
  "en": {
    "n1MaintPurge": "Safe cleanup completed",
    "n1MaintLancer": "Run maintenance",
    "n1Audit1800Ok": "Bloc de béton 1,800 modules: OK",
    "n1ZeroTrust": "Zero-Trust security active",
    "n1JournauxIntacts": "Immutable logs untouched",
    "n1PointRelais": "Pickup point / Store collection",
    "n1CreneauHoraire": "Time slot",
    "n1SuiviEtape1": "Order received",
    "n1SuiviEtape2": "Preparing order",
    "n1SuiviEtape3": "Out for delivery",
    "n1SuiviEtape4": "Successfully delivered",
    "n1ClientFidele": "Loyal customer",
    "n1PointsFidelite": "Loyalty points",
    "n1CodeParrainage": "Referral code",
    "n1ListeEnvies": "Wishlist",
    "n1AlerteStock": "Back-in-stock alert",
    "n1NouveauBadge": "New",
    "n1DernieresPieces": "Last items left",
    "n1AchatVerifie": "Verified purchase",
    "n1AcheterEncore": "Buy again",
    "n1TauxMarge": "Margin rate",
    "n1ClotureMensuelle": "Monthly close",
    "n1Tresorerie": "Cash flow",
    "n1SauvegardeComplete": "Full backup"
  }
});
  SF.i18nDev64 = D64;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    var dicts = [D64, SF.i18nDev63, SF.i18nDev62, SF.i18nDev61, SF.i18nDev60, SF.i18nExt, SF.i18n];
    for (var i = 0; i < dicts.length; i++) {
      if (dicts[i] && dicts[i][l] && dicts[i][l][cle]) return dicts[i][l][cle];
    }
    for (var j = 0; j < dicts.length; j++) {
      if (dicts[j] && dicts[j].fr && dicts[j].fr[cle]) return dicts[j].fr[cle];
    }
    return cle;
  };

  SF.ownerMaintenancePurge046 = function (rpcFn, workspace, keepDays) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ ok: false });
    return rpcFn('owner_maintenance_purge_046', { p_workspace: workspace, p_keep_days: Number(keepDays) || 2 })
      .catch(function () { return { ok: false }; });
  };

  SF.ownerSuiteStatus046 = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_suite_status_046', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-65 : 24 clés FR/MG/EN + Lecture 1-Appel & Dashboard 2 300 (047) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev65) return;
  SF.__dev65 = true;

  var D65 = Object.freeze({
  "fr": {
    "n1VueExecutive": "Vue exécutive unifiée",
    "n1Audit2300Ok": "Bloc de béton 2 300 modules : OK",
    "n1Sync1Appel": "Synchro globale en 1 appel",
    "n1MultiBoutiques": "Multi-boutiques",
    "n1ChefDeZone": "Chef de zone",
    "n1TransfertStock": "Transfert de stock",
    "n1ChiffreAffaires": "Chiffre d’affaires",
    "n1MargeNette": "Marge nette",
    "n1MargeBrute": "Marge brute",
    "n1PanierMoyen": "Panier moyen",
    "n1TauxConversion": "Taux de conversion",
    "n1ExportComptable": "Export comptable",
    "n1RapportMensuel": "Rapport mensuel",
    "n1RapportHebdo": "Rapport hebdomadaire",
    "n1AlerteCritique": "Alerte critique",
    "n1ObjectifAtteint": "Objectif atteint",
    "n1EnAttenteValidation": "En attente de validation",
    "n1ValidePar": "Validé par",
    "n1DateCreation": "Date de création",
    "n1DerniereMaj": "Dernière mise à jour",
    "n1EtatSysteme": "État du système",
    "n1ToutSynchronise": "Tout est synchronisé",
    "n1PretProduction": "Prêt pour la production",
    "n1Documentation": "Documentation"
  },
  "mg": {
    "n1VueExecutive": "Fijery ankapobeny mitambatra",
    "n1Audit2300Ok": "Bloc de béton 2 300 maody : OK",
    "n1Sync1Appel": "Fampifanarahana indray mandeha",
    "n1MultiBoutiques": "Tranombarotra maromaro",
    "n1ChefDeZone": "Tompon’andraikitry ny faritra",
    "n1TransfertStock": "Famindrana tahiry",
    "n1ChiffreAffaires": "Vola niditra",
    "n1MargeNette": "Tombony madio",
    "n1MargeBrute": "Tombony ankapobeny",
    "n1PanierMoyen": "Salan’isan’ny harona",
    "n1TauxConversion": "Tahan’ny fivarotana",
    "n1ExportComptable": "Famoahana kaonty",
    "n1RapportMensuel": "Tatitra isam-bolana",
    "n1RapportHebdo": "Tatitra isan-kerinandro",
    "n1AlerteCritique": "Fampitandremana maika",
    "n1ObjectifAtteint": "Tanjona tratra",
    "n1EnAttenteValidation": "Miandry fanamarinana",
    "n1ValidePar": "Nohamarinin’i",
    "n1DateCreation": "Daty nananganana",
    "n1DerniereMaj": "Fanavaozana farany",
    "n1EtatSysteme": "Toetran’ny rafitra",
    "n1ToutSynchronise": "Voa-sync daholo ny zava-drehetra",
    "n1PretProduction": "Vonona hampiasaina",
    "n1Documentation": "Torolalana"
  },
  "en": {
    "n1VueExecutive": "Unified executive view",
    "n1Audit2300Ok": "Bloc de béton 2,300 modules: OK",
    "n1Sync1Appel": "Single-call global sync",
    "n1MultiBoutiques": "Multi-store",
    "n1ChefDeZone": "Area manager",
    "n1TransfertStock": "Stock transfer",
    "n1ChiffreAffaires": "Revenue",
    "n1MargeNette": "Net margin",
    "n1MargeBrute": "Gross margin",
    "n1PanierMoyen": "Average cart",
    "n1TauxConversion": "Conversion rate",
    "n1ExportComptable": "Accounting export",
    "n1RapportMensuel": "Monthly report",
    "n1RapportHebdo": "Weekly report",
    "n1AlerteCritique": "Critical alert",
    "n1ObjectifAtteint": "Target reached",
    "n1EnAttenteValidation": "Pending approval",
    "n1ValidePar": "Approved by",
    "n1DateCreation": "Created date",
    "n1DerniereMaj": "Last updated",
    "n1EtatSysteme": "System status",
    "n1ToutSynchronise": "Everything synced",
    "n1PretProduction": "Production ready",
    "n1Documentation": "Documentation"
  }
});
  SF.i18nDev65 = D65;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    var dicts = [D65, SF.i18nDev64, SF.i18nDev63, SF.i18nDev62, SF.i18nDev61, SF.i18nDev60, SF.i18nExt, SF.i18n];
    for (var i = 0; i < dicts.length; i++) {
      if (dicts[i] && dicts[i][l] && dicts[i][l][cle]) return dicts[i][l][cle];
    }
    for (var j = 0; j < dicts.length; j++) {
      if (dicts[j] && dicts[j].fr && dicts[j].fr[cle]) return dicts[j].fr[cle];
    }
    return cle;
  };

  SF.cloudKvGetAllApps = function (rpcFn, workspace, scope) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ ok: false, entries: {} });
    return rpcFn('cloud_kv_get_all_apps', { p_workspace: workspace, p_scope: scope || 'USER' })
      .catch(function () { return { ok: false, entries: {} }; });
  };

  SF.ownerSuiteDashboard047 = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_suite_dashboard_047', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-66 : 12 clés finales (300/900) + Vérification Crypto SHA-256 (048) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev66) return;
  SF.__dev66 = true;

  var D66 = Object.freeze({
  "fr": {
    "n1VerifCrypto": "Vérification cryptographique",
    "n1ChaineVerifiee": "Chaîne SHA-256 recalculée et valide",
    "n1Audit2800Ok": "Bloc de béton 2 800 modules : OK",
    "n1CertificationOk": "Certification interne validée",
    "n1AucuneAlteration": "Aucune altération détectée",
    "n1EmpreinteSha": "Empreinte SHA-256",
    "n1ControleIntegrite": "Contrôle d’intégrité",
    "n1EntreesVerifiees": "Entrées vérifiées",
    "n1StatutGlobal": "Statut global",
    "n1DeploiementPret": "Prêt pour déploiement GitHub",
    "n1ProtectionActive": "Protection maximale active",
    "n1VersionSuite": "Version de la suite"
  },
  "mg": {
    "n1VerifCrypto": "Fanamarinana kriptografika",
    "n1ChaineVerifiee": "Voamarina sy marina ny rohy SHA-256",
    "n1Audit2800Ok": "Bloc de béton 2 800 maody : OK",
    "n1CertificationOk": "Voamarina ny fanamarinana anatiny",
    "n1AucuneAlteration": "Tsy misy fanovana tsy ara-dalàna hita",
    "n1EmpreinteSha": "Diatànana SHA-256",
    "n1ControleIntegrite": "Fanamarinana fahamarinana",
    "n1EntreesVerifiees": "Hetsika voamarina",
    "n1StatutGlobal": "Toetra ankapobeny",
    "n1DeploiementPret": "Vonona halefa ao amin’ny GitHub",
    "n1ProtectionActive": "Fiarovana farany ambony mandeha",
    "n1VersionSuite": "Endriky ny rindranasa"
  },
  "en": {
    "n1VerifCrypto": "Cryptographic verification",
    "n1ChaineVerifiee": "SHA-256 chain recomputed and valid",
    "n1Audit2800Ok": "Bloc de béton 2,800 modules: OK",
    "n1CertificationOk": "Internal certification passed",
    "n1AucuneAlteration": "No tampering detected",
    "n1EmpreinteSha": "SHA-256 fingerprint",
    "n1ControleIntegrite": "Integrity check",
    "n1EntreesVerifiees": "Verified entries",
    "n1StatutGlobal": "Overall status",
    "n1DeploiementPret": "Ready for GitHub deployment",
    "n1ProtectionActive": "Maximum protection active",
    "n1VersionSuite": "Suite version"
  }
});
  SF.i18nDev66 = D66;

  SF.tr = function (cle, langue) {
    var l = (langue || (typeof localStorage !== 'undefined' && localStorage.getItem('langue')) || 'fr').toLowerCase().slice(0, 2);
    var dicts = [D66, SF.i18nDev65, SF.i18nDev64, SF.i18nDev63, SF.i18nDev62, SF.i18nDev61, SF.i18nDev60, SF.i18nExt, SF.i18n];
    for (var i = 0; i < dicts.length; i++) {
      if (dicts[i] && dicts[i][l] && dicts[i][l][cle]) return dicts[i][l][cle];
    }
    for (var j = 0; j < dicts.length; j++) {
      if (dicts[j] && dicts[j].fr && dicts[j].fr[cle]) return dicts[j].fr[cle];
    }
    return cle;
  };

  SF.ownerVerifyChainFull048 = function (rpcFn, workspace, limit) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ ok: false });
    return rpcFn('owner_verify_chain_full_048', { p_workspace: workspace, p_limit: Number(limit) || 500 })
      .catch(function () { return { ok: false }; });
  };

  SF.ownerSuiteMaster048 = function (rpcFn, workspace) {
    if (typeof rpcFn !== 'function' || !workspace) return Promise.resolve({ status: 'A_VERIFIER' });
    return rpcFn('owner_suite_master_048', { p_workspace: workspace, p_payload: {} })
      .catch(function () { return { status: 'A_VERIFIER' }; });
  };
})();

/* === DEV-67 : Utilitaires métier récupérés de « Anatomie JS » (adaptés Supabase/PWA) === */
(function () {
  var SF = window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {};
  if (SF.__dev67) return;
  SF.__dev67 = true;

  SF.slugify = function (text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  SF.formatMoney = function (amount, currency) {
    var cur = String(currency || 'MGA').toUpperCase();
    var symbols = { MGA: 'Ar', EUR: '€', USD: '$', CNY: '¥' };
    var sym = symbols[cur] || cur;
    var n = Number(amount) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: cur === 'MGA' ? 0 : 2 }) + ' ' + sym;
  };

  SF.isValidEmail = function (email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  };

  SF.isValidPhoneMG = function (phone) {
    return /^(\+?261|0)[0-9]{9}$/.test(String(phone || '').replace(/\s+/g, ''));
  };

  SF.generateOrderCode = function () {
    var d = new Date();
    var y = String(d.getFullYear()).slice(-2);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var arr = new Uint8Array(3);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < 3; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    var hex = Array.prototype.map.call(arr, function (b) { return b.toString(16).padStart(2, '0'); }).join('').toUpperCase();
    return 'CMD-' + y + m + day + '-' + hex;
  };

  SF.calcShippingRegionMG = function (region, subtotal, freeThreshold) {
    var sub = Number(subtotal) || 0;
    var thr = Number(freeThreshold) > 0 ? Number(freeThreshold) : 100000;
    if (sub <= 0 || sub >= thr) return 0;
    var rates = {
      'Analamanga': 3000,
      'Vakinankaratra': 4000,
      'Toamasina': 5000,
      'Atsimo-Andrefana': 8000,
      'default': 6000
    };
    return Object.prototype.hasOwnProperty.call(rates, region) ? rates[region] : rates.default;
  };

  SF.validateCouponPublic = function (supabaseUrl, anonKey, workspace, code, subtotal) {
    if (!supabaseUrl || !anonKey || !workspace || !code) {
      return Promise.resolve({ valid: false, reason: 'Code promo invalide' });
    }
    return fetch(String(supabaseUrl).replace(/\/+$/, '') + '/rest/v1/rpc/boutique_validate_coupon', {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_workspace: workspace, p_code: String(code), p_subtotal: Number(subtotal) || 0 })
    }).then(function (r) {
      return r.ok ? r.json() : { valid: false, reason: 'Validation indisponible' };
    }).catch(function () {
      return { valid: false, reason: 'Erreur réseau' };
    });
  };

  SF.validateCouponAuto = function (supabaseUrl, anonKey, code, subtotal) {
    if (!supabaseUrl || !anonKey || !code) {
      return Promise.resolve({ valid: false, reason: 'Code promo invalide' });
    }
    return fetch(String(supabaseUrl).replace(/\/+$/, '') + '/rest/v1/rpc/boutique_validate_coupon_auto', {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: String(code), p_subtotal: Number(subtotal) || 0 })
    }).then(function (r) {
      return r.ok ? r.json() : { valid: false, reason: 'Validation indisponible' };
    }).catch(function () {
      return { valid: false, reason: 'Erreur réseau' };
    });
  };
})();
