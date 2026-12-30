function __nettoyerNomReseauTest(s){return String(s||'').replace(/r[eé]seau\s+vendeurs?\s*[–—-]?\s*test\s*[·•–—-]?\s*/gi,'').replace(/\s*[–—-]\s*test\b/gi,'').replace(/^[\s·•–—-]+|[\s·•–—-]+$/g,'').trim();}
/* Marketing Automatique — V3.2.5 / espace « Liaison N°1 ⇄ N°2 / N°3 / N°4 » (DEV-31 / DEV-51)
   Un seul centre de commande divisé en 3 onglets distincts :
   - Onglet 1 : N°1 ⇄ N°2 (Vendeurs terrain) — intact.
   - Onglet 2 : N°1 ⇄ N°3 (Boutique en ligne) — commandes, membres, commentaires, avis, zones.
   - Onglet 3 : N°1 ⇄ N°4 (Livreur & Mobile Money 50/50) — pipeline, livreurs actifs, journal d'audit.
   Utilise la RPC sécurisée propriétaire owner_liaison_status (migration 040) via M.reseau.rpc.
   Chargé après v323-reseau.js (qui expose M.reseau). */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Liaison] noyau absent'); return; }
  if (window.__MA323PONT) return;
  window.__MA323PONT = true;

  var E = M.E, C = M.C, N = M.N, card = M.card, kpi = M.kpi, icon = M.icon;
  var dernierRapportTexte = '';
  var ongletActif = 'n2'; // 'n2' | 'n3' | 'n4'
  var CPN = { loaded: false, busy: false, list: [], err: null };
  var HLTH = { busy: false, data: null, err: null };
  var FRAUD = { busy: false, data: null, err: null };
  var ALRT = { loaded: false, busy: false, list: [], err: null };
  var RLSA = { busy: false, tables: [], err: null };
  var TIER_ACT = { loaded: false, tier: 1, tiers: [1] };
  var EXT = { loaded: false, busy: false, err: '', data: null, last: null };

  (function () {
    if (document.getElementById('p325-pont-css')) return;
    var st = document.createElement('style'); st.id = 'p325-pont-css';
    st.textContent = [
      '.pont-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0 14px}',
      '.pont-tab{display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--sf);color:var(--tx);font-weight:700;font-size:.88em;cursor:pointer;transition:all .15s}',
      '.pont-tab:hover{border-color:var(--ac)}',
      '.pont-tab.on{background:var(--ac);border-color:var(--ac);color:#fff;box-shadow:0 4px 12px rgba(24,119,242,.22)}',
      '.pont-tab .pt-sub{display:block;font-size:.73em;font-weight:500;opacity:.82;margin-top:2px}',
      '.pont-tab .pt-txt{text-align:left;line-height:1.2}',
      '.pont-tab .pt-ico{font-size:1.25em;flex-shrink:0}',
      '.pont-flux{display:grid;grid-template-columns:1fr 46px 1fr;gap:10px;align-items:stretch;margin:8px 0 4px}',
      '.pont-col{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--sf)}',
      '.pont-col h4{margin:0 0 6px;font-size:.92em}',
      '.pont-col ul{margin:0;padding-left:16px}',
      '.pont-col li{margin:4px 0;font-size:.86em}',
      '.pont-mid{display:flex;align-items:center;justify-content:center;font-size:1.5em;color:var(--mut)}',
      '.pont-row{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line2);flex-wrap:wrap}',
      '.pont-row:last-child{border-bottom:0}',
      '.pont-row b{font-size:.92em}',
      '.pont-row .sub{display:block;margin-top:2px}',
      '.pont-ok{color:#1d6b45}.pont-ko{color:#a33}.pont-warn{color:#8a5a00}',
      '.pont-etape{display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--line2)}',
      '.pont-etape:last-child{border-bottom:0}',
      '.pont-etape i{flex:0 0 22px;height:22px;border-radius:50%;background:var(--ac);color:#fff;font-style:normal;font-size:.74em;display:flex;align-items:center;justify-content:center}',
      '.pont-table{width:100%;border-collapse:collapse;font-size:.85em;margin-top:4px}',
      '.pont-table th,.pont-table td{padding:7px 8px;border-bottom:1px solid var(--line2);text-align:left;vertical-align:top}',
      '.pont-table th{font-size:.76em;text-transform:uppercase;color:var(--mut);white-space:nowrap}',
      '.pont-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.75em;font-weight:700;border:1px solid currentColor;white-space:nowrap}',
      '.pont-taches-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:6px 0}',
      '.pont-tache{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--sf);display:flex;flex-direction:column;justify-content:space-between;gap:8px}',
      '.pont-tache b{font-size:.9em}',
      '.pont-tache .sub{font-size:.8em}',
      '.pont-pipe{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin:6px 0}',
      '.pont-pipe-box{border:1px solid var(--line);border-radius:10px;padding:10px;background:var(--sf);text-align:center}',
      '.pont-pipe-box b{display:block;font-size:1.35em;line-height:1.1}',
      '.pont-pipe-box span{display:block;font-size:.74em;color:var(--mut);margin-top:4px}',
      '.pont-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:6px 0}','.pont-field{display:flex;flex-direction:column;gap:4px}','.pont-field.full{grid-column:1/-1}','.pont-field label{font-size:.76em;font-weight:700;color:var(--mut);text-transform:uppercase}','.pont-field input,.pont-field select,.pont-field textarea{padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--sf);color:var(--tx);font:inherit;font-size:.88em}','.pont-msg{font-size:.84em;font-weight:700;margin-top:6px}',
      '@media(max-width:760px){.pont-tabs{grid-template-columns:1fr}.pont-tab{justify-content:flex-start}.pont-flux{grid-template-columns:1fr}.pont-mid{transform:rotate(90deg);padding:2px 0}}'
    ].join('');
    document.head.appendChild(st);
  })();

  function dateFr(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return '—'; }
  }

  function badgeStatutCmd(s) {
    var map = {
      ATTENTE_VERIF_DEPOT: ['En attente dépôt', 'pont-warn'],
      EN_DOUTE: ['En doute', 'pont-ko'],
      DEPOT_VALIDE: ['Dépôt validé', 'pont-ok'],
      PREPARATION_N1: ['Préparation N°1', 'pont-ok'],
      PRET_A_LIVRER: ['Prêt à livrer', 'pont-ok'],
      LIVRAISON_OK: ['Livré OK', 'pont-ok'],
      ANNULEE: ['Annulée', 'pont-ko']
    };
    var info = map[s] || [s || '—', ''];
    return '<span class="pont-badge ' + info[1] + '">' + E(info[0]) + '</span>';
  }

  function barreOnglets() {
    var n3Orders = EXT.data && EXT.data.n3 ? N(EXT.data.n3.orders_today || 0) : null;
    var n4Wait = EXT.data && EXT.data.n4 ? (N(EXT.data.n4.en_attente_verif || 0) + N(EXT.data.n4.en_doute || 0)) : null;
    return '<div class="pont-tabs" role="tablist" aria-label="Canaux de liaison">' +
      '<button type="button" class="pont-tab ' + (ongletActif === 'n2' ? 'on' : '') + '" role="tab" data-p323="pont-canal" data-c="n2">' +
        '<span class="pt-ico">📱</span><span class="pt-txt"><span>N°1 ⇄ N°2</span><span class="pt-sub">Vendeurs terrain</span></span></button>' +
      '<button type="button" class="pont-tab ' + (ongletActif === 'n3' ? 'on' : '') + '" role="tab" data-p323="pont-canal" data-c="n3">' +
        '<span class="pt-ico">🛍️</span><span class="pt-txt"><span>N°1 ⇄ N°3' + (n3Orders != null ? ' (' + n3Orders + ')' : '') + '</span><span class="pt-sub">Boutique en ligne</span></span></button>' +
      '<button type="button" class="pont-tab ' + (ongletActif === 'n4' ? 'on' : '') + '" role="tab" data-p323="pont-canal" data-c="n4">' +
        '<span class="pt-ico">🚚</span><span class="pt-txt"><span>N°1 ⇄ N°4' + (n4Wait != null && n4Wait > 0 ? ' (' + n4Wait + ' !)' : '') + '</span><span class="pt-sub">Livreur &amp; 50/50</span></span></button>' +
      '</div>';
  }

  function reRender() {
    if (M.go) M.go('p323-pont');
  }

  function chargerLiaisonsExt(force) {
    var Rn = M.reseau;
    if (!Rn || !Rn.connecte || !Rn.connecte() || !Rn.rpc) return Promise.resolve(null);
    if (EXT.busy) return Promise.resolve(null);
    if (EXT.loaded && !force) return Promise.resolve(EXT.data);
    EXT.busy = true;
    EXT.err = '';
    return Rn.rpc('owner_liaison_status', {}).then(function (res) {
      EXT.data = res || null;
      EXT.loaded = true;
      EXT.busy = false;
      EXT.err = '';
      EXT.last = new Date().toISOString();
      if (ongletActif === 'n3' || ongletActif === 'n4') reRender();
      return res;
    }).catch(function (err) {
      EXT.busy = false;
      EXT.loaded = true;
      EXT.err = (err && err.message) ? String(err.message) : String(err || 'Erreur RPC');
      if (ongletActif === 'n3' || ongletActif === 'n4') reRender();
      return null;
    });
  }

  function logEvenement(canal, direction, action, statut, details) {
    var Rn = M.reseau;
    if (!Rn || !Rn.rpc) return Promise.reject(new Error('Réseau non connecté'));
    return Rn.rpc('owner_liaison_log_event', {
      canal: canal,
      direction: direction,
      action: action,
      statut: statut || 'OK',
      details: details || {}
    });
  }

  function blocReglesOr() {
    var S = window.SOCLE_FEDERATEUR;
    if (!S || !S.reglesOr) return '';
    return card('Règles d’or du réseau (DEV-08 · Socle fédérateur)',
      S.reglesOr.map(function (r) {
        return '<div class="pont-row"><div><b>' + E(r.id) + ' · ' + E(r.titre) + '</b><span class="sub">' + E(r.regle) + '</span></div></div>';
      }).join(''),
      'Version fédérée ' + E(S.version) + ' · schéma requis ' + E(S.schemaRequis));
  }

  function blocRestrictions() {
    var S = window.SOCLE_FEDERATEUR;
    if (!S || !S.restrictions) return '';
    var fen = S.etatFenetreSync ? S.etatFenetreSync() : { active: true, libelle: '06h–18h' };
    var entete = '<div class="pont-row"><div><b class="' + (fen.active ? 'pont-ok' : 'pont-warn') + '">' +
      (fen.active ? '🟢 ' : '🌙 ') + E(fen.libelle) + '</b><span class="sub">Plage opérationnelle recommandée pour les remontées terrain (' + E(S.limites.syncDonneesSec) + 's données · ' + E(S.limites.syncChatSec) + 's chat).</span></div></div>';
    return card('Restrictions & verrous actifs (Socle fédérateur)',
      entete + S.restrictions.map(function (r) {
        return '<div class="pont-row"><div><b>🔒 ' + E(r.id) + ' · ' + E(r.titre) + '</b><span class="sub">' + E(r.regle) + '</span></div></div>';
      }).join(''),
      'Verrous appliqués automatiquement sur les 4 logiciels.');
  }

  /* ---------- État non connecté ---------- */
  function vueHorsLigne() {
    var S = window.SOCLE_FEDERATEUR;
    var ctx = (S && S.verifierContexteCrypto) ? S.verifierContexteCrypto() : { ok: true };
    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaisons · Logiciel N°1 ⇄ N°2 / N°3 / N°4</p><h1>Le centre de liaison des 4 logiciels</h1>' +
      '<p>Connectez Supabase une seule fois pour superviser simultanément vos vendeurs (N°2), votre boutique en ligne (N°3) et vos livraisons (N°4).</p></div></div>' +
      (!ctx.ok ? '<div class="p323-alert">⚠️ ' + E(ctx.raison) + ' ' + E(ctx.conseil) + '</div>' : '') +
      barreOnglets() +
      card('État du pont', '<div class="pont-row"><div><b class="pont-ko">Non relié</b><span class="sub">Aucune base commune n’est encore connectée depuis cet appareil.</span></div><button class="mini" data-view="p323-reseau" data-p323="go">Relier le réseau</button></div>' +
        '<div class="pont-row"><div><b>Ce qu’il faut</b><span class="sub">L’adresse du projet Supabase, sa clé publique, et l’e-mail du propriétaire. Aucune clé secrète n’est utilisée.</span></div></div>',
        'La connexion se fait une seule fois ; ensuite le pont se recharge tout seul.') +
      card('Les 3 liaisons gérées depuis cet écran',
        '<div class="pont-etape"><i>1</i><div><b>N°1 ⇄ N°2 (Vendeurs terrain)</b><br><span class="sub">Catalogue, prix P1–P4, stock, ventes terrain, demandes et appareils.</span></div></div>' +
        '<div class="pont-etape"><i>2</i><div><b>N°1 ⇄ N°3 (Boutique en ligne)</b><br><span class="sub">Catalogue public P1, commandes clients, membres, réactions/avis et zones de livraison.</span></div></div>' +
        '<div class="pont-etape"><i>3</i><div><b>N°1 ⇄ N°4 (Livreur &amp; 50/50)</b><br><span class="sub">Contrôle dépôts/soldes Mobile Money, livreurs actifs, statuts et journal d’audit.</span></div></div>') +
      blocRestrictions() +
      blocReglesOr();
  }

  /* ---------- ONGLET 1 : N°1 ⇄ N°2 (Vendeurs) ---------- */
  function corpsN2(R) {
    var d = R.data || null;
    if (!d) return barreOnglets() + '<p class="sub">Lecture du pont…</p>' + card('Rien à afficher pour l’instant', '<p class="sub">La console n’a pas encore répondu. <button class="mini" data-p323="go" data-view="p323-reseau">Ouvrir la console</button></p>');

    var S = window.SOCLE_FEDERATEUR;
    var seuilStock = (S && S.limites && S.limites.reservationStockMin) ? S.limites.reservationStockMin : 10;
    var produits = d.produits || [], variantes = d.variantes || [], prix = d.prix || {}, stocks = d.stocks || {};
    var vActives = variantes.filter(function (v) { return v.active !== false; });
    var publiees = vActives.filter(function (v) { return prix[v.id]; });
    var sansPrix = vActives.filter(function (v) { return !prix[v.id]; });
    var avecStock = vActives.filter(function (v) { return N(stocks[v.id] || 0) > 0; });
    var stockCritique = vActives.filter(function (v) { return !v.is_service && N(stocks[v.id] || 0) <= seuilStock; });
    var paliers = { 1: 0, 2: 0, 3: 0, 4: 0 };
    Object.keys(d.prixT || {}).forEach(function (vid) { Object.keys(d.prixT[vid]).forEach(function (k) { if (paliers[k] != null) paliers[k]++; }); });
    var comptes = d.comptes || [], actifs = comptes.filter(function (c) { return c.actif !== false; });

    var ventes = d.ventes || [], auj = new Date(); auj.setHours(0, 0, 0, 0);
    var ventesJour = ventes.filter(function (s) { return s.status !== 'cancelled' && s.sold_at && new Date(s.sold_at) >= auj; });
    var caJour = ventesJour.reduce(function (a, s) { return a + N(s.total) - N(s.returned_amount); }, 0);
    var demandes = d.demandes || [];
    var corrections = (d.corrections || []).filter(function (x) { return !x.status || x.status === 'pending' || x.statut === 'en_attente'; });
    var reinits = (d.reinits || []).filter(function (x) { return !x.status || x.status === 'pending' || x.statut === 'en_attente'; });
    var appele = (d.appareils || []);

    var diag = [];
    diag.push([publiees.length > 0, publiees.length + ' variante(s) publiée(s) sur ' + vActives.length + ' active(s)',
      publiees.length ? 'Le catalogue des vendeurs n’est pas vide.' : 'Aucune variante n’a de prix P1 : le catalogue du vendeur sera vide.']);
    diag.push([sansPrix.length === 0, sansPrix.length ? sansPrix.length + ' variante(s) sans prix' : 'Toutes les variantes ont un prix',
      sansPrix.length ? 'Ces références n’apparaîtront pas chez les vendeurs. Complétez le palier P1.' : 'Rien à compléter.']);
    diag.push([actifs.length >= 4, actifs.length + ' compte(s) vendeur actif(s)',
      actifs.length >= 4 ? 'Les quatre vendeurs peuvent se connecter.' : 'Moins de quatre comptes actifs : vérifiez l’onglet Vendeurs.']);
    var sansPalier = actifs.filter(function (c) { return !c.palier && !(c.tiers && c.tiers.length); });
    diag.push([sansPalier.length === 0, sansPalier.length ? sansPalier.length + ' compte(s) sans palier de prix' : 'Paliers attribués',
      sansPalier.length ? 'Un compte sans palier ne voit aucun prix. Attribuez P1 au minimum.' : 'Chaque compte sait quel prix appliquer.']);
    diag.push([avecStock.length > 0, avecStock.length + ' variante(s) en stock' + (stockCritique.length ? ' (' + stockCritique.length + ' sous seuil ≤ ' + seuilStock + ')' : ''),
      avecStock.length ? 'Il y a de la marchandise à vendre.' : 'Stock à zéro : le serveur refusera les ventes.']);
    diag.push([demandes.length + corrections.length + reinits.length === 0,
      (demandes.length + corrections.length + reinits.length) + ' demande(s) à traiter',
      (demandes.length + corrections.length + reinits.length) ? 'Un vendeur attend votre décision : il ne peut pas avancer sans elle.' : 'Aucune demande en attente.']);
    var ct = d.contrat || null;
    var sch = ct && ct.schema ? String(ct.schema) : '';
    diag.push([!!sch && sch >= '030', sch ? 'Serveur en schéma ' + sch + ' · version ' + (ct.version || '—') : 'Contrat serveur illisible',
      sch ? (sch >= '030' ? 'Le serveur connaît les sept fonctions du terrain : caisse, frais, tournée et objectif fonctionnent.'
        : 'Migration 030 non exécutée : la caisse et les tournées du N°2 resteront fermées.')
        : 'Le serveur ne répond pas au contrat : exécutez la migration 030.']);

    var lignesDiag = diag.map(function (x) {
      var etat = x[0] ? 'pont-ok' : 'pont-warn';
      return '<div class="pont-row"><div><b class="' + etat + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    var matriceRows = comptes.slice().sort(function (a, b) {
      return N(a.seller_no || a.numero || 999) - N(b.seller_no || b.numero || 999);
    }).map(function (c) {
      var cid = c.id || c.user_id || c.account_id;
      var actif = c.actif !== false;
      var pal = c.palier ? ('P' + c.palier) : (c.tiers && c.tiers.length ? ('P' + c.tiers.join('/P')) : 'Aucun');
      var nbApp = appele.filter(function (ap) { return ap.seller_id === cid || ap.account_id === cid || ap.user_id === cid; }).length;
      var nbV = ventesJour.filter(function (v) { return v.seller_id === cid || v.account_id === cid || v.user_id === cid; }).length;
      var pret = actif && pal !== 'Aucun';
      return '<tr>' +
        '<td><b>N°' + E(c.seller_no || c.numero || '—') + '</b></td>' +
        '<td>' + E(c.nom_affichage || c.display_name || c.nom || 'Vendeur') + '</td>' +
        '<td>' + E(pal) + '</td>' +
        '<td>' + E(nbApp) + '</td>' +
        '<td>' + E(nbV) + '</td>' +
        '<td><span class="pont-badge ' + (pret ? 'pont-ok' : 'pont-warn') + '">' + (pret ? 'Prêt' : (!actif ? 'Inactif' : 'Sans palier')) + '</span></td>' +
        '</tr>';
    }).join('');
    var carteMatrice = card('Matrice de santé par vendeur',
      comptes.length
        ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>N°</th><th>Vendeur</th><th>Palier</th><th>Appareils</th><th>Ventes jour</th><th>Statut</th></tr></thead><tbody>' + matriceRows + '</tbody></table></div>'
        : '<p class="sub">Aucun compte vendeur chargé pour le moment.</p>',
      'Chaque vendeur doit être actif et doté d’au moins un palier (P1–P4) pour vendre.');

    var demoTrouves = (S && S.estProduitDemo) ? produits.filter(function (p) { return S.estProduitDemo(p.name || p.nom); }) : [];
    var ctx = (S && S.verifierContexteCrypto) ? S.verifierContexteCrypto() : { ok: true };
    var fr = (S && S.verifierFraicheurSync) ? S.verifierFraicheurSync(R.last) : { ok: true, libelle: '—' };
    var coh = (S && S.verifierCoherenceContrat) ? S.verifierCoherenceContrat(d.contrat) : { ok: true, raison: '' };
    var profApp = (S && S.detecterProfilAppareil) ? S.detecterProfilAppareil() : { libelle: 'Standard' };
    var jn = (S && S.verifierModeJourNuit) ? S.verifierModeJourNuit() : { coherent: true, libelle: '☀️ Mode Jour' };
    var auditLignes = [
      [fr.ok && coh.ok, 'Synchronisation & empreinte (' + (S ? S.empreinte : '—') + ') · ' + fr.libelle,
        coh.ok ? 'Contrat serveur et socle fédérateur alignés.' : coh.raison],
      [demoTrouves.length === 0, demoTrouves.length === 0 ? 'Catalogue propre (0 produit démo 029)' : demoTrouves.length + ' produit(s) démo 029 encore présent(s)',
        demoTrouves.length === 0 ? 'Prêt pour des données réelles.' : 'Exécutez Z-OPTIONNEL-nettoyer-produits-demo-029.sql avant d’ouvrir en réel.'],
      [ctx.ok, ctx.ok ? 'Contexte sécurisé actif (HTTPS / localhost)' : 'Contexte HTTP non sécurisé détecté',
        ctx.ok ? 'Le chiffrement local et le PIN fonctionnent.' : ctx.conseil],
      [jn.coherent, jn.libelle + ' · Appareil : ' + profApp.libelle,
        'Interface adaptée automatiquement (Android / Tablette / Ordinateur) et contraste vérifié.'],
      [!!S, S ? 'Socle fédérateur actif (V' + S.version + ' · rév. ' + S.revision + ')' : 'Socle fédérateur non chargé',
        'Garantit la cohérence des règles entre les 4 logiciels.']
    ].map(function (x) {
      return '<div class="pont-row"><div><b class="' + (x[0] ? 'pont-ok' : 'pont-warn') + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    var flux = '<div class="pont-flux">' +
      '<div class="pont-col"><h4>🏢 Logiciel N°1 envoie vers N°2</h4><ul>' +
      '<li><b>' + E(publiees.length) + '</b> variante(s) publiée(s) — ' + E(produits.length) + ' produit(s)</li>' +
      '<li>Prix : P1 <b>' + E(paliers[1]) + '</b> · P2 <b>' + E(paliers[2]) + '</b> · P3 <b>' + E(paliers[3]) + '</b> · P4 <b>' + E(paliers[4]) + '</b></li>' +
      '<li><b>' + E(avecStock.length) + '</b> variante(s) avec du stock</li>' +
      '<li><b>' + E(actifs.length) + '</b> compte(s) vendeur actif(s)</li>' +
      '<li>Modules ouverts compte par compte</li>' +
      '</ul></div>' +
      '<div class="pont-mid">⇄</div>' +
      '<div class="pont-col"><h4>📱 Logiciel N°2 renvoie vers N°1</h4><ul>' +
      '<li><b>' + E(ventesJour.length) + '</b> vente(s) aujourd’hui — ' + E(C(caJour)) + '</li>' +
      '<li><b>' + E(ventes.length) + '</b> vente(s) dans les 100 dernières</li>' +
      '<li><b>' + E(demandes.length) + '</b> annulation/retour à décider</li>' +
      '<li><b>' + E(corrections.length + reinits.length) + '</b> correction(s) ou réinitialisation(s)</li>' +
      '<li><b>' + E(appele.length) + '</b> appareil(s) connu(s)</li>' +
      '</ul></div>' +
      '</div>';

    var poles = [
      ['etat', 'État'], ['ventes', 'Ventes'], ['stock', 'Stock'], ['catalogue', 'Prix P1–P4'],
      ['demandes', 'Demandes'], ['vendeurs', 'Vendeurs'], ['appareils', 'Appareils'],
      ['equipe', 'Équipe'], ['messages', 'Messages'], ['profils', 'Profils'], ['reglages', 'Réglages']
    ];
    var actions = '<div class="p323-actions">' +
      '<button class="mini" data-p323="go" data-view="p323-demandes">Boîte de réception unifiée</button>' +
      '<button class="mini" data-p323="go" data-view="p323-reseau">Console réseau complète</button>' +
      poles.map(function (pl) { return '<button class="mini" data-p323="pont-onglet" data-v="' + pl[0] + '">' + pl[1] + '</button>'; }).join('') +
      '<button class="mini" data-p323="pont-copier">Copier le diagnostic</button>' +
      '<button class="mini" data-p323="pont-publier-031">Publier réglages (031)</button>' +
      '<button class="mini" data-p323="pont-maj-pwa">Forcer mise à jour appli</button>' +
      '</div>';

    var tachesRapides = '<div class="pont-taches-grid">' +
      '<div class="pont-tache"><div><b>1 · Prix P1–P4 & Catalogue</b><span class="sub">' + E(publiees.length) + '/' + E(vActives.length) + ' publiées · ' + E(sansPrix.length) + ' sans prix</span></div><div><button class="mini" data-p323="pont-onglet" data-v="catalogue">Gérer Prix P1–P4</button></div></div>' +
      '<div class="pont-tache"><div><b>2 · Stock & Ruptures</b><span class="sub">' + E(avecStock.length) + ' en stock · ' + E(stockCritique.length) + ' sous seuil</span></div><div><button class="mini" data-p323="pont-onglet" data-v="stock">Contrôler le Stock</button></div></div>' +
      '<div class="pont-tache"><div><b>3 · Ventes & Encaissements</b><span class="sub">' + E(ventesJour.length) + ' aujourd’hui · ' + E(C(caJour)) + '</span></div><div><button class="mini" data-p323="pont-onglet" data-v="ventes">Voir les Ventes</button></div></div>' +
      '<div class="pont-tache"><div><b>4 · Demandes & Messages</b><span class="sub">' + E(demandes.length + corrections.length + reinits.length) + ' en attente</span></div><div class="p323-actions"><button class="mini" data-p323="go" data-view="p323-demandes">Boîte unifiée</button><button class="mini" data-p323="go" data-view="p323-messages">Messagerie</button></div></div>' +
      '<div class="pont-tache"><div><b>5 · Boutique N°3</b><span class="sub">Superviser la liaison directe</span></div><div class="p323-actions"><button class="mini" data-p323="pont-canal" data-c="n3">Ouvrir N°1 ⇄ N°3</button><a class="mini" href="../boutique/index.html" target="_blank" rel="noopener">Voir site</a></div></div>' +
      '<div class="pont-tache"><div><b>6 · Livreur N°4</b><span class="sub">Contrôle Mobile Money 50/50</span></div><div class="p323-actions"><button class="mini" data-p323="pont-canal" data-c="n4">Ouvrir N°1 ⇄ N°4</button><a class="mini" href="../livreur/index.html" target="_blank" rel="noopener">Voir site</a></div></div>' +
      '</div>';

    var nbAlertes = diag.filter(function (x) { return !x[0]; }).length;
    dernierRapportTexte = [
      '=== DIAGNOSTIC LIAISON N°1 <-> N°2 (V' + (S ? S.version : '3.2.5') + ') ===',
      'Date : ' + dateFr(R.last || new Date().toISOString()),
      'Bilan : ' + (nbAlertes === 0 ? 'TOUT AU VERT' : nbAlertes + ' point(s) à vérifier'),
      'Ventes jour : ' + ventesJour.length + ' | CA jour : ' + C(caJour),
      'Demandes en attente : ' + (demandes.length + corrections.length + reinits.length)
    ].concat(diag.map(function (x) { return (x[0] ? '[OK] ' : '[WARN] ') + x[1] + ' — ' + x[2]; })).join('\n');

    var verdictMatin = nbAlertes === 0
      ? '<div class="pont-row" style="margin-bottom:8px"><b class="pont-ok">☀️ Bilan du matin : tout est au vert — le réseau vendeurs N°1 ⇄ N°2 est prêt.</b></div>'
      : '<div class="pont-row" style="margin-bottom:8px"><b class="pont-warn">☀️ Bilan du matin : ' + nbAlertes + ' point(s) à vérifier avant d’ouvrir le terrain.</b></div>';

    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison 1/3 · Logiciel N°1 ⇄ Logiciel N°2</p><h1>Pont Vendeurs ' +
      (R.err ? 'en erreur' : 'relié') + '</h1><p>' + E(R.cfgNom || 'Espace de travail') + ' · lecture du ' + E(dateFr(R.last)) + '</p></div>' +
      '<button class="mini" data-p323="pont-reload">Actualiser</button></div>' +
      barreOnglets() +
      (R.err ? '<div class="p323-alert">⚠️ ' + E(R.err) + '</div>' : '') + verdictMatin +
      '<div class="p323-kpis">' + kpi('Ventes aujourd’hui', ventesJour.length) + kpi('Chiffre du jour', C(caJour)) +
      kpi('À décider', demandes.length + corrections.length + reinits.length, (demandes.length + corrections.length + reinits.length) ? 'warn' : '') +
      kpi('Catalogue publié', publiees.length + '/' + vActives.length) + '</div>' +
      card('⚡ Accès rapide aux 3 canaux & tâches', tachesRapides) +
      card('Qui envoie quoi (N°1 ⇄ N°2)', flux, 'Lecture seule : rien n’est modifié depuis cet écran.') +
      carteMatrice +
      card('Diagnostic de liaison — un vendeur peut-il travailler ?', lignesDiag) +
      card('Audit Pré-Production (bascule vers données réelles)', auditLignes) +
      card('Passer à l’action', actions) +
      blocRestrictions() +
      blocReglesOr();
  }

  function blocErreurMigration040(errMsg) {
    return card('Migration Supabase 040 requise pour les vues directes N°3 / N°4',
      '<div class="pont-row"><div><b class="pont-warn">⚠ La fonction serveur owner_liaison_status n’a pas encore répondu</b>' +
      '<span class="sub">Détail : ' + E(errMsg || 'fonction absente') + '</span>' +
      '<span class="sub">Collez et exécutez le fichier <b>06-Base-Supabase/2-a-valider/040_liaisons_n1_n3_n4.sql</b> dans l’éditeur SQL de Supabase, puis cliquez sur « Actualiser ».</span></div>' +
      '<button class="mini" data-p323="pont-ext-reload">Actualiser</button></div>');
  }

  /* ---------- ONGLET 2 : N°1 ⇄ N°3 (Boutique en ligne) ---------- */
  function corpsN3(R) {
    if (!EXT.loaded && !EXT.busy) setTimeout(function () { chargerLiaisonsExt(false); }, 0);
    var dN1 = R.data || {};
    var vActives = (dN1.variantes || []).filter(function (v) { return v.active !== false; });
    var publiees = vActives.filter(function (v) { return (dN1.prix || {})[v.id]; });
    var avecStock = vActives.filter(function (v) { return N((dN1.stocks || {})[v.id] || 0) > 0; });

    var head = '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison 2/3 · Logiciel N°1 ⇄ Logiciel N°3</p><h1>Pont Boutique en ligne ' +
      (EXT.err ? 'à activer' : 'relié') + '</h1><p>' + E(R.cfgNom || 'Espace de travail') + ' · lecture du ' + E(dateFr(EXT.last || R.last)) + '</p></div>' +
      '<div class="p323-actions"><button class="mini" data-p323="pont-ext-reload">Actualiser</button><a class="mini" href="../boutique/index.html" target="_blank" rel="noopener">Ouvrir la Boutique</a></div></div>' +
      barreOnglets();

    if (EXT.busy && !EXT.data) return head + card('Chargement de la liaison N°1 ⇄ N°3…', '<p class="sub">Lecture des données en direct depuis Supabase…</p>');
    if (EXT.err) return head + blocErreurMigration040(EXT.err);

    var n3 = (EXT.data && EXT.data.n3) || {};
    var tables = (EXT.data && EXT.data.tables) || {};
    var orders = Array.isArray(n3.recent_orders) ? n3.recent_orders : [];
    var comments = Array.isArray(n3.recent_comments) ? n3.recent_comments : [];
    var posts = Array.isArray(n3.recent_community) ? n3.recent_community : [];
    var zones = Array.isArray(n3.zones) ? n3.zones : [];
    var st = n3.settings || {};

    var flux = '<div class="pont-flux">' +
      '<div class="pont-col"><h4>🏢 Logiciel N°1 envoie vers Boutique N°3</h4><ul>' +
      '<li><b>' + E(publiees.length) + '</b> produit(s) publié(s) au tarif public <b>P1</b></li>' +
      '<li><b>' + E(avecStock.length) + '</b> référence(s) en stock temps réel</li>' +
      '<li>Identité entreprise : <b>' + E(st.nom || st.entreprise_nom || R.cfgNom || 'À compléter') + '</b></li>' +
      '<li><b>' + E(n3.zones_active || 0) + '</b> zone(s) de livraison active(s)</li>' +
      '<li>Mentions légales, CGV &amp; modes Mobile Money</li>' +
      '</ul></div>' +
      '<div class="pont-mid">⇄</div>' +
      '<div class="pont-col"><h4>🛍️ Boutique N°3 renvoie vers Logiciel N°1</h4><ul>' +
      '<li><b>' + E(n3.orders_total || 0) + '</b> commande(s) client (' + E(n3.orders_today || 0) + ' aujourd’hui)</li>' +
      '<li>CA Boutique : <b>' + E(C(N(n3.ca_total || 0))) + '</b></li>' +
      '<li><b>' + E(n3.members || 0) + '</b> membre(s) inscrit(s)</li>' +
      '<li><b>' + E(n3.reactions || 0) + '</b> réaction(s) &amp; <b>' + E(n3.comments || 0) + '</b> commentaire(s) produits</li>' +
      '<li><b>' + E(n3.community_posts || 0) + '</b> avis / réponse(s) communauté</li>' +
      '</ul></div>' +
      '</div>';

    var diagN3 = [
      [!!tables.boutique_settings, 'Paramètres boutique (boutique_settings)', (function(n){return n ? 'Identité active : ' + n : 'Table détectée ; vérifiez les coordonnées dans Réglages.';})(__nettoyerNomReseauTest(st.nom))],
      [publiees.length > 0, publiees.length + ' variante(s) avec prix public P1', publiees.length ? 'Catalogue visible dans la Boutique N°3.' : 'Publiez au moins un prix P1 pour alimenter la boutique.'],
      [!!tables.boutique_orders, 'Commandes en ligne (boutique_orders)', (n3.orders_total || 0) + ' commande(s) enregistrée(s) · CA ' + C(N(n3.ca_total || 0))],
      [N(n3.zones_active || 0) > 0, (n3.zones_active || 0) + ' zone(s) de livraison active(s)', N(n3.zones_active || 0) > 0 ? 'Les frais de livraison s’appliquent côté client.' : 'Activez au moins une zone de livraison (migration 038/039).'],
      [!!tables.boutique_product_social && !!tables.boutique_community_posts, 'Module social Facebook-style (réactions & avis)', (n3.reactions || 0) + ' réactions · ' + (n3.comments || 0) + ' comm. produits · ' + (n3.community_posts || 0) + ' avis.']
    ];
    var diagHtml = diagN3.map(function (x) {
      return '<div class="pont-row"><div><b class="' + (x[0] ? 'pont-ok' : 'pont-warn') + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    var ordersHtml = orders.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Réf</th><th>Client</th><th>Zone</th><th>Total</th><th>Dépôt 50%</th><th>Statut</th><th>Date</th></tr></thead><tbody>' +
        orders.map(function (o) {
          return '<tr><td><b>' + E(o.ref) + '</b></td><td>' + E(o.client_nom) + '<br><span class="sub">' + E(o.client_tel) + '</span></td><td>' + E(o.zone || '—') + '</td>' +
            '<td><b>' + E(C(N(o.total))) + '</b></td><td>' + E(C(N(o.depot_50))) + '</td><td>' + badgeStatutCmd(o.statut_op) + '</td><td>' + E(dateFr(o.created_at)) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="sub">Aucune commande boutique enregistrée pour le moment.</p>';

    var socialItems = comments.map(function (c) {
      return '<tr><td><b>Produit</b> · ' + E(c.product_key) + '</td><td>' + E(c.auteur_nom) + '</td><td>' + E(c.contenu) + '</td><td>👍 ' + E(c.likes || 0) + '</td><td>' + E(dateFr(c.created_at)) + '</td></tr>';
    }).concat(posts.map(function (p) {
      return '<tr><td><b>Communauté</b></td><td>' + E(p.auteur_nom) + '</td><td>' + E(p.contenu) + '</td><td>👍 ' + E(p.likes || 0) + '</td><td>' + E(dateFr(p.created_at)) + '</td></tr>';
    }));
    var socialHtml = socialItems.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Source</th><th>Auteur</th><th>Message</th><th>Likes</th><th>Date</th></tr></thead><tbody>' + socialItems.join('') + '</tbody></table></div>'
      : '<p class="sub">Aucune activité sociale récente sur la boutique.</p>';

    var zonesHtml = (zones.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Zone</th><th>Type</th><th>Frais</th><th>Délai</th><th>Statut</th><th>Actions</th></tr></thead><tbody>' +
        zones.map(function (z) {
          return '<tr><td><b>' + E(z.nom) + '</b></td><td>' + E(z.type) + '</td><td>' + E(N(z.frais) > 0 ? C(N(z.frais)) : 'Gratuit') + '</td><td>' + E(z.delai || '—') + '</td>' +
            '<td><span class="pont-badge ' + (z.actif ? 'pont-ok' : 'pont-warn') + '">' + (z.actif ? 'Active' : 'Inactive') + '</span></td>' +
            '<td style="white-space:nowrap"><button type="button" class="mini" data-p323="pont-z-toggle" data-id="' + E(z.id) + '" data-nom="' + E(z.nom) + '" data-type="' + E(z.type) + '" data-frais="' + E(z.frais) + '" data-delai="' + E(z.delai || '') + '" data-actif="' + (z.actif ? '1' : '0') + '">' + (z.actif ? 'Désactiver' : 'Activer') + '</button> ' +
            '<button type="button" class="mini" data-p323="pont-z-del" data-id="' + E(z.id) + '" data-nom="' + E(z.nom) + '">🗑</button></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="sub">Aucune zone configurée pour le moment.</p>') +
      '<div class="pont-form" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line2)">' +
        '<div class="pont-field"><label>Nom de la zone</label><input id="p3zNom" placeholder="Ex : Antananarivo Centre"></div>' +
        '<div class="pont-field"><label>Type</label><select id="p3zType"><option value="ville">Ville</option><option value="quartier">Quartier</option><option value="region">Région</option><option value="pays">Pays</option><option value="reste_du_monde">Reste du monde</option></select></div>' +
        '<div class="pont-field"><label>Frais (Ar)</label><input id="p3zFrais" type="number" min="0" step="100" value="0"></div>' +
        '<div class="pont-field"><label>Délai estimé</label><input id="p3zDelai" placeholder="Ex : 24–48 h"></div>' +
      '</div>' +
      '<div class="p323-actions" style="margin-top:8px"><button type="button" class="mini" data-p323="pont-z-add">+ Ajouter la zone</button></div>' +
      '<div id="p3zMsg" class="pont-msg"></div>';

    var curDev = String(st.devise || 'MGA').toUpperCase();
    var settingsFormHtml = '<div class="pont-form">' +
      '<div class="pont-field"><label>Nom de la boutique</label><input id="p3sNom" value="' + E(st.nom || R.cfgNom || '') + '" placeholder="Ma Boutique"></div>' +
      '<div class="pont-field"><label>Slogan</label><input id="p3sSlogan" value="' + E(st.slogan || '') + '" placeholder="Achetez mieux, vivez mieux !"></div>' +
      '<div class="pont-field full"><label>Adresse / Siège social</label><input id="p3sAdr" value="' + E(st.adresse || '') + '" placeholder="Antananarivo, Madagascar"></div>' +
      '<div class="pont-field"><label>Téléphone / WhatsApp</label><input id="p3sTel" value="' + E(st.tel || '') + '" placeholder="+261 ..."></div>' +
      '<div class="pont-field"><label>E-mail de contact</label><input id="p3sEmail" type="email" value="' + E(st.email || '') + '" placeholder="contact@maboutique.mg"></div>' +
      '<div class="pont-field"><label>Devise principale</label><select id="p3sDevise">' +
        '<option value="MGA"' + (curDev === 'MGA' ? ' selected' : '') + '>MGA (Ariary)</option>' +
        '<option value="EUR"' + (curDev === 'EUR' ? ' selected' : '') + '>EUR (€)</option>' +
        '<option value="USD"' + (curDev === 'USD' ? ' selected' : '') + '>USD ($)</option>' +
      '</select></div>' +
      '<div class="pont-field"><label>NIF</label><input id="p3sNif" value="' + E(st.nif || '') + '" placeholder="Ex : 1234567890"></div>' +
      '<div class="pont-field"><label>STAT</label><input id="p3sStat" value="' + E(st.stat || '') + '" placeholder="Ex : 12345 11 2026 0 00001"></div>' +
      '<div class="pont-field"><label>RCS</label><input id="p3sRcs" value="' + E(st.rcs || '') + '" placeholder="Ex : RCS Antananarivo ..."></div>' +
      '<div class="pont-field full"><label>Modes &amp; note de paiement (affiché dans À propos, CGV &amp; panier)</label><input id="p3sPay" value="' + E(st.paiement_note || '') + '" placeholder="MVola, Orange Money, Airtel Money ou Espèces à la livraison"></div>' +
      '</div>' +
      '<div class="p323-actions" style="margin-top:10px">' +
        '<button type="button" class="mini" data-p323="pont-save-n3">✓ Enregistrer &amp; synchroniser les 4 logiciels</button>' +
        '<a class="mini" href="../boutique/index.html#apropos" target="_blank" rel="noopener">Aperçu « À propos » N°3</a>' +
      '</div>' +
      '<div id="p3sMsg" class="pont-msg"></div>';

    dernierRapportTexte = [
      '=== DIAGNOSTIC LIAISON N°1 <-> N°3 (BOUTIQUE) ===',
      'Date : ' + dateFr(EXT.last),
      'Commandes : ' + (n3.orders_total || 0) + ' (aujourd\'hui : ' + (n3.orders_today || 0) + ') | CA : ' + C(N(n3.ca_total || 0)),
      'Membres : ' + (n3.members || 0) + ' | Réactions : ' + (n3.reactions || 0) + ' | Commentaires : ' + (n3.comments || 0) + ' | Avis : ' + (n3.community_posts || 0)
    ].concat(diagN3.map(function (x) { return (x[0] ? '[OK] ' : '[WARN] ') + x[1] + ' — ' + x[2]; })).join('\n');

    var actionsN3 = '<div class="p323-actions">' +
      '<a class="mini" href="../boutique/index.html" target="_blank" rel="noopener">Ouvrir la Boutique N°3</a>' +
      '<button class="mini" data-p323="pont-ext-reload">Actualiser N°3</button>' +
      '<button class="mini" data-p323="pont-log-test" data-c="N1_N3">Enregistrer un contrôle (040)</button>' +
      '<button class="mini" data-p323="pont-copier">Copier le diagnostic</button>' +
      '</div>';

    return head +
      '<div class="p323-kpis">' +
      kpi('Commandes Boutique', n3.orders_total || 0) +
      kpi('Commandes jour', n3.orders_today || 0) +
      kpi('CA Boutique', C(N(n3.ca_total || 0))) +
      kpi('Membres / Avis', (n3.members || 0) + ' / ' + ((n3.comments || 0) + (n3.community_posts || 0))) +
      '</div>' +
      card('Flux bidirectionnel N°1 ⇄ N°3', flux) +
      card('Diagnostic de liaison Boutique N°3', diagHtml) +
      card('Dernières commandes clients (Boutique N°3)', ordersHtml) +
      card('Activité sociale récente (Commentaires & Communauté)', socialHtml) +
      card('⚙️ Paramètres, Identité & « À propos » de la Boutique N°3 (centralisés dans N°1)', settingsFormHtml, 'Tout changement ici met à jour automatiquement les 4 logiciels (N°1, N°2, N°3 et N°4) via Supabase (034/035).') +
      card('Zones de livraison de la Boutique N°3 (038/039)', zonesHtml, 'Création, activation/désactivation et suppression en direct depuis Logiciel N°1.') +
      card('🎟️ Codes promo & Coupons Boutique N°3 (049/050)', blocCouponsN3(), 'Création, activation, suppression et suivi des usages synchronisés en temps réel.') +
      card('🛡️ Santé & Intégrité unifiées (043/048/049/050)', blocSanteUnifiee(), 'Contrôle serveur instantané : RLS, commandes > 1 h, modules et chaîne SHA-256.') +
      card('Actions rapides N°1 ⇄ N°3', actionsN3);
  }

  function chargerCoupons(force) {
    var Rn = M.reseau;
    if (!Rn || !Rn.rpc || (CPN.busy && !force)) return;
    CPN.busy = true;
    if (!TIER_ACT.loaded && Rn.rpcNamed) { TIER_ACT.loaded = true; Rn.rpcNamed('get_published_tiers_public', {}).then(function (d) { if (d && Array.isArray(d.tiers) && d.tiers.length) { TIER_ACT.tiers = d.tiers.map(Number).filter(function (x) { return x >= 1 && x <= 4; }); TIER_ACT.tier = TIER_ACT.tiers[0] || 1; if (ongletActif === 'n3') reRender(); } }).catch(function () {}); }
    Rn.rpc('owner_list_coupons', {}).then(function (res) {
      CPN.list = (res && Array.isArray(res.coupons)) ? res.coupons : [];
      CPN.err = null; CPN.loaded = true; CPN.busy = false;
      if (ongletActif === 'n3') reRender();
    }).catch(function (err) {
      CPN.err = (err && err.message) ? err.message : String(err);
      CPN.loaded = true; CPN.busy = false;
      if (ongletActif === 'n3') reRender();
    });
  }

  function blocCouponsN3() {
    if (!CPN.loaded && !CPN.busy) setTimeout(function () { chargerCoupons(false); }, 0);
    var rows = CPN.list.length ? ('<table class="pont-table"><thead><tr><th>Code</th><th>Type / Valeur</th><th>Min</th><th>Usages</th><th>Statut</th><th>Actions</th></tr></thead><tbody>' +
      CPN.list.map(function (c) {
        var valTxt = c.type === 'percentage' ? (E(c.value) + ' %') : (E(Number(c.value || 0).toLocaleString('fr-FR')) + ' Ar');
        var useTxt = E(c.used_count || 0) + (c.max_uses != null ? (' / ' + E(c.max_uses)) : ' / ∞');
        var st = c.is_expired ? '<span class="pont-badge ko">Expiré</span>' : (c.is_active ? '<span class="pont-badge ok">Actif</span>' : '<span class="pont-badge warn">Inactif</span>');
        return '<tr><td><b>' + E(c.code) + '</b></td><td>' + valTxt + '</td><td>' + E(Number(c.min_order_amount || 0).toLocaleString('fr-FR')) + ' Ar</td><td>' + useTxt + '</td><td>' + st + '</td>' +
          '<td style="white-space:nowrap"><button class="mini" data-p323="pont-cpn-toggle" data-code="' + E(c.code) + '" data-actif="' + (c.is_active ? '1' : '0') + '">' + (c.is_active ? 'Désactiver' : 'Activer') + '</button> ' +
          '<button class="mini" data-p323="pont-cpn-del" data-code="' + E(c.code) + '">Suppr.</button></td></tr>';
      }).join('') + '</tbody></table>') : '<p class="sub">' + (CPN.err ? ('⚠ ' + E(CPN.err) + ' (exécutez la migration 050)') : 'Aucun code promo enregistré.') + '</p>';

    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px">' +
      '<input id="p3cCode" placeholder="Code (ex: BIENVENUE10)" style="text-transform:uppercase">' +
      '<select id="p3cType"><option value="percentage">Pourcentage (%)</option><option value="fixed">Montant fixe (Ar)</option></select>' +
      '<input id="p3cVal" type="number" min="1" placeholder="Valeur (ex: 10)">' +
      '<input id="p3cMin" type="number" min="0" placeholder="Min Ar (ex: 20000)">' +
      '<input id="p3cMax" type="number" min="1" placeholder="Max usages (opt.)">' +
      '<button class="mini" data-p323="pont-cpn-add">+ Enregistrer</button>' +
      '<button class="mini" data-p323="pont-cpn-reload">Actualiser</button>' +
      '</div><div id="p3cMsg" class="pont-msg"></div>' + rows;
  }

  function blocSanteUnifiee() {
    var d = HLTH.data;
    var body = d ? (
      '<div class="pont-kpis" style="margin-top:8px">' +
      kpi('Base de données', d.database === 'connected' ? 'OK' : 'KO') +
      kpi('RLS Coupons', d.coupons_rls_enabled ? 'Actif' : 'Inactif') +
      kpi('Coupons actifs', (d.coupons_active || 0) + ' / ' + (d.coupons_total || 0)) +
      kpi('Attente > 1 h', d.pending_orders_over_1h || 0) +
      kpi('Modules catalogue', d.catalog_modules || 0) +
      kpi('Chaîne SHA-256', d.audit_chain_entries || 0) +
      '</div>'
    ) : '<p class="sub">' + (HLTH.err ? ('⚠ ' + E(HLTH.err)) : 'Cliquez sur « Lancer le contrôle » pour vérifier Supabase (043/048/049/050).') + '</p>';
    return '<div style="display:flex;gap:8px;align-items:center"><button class="mini" data-p323="pont-health-run">' + (HLTH.busy ? 'Contrôle en cours…' : '🛡️ Lancer le contrôle (050)') + '</button><button class="mini" data-p323="pont-export-snap">💾 Exporter snapshot JSON (053)</button><input id="p3ShipThr" type="number" min="0" step="1000" placeholder="Franco Ar (ex: 100000)" style="max-width:175px"><button class="mini" data-p323="pont-ship-thr-save">🚚 Enregistrer franco (053)</button><button class="mini" data-p323="pont-ready-054">✅ Maturité (054)</button><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;padding:3px 8px;border:1px solid var(--line);border-radius:8px"><label style="display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="p3TierChk" value="1"' + (TIER_ACT.tiers.indexOf(1) !== -1 ? ' checked' : '') + '>P1</label><label style="display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="p3TierChk" value="2"' + (TIER_ACT.tiers.indexOf(2) !== -1 ? ' checked' : '') + '>P2</label><label style="display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="p3TierChk" value="3"' + (TIER_ACT.tiers.indexOf(3) !== -1 ? ' checked' : '') + '>P3</label><label style="display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="p3TierChk" value="4"' + (TIER_ACT.tiers.indexOf(4) !== -1 ? ' checked' : '') + '>P4</label></span><button class="mini" data-p323="pont-tier-save">💲 Publier paliers cochés (059)</button></div>' + body;
  }

  /* ---------- ONGLET 3 : N°1 ⇄ N°4 (Livreur & 50/50) ---------- */
  function corpsN4(R) {
    if (!EXT.loaded && !EXT.busy) setTimeout(function () { chargerLiaisonsExt(false); }, 0);
    var head = '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison 3/3 · Logiciel N°1 ⇄ Logiciel N°4</p><h1>Pont Livraisons ' +
      (EXT.err ? 'à activer' : 'relié') + '</h1><p>' + E(R.cfgNom || 'Espace de travail') + ' · lecture du ' + E(dateFr(EXT.last || R.last)) + '</p></div>' +
      '<div class="p323-actions"><button class="mini" data-p323="pont-ext-reload">Actualiser</button><a class="mini" href="../livreur/index.html" target="_blank" rel="noopener">Ouvrir Livreur N°4</a></div></div>' +
      barreOnglets();

    if (EXT.busy && !EXT.data) return head + card('Chargement de la liaison N°1 ⇄ N°4…', '<p class="sub">Lecture des statuts et du journal d’audit…</p>');
    if (EXT.err) return head + blocErreurMigration040(EXT.err);

    var n4 = (EXT.data && EXT.data.n4) || {};
    var tables = (EXT.data && EXT.data.tables) || {};
    var sc = n4.status_counts || {};
    var livreurs = Array.isArray(n4.livreurs) ? n4.livreurs : [];
    var audit = Array.isArray(n4.audit_log) ? n4.audit_log : [];
    var events = Array.isArray(EXT.data && EXT.data.events) ? EXT.data.events : [];

    var flux = '<div class="pont-flux">' +
      '<div class="pont-col"><h4>🏢 Logiciel N°1 envoie vers Livreur N°4</h4><ul>' +
      '<li>Commandes validées &amp; prêtes à expédier</li>' +
      '<li><b>' + E(n4.livreurs_actifs || 0) + '</b> compte(s) livreur actif(s)</li>' +
      '<li>Règles de contrôle Mobile Money <b>50% / 50%</b></li>' +
      '<li>Zones, délais &amp; consignes de livraison</li>' +
      '</ul></div>' +
      '<div class="pont-mid">⇄</div>' +
      '<div class="pont-col"><h4>🚚 Livreur N°4 renvoie vers Logiciel N°1</h4><ul>' +
      '<li><b>' + E(n4.en_attente_verif || 0) + '</b> dépôt(s) en attente de vérification</li>' +
      '<li><b>' + E(n4.en_doute || 0) + '</b> dossier(s) signalé(s) en doute</li>' +
      '<li><b>' + E(n4.livrees_ok || 0) + '</b> livraison(s) confirmée(s) OK</li>' +
      '<li>Preuves photo &amp; journal d’audit horodaté</li>' +
      '</ul></div>' +
      '</div>';

    var pipeItems = [
      ['ATTENTE_VERIF_DEPOT', 'Attente dépôt'],
      ['EN_DOUTE', 'En doute'],
      ['DEPOT_VALIDE', 'Dépôt validé'],
      ['PREPARATION_N1', 'Préparation N°1'],
      ['PRET_A_LIVRER', 'Prêt à livrer'],
      ['LIVRAISON_OK', 'Livré OK'],
      ['ANNULEE', 'Annulée']
    ];
    var pipeHtml = '<div class="pont-pipe">' + pipeItems.map(function (it) {
      return '<div class="pont-pipe-box"><b>' + E(N(sc[it[0]] || 0)) + '</b><span>' + E(it[1]) + '</span></div>';
    }).join('') + '</div>';

    var diagN4 = [
      [!!tables.livreurs && N(n4.livreurs_actifs || 0) > 0, (n4.livreurs_actifs || 0) + ' livreur(s) actif(s)', N(n4.livreurs_actifs || 0) > 0 ? 'Les commandes peuvent être assignées.' : 'Ajoutez ou activez un livreur (migration 037).'],
      [N(n4.en_doute || 0) === 0, (n4.en_doute || 0) + ' commande(s) en doute', N(n4.en_doute || 0) === 0 ? 'Aucune anomalie Mobile Money signalée.' : 'Vérifiez immédiatement les références Mobile Money en doute.'],
      [N(n4.en_attente_verif || 0) === 0, (n4.en_attente_verif || 0) + ' dépôt(s) en attente de contrôle', N(n4.en_attente_verif || 0) === 0 ? 'File de vérification à jour.' : 'Validez les dépôts 50% pour lancer la préparation.'],
      [!!tables.livreur_audit_log, 'Journal d’audit N°4 (livreur_audit_log)', audit.length + ' action(s) récente(s) tracée(s).']
    ];
    var diagHtml = diagN4.map(function (x) {
      return '<div class="pont-row"><div><b class="' + (x[0] ? 'pont-ok' : 'pont-warn') + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    var livHtml = livreurs.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Nom</th><th>Statut</th></tr></thead><tbody>' +
        livreurs.map(function (l) {
          return '<tr><td><b>' + E(l.nom || 'Livreur') + '</b></td><td><span class="pont-badge ' + (l.actif ? 'pont-ok' : 'pont-warn') + '">' + (l.actif ? 'Actif' : 'Inactif') + '</span></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="sub">Aucun livreur enregistré dans public.livreurs.</p>';

    var auditHtml = audit.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Commande</th><th>Action</th><th>Acteur</th><th>Date</th></tr></thead><tbody>' +
        audit.map(function (a) {
          return '<tr><td><b>' + E(a.order_ref) + '</b></td><td>' + E(a.action) + '</td><td>' + E(a.actor_email || '—') + '</td><td>' + E(dateFr(a.created_at)) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="sub">Aucune entrée d’audit livreur pour le moment.</p>';

    var evtHtml = events.length
      ? '<div style="overflow-x:auto"><table class="pont-table"><thead><tr><th>Canal</th><th>Sens</th><th>Action</th><th>Statut</th><th>Date</th></tr></thead><tbody>' +
        events.map(function (ev) {
          return '<tr><td><b>' + E(ev.canal) + '</b></td><td>' + E(ev.direction) + '</td><td>' + E(ev.action) + '</td><td><span class="pont-badge ' + (ev.statut === 'OK' ? 'pont-ok' : 'pont-warn') + '">' + E(ev.statut) + '</span></td><td>' + E(dateFr(ev.created_at)) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="sub">Aucun événement de contrôle enregistré pour le moment.</p>';

    dernierRapportTexte = [
      '=== DIAGNOSTIC LIAISON N°1 <-> N°4 (LIVRAISONS) ===',
      'Date : ' + dateFr(EXT.last),
      'Attente dépôt : ' + (n4.en_attente_verif || 0) + ' | En doute : ' + (n4.en_doute || 0) + ' | Prêt : ' + (n4.pret_a_livrer || 0) + ' | Livré OK : ' + (n4.livrees_ok || 0),
      'Livreurs actifs : ' + (n4.livreurs_actifs || 0) + '/' + (n4.livreurs_total || 0)
    ].concat(diagN4.map(function (x) { return (x[0] ? '[OK] ' : '[WARN] ') + x[1] + ' — ' + x[2]; })).join('\n');

    var actionsN4 = '<div class="p323-actions">' +
      '<a class="mini" href="../livreur/index.html" target="_blank" rel="noopener">Ouvrir Livreur N°4</a>' +
      '<button class="mini" data-p323="pont-ext-reload">Actualiser N°4</button>' +
      '<button class="mini" data-p323="pont-log-test" data-c="N1_N4">Enregistrer un contrôle (040)</button>' +
      '<button class="mini" data-p323="pont-copier">Copier le diagnostic</button>' +
      '</div>';

    return head +
      '<div class="p323-kpis">' +
      kpi('Attente dépôt', n4.en_attente_verif || 0, (n4.en_attente_verif || 0) ? 'warn' : '') +
      kpi('En doute', n4.en_doute || 0, (n4.en_doute || 0) ? 'warn' : '') +
      kpi('Prêt à livrer', n4.pret_a_livrer || 0) +
      kpi('Livrées OK', n4.livrees_ok || 0) +
      '</div>' +
      card('Flux bidirectionnel N°1 ⇄ N°4', flux) +
      card('Pipeline des commandes & livraisons', pipeHtml) +
      card('Diagnostic de liaison Livreur N°4', diagHtml) +
      card('Équipe Livreurs', livHtml) +
      card('Journal d’audit Livreur N°4 (20 dernières actions)', auditHtml) +
      card('Journal des contrôles de liaison (040)', evtHtml) +
      card('🔍 Scan anti-fraude commandes en lot (051)', blocScanFraude(), 'Détecte montants > 10 M Ar, doublons Trans ID et commandes en attente > 1 h.') +
      card('🔔 Alertes centralisées 4 logiciels (051)', blocAlertesSuite(), 'Synchronisées en temps réel dans Supabase (aucun stockage local).') +
      card('Actions rapides N°1 ⇄ N°4', actionsN4);
  }

  function chargerAlertes(force) {
    var Rn = M.reseau;
    if (!Rn || !Rn.rpc || (ALRT.busy && !force)) return;
    ALRT.busy = true;
    Rn.rpc('owner_list_alerts', { include_done: false }).then(function (res) {
      ALRT.list = (res && Array.isArray(res.alerts)) ? res.alerts : [];
      ALRT.err = null; ALRT.loaded = true; ALRT.busy = false;
      if (ongletActif === 'n4') reRender();
    }).catch(function (err) {
      ALRT.err = (err && err.message) ? err.message : String(err);
      ALRT.loaded = true; ALRT.busy = false;
      if (ongletActif === 'n4') reRender();
    });
  }

  function blocScanFraude() {
    var d = FRAUD.data;
    var body = d ? (
      '<div class="pont-kpis" style="margin-top:8px">' +
      kpi('Niveau de risque', E(d.risk_level || 'NORMAL')) +
      kpi('Montants > 10 M (30j)', d.high_amount_30d || 0) +
      kpi('Doublons Trans ID', d.duplicate_trans_id || 0) +
      kpi('Attente > 1 h', d.stale_pending_1h || 0) +
      '</div>' +
      ((Array.isArray(d.flagged) && d.flagged.length) ? (
        '<table class="pont-table" style="margin-top:8px"><thead><tr><th>Réf.</th><th>Total</th><th>Statut</th><th>Trans ID</th><th>Drapeau</th></tr></thead><tbody>' +
        d.flagged.map(function (f) {
          return '<tr><td><b>' + E(f.ref) + '</b></td><td>' + E(Number(f.total || 0).toLocaleString('fr-FR')) + ' Ar</td><td>' + E(f.statut_op) + '</td><td>' + E(f.trans_id || '—') + '</td><td><span class="pont-badge warn">' + E(f.flag) + '</span></td></tr>';
        }).join('') + '</tbody></table>'
      ) : '<p class="sub" style="margin-top:6px">Aucune commande suspecte détectée.</p>')
    ) : '<p class="sub">' + (FRAUD.err ? ('⚠ ' + E(FRAUD.err)) : 'Cliquez sur « Scanner les commandes » pour exécuter le contrôle anti-fraude (051).') + '</p>';
    return '<div style="display:flex;gap:8px;align-items:center"><button class="mini" data-p323="pont-fraud-scan">' + (FRAUD.busy ? 'Scan en cours…' : '🔍 Scanner les commandes (051)') + '</button></div>' + body;
  }

  function blocAlertesSuite() {
    if (!ALRT.loaded && !ALRT.busy) setTimeout(function () { chargerAlertes(false); }, 0);
    var rows = ALRT.list.length ? ('<table class="pont-table" style="margin-top:8px"><thead><tr><th>App</th><th>Gravité</th><th>Catégorie</th><th>Message</th><th>Action</th></tr></thead><tbody>' +
      ALRT.list.map(function (a) {
        var cls = a.severity === 'critical' ? 'ko' : (a.severity === 'warn' ? 'warn' : 'ok');
        return '<tr><td><b>' + E(a.source_app) + '</b></td><td><span class="pont-badge ' + cls + '">' + E(a.severity) + '</span></td><td>' + E(a.category) + '</td><td>' + E(a.message) + '</td>' +
          '<td><button class="mini" data-p323="pont-alert-resolve" data-id="' + E(a.id) + '">Résoudre</button></td></tr>';
      }).join('') + '</tbody></table>') : '<p class="sub" style="margin-top:6px">' + (ALRT.err ? ('⚠ ' + E(ALRT.err) + ' (exécutez la migration 051)') : 'Aucune alerte ouverte sur les 4 logiciels.') + '</p>';
    var rlsHtml = RLSA.tables.length ? (
      '<table class="pont-table" style="margin-top:10px"><thead><tr><th>Table Supabase</th><th>RLS</th><th>Forcé</th></tr></thead><tbody>' +
      RLSA.tables.map(function (t) {
        return '<tr><td><code>' + E(t.table_name) + '</code></td><td><span class="pont-badge ' + (t.rls_enabled ? 'ok' : 'ko') + '">' + (t.rls_enabled ? 'ACTIF' : 'INACTIF') + '</span></td><td>' + (t.rls_forced ? 'Oui' : 'Standard') + '</td></tr>';
      }).join('') + '</tbody></table>'
    ) : (RLSA.err ? ('<p class="sub" style="margin-top:6px">⚠ ' + E(RLSA.err) + '</p>') : '');
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="mini" data-p323="pont-alert-reload">Actualiser les alertes</button><button class="mini" data-p323="pont-alert-auto">⚡ Générer les alertes auto (052)</button><button class="mini" data-p323="pont-rls-audit">' + (RLSA.busy ? 'Audit en cours…' : '🛡️ Audit RLS global (052)') + '</button></div>' + rows + rlsHtml;
  }


  function blocLanguesDispatch() {
    var LA = window.LANGUES_AUTO;
    var acks = (LA && LA.lireAcks) ? LA.lireAcks() : {};
    var curLang = document.documentElement.getAttribute('data-langue') || 'fr';
    var notifOn = (LA && LA.notifActif) ? LA.notifActif() : true;
    var noms = {
      n1: 'Logiciel N°1 (Console)',
      n2: 'Logiciel N°2 (Vendeurs)',
      n3: 'Logiciel N°3 (Boutique)',
      n4: 'Logiciel N°4 (Livraison)'
    };
    var stBadge = function (st) {
      if (st === 'pret') return '<span class="pont-badge pont-ok">Téléchargé ✓</span>';
      if (st === 'telechargement') return '<span class="pont-badge pont-warn">Téléchargement…</span>';
      if (st === 'en_attente' || st === 'hors_ligne') return '<span class="pont-badge pont-warn">En file (arrière-plan)</span>';
      if (st === 'erreur') return '<span class="pont-badge pont-ko">Erreur</span>';
      return '<span class="pont-badge">—</span>';
    };
    var rows = ['n1', 'n2', 'n3', 'n4'].map(function (k) {
      var a = acks[k] || {};
      var det = a.detail ? E(a.detail) : 'Prêt à recevoir la commande';
      if (a.bytes) det += ' · ' + Math.max(1, Math.round(a.bytes / 1024)) + ' Ko';
      return '<tr><td><b>' + noms[k] + '</b></td><td>' + stBadge(a.status) + '</td><td>' + E((a.lang || '—').toUpperCase()) + '</td><td>' + (a.notif === true ? 'Actives' : (a.notif === false ? 'Coupées' : '—')) + '</td><td>' + det + '</td><td>' + dateFr(a.ts) + '</td></tr>';
    }).join('');
    var corps =
      '<p class="sub">Seul le <b>Logiciel N°1</b> détient le pilotage des langues et notifications. En un clic, la commande se divise sur les 4 logiciels : chaque logiciel télécharge directement son propre paquet dans son cache dédié (sans utiliser <code>localStorage</code>).</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0">' +
        '<label style="display:flex;gap:6px;align-items:center"><b>Langue</b> <select id="pontLangSel" style="padding:6px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1)">' +
          '<option value="fr"' + (curLang === 'fr' ? ' selected' : '') + '>Français (FR)</option>' +
          '<option value="mg"' + (curLang === 'mg' ? ' selected' : '') + '>Malagasy (MG)</option>' +
          '<option value="en"' + (curLang === 'en' ? ' selected' : '') + '>English (EN)</option>' +
        '</select></label>' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pontNotifChk"' + (notifOn ? ' checked' : '') + '> Notifications actives</label>' +
        '<button type="button" class="btn" data-p323="pont-dispatch-lang">🚀 Distribuer &amp; télécharger sur les 4 logiciels</button>' +
      '</div>' +
      '<div class="pont-table-wrap"><table class="pont-table"><thead><tr><th>Logiciel</th><th>Statut</th><th>Langue</th><th>Notifications</th><th>Détail</th><th>Mise à jour</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    return card('🌐 Langues &amp; Notifications — Pilote unique N°1 → N°1 / N°2 / N°3 / N°4', corps);
  }

  function vue() {
    var Rn = M.reseau;
    if (!Rn) return card('Liaison indisponible', '<p class="sub">Le module de la console réseau n’a pas pu se charger. Rechargez la page.</p>');
    if (!Rn.connecte()) return vueHorsLigne() + blocLanguesDispatch();
    var R = Rn.etat();
    R.cfgNom = Rn.nom ? Rn.nom() : '';
    if (!R.loaded && !R.busy) setTimeout(function () { Rn.charger(false); }, 0);
    if (ongletActif === 'n3') return corpsN3(R) + blocLanguesDispatch();
    if (ongletActif === 'n4') return corpsN4(R) + blocLanguesDispatch();
    return corpsN2(R) + blocLanguesDispatch();
  }

  M.reg('p323-pont', vue, 'Liaison N°1 ⇄ N°2 / N°3 / N°4');

  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p323="pont-reload"],[data-p323="pont-ext-reload"],[data-p323="pont-canal"],[data-p323="pont-log-test"],[data-p323="pont-save-n3"],[data-p323="pont-z-add"],[data-p323="pont-z-toggle"],[data-p323="pont-z-del"],[data-p323="pont-cpn-add"],[data-p323="pont-cpn-toggle"],[data-p323="pont-cpn-del"],[data-p323="pont-cpn-reload"],[data-p323="pont-health-run"],[data-p323="pont-fraud-scan"],[data-p323="pont-alert-reload"],[data-p323="pont-alert-resolve"],[data-p323="pont-alert-auto"],[data-p323="pont-rls-audit"],[data-p323="pont-export-snap"],[data-p323="pont-ship-thr-save"],[data-p323="pont-ready-054"],[data-p323="pont-tier-save"],[data-p323="pont-onglet"],[data-p323="pont-copier"],[data-p323="pont-maj-pwa"],[data-p323="pont-publier-031"],[data-p323="pont-dispatch-lang"]') : null;
    if (!b) return;
    var act = b.getAttribute('data-p323');

    if (act === 'pont-dispatch-lang') {
      ev.preventDefault();
      var selEl = document.getElementById('pontLangSel');
      var chkEl = document.getElementById('pontNotifChk');
      var lang = selEl ? selEl.value : 'fr';
      var notifOn = chkEl ? !!chkEl.checked : true;
      if (window.LANGUES_AUTO && typeof window.LANGUES_AUTO.commanderTout === 'function') {
        b.disabled = true;
        b.textContent = '⏳ Distribution en cours (N°1, N°2, N°3, N°4)…';
        window.LANGUES_AUTO.commanderTout({ lang: lang, notif: notifOn }).then(function () {
          b.disabled = false;
          if (M.toast) M.toast('Commande répartie et téléchargement lancé sur les 4 logiciels ✓');
          reRender();
        }).catch(function () {
          b.disabled = false;
          reRender();
        });
      } else if (M.toast) {
        M.toast('Module langues indisponible.');
      }
      return;
    }

    if (act === 'pont-canal') {
      ev.preventDefault();
      var c = b.getAttribute('data-c');
      ongletActif = (c === 'n3' || c === 'n4') ? c : 'n2';
      reRender();
      if (ongletActif === 'n3' || ongletActif === 'n4') chargerLiaisonsExt(false);
      return;
    }

    if (act === 'pont-ext-reload') {
      ev.preventDefault();
      M.toast('Actualisation de la liaison…');
      chargerLiaisonsExt(true);
      return;
    }

    if (act === 'pont-save-n3') {
      ev.preventDefault();
      var RnS = M.reseau;
      if (!RnS || !RnS.rpcNamed) { M.toast('Connectez d’abord Supabase.', true); return; }
      var msgEl = document.getElementById('p3sMsg');
      if (msgEl) { msgEl.className = 'pont-msg'; msgEl.textContent = 'Enregistrement sécurisé dans Supabase…'; }
      var val = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
      var payload = {
        p_nom: val('p3sNom'),
        p_slogan: val('p3sSlogan'),
        p_adresse: val('p3sAdr'),
        p_tel: val('p3sTel'),
        p_email: val('p3sEmail'),
        p_nif: val('p3sNif'),
        p_stat: val('p3sStat'),
        p_rcs: val('p3sRcs'),
        p_devise: val('p3sDevise') || 'MGA',
        p_paiement_note: val('p3sPay')
      };
      RnS.rpcNamed('owner_update_boutique_settings', payload).then(function () {
        if (msgEl) { msgEl.className = 'pont-msg pont-ok'; msgEl.textContent = '✓ Paramètres Boutique N°3 enregistrés et synchronisés sur les 4 logiciels.'; }
        M.toast('Paramètres N°3 synchronisés ✓');
        logEvenement('N1_N3', 'OUT', 'Mise à jour paramètres & À propos N°3', 'OK', { nom: payload.p_nom }).catch(function () {});
        chargerLiaisonsExt(true);
      }).catch(function (err) {
        var em = (err && err.message) ? err.message : String(err);
        if (msgEl) { msgEl.className = 'pont-msg pont-ko'; msgEl.textContent = '⚠ ' + em; }
        M.toast('Erreur sauvegarde N°3 : ' + em, true);
      });
      return;
    }

    if (act === 'pont-z-add') {
      ev.preventDefault();
      var RnZ = M.reseau;
      if (!RnZ || !RnZ.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      var zMsg = document.getElementById('p3zMsg');
      var zNom = (document.getElementById('p3zNom') || {}).value || '';
      var zType = (document.getElementById('p3zType') || {}).value || 'ville';
      var zFrais = Number((document.getElementById('p3zFrais') || {}).value || 0);
      var zDelai = (document.getElementById('p3zDelai') || {}).value || '';
      if (zNom.trim().length < 2) {
        if (zMsg) { zMsg.className = 'pont-msg pont-ko'; zMsg.textContent = '⚠ Indiquez un nom de zone (2 caractères minimum).'; }
        return;
      }
      RnZ.rpc('owner_upsert_delivery_zone', { nom: zNom.trim(), type: zType, frais: Math.max(0, zFrais), delai: zDelai.trim(), actif: true })
        .then(function () {
          M.toast('Zone ajoutée ✓');
          logEvenement('N1_N3', 'OUT', 'Ajout zone livraison : ' + zNom.trim(), 'OK', { frais: zFrais }).catch(function () {});
          chargerLiaisonsExt(true);
        })
        .catch(function (err) {
          var em = (err && err.message) ? err.message : String(err);
          if (zMsg) { zMsg.className = 'pont-msg pont-ko'; zMsg.textContent = '⚠ ' + em; }
          M.toast('Erreur zone : ' + em, true);
        });
      return;
    }

    if (act === 'pont-z-toggle') {
      ev.preventDefault();
      var RnZT = M.reseau;
      if (!RnZT || !RnZT.rpc) return;
      var newActif = b.getAttribute('data-actif') !== '1';
      RnZT.rpc('owner_upsert_delivery_zone', {
        id: b.getAttribute('data-id'),
        nom: b.getAttribute('data-nom'),
        type: b.getAttribute('data-type') || 'ville',
        frais: Number(b.getAttribute('data-frais') || 0),
        delai: b.getAttribute('data-delai') || '',
        actif: newActif
      }).then(function () {
        M.toast(newActif ? 'Zone activée ✓' : 'Zone désactivée ✓');
        chargerLiaisonsExt(true);
      }).catch(function (err) {
        M.toast('Erreur : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-z-del') {
      ev.preventDefault();
      var RnZD = M.reseau;
      if (!RnZD || !RnZD.rpc) return;
      var zId = b.getAttribute('data-id');
      var zNm = b.getAttribute('data-nom') || 'cette zone';
      if (!window.confirm('Supprimer définitivement la zone « ' + zNm + ' » ?')) return;
      RnZD.rpc('owner_delete_delivery_zone', { id: zId }).then(function () {
        M.toast('Zone supprimée ✓');
        logEvenement('N1_N3', 'OUT', 'Suppression zone livraison : ' + zNm, 'OK', {}).catch(function () {});
        chargerLiaisonsExt(true);
      }).catch(function (err) {
        M.toast('Erreur suppression : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-cpn-reload') {
      ev.preventDefault();
      chargerCoupons(true);
      M.toast('Actualisation des coupons…');
      return;
    }

    if (act === 'pont-cpn-add') {
      ev.preventDefault();
      var RnC = M.reseau;
      if (!RnC || !RnC.rpcNamed) { M.toast('Connectez d’abord Supabase.', true); return; }
      var cMsg = document.getElementById('p3cMsg');
      var cCode = String((document.getElementById('p3cCode') || {}).value || '').trim().toUpperCase();
      var cType = String((document.getElementById('p3cType') || {}).value || 'percentage');
      var cVal = Number((document.getElementById('p3cVal') || {}).value || 0);
      var cMin = Number((document.getElementById('p3cMin') || {}).value || 0);
      var cMaxRaw = String((document.getElementById('p3cMax') || {}).value || '').trim();
      if (cCode.length < 3 || cVal <= 0) {
        if (cMsg) { cMsg.className = 'pont-msg pont-ko'; cMsg.textContent = '⚠ Code (min. 3 caractères) et valeur > 0 requis.'; }
        return;
      }
      RnC.rpc('owner_upsert_coupon', {
        code: cCode, type: cType, value: cVal,
        min_order_amount: Math.max(0, cMin),
        max_uses: cMaxRaw ? parseInt(cMaxRaw, 10) : null,
        is_active: true
      }).then(function () {
        M.toast('Coupon ' + cCode + ' enregistré ✓');
        chargerCoupons(true);
      }).catch(function (err) {
        var em = (err && err.message) ? err.message : String(err);
        if (cMsg) { cMsg.className = 'pont-msg pont-ko'; cMsg.textContent = '⚠ ' + em; }
        M.toast('Erreur coupon : ' + em, true);
      });
      return;
    }

    if (act === 'pont-cpn-toggle') {
      ev.preventDefault();
      var RnCT = M.reseau;
      if (!RnCT || !RnCT.rpc) return;
      var tCode = b.getAttribute('data-code');
      var tNext = b.getAttribute('data-actif') !== '1';
      RnCT.rpc('owner_toggle_coupon', { code: tCode, active: tNext }).then(function () {
        M.toast(tNext ? ('Coupon ' + tCode + ' activé ✓') : ('Coupon ' + tCode + ' désactivé ✓'));
        chargerCoupons(true);
      }).catch(function (err) {
        M.toast('Erreur : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-cpn-del') {
      ev.preventDefault();
      var RnCD = M.reseau;
      if (!RnCD || !RnCD.rpc) return;
      var dCode = b.getAttribute('data-code');
      if (!window.confirm('Supprimer définitivement le coupon « ' + dCode + ' » ?')) return;
      RnCD.rpc('owner_delete_coupon', { code: dCode }).then(function () {
        M.toast('Coupon ' + dCode + ' supprimé ✓');
        chargerCoupons(true);
      }).catch(function (err) {
        M.toast('Erreur suppression : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-health-run') {
      ev.preventDefault();
      var RnH = M.reseau;
      if (!RnH || !RnH.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      HLTH.busy = true; reRender();
      RnH.rpc('owner_suite_health_050', {}).then(function (res) {
        HLTH.data = res; HLTH.err = null; HLTH.busy = false; reRender();
        M.toast('Contrôle santé 050 terminé ✓');
      }).catch(function (err) {
        HLTH.err = (err && err.message) ? err.message : String(err);
        HLTH.busy = false; reRender();
        M.toast('Erreur contrôle santé : ' + HLTH.err, true);
      });
      return;
    }

    if (act === 'pont-fraud-scan') {
      ev.preventDefault();
      var RnF = M.reseau;
      if (!RnF || !RnF.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      FRAUD.busy = true; reRender();
      RnF.rpc('sec_scan_orders_fraud_batch', {}).then(function (res) {
        FRAUD.data = res; FRAUD.err = null; FRAUD.busy = false; reRender();
        M.toast('Scan anti-fraude terminé (' + ((res && res.risk_level) || 'OK') + ') ✓');
      }).catch(function (err) {
        FRAUD.err = (err && err.message) ? err.message : String(err);
        FRAUD.busy = false; reRender();
        M.toast('Erreur scan anti-fraude : ' + FRAUD.err, true);
      });
      return;
    }

    if (act === 'pont-alert-reload') {
      ev.preventDefault();
      chargerAlertes(true);
      M.toast('Actualisation des alertes…');
      return;
    }

    if (act === 'pont-alert-resolve') {
      ev.preventDefault();
      var RnA = M.reseau;
      if (!RnA || !RnA.rpc) return;
      var aId = Number(b.getAttribute('data-id') || 0);
      RnA.rpc('owner_resolve_alert', { alert_id: aId }).then(function () {
        M.toast('Alerte résolue ✓');
        chargerAlertes(true);
      }).catch(function (err) {
        M.toast('Erreur : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-alert-auto') {
      ev.preventDefault();
      var RnAA = M.reseau;
      if (!RnAA || !RnAA.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      RnAA.rpc('owner_auto_generate_alerts_052', {}).then(function (res) {
        var c = (res && res.alerts_created) || 0;
        M.toast(c > 0 ? (c + ' nouvelle(s) alerte(s) générée(s) ✓') : 'Aucune nouvelle alerte à créer ✓');
        chargerAlertes(true);
      }).catch(function (err) {
        M.toast('Erreur (vérifiez migration 052) : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-rls-audit') {
      ev.preventDefault();
      var RnR = M.reseau;
      if (!RnR || !RnR.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      RLSA.busy = true; reRender();
      RnR.rpc('owner_rls_audit_052', {}).then(function (res) {
        RLSA.tables = (res && Array.isArray(res.tables)) ? res.tables : [];
        RLSA.err = null; RLSA.busy = false; reRender();
        M.toast('Audit RLS global terminé (' + RLSA.tables.length + ' tables) ✓');
      }).catch(function (err) {
        RLSA.err = (err && err.message) ? err.message : String(err);
        RLSA.busy = false; reRender();
        M.toast('Erreur audit RLS : ' + RLSA.err, true);
      });
      return;
    }

    if (act === 'pont-export-snap') {
      ev.preventDefault();
      var RnSnap = M.reseau;
      if (!RnSnap || !RnSnap.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      M.toast('Export du snapshot JSON…');
      RnSnap.rpc('owner_export_full_snapshot_053', {}).then(function (res) {
        var json = JSON.stringify(res || {}, null, 2);
        var blob = new Blob([json], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'snapshot-suite-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        M.toast('Snapshot JSON exporté ✓');
      }).catch(function (err) {
        M.toast('Erreur export (vérifiez migration 053) : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-ship-thr-save') {
      ev.preventDefault();
      var RnThr = M.reseau;
      if (!RnThr || !RnThr.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      var rawThr = Number((document.getElementById('p3ShipThr') || {}).value || 0);
      RnThr.rpc('owner_set_shipping_threshold_053', { threshold_ar: Math.max(0, rawThr) }).then(function (res) {
        M.toast('Seuil livraison gratuite enregistré : ' + Number((res && res.threshold_ar) || rawThr).toLocaleString('fr-FR') + ' Ar ✓');
      }).catch(function (err) {
        M.toast('Erreur franco : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-ready-054') {
      ev.preventDefault();
      var RnRD = M.reseau;
      if (!RnRD || !RnRD.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      RnRD.rpc('owner_final_readiness_054', {}).then(function (res) {
        var sc = (res && res.readiness_score) != null ? res.readiness_score : 0;
        M.toast('Score maturité DEV-72 : ' + sc + ' / 100 (' + ((res && res.status) || 'OK') + ') ✓');
      }).catch(function (err) {
        M.toast('Erreur (vérifiez migration 054) : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-tier-save') {
      ev.preventDefault();
      var RnTier = M.reseau;
      if (!RnTier || !RnTier.rpc) { M.toast('Connectez d’abord Supabase.', true); return; }
      var chks = Array.prototype.slice.call(document.querySelectorAll('.p3TierChk:checked'));
      var sel = chks.map(function (c) { return Number(c.value); }).filter(function (x) { return x >= 1 && x <= 4; });
      if (!sel.length) { M.toast('Cochez au moins un palier (P1 à P4).', true); return; }
      RnTier.rpc('owner_set_published_tiers_059', { tiers: sel }).then(function (res) {
        var list = (res && Array.isArray(res.published_tiers)) ? res.published_tiers : sel;
        TIER_ACT.tiers = list.map(Number); TIER_ACT.tier = TIER_ACT.tiers[0] || 1; TIER_ACT.loaded = true;
        var lbl = TIER_ACT.tiers.map(function (n) { return 'P' + n; }).join(' + ');
        M.toast('Paliers publiés : ' + lbl + ' sur N°1, N°2, N°3 et N°4 ✓');
      }).catch(function (err) {
        M.toast('Erreur paliers (vérifiez migration 059) : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-log-test') {
      ev.preventDefault();
      var canal = b.getAttribute('data-c') || 'N1_N3';
      logEvenement(canal, 'DIAG', 'Contrôle manuel depuis N°1', 'OK', { source: 'v325-pont' })
        .then(function () { M.toast('Contrôle enregistré dans liaison_events (' + canal + ').'); chargerLiaisonsExt(true); })
        .catch(function (err) { M.toast('Erreur (vérifiez migration 040) : ' + ((err && err.message) || err), true); });
      return;
    }

    if (act === 'pont-publier-031') {
      ev.preventDefault();
      if (!M.reseau || !M.reseau.publierParametres) { M.toast('Connectez d’abord le réseau Supabase.', true); return; }
      M.reseau.publierParametres({
        langue_defaut: (function () { try { return localStorage.getItem('socle_dev31_lang') || 'fr'; } catch (e) { return 'fr'; } })()
      }).then(function () {
        M.toast('Modèle facture 2026 & réglages QR/codes-barres publiés sur Supabase (031).');
      }).catch(function (err) {
        M.toast('Erreur publication (vérifiez la migration 031) : ' + ((err && err.message) || err), true);
      });
      return;
    }

    if (act === 'pont-maj-pwa') {
      ev.preventDefault();
      M.toast('Vérification de mise à jour…');
      if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.forcerMiseAJourPWA) window.SOCLE_FEDERATEUR.forcerMiseAJourPWA();
      else window.location.reload();
      return;
    }

    if (act === 'pont-copier') {
      ev.preventDefault();
      if (navigator.clipboard && navigator.clipboard.writeText && dernierRapportTexte) {
        navigator.clipboard.writeText(dernierRapportTexte).then(function () { M.toast('Diagnostic copié.'); }, function () { M.toast('Copie refusée par le navigateur.'); });
      } else {
        M.toast('Diagnostic prêt à l’écran.');
      }
      return;
    }

    var Rn = M.reseau; if (!Rn) return;
    if (act === 'pont-reload') { ev.preventDefault(); Rn.charger(true); M.toast('Lecture du pont…'); return; }
    if (act === 'pont-onglet') { ev.preventDefault(); Rn.onglet(b.getAttribute('data-v')); }
  }, true);
})();
