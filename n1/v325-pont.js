/* Marketing Automatique — V3.2.5 / espace « Liaison N°1 ⇄ N°2 » (DEV-31)
   Un seul écran pour voir le pont entre le Logiciel N°1 (centre) et le Logiciel N°2 (terrain).
   - Ce que le centre envoie : catalogue, prix par palier, stock, comptes, modules.
   - Ce que le terrain renvoie : ventes, encaissements, demandes, appareils.
   - Diagnostic de liaison : les 7 points qui empêchent un vendeur de travailler.
   Lecture seule : cet écran ne modifie aucune donnée et n'ajoute aucune table.
   Chargé après v323-reseau.js (qui expose M.reseau). */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Liaison] noyau absent'); return; }
  if (window.__MA323PONT) return;
  window.__MA323PONT = true;

  var E = M.E, C = M.C, N = M.N, card = M.card, kpi = M.kpi, go = M.go, icon = M.icon;

  /* Styles propres à l'écran, pour ne pas toucher à la feuille globale. */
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
      '@media(max-width:700px){.pont-flux{grid-template-columns:1fr}.pont-mid{transform:rotate(90deg);padding:2px 0}}'
    ].join('');
    document.head.appendChild(st);
  })();

  function dateFr(iso) { try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; } }
  function compteNo(no) { return 'N°' + E(no); }

  /* ---------- État non connecté : expliquer le pont avant de le brancher ---------- */
  function vueHorsLigne() {
    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison · Logiciel N°1 ⇄ Logiciel N°2</p><h1>Le pont entre le centre et le terrain</h1>' +
      '<p>Le centre (ce logiciel) publie les prix, le catalogue et le stock. Le terrain (téléphones des vendeurs) vend, encaisse et renvoie ses opérations. Sans ce pont, les deux logiciels travaillent chacun de leur côté.</p></div></div>' +
      card('État du pont', '<div class="pont-row"><div><b class="pont-ko">Non relié</b><span class="sub">Aucune base commune n’est encore connectée depuis cet appareil.</span></div><button class="mini" data-view="p323-reseau" data-p323="go">Relier le réseau</button></div>' +
        '<div class="pont-row"><div><b>Ce qu’il faut</b><span class="sub">L’adresse du projet Supabase, sa clé publique, et l’e-mail du propriétaire. Aucune clé secrète n’est utilisée.</span></div></div>',
        'La connexion se fait une seule fois ; ensuite le pont se recharge tout seul.') +
      card('Comment le travail circule, en 4 étapes',
        '<div class="pont-etape"><i>1</i><div><b>Le centre publie.</b><br><span class="sub">Prix P1–P4, catalogue, stock, comptes et modules.</span></div></div>' +
        '<div class="pont-etape"><i>2</i><div><b>Le vendeur vend.</b><br><span class="sub">Il voit le prix du centre ; il ne peut pas le modifier.</span></div></div>' +
        '<div class="pont-etape"><i>3</i><div><b>La vente remonte.</b><br><span class="sub">Le serveur l’enregistre une seule fois et donne le numéro de facture.</span></div></div>' +
        '<div class="pont-etape"><i>4</i><div><b>Le centre décide.</b><br><span class="sub">Annulation, retour, correction : le vendeur demande, vous répondez, il reçoit la réponse.</span></div></div>');
  }

  /* ---------- État connecté : le pont en chiffres et en diagnostic ---------- */
  function corps(R) {
    var d = R.data || null;
    if (!d) return '<p class="sub">Lecture du pont…</p>' + card('Rien à afficher pour l’instant', '<p class="sub">La console n’a pas encore répondu. <button class="mini" data-p323="go" data-view="p323-reseau">Ouvrir la console</button></p>');

    var produits = d.produits || [], variantes = d.variantes || [], prix = d.prix || {}, stocks = d.stocks || {};
    var vActives = variantes.filter(function (v) { return v.active !== false; });
    var publiees = vActives.filter(function (v) { return prix[v.id]; });
    var sansPrix = vActives.filter(function (v) { return !prix[v.id]; });
    var avecStock = vActives.filter(function (v) { return N(stocks[v.id] || 0) > 0; });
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

    /* Diagnostic : chaque point répond à « est-ce que le vendeur peut travailler ? » */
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
    diag.push([avecStock.length > 0, avecStock.length + ' variante(s) en stock',
      avecStock.length ? 'Il y a de la marchandise à vendre.' : 'Stock à zéro : le serveur refusera les ventes.']);
    diag.push([demandes.length + corrections.length + reinits.length === 0,
      (demandes.length + corrections.length + reinits.length) + ' demande(s) à traiter',
      (demandes.length + corrections.length + reinits.length) ? 'Un vendeur attend votre décision : il ne peut pas avancer sans elle.' : 'Aucune demande en attente.']);
    /* 7e point : le serveur doit annoncer le schéma 030, sinon la caisse du N°2 reste fermée. */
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

    var actions = '<div class="p323-actions">' +
      '<button class="mini" data-p323="go" data-view="p323-reseau">Ouvrir la console réseau</button>' +
      '<button class="mini" data-p323="pont-onglet" data-v="catalogue">Prix P1–P4</button>' +
      '<button class="mini" data-p323="pont-onglet" data-v="vendeurs">Vendeurs</button>' +
      '<button class="mini" data-p323="pont-onglet" data-v="demandes">Demandes</button>' +
      '<button class="mini" data-p323="pont-onglet" data-v="appareils">Appareils</button>' +
      '<button class="mini" data-p323="pont-onglet" data-v="ventes">Ventes</button>' +
      '</div>';

    return '<div class="p323-hero"><div><p class="p323-eyebrow">Liaison · Logiciel N°1 ⇄ Logiciel N°2</p><h1>Le pont est ' +
      (R.err ? 'en erreur' : 'relié') + '</h1><p>' + E(R.cfgNom || 'Espace de travail') + ' · lecture du ' + E(dateFr(R.last)) + '</p></div>' +
      '<button class="mini" data-p323="pont-reload">Actualiser</button></div>' +
      (R.err ? '<div class="p323-alert">⚠️ ' + E(R.err) + '</div>' : '') +
      '<div class="p323-kpis">' + kpi('Ventes aujourd’hui', ventesJour.length) + kpi('Chiffre du jour', C(caJour)) +
      kpi('À décider', demandes.length + corrections.length + reinits.length, (demandes.length + corrections.length + reinits.length) ? 'warn' : '') +
      kpi('Catalogue publié', publiees.length + '/' + vActives.length) + '</div>' +
      card('Qui envoie quoi', flux, 'Lecture seule : rien n’est modifié depuis cet écran.') +
      card('Diagnostic de liaison — un vendeur peut-il travailler ?', lignesDiag, 'Les sept points à tenir verts avant d’ouvrir le réseau.') +
      card('Passer à l’action', actions) +
      card('Comment le travail circule, en 4 étapes',
        '<div class="pont-etape"><i>1</i><div><b>Vous publiez.</b><br><span class="sub">Prix par palier, catalogue, stock. Tant qu’une variante n’a pas de prix, elle n’existe pas chez le vendeur.</span></div></div>' +
        '<div class="pont-etape"><i>2</i><div><b>Le vendeur vend.</b><br><span class="sub">Il applique le prix de son palier. Remise plafonnée, jamais de prix inventé.</span></div></div>' +
        '<div class="pont-etape"><i>3</i><div><b>La vente remonte et se valide une seule fois.</b><br><span class="sub">Stock déduit côté serveur, numéro de facture attribué, aucun doublon.</span></div></div>' +
        '<div class="pont-etape"><i>4</i><div><b>Vous décidez, il reçoit la réponse.</b><br><span class="sub">Annulation, retour, correction, réinitialisation : la décision se voit dans son écran « Mon lien avec le centre ».</span></div></div>');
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

  /* Actions de l'écran (déléguées au conteneur global par data-p323). */
  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p323="pont-reload"],[data-p323="pont-onglet"]') : null;
    if (!b) return;
    var Rn = M.reseau; if (!Rn) return;
    if (b.getAttribute('data-p323') === 'pont-reload') { ev.preventDefault(); Rn.charger(true); M.toast('Lecture du pont…'); return; }
    ev.preventDefault();
    Rn.onglet(b.getAttribute('data-v'));
  }, true);
})();
