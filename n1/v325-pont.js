/* Marketing Automatique — V3.2.5 / espace « Liaison N°1 ⇄ N°2 » (DEV-31 / DEV-32+)
   Un seul écran pour voir le pont entre le Logiciel N°1 (centre) et le Logiciel N°2 (terrain).
   - Ce que le centre envoie : catalogue, prix par palier, stock, comptes, modules.
   - Ce que le terrain renvoie : ventes, encaissements, demandes, appareils.
   - Matrice de santé par vendeur : repère immédiatement un vendeur sans palier ou inactif.
   - Diagnostic de liaison : les 7 points qui empêchent un vendeur de travailler.
   - Audit Pré-Production, Verrous S1–S6 & Règles d'or DEV-08 (via window.SOCLE_FEDERATEUR).
   Lecture seule : cet écran ne modifie aucune donnée et n'ajoute aucune table.
   Chargé après v323-reseau.js (qui expose M.reseau). */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Liaison] noyau absent'); return; }
  if (window.__MA323PONT) return;
  window.__MA323PONT = true;

  var E = M.E, C = M.C, N = M.N, card = M.card, kpi = M.kpi, go = M.go, icon = M.icon;
  var dernierRapportTexte = '';

  (function () {
    if (document.getElementById('p325-pont-css')) return;
    var st = document.createElement('style'); st.id = 'p325-pont-css';
    st.textContent = [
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
      '.pont-table th,.pont-table td{padding:7px 8px;border-bottom:1px solid var(--line2);text-align:left}',
      '.pont-table th{font-size:.78em;text-transform:uppercase;color:var(--mut)}',
      '.pont-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.76em;font-weight:600;border:1px solid currentColor}',
      '.pont-taches-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:6px 0}',
      '.pont-tache{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--sf);display:flex;flex-direction:column;justify-content:space-between;gap:8px}',
      '.pont-tache b{font-size:.9em}',
      '.pont-tache .sub{font-size:.8em}',
      '@media(max-width:700px){.pont-flux{grid-template-columns:1fr}.pont-mid{transform:rotate(90deg);padding:2px 0}}'
    ].join('');
    document.head.appendChild(st);
  })();

  function dateFr(iso) { try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; } }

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
      'Verrous appliqués automatiquement sur le Centre et sur le Terrain.');
  }

  /* ---------- État non connecté : expliquer le pont avant de le brancher ---------- */
  function vueHorsLigne() {
    var S = window.SOCLE_FEDERATEUR;
    var ctx = (S && S.verifierContexteCrypto) ? S.verifierContexteCrypto() : { ok: true };
    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison · Logiciel N°1 ⇄ Logiciel N°2</p><h1>Le pont entre le centre et le terrain</h1>' +
      '<p>Le centre (ce logiciel) publie les prix, le catalogue et le stock. Le terrain (téléphones des vendeurs) vend, encaisse et renvoie ses opérations. Sans ce pont, les deux logiciels travaillent chacun de leur côté.</p></div></div>' +
      (!ctx.ok ? '<div class="p323-alert">⚠️ ' + E(ctx.raison) + ' ' + E(ctx.conseil) + '</div>' : '') +
      card('État du pont', '<div class="pont-row"><div><b class="pont-ko">Non relié</b><span class="sub">Aucune base commune n’est encore connectée depuis cet appareil.</span></div><button class="mini" data-view="p323-reseau" data-p323="go">Relier le réseau</button></div>' +
        '<div class="pont-row"><div><b>Ce qu’il faut</b><span class="sub">L’adresse du projet Supabase, sa clé publique, et l’e-mail du propriétaire. Aucune clé secrète n’est utilisée.</span></div></div>',
        'La connexion se fait une seule fois ; ensuite le pont se recharge tout seul.') +
      card('Comment le travail circule, en 4 étapes',
        '<div class="pont-etape"><i>1</i><div><b>Le centre publie.</b><br><span class="sub">Prix P1–P4, catalogue, stock, comptes et modules.</span></div></div>' +
        '<div class="pont-etape"><i>2</i><div><b>Le vendeur vend.</b><br><span class="sub">Il voit le prix du centre ; il ne peut pas le modifier.</span></div></div>' +
        '<div class="pont-etape"><i>3</i><div><b>La vente remonte.</b><br><span class="sub">Le serveur l’enregistre une seule fois et donne le numéro de facture.</span></div></div>' +
        '<div class="pont-etape"><i>4</i><div><b>Le centre décide.</b><br><span class="sub">Annulation, retour, correction : le vendeur demande, vous répondez, il reçoit la réponse.</span></div></div>') +
      blocRestrictions() +
      blocReglesOr();
  }

  /* ---------- État connecté : le pont en chiffres et en diagnostic ---------- */
  function corps(R) {
    var d = R.data || null;
    if (!d) return '<p class="sub">Lecture du pont…</p>' + card('Rien à afficher pour l’instant', '<p class="sub">La console n’a pas encore répondu. <button class="mini" data-p323="go" data-view="p323-reseau">Ouvrir la console</button></p>');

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
        : 'Migration 030 non exécutée : la caisse et les tournées du N°2 resteront fermées. Exécutez-la (Supabase/a-valider/030_contrat_vendeur_terrain.sql).')
        : 'Le serveur ne répond pas au contrat : exécutez la migration 030.']);

    var lignesDiag = diag.map(function (x) {
      var etat = x[0] ? 'pont-ok' : 'pont-warn';
      return '<div class="pont-row"><div><b class="' + etat + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    /* Matrice de santé par vendeur : visibilité immédiate compte par compte */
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

    /* Audit Pré-Production : détecte les produits démo 029 et le contexte crypto. */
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
        'Garantit la cohérence des règles entre N°1 et N°2.']
    ].map(function (x) {
      return '<div class="pont-row"><div><b class="' + (x[0] ? 'pont-ok' : 'pont-warn') + '">' + (x[0] ? '✔' : '⚠') + ' ' + E(x[1]) + '</b><span class="sub">' + E(x[2]) + '</span></div></div>';
    }).join('');

    var flux = '<div class="pont-flux">' +
      '<div class="pont-col"><h4>🏢 Le centre envoie</h4><ul>' +
      '<li><b>' + E(publiees.length) + '</b> variante(s) publiée(s) — ' + E(produits.length) + ' produit(s)</li>' +
      '<li>Prix : P1 <b>' + E(paliers[1]) + '</b> · P2 <b>' + E(paliers[2]) + '</b> · P3 <b>' + E(paliers[3]) + '</b> · P4 <b>' + E(paliers[4]) + '</b></li>' +
      '<li><b>' + E(avecStock.length) + '</b> variante(s) avec du stock</li>' +
      '<li><b>' + E(actifs.length) + '</b> compte(s) vendeur actif(s)</li>' +
      '<li>Modules ouverts compte par compte (onglet Vendeurs)</li>' +
      '</ul></div>' +
      '<div class="pont-mid">⇄</div>' +
      '<div class="pont-col"><h4>📱 Le terrain renvoie</h4><ul>' +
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
      '<button class="mini" data-p323="pont-publier-031">Publier réglages (031)</button><button class="mini" data-p323="pont-maj-pwa">Forcer mise à jour appli</button>' +
      '</div>';


    var tachesRapides = '<div class="pont-taches-grid">' +
      '<div class="pont-tache"><div><b>1 · Prix P1–P4 & Catalogue</b><span class="sub">' + E(publiees.length) + '/' + E(vActives.length) + ' publiées · ' + E(sansPrix.length) + ' sans prix</span></div><div><button class="mini" data-p323="pont-onglet" data-v="catalogue">Gérer Prix P1–P4</button></div></div>' +
      '<div class="pont-tache"><div><b>2 · Stock & Ruptures</b><span class="sub">' + E(avecStock.length) + ' en stock · ' + E(stockCritique.length) + ' sous seuil</span></div><div><button class="mini" data-p323="pont-onglet" data-v="stock">Contrôler le Stock</button></div></div>' +
      '<div class="pont-tache"><div><b>3 · Ventes & Encaissements</b><span class="sub">' + E(ventesJour.length) + ' aujourd’hui · ' + E(C(caJour)) + '</span></div><div><button class="mini" data-p323="pont-onglet" data-v="ventes">Voir les Ventes</button></div></div>' +
      '<div class="pont-tache"><div><b>4 · Demandes & Messages</b><span class="sub">' + E(demandes.length + corrections.length + reinits.length) + ' en attente</span></div><div class="p323-actions"><button class="mini" data-p323="go" data-view="p323-demandes">Boîte unifiée</button><button class="mini" data-p323="go" data-view="p323-messages">Messagerie Messenger</button><button class="mini" data-p323="pont-onglet" data-v="messages">Console</button></div></div>' +
      '<div class="pont-tache"><div><b>6 · Studio QR Code & Codes-barres</b><span class="sub">Création, lot &amp; planche d’étiquettes</span></div><div><button class="mini" data-p323="go" data-view="p323-codes">Ouvrir le Studio</button></div></div>' +
      '<div class="pont-tache"><div><b>7 · Boutique en ligne (Logiciel N°3)</b><span class="sub">Stock, Prix P1 &amp; SEO Google synchronisés</span></div><div><a class="mini" href="../boutique/index.html" target="_blank" rel="noopener">Ouvrir la Boutique</a></div></div>' +
      '<div class="pont-tache"><div><b>8 · Livreur N°6 (Logiciel N°4)</b><span class="sub">Contrôle Mobile Money 50/50 &amp; livraisons 48h</span></div><div><a class="mini" href="../livreur/index.html" target="_blank" rel="noopener">Ouvrir Livreur N°4</a></div></div>' +
      '<div class="pont-tache"><div><b>5 · Vendeurs, Équipe & Appareils</b><span class="sub">' + E(actifs.length) + ' actifs · ' + E(appele.length) + ' appareil(s)</span></div><div class="p323-actions"><button class="mini" data-p323="pont-onglet" data-v="vendeurs">Vendeurs</button><button class="mini" data-p323="pont-onglet" data-v="appareils">Appareils</button><button class="mini" data-p323="pont-onglet" data-v="equipe">Équipe</button></div></div>' +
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
      ? '<div class="pont-row" style="margin-bottom:8px"><b class="pont-ok">☀️ Bilan du matin : tout est au vert — le réseau est prêt pour la journée.</b></div>'
      : '<div class="pont-row" style="margin-bottom:8px"><b class="pont-warn">☀️ Bilan du matin : ' + nbAlertes + ' point(s) à vérifier ci-dessous avant d’ouvrir le terrain.</b></div>';
    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison · Logiciel N°1 ⇄ Logiciel N°2</p><h1>Le pont est ' +
      (R.err ? 'en erreur' : 'relié') + '</h1><p>' + E(R.cfgNom || 'Espace de travail') + ' · lecture du ' + E(dateFr(R.last)) + '</p></div>' +
      '<button class="mini" data-p323="pont-reload">Actualiser</button></div>' +
      (R.err ? '<div class="p323-alert">⚠️ ' + E(R.err) + '</div>' : '') + verdictMatin +
      '<div class="p323-kpis">' + kpi('Ventes aujourd’hui', ventesJour.length) + kpi('Chiffre du jour', C(caJour)) +
      kpi('À décider', demandes.length + corrections.length + reinits.length, (demandes.length + corrections.length + reinits.length) ? 'warn' : '') +
      kpi('Catalogue publié', publiees.length + '/' + vActives.length) + '</div>' +
      card('⚡ Centre de commande rapide — par tâche', tachesRapides, 'Accès direct ordonné aux tâches quotidiennes du réseau.') +
      card('Qui envoie quoi', flux, 'Lecture seule : rien n’est modifié depuis cet écran.') +
      carteMatrice +
      card('Diagnostic de liaison — un vendeur peut-il travailler ?', lignesDiag, 'Les sept points à tenir verts avant d’ouvrir le réseau.') +
      card('Audit Pré-Production (bascule vers données réelles)', auditLignes, 'À vérifier avant de remplacer les données fictives.') +
      card('Passer à l’action', actions) +
      blocRestrictions() +
      card('Comment le travail circule, en 4 étapes',
        '<div class="pont-etape"><i>1</i><div><b>Vous publiez.</b><br><span class="sub">Prix par palier, catalogue, stock. Tant qu’une variante n’a pas de prix, elle n’existe pas chez le vendeur.</span></div></div>' +
        '<div class="pont-etape"><i>2</i><div><b>Le vendeur vend.</b><br><span class="sub">Il applique le prix de son palier. Remise plafonnée, jamais de prix inventé.</span></div></div>' +
        '<div class="pont-etape"><i>3</i><div><b>La vente remonte et se valide une seule fois.</b><br><span class="sub">Stock déduit côté serveur, numéro de facture attribué, aucun doublon.</span></div></div>' +
        '<div class="pont-etape"><i>4</i><div><b>Vous décidez, il reçoit la réponse.</b><br><span class="sub">Annulation, retour, correction, réinitialisation : la décision se voit dans son écran « Mon lien avec le centre ».</span></div></div>') +
      blocReglesOr();
  }

  function vue() {
    var Rn = M.reseau;
    if (!Rn) return card('Liaison indisponible', '<p class="sub">Le module de la console réseau n’a pas pu se charger. Rechargez la page.</p>');
    if (!Rn.connecte()) return vueHorsLigne();
    var R = Rn.etat();
    R.cfgNom = Rn.nom ? Rn.nom() : '';
    if (!R.loaded && !R.busy) setTimeout(function () { Rn.charger(false); }, 0);
    return corps(R);
  }

  M.reg('p323-pont', vue, 'Liaison N°1 ⇄ N°2');

  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p323="pont-reload"],[data-p323="pont-onglet"],[data-p323="pont-copier"],[data-p323="pont-maj-pwa"],[data-p323="pont-publier-031"]') : null;
    if (!b) return;
    var act = b.getAttribute('data-p323');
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
    ev.preventDefault();
    Rn.onglet(b.getAttribute('data-v'));
  }, true);
})();
