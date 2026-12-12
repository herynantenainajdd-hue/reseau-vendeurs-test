/* ============================================================================
   Marketing Automatique — Plateforme V3.1
   Onze domaines de vie et de travail réunis dans le même logiciel.

   Principes :
   - aucun appel réseau, aucune instruction SQL, aucune table supplémentaire ;
   - toutes les données vivent dans S.v31, donc dans la sauvegarde JSON / AES-GCM,
     les snapshots Supabase et la synchronisation existants ;
   - les moteurs historiques (ventes, achats, factures, stock, rôles) ne sont
     ni dupliqués ni remplacés : la plateforme les lit et y renvoie.
   ============================================================================ */
(function () {
  'use strict';

  var A = window.__MA_V553_API;
  if (!A || !A.state || !A.ask) return;

  var N = A.num, E = A.esc, arr = A.arr, C = A.money;
  var dfr = A.dfr, iso = A.iso, uid = A.uid, clean = A.clean;
  var ask = A.ask, yes = A.yes, notify = A.notify, today = A.today;

  /* ------------------------------------------------------------------ *
   * 1. Référentiel des domaines
   * ------------------------------------------------------------------ */
  var DOMAINS = [
    {
      k: 'commerce', ic: '◈', name: 'Commerce', short: 'Ventes, achats, stock, clients, fournisseurs.',
      desc: 'Le moteur historique reste la référence : ventes, achats, produits, clients, factures et créances.',
      link: 'ventes', kind: 'link'
    },
    {
      k: 'finance', ic: '◉', name: 'Finances', short: 'Budgets, dépenses, épargne et dettes.',
      desc: 'Un journal simple pour savoir ce qui entre, ce qui sort, ce qui est mis de côté et ce qui est dû.',
      kind: 'records', singular: 'opération'
    },
    {
      k: 'agriculture', ic: '✿', name: 'Agriculture', short: 'Cultures, élevage, récoltes et marge.',
      desc: 'Suivez chaque parcelle ou élevage : charges engagées, récolte, vente et marge réellement obtenue.',
      kind: 'records', singular: 'activité'
    },
    {
      k: 'education', ic: '✎', name: 'Éducation', short: 'Formations, cours, examens, progression.',
      desc: 'Les heures travaillées et les coûts engagés rendent la progression visible, pour vous ou pour un enfant.',
      kind: 'records', singular: 'élément'
    },
    {
      k: 'famille', ic: '⌂', name: 'Famille', short: 'Budget familial, tâches et organisation.',
      desc: 'Le budget du foyer, gardé séparé de la caisse de la boutique, avec les tâches et les priorités.',
      kind: 'records', singular: 'élément'
    },
    {
      k: 'projets', ic: '▣', name: 'Projets professionnels', short: 'Missions, chantiers, contrats, objectifs.',
      desc: 'Les chantiers avec budget, étapes, dépenses suivies et échéances. Le même espace sert aussi aux projets personnels.',
      link: 'chantiers', kind: 'v3'
    },
    {
      k: 'documents', ic: '▤', name: 'Documents', short: 'Archives, contrats, reçus, échéances.',
      desc: 'Les papiers qui protègent : contrats, licences, assurances, impôts et reçus, avec leurs dates de renouvellement.',
      link: 'conformite', kind: 'v3'
    },
    {
      k: 'maison', ic: '⚙', name: 'Maison & quotidien', short: 'Entretien, énergie, eau, équipements.',
      desc: 'Anticipez l’entretien, l’énergie et l’eau avant la panne, et gardez le coût réel de la maison.',
      kind: 'records', singular: 'élément'
    },
    {
      k: 'transport', ic: '⇄', name: 'Transport', short: 'Véhicules, carburant, entretien.',
      desc: 'Le vrai coût d’un véhicule : carburant, entretien, assurance, réparations et coût par litre ou par kilomètre.',
      kind: 'records', singular: 'dépense'
    },
    {
      k: 'association', ic: '◎', name: 'Associations', short: 'Membres, cotisations, activités.',
      desc: 'Une caisse associative transparente : membres, cotisations, activités, dons et dépenses.',
      kind: 'records', singular: 'élément'
    },
    {
      k: 'decision', ic: '▦', name: 'Intelligence décisionnelle', short: 'Indicateurs, alertes, rapports.',
      desc: 'Une lecture d’ensemble : ce qui va bien, ce qui décroche, ce qu’il faut regarder cette semaine.',
      kind: 'decision'
    }
  ];

  var SPECIFIC = [
    { k: 'horizon', ic: '⌛', name: 'Horizon de vie', short: 'Objectifs à 1, 3 et 10 ans, patrimoine et transmission.' }
  ];

  var RECORDS = {
    finance: {
      title: 'Finances', singular: 'opération',
      types: [['budget', 'Budget prévu'], ['depense', 'Dépense'], ['epargne', 'Épargne'], ['dette', 'Dette'], ['revenu', 'Revenu']],
      amount: 'Montant (Ar)', qty: 'Part / %',
      hint: 'Un budget prévu, une dépense réelle, une épargne ou une dette : tout reste dans le même journal, séparé des ventes de la boutique.',
      plus: ['budget', 'revenu', 'epargne'], minus: ['depense']
    },
    agriculture: {
      title: 'Agriculture', singular: 'activité',
      types: [['culture', 'Culture'], ['elevage', 'Élevage'], ['recolte', 'Récolte'], ['vente', 'Vente'], ['charge', 'Charge']],
      amount: 'Montant (Ar)', qty: 'Quantité (kg / têtes)',
      hint: 'Une ligne par parcelle, élevage ou produit. Les récoltes et ventes entrent, les cultures, élevages et charges sortent : la marge apparaît.',
      plus: ['recolte', 'vente'], minus: ['culture', 'elevage', 'charge']
    },
    education: {
      title: 'Éducation', singular: 'élément',
      types: [['formation', 'Formation'], ['cours', 'Cours'], ['examen', 'Examen'], ['lecture', 'Lecture']],
      amount: 'Coût (Ar)', qty: 'Heures travaillées',
      hint: 'Notez les heures réellement travaillées et le coût engagé. La progression se mesure en heures et en étapes franchies.',
      plus: [], minus: []
    },
    famille: {
      title: 'Famille', singular: 'élément',
      types: [['budget', 'Budget'], ['depense', 'Dépense'], ['tache', 'Tâche'], ['activite', 'Activité']],
      amount: 'Montant (Ar)', qty: 'Personnes / unités',
      hint: 'Le budget familial et les tâches de la maison, sans mélanger avec la caisse de la boutique.',
      plus: ['budget'], minus: ['depense']
    },
    maison: {
      title: 'Maison & quotidien', singular: 'élément',
      types: [['entretien', 'Entretien'], ['energie', 'Énergie'], ['eau', 'Eau'], ['equipement', 'Équipement']],
      amount: 'Coût (Ar)', qty: 'Quantité / unités',
      hint: 'Une date dans le futur sert de rappel d’entretien. Une date passée devient un coût réel à comparer au budget.',
      plus: [], minus: []
    },
    transport: {
      title: 'Transport', singular: 'dépense',
      types: [['carburant', 'Carburant'], ['entretien', 'Entretien'], ['assurance', 'Assurance'], ['reparation', 'Réparation'], ['autre', 'Autre']],
      amount: 'Coût (Ar)', qty: 'Litres ou kilomètres',
      hint: 'Indiquez les litres achetés ou les kilomètres parcourus — mais gardez la même unité toute l’année, sinon le coût par unité perd son sens.',
      plus: [], minus: []
    },
    association: {
      title: 'Associations', singular: 'élément',
      types: [['membre', 'Membre'], ['cotisation', 'Cotisation'], ['activite', 'Activité'], ['depense', 'Dépense'], ['don', 'Don']],
      amount: 'Montant (Ar)', qty: 'Membres / unités',
      hint: 'Membres, cotisations, activités et dépenses : la caisse associative reste séparée de votre argent personnel.',
      plus: ['cotisation', 'don'], minus: ['depense']
    }
  };

  var HORIZONS = [['1a', 'Dans 12 mois'], ['3a', 'Dans 3 ans'], ['10a', 'Dans 10 ans']];
  var GUIDE_Q = {
    commerce: 'prix', finance: 'budget', agriculture: 'prix', education: 'école',
    famille: 'budget', projets: 'projet', documents: 'assurance', maison: 'eau',
    transport: 'assurance', association: 'cotisation', horizon: 'épargne'
  };

  var ASSET_CATS = [['terrain', 'Terrain'], ['maison', 'Maison / local'], ['materiel', 'Matériel'], ['betail', 'Bétail'], ['vehicule', 'Véhicule'], ['epargne', 'Épargne'], ['autre', 'Autre']];

  var RECORD_KEYS = Object.keys(RECORDS);

  /* ------------------------------------------------------------------ *
   * 2. Petits utilitaires
   * ------------------------------------------------------------------ */
  function S() { return A.state(); }
  function saveRefresh() { A.save(); A.render(); }
  function goView(id) {
    var s = S(); s.view = id; s.pid = null;
    saveRefresh(); window.scrollTo(0, 0);
  }
  function goV3(tab) {
    try { if (A.v3state) A.v3state().tab = tab; } catch (e) {}
    goView('projets');
  }
  function openGuides(q) {
    goV3('ressources');
    setTimeout(function () {
      var i = document.getElementById('v3-res-q');
      if (i) { i.value = q || ''; i.dispatchEvent(new Event('input', { bubbles: true })); try { i.focus({ preventScroll: true }); } catch (e) {} }
    }, 120);
  }
  function todayISO() { return iso(today()); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function year(d) { return String(d || todayISO()).slice(0, 4); }
  function month(d) { return String(d || todayISO()).slice(0, 7); }
  function dayDiff(s) {
    if (!s) return null;
    var d = new Date(String(s).slice(0, 10) + 'T12:00:00');
    if (isNaN(d.getTime())) return null;
    return Math.round((d.getTime() - new Date(todayISO() + 'T12:00:00').getTime()) / 86400000);
  }
  function dfrShort(s) {
    if (!s) return '—';
    try { return dfr(s); } catch (e) { return String(s).slice(0, 10); }
  }
  function typeLabel(k, t) {
    var d = RECORDS[k];
    var found = d && d.types.find(function (z) { return z[0] === t; });
    return found ? found[1] : (t || 'Autre');
  }
  function typeOptions(k, all) {
    var d = RECORDS[k];
    var out = all ? [['', 'Tous les types']] : [];
    return out.concat(d ? d.types : []);
  }
  function sum(list, f) { return list.reduce(function (a, x) { return a + N(f(x)); }, 0); }
  function byType(k, types, list) {
    list = list || records(k);
    return list.filter(function (r) { return types.indexOf(r.type) >= 0; });
  }
  function inYear(d) { return String(d || '').slice(0, 4) === String(todayISO()).slice(0, 4); }
  function inMonth(d) { return String(d || '').slice(0, 7) === month(todayISO()); }
  function currentYearRecords(k) { return records(k).filter(function (r) { return inYear(r.date); }); }

  function kpi(label, value, tone) {
    return '<div class="p31-kpi' + (tone ? ' ' + tone : '') + '"><b>' + value + '</b><span>' + label + '</span></div>';
  }
  function kpis(items) { return '<div class="p31-kpis">' + items.join('') + '</div>'; }
  function empty(text) { return '<div class="p31-empty">' + E(text) + '</div>'; }

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      notify('Fichier créé : ' + name);
    } catch (e) {
      notify('Export impossible sur ce navigateur.');
    }
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v).replace(/"/g, '""');
    return /[";\n\r]/.test(s) ? '"' + s + '"' : s;
  }

  /* ------------------------------------------------------------------ *
   * 3. État et compatibilité
   * ------------------------------------------------------------------ */
  function ensure() {
    var s = S();
    if (!s.v31 || typeof s.v31 !== 'object' || Array.isArray(s.v31)) s.v31 = {};
    var x = s.v31;

    if (!x.records || typeof x.records !== 'object' || Array.isArray(x.records)) x.records = {};
    RECORD_KEYS.forEach(function (k) { if (!Array.isArray(x.records[k])) x.records[k] = []; });

    if (!Array.isArray(x.goals)) x.goals = [];
    if (!Array.isArray(x.assets)) x.assets = [];
    if (typeof x.transmission !== 'string') x.transmission = '';
    if (typeof x.domain !== 'string') x.domain = '';
    if (typeof x.openYear !== 'string') x.openYear = String(todayISO()).slice(0, 4);

    x.goals.forEach(function (g) {
      if (!g.id) g.id = uid();
      if (typeof g.current !== 'number') g.current = N(g.current);
      if (typeof g.target !== 'number') g.target = N(g.target);
    });
    x.assets.forEach(function (a) { if (!a.id) a.id = uid(); });

    return x;
  }

  function records(k) { return arr(ensure().records[k]); }

  function projectList() { return arr(S().v3 && S().v3.projects); }
  function documentList() { return arr(S().v3 && S().v3.compliance); }
  function projectBudget(p) {
    var extra = arr(p.expenses).reduce(function (a, x) { return a + N(x.amount); }, 0);
    var spent = N(p.spent) + extra;
    return { budget: N(p.budget), spent: spent, rest: N(p.budget) - spent, pct: N(p.budget) > 0 ? Math.min(100, Math.round(spent / N(p.budget) * 100)) : 0 };
  }
  function projectProgress(p) {
    var ms = arr(p.milestones);
    if (ms.length) return Math.round(ms.filter(function (m) { return m.done; }).length / ms.length * 100);
    return Math.max(0, Math.min(100, N(p.progress)));
  }
  function invoiceRemainingSafe(iv) {
    try { return Math.max(0, A.invoiceRemaining(iv)); }
    catch (e) { return Math.max(0, N(iv.total) - N(iv.paid)); }
  }

  function commerceStats() {
    var s = S(), inv = arr(s.invoices), prod = arr(s.products), cli = arr(s.clients);
    var ca30 = 0, caYear = 0, outstanding = 0, overdue = 0, late = 0;
    var t = new Date(); t.setHours(12, 0, 0, 0); var lim = t.getTime() - 30 * 86400000;
    inv.forEach(function (iv) {
      var d = new Date(String(iv.date || '') + 'T12:00:00');
      var total = N(iv.total);
      if (!isNaN(d.getTime()) && d.getTime() >= lim) ca30 += total;
      if (inYear(iv.date)) caYear += total;
      var rest = invoiceRemainingSafe(iv);
      outstanding += rest;
      if (rest > 0.5) {
        var ech = String(iv.ech || '').slice(0, 10);
        if (ech && ech < todayISO()) { overdue += rest; late++; }
      }
    });
    var stockUnits = sum(prod, function (p) { return p.stock; });
    var low = prod.filter(function (p) { return N(p.stock) <= N(p.minStock); }).length;
    return {
      ca30: ca30, caYear: caYear, outstanding: outstanding, overdue: overdue, lateInvoices: late,
      products: prod.length, clients: cli.length, sales: inv.length, stockUnits: stockUnits, lowStock: low
    };
  }

  function financeStats() {
    var rs = currentYearRecords('finance');
    var budget = sum(byType('finance', ['budget'], rs), function (r) { return r.amount; });
    var revenu = sum(byType('finance', ['revenu'], rs), function (r) { return r.amount; });
    var depense = sum(byType('finance', ['depense'], rs), function (r) { return r.amount; });
    var epargne = sum(byType('finance', ['epargne'], rs), function (r) { return r.amount; });
    return {
      budget: budget, depense: depense, epargne: epargne, revenu: revenu,
      dette: sum(byType('finance', ['dette'], rs), function (r) { return r.amount; }),
      solde: budget + revenu - depense,
      cash: budget + revenu - depense - epargne
    };
  }
  function agricultureStats() {
    var rs = currentYearRecords('agriculture');
    var rec = sum(byType('agriculture', ['recolte', 'vente'], rs), function (r) { return r.amount; });
    var chg = sum(byType('agriculture', ['culture', 'elevage', 'charge'], rs), function (r) { return r.amount; });
    var byActivity = {};
    rs.forEach(function (r) {
      var key = r.label || 'Sans libellé';
      if (!byActivity[key]) byActivity[key] = { label: key, revenue: 0, charge: 0 };
      if (['recolte', 'vente'].indexOf(r.type) >= 0) byActivity[key].revenue += N(r.amount);
      if (['culture', 'elevage', 'charge'].indexOf(r.type) >= 0) byActivity[key].charge += N(r.amount);
    });
    var acts = Object.keys(byActivity).map(function (k) {
      var a = byActivity[k]; a.margin = a.revenue - a.charge;
      a.rate = a.revenue > 0 ? Math.round(a.margin / a.revenue * 100) : null;
      return a;
    }).sort(function (a, b) { return b.margin - a.margin; });
    return { revenue: rec, charge: chg, margin: rec - chg, activities: acts };
  }
  function educationStats() {
    var rs = currentYearRecords('education');
    var hours = sum(rs, function (r) { return r.qty; });
    var cost = sum(rs, function (r) { return r.amount; });
    return { hours: hours, cost: cost, perHour: hours > 0 ? cost / hours : 0, entries: rs.length };
  }
  function familyStats() {
    var rs = currentYearRecords('famille');
    return {
      budget: sum(byType('famille', ['budget'], rs), function (r) { return r.amount; }),
      depense: sum(byType('famille', ['depense'], rs), function (r) { return r.amount; }),
      tasks: byType('famille', ['tache'], rs).length,
      personnes: sum(byType('famille', ['budget'], rs), function (r) { return r.qty; })
    };
  }
  function houseStats() {
    var rs = currentYearRecords('maison');
    var total = sum(rs, function (r) { return r.amount; });
    var upcoming = records('maison').filter(function (r) { return r.date && String(r.date).slice(0, 10) >= todayISO() && r.type === 'entretien'; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).slice(0, 3);
    return { total: total, upcoming: upcoming, entries: rs.length };
  }
  function transportStats() {
    var rs = currentYearRecords('transport');
    var total = sum(rs, function (r) { return r.amount; });
    var qty = sum(rs, function (r) { return r.qty; });
    var fuel = sum(byType('transport', ['carburant'], rs), function (r) { return r.amount; });
    var upkeep = sum(byType('transport', ['entretien', 'reparation'], rs), function (r) { return r.amount; });
    return { total: total, fuel: fuel, upkeep: upkeep, qty: qty, perUnit: qty > 0 ? total / qty : 0 };
  }
  function associationStats() {
    var rs = currentYearRecords('association');
    var members = sum(byType('association', ['membre'], rs), function (r) { return r.qty; });
    var cotis = sum(byType('association', ['cotisation', 'don'], rs), function (r) { return r.amount; });
    var dep = sum(byType('association', ['depense'], rs), function (r) { return r.amount; });
    return { members: members, cotis: cotis, dep: dep, balance: cotis - dep, activities: byType('association', ['activite'], rs).length };
  }
  function goalsStats() {
    var gs = ensure().goals;
    var done = gs.filter(function (g) { return g.target > 0 && g.current >= g.target; }).length;
    var late = gs.filter(function (g) { return g.due && String(g.due).slice(0, 10) < todayISO() && (g.target <= 0 || g.current < g.target); }).length;
    return { total: gs.length, done: done, late: late };
  }
  function patrimoine() {
    var x = ensure();
    var actifs = sum(x.assets, function (a) { return a.value; });
    var dettes = sum(records('finance').filter(function (r) { return r.type === 'dette'; }), function (r) { return r.amount; });
    return { actifs: actifs, dettes: dettes, net: actifs - dettes };
  }

  /* ------------------------------------------------------------------ *
   * 4. Vue d'ensemble
   * ------------------------------------------------------------------ */
  function domainStat(k) {
    if (k === 'commerce') { var c = commerceStats(); return c.products + ' produits'; }
    if (k === 'finance') { var f = financeStats(); return C(f.solde); }
    if (k === 'agriculture') { var a = agricultureStats(); return a.margin ? C(a.margin) : a.activities.length + ' activité(s)'; }
    if (k === 'education') { var e = educationStats(); return e.hours + ' h'; }
    if (k === 'famille') { var fa = familyStats(); return C(fa.budget - fa.depense); }
    if (k === 'projets') return projectList().length + ' chantiers';
    if (k === 'documents') return documentList().length + ' documents';
    if (k === 'maison') { var h = houseStats(); return C(h.total); }
    if (k === 'transport') { var t = transportStats(); return C(t.total); }
    if (k === 'association') { var as = associationStats(); return as.members + ' membres'; }
    if (k === 'decision') return 'vue 360°';
    return records(k).length + ' entrées';
  }

  function domainTone(k) {
    if (k === 'finance') { var f = financeStats(); return f.solde < 0 ? 'neg' : ''; }
    if (k === 'agriculture') { var a = agricultureStats(); return a.margin < 0 ? 'neg' : ''; }
    if (k === 'famille') { var fa = familyStats(); return (fa.budget - fa.depense) < 0 ? 'neg' : ''; }
    if (k === 'decision') { var g = goalsStats(); return g.late ? 'warn' : ''; }
    return '';
  }

  function domainCard(d) {
    return '<button type="button" class="p31-domain ' + E(domainTone(d.k)) + '" data-p31dom="' + E(d.k) + '">' +
      '<span class="p31-ic" aria-hidden="true">' + d.ic + '</span>' +
      '<span class="p31-dmain"><b>' + E(d.name) + '</b><small>' + E(d.short) + '</small></span>' +
      '<span class="p31-count">' + E(domainStat(d.k)) + '</span></button>';
  }

  function univers() {
    var x = ensure();
    if (x.domain) return domainDetail(x.domain);

    var used = RECORD_KEYS.filter(function (k) { return records(k).length > 0; }).length;
    var entries = RECORD_KEYS.reduce(function (a, k) { return a + records(k).length; }, 0);
    var gs = goalsStats();
    var p = patrimoine();
    var alerts = buildAlerts();

    return '<section class="card p31-hero">' +
      '<div class="p31-head"><div><div class="p31-eyebrow">PLATEFORME 360 · V3.2.4</div><h2>Onze domaines, un seul logiciel</h2></div><span class="p31-badge">V3.2.4</span></div>' +
      '<p class="sub">Le commerce garde son moteur de ventes et de factures. Autour de lui, chaque domaine est un module indépendant, réuni dans la même sauvegarde et la même synchronisation.</p>' +
      kpis([
        kpi('Journaux de vie actifs', used + ' / 7'),
        kpi('Entrées de vie', entries),
        kpi('Objectifs suivis', gs.total + (gs.late ? ' · ' + gs.late + ' en retard' : '')),
        kpi('Patrimoine net', C(p.net), p.net < 0 ? 'neg' : '')
      ]) +
      '<div class="p31-actions p31-top-actions">' +
      '<button type="button" class="p31-btn primary" data-p31dom="decision">Tableau 360°</button>' +
      '<button type="button" class="p31-btn" data-p31dom="horizon">Horizon de vie</button>' +
      '<button type="button" class="p31-btn" data-p31v3="ressources">Bibliothèque</button>' +
      '<button type="button" class="p31-btn" data-p31csv="all">Exporter tout (CSV)</button>' +
      '</div>' +
      '<div class="p31-grid">' + DOMAINS.map(domainCard).join('') + '</div>' +
      (alerts.length ? '<div class="p31-alertbox"><b>' + alerts.length + ' point(s) à regarder</b><p>' + E(alerts.slice(0, 3).map(function (a) { return a.t; }).join(' · ')) + '</p><button type="button" class="mini" data-p31dom="decision">Voir</button></div>' : '') +
      '<div class="p31-note"><b>Architecture commune :</b> données dans <code>S.v31</code>, sauvegarde JSON / AES-GCM et synchronisation existantes. Aucun module n’ajoute de table, de migration ou de requête réseau.</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ *
   * 5. Fiches par domaine
   * ------------------------------------------------------------------ */
  function domainDetail(k) {
    var d = DOMAINS.concat(SPECIFIC).filter(function (z) { return z.k === k; })[0] || DOMAINS[0];
    var body = '';
    if (k === 'commerce') body = commercePanel();
    else if (k === 'projets') body = projectsPanel();
    else if (k === 'documents') body = documentsPanel();
    else if (k === 'decision') body = decisionPanel();
    else if (k === 'horizon') body = horizonPanel();
    else if (RECORDS[k]) body = recordsPanel(k);

    return '<section class="card p31-detail">' +
      '<div class="p31-detailhead"><button type="button" class="mini" data-p31back="1">← Plateforme</button><span class="p31-badge">V3.2.4 · ' + d.ic + '</span></div>' +
      '<h2>' + E(d.name) + '</h2><p class="sub">' + E(d.desc || d.short) + '</p>' +
      '<div class="p31-actions p31-one"><button type="button" class="p31-btn" data-p31guides="' + E(GUIDE_Q[k] || '') + '">Fiches pratiques liées</button></div>' +
      body + '</section>';
  }

  function commercePanel() {
    var c = commerceStats();
    return kpis([
      kpi('CA 30 jours', C(c.ca30)),
      kpi('CA de l’année', C(c.caYear)),
      kpi('À encaisser', C(c.outstanding), c.overdue > 0 ? 'warn' : ''),
      kpi('Créances échues', C(c.overdue), c.overdue > 0 ? 'neg' : ''),
      kpi('Produits', c.products + (c.lowStock ? ' · ' + c.lowStock + ' bas' : '')),
      kpi('Clients', c.clients)
    ]) +
      '<div class="p31-actions">' +
      '<button type="button" class="p31-btn primary" data-p31go="ventes">Ouvrir les ventes</button>' +
      '<button type="button" class="p31-btn" data-p31go="produits">Voir les produits</button>' +
      '<button type="button" class="p31-btn" data-p31go="clients">Voir les clients</button>' +
      '<button type="button" class="p31-btn" data-p31go="achats">Voir les achats</button>' +
      '</div>' +
      '<p class="hint">Le commerce garde son propre moteur : aucune vente, aucun stock et aucune facture n’est recopié dans la plateforme. Les chiffres ci-dessus sont lus directement dans vos données existantes.</p>';
  }

  function projectsPanel() {
    var ps = projectList();
    var budget = sum(ps, function (p) { return p.budget; });
    var spent = sum(ps, function (p) { return projectBudget(p).spent; });
    var late = ps.filter(function (p) { return p.status !== 'termine' && dayDiff(p.due) != null && dayDiff(p.due) < 0; }).length;
    var rows = ps.slice().sort(function (a, b) { return String(a.due || '').localeCompare(String(b.due || '')); }).slice(0, 6).map(function (p) {
      var pc = projectProgress(p);
      return '<div class="p31-line"><b>' + E(p.name || 'Projet') + '</b><span>' + pc + ' % · ' + C(projectBudget(p).spent) + ' / ' + C(p.budget) + '</span></div>';
    }).join('');
    return kpis([
      kpi('Chantiers', ps.length),
      kpi('Budgets', C(budget)),
      kpi('Consommé', C(spent)),
      kpi('En retard', late, late ? 'neg' : '')
    ]) +
      (rows || empty('Aucun chantier. Créez-en un depuis les modèles : ils sont déjà découpés en étapes.')) +
      '<div class="p31-actions"><button type="button" class="p31-btn primary" data-p31v3="chantiers">Ouvrir les chantiers</button><button type="button" class="p31-btn" data-p31v3="agenda">Ouvrir l’agenda</button></div>' +
      '<p class="hint">Un chantier peut être professionnel, familial ou collectif. Le budget de la boutique reste séparé.</p>';
  }

  function documentsPanel() {
    var ds = documentList().slice().sort(function (a, b) { return String(a.date || '9999').localeCompare(String(b.date || '9999')); });
    var next = ds.find(function (d) { return d.date; });
    var soon = ds.filter(function (d) { var dd = dayDiff(d.date); return dd != null && dd <= 30; }).length;
    var rows = ds.slice(0, 6).map(function (d) {
      var dd = dayDiff(d.date);
      return '<div class="p31-line"><b>' + E(d.label || d.type || 'Document') + '</b><span>' + (d.date ? dfrShort(d.date) + (dd != null && dd < 0 ? ' · expiré' : '') : 'sans échéance') + '</span></div>';
    }).join('');
    return kpis([
      kpi('Documents suivis', ds.length),
      kpi('À 30 jours', soon, soon ? 'warn' : ''),
      kpi('Prochaine échéance', next && next.date ? dfrShort(next.date) : '—')
    ]) +
      (rows || empty('Aucun document suivi. Ajoutez vos contrats, licences, assurances et reçus.')) +
      '<div class="p31-actions"><button type="button" class="p31-btn primary" data-p31v3="conformite">Ouvrir la conformité</button></div>';
  }

  /* ---- journal génrique ---- */
  function recordsPanel(k) {
    var d = RECORDS[k], rs = records(k);
    var y = currentYearRecords(k);

    return domainKpis(k, y) +
      '<div class="p31-sec"><h3>Journal ' + E(d.title) + '</h3><button type="button" class="mini" data-p31add="' + E(k) + '">+ Ajouter</button></div>' +
      '<div class="p31-toolbar">' +
      '<select data-p31f="type" data-dom="' + k + '" aria-label="Filtrer par type">' + typeOptions(k, true).map(function (t) { return '<option value="' + E(t[0]) + '">' + E(t[1]) + '</option>'; }).join('') + '</select>' +
      '<select data-p31f="period" data-dom="' + k + '" aria-label="Filtrer par période"><option value="all" selected>Tout l’historique</option><option value="year">Cette année</option><option value="month">Ce mois</option></select>' +
      '<input type="search" data-p31f="q" data-dom="' + k + '" placeholder="Chercher un libellé, une note…" autocomplete="off" aria-label="Rechercher">' +
      '<button type="button" class="mini" data-p31csv="' + k + '">CSV</button>' +
      '</div>' +
      '<p class="hint" id="p31-count-' + k + '">' + rs.length + ' entrée(s) enregistrée(s).</p>' +
      '<div class="p31-list" id="p31-list-' + k + '">' +
      (rs.length ? rs.slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }).map(function (r) { return recordRow(k, r); }).join('') : empty('Aucune entrée. Ajoutez une première ' + d.singular + ' pour démarrer.')) +
      '</div>' +
      '<p class="hint">' + E(d.hint) + '</p>';
  }

  function domainKpis(k, y) {
    if (k === 'finance') {
      var f = financeStats();
      return kpis([
        kpi('Budget + revenus', C(f.budget + f.revenu)),
        kpi('Dépenses', C(f.depense), f.depense > f.budget + f.revenu ? 'neg' : ''),
        kpi('Solde', C(f.solde), f.solde < 0 ? 'neg' : ''),
        kpi('Épargne', C(f.epargne)),
        kpi('Dettes', C(f.dette), f.dette > 0 ? 'warn' : ''),
        kpi('Trésorerie nette', C(f.cash), f.cash < 0 ? 'warn' : '')
      ]) + '<p class="hint">Solde = budget prévu + revenus − dépenses. La trésorerie nette retire en plus l’épargne mise de côté : c’est l’argent réellement libre.</p>';
    }
    if (k === 'agriculture') {
      var a = agricultureStats();
      return kpis([
        kpi('Recettes', C(a.revenue)),
        kpi('Charges', C(a.charge)),
        kpi('Marge', C(a.margin), a.margin < 0 ? 'neg' : ''),
        kpi('Taux de marge', a.revenue > 0 ? Math.round(a.margin / a.revenue * 100) + ' %' : '—')
      ]) + activityTable(a.activities);
    }
    if (k === 'education') {
      var e = educationStats();
      return kpis([
        kpi('Heures', e.hours + ' h'),
        kpi('Coût', C(e.cost)),
        kpi('Coût par heure', e.perHour ? C(e.perHour) : '—'),
        kpi('Éléments', e.entries)
      ]);
    }
    if (k === 'famille') {
      var fa = familyStats();
      return kpis([
        kpi('Budget', C(fa.budget)),
        kpi('Dépenses', C(fa.depense), fa.depense > fa.budget ? 'neg' : ''),
        kpi('Solde', C(fa.budget - fa.depense), fa.budget - fa.depense < 0 ? 'neg' : ''),
        kpi('Tâches notées', fa.tasks)
      ]);
    }
    if (k === 'maison') {
      var h = houseStats();
      return kpis([
        kpi('Coût cette année', C(h.total)),
        kpi('Entretiens à venir', h.upcoming.length),
        kpi('Entrées', h.entries)
      ]) + (h.upcoming.length ? '<div class="p31-next"><b>Prochains entretiens</b>' + h.upcoming.map(function (r) {
        return '<div class="p31-line"><span>' + dfrShort(r.date) + '</span><b>' + E(r.label || 'Entretien') + '</b></div>';
      }).join('') + '</div>' : '');
    }
    if (k === 'transport') {
      var t = transportStats();
      return kpis([
        kpi('Coût cette année', C(t.total)),
        kpi('Carburant', C(t.fuel)),
        kpi('Entretien + réparations', C(t.upkeep)),
        kpi('Coût par litre / km', t.perUnit ? C(t.perUnit) : '—')
      ]);
    }
    if (k === 'association') {
      var as = associationStats();
      return kpis([
        kpi('Membres', as.members),
        kpi('Cotisations + dons', C(as.cotis)),
        kpi('Dépenses', C(as.dep)),
        kpi('Solde de caisse', C(as.balance), as.balance < 0 ? 'neg' : ''),
        kpi('Activités', as.activities)
      ]);
    }
    return '';
  }

  function activityTable(acts) {
    if (!acts.length) return '';
    var rows = acts.slice(0, 6).map(function (a) {
      return '<div class="p31-line"><b>' + E(a.label) + '</b><span>' + (a.rate == null ? '—' : a.rate + ' %') + ' · ' + C(a.margin) + '</span></div>';
    }).join('');
    return '<div class="p31-next"><b>Marge par activité</b>' + rows + '<p class="hint">Une activité sans vente ni récolte enregistrée apparaît en négatif : ses charges sont déjà engagées.</p></div>';
  }

  function recordRow(k, r) {
    var d = RECORDS[k];
    var search = (r.label || '') + ' ' + (r.note || '') + ' ' + typeLabel(k, r.type);
    return '<div class="p31-row" data-type="' + E(r.type || '') + '" data-date="' + E(String(r.date || '').slice(0, 10)) + '" data-amount="' + N(r.amount) + '" data-qty="' + N(r.qty) + '" data-search="' + E(search.toLowerCase()) + '">' +
      '<div class="p31-row-main"><div class="p31-row-title"><b>' + E(r.label || 'Sans libellé') + '</b><span class="p31-tag">' + E(typeLabel(k, r.type)) + '</span></div>' +
      '<small>' + (r.date ? dfrShort(r.date) : 'sans date') + (r.qty ? ' · ' + E(String(r.qty)) + ' ' + E(d.qty.split(' ')[0].toLowerCase()) : '') + '</small>' +
      (r.note ? '<p class="p31-note">' + E(r.note).replace(/\n/g, '<br>') + '</p>' : '') + '</div>' +
      '<div class="p31-row-side"><b>' + C(r.amount) + '</b><span><button type="button" class="mini" data-p31edit="' + E(k) + '" data-id="' + E(r.id) + '">Modifier</button> <button type="button" class="mini danger" data-p31del="' + E(k) + '" data-id="' + E(r.id) + '" aria-label="Supprimer">✕</button></span></div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ *
   * 6. Balance 360°
   * ------------------------------------------------------------------ */
  function buildAlerts() {
    var out = [], f = financeStats(), fa = familyStats(), c = commerceStats(), p = patrimoine(), g = goalsStats();
    if (f.solde < 0) out.push({ c: 'neg', t: 'Finances : le solde de l’année est négatif' });
    if (fa.budget > 0 && fa.depense > fa.budget) out.push({ c: 'neg', t: 'Famille : dépenses au-dessus du budget' });
    if (c.overdue > 0) out.push({ c: 'neg', t: 'Commerce : ' + C(c.overdue) + ' de créances échues' });
    if (c.lowStock > 0) out.push({ c: 'warn', t: c.lowStock + ' produit(s) en stock bas' });
    if (p.net < 0) out.push({ c: 'neg', t: 'Patrimoine net négatif : dettes supérieures aux actifs' });
    if (g.late) out.push({ c: 'warn', t: g.late + ' objectif(s) dépassé(s) sans être atteint(s)' });
    documentList().forEach(function (d) { var dd = dayDiff(d.date); if (dd != null && dd <= 30) out.push({ c: dd < 0 ? 'neg' : 'warn', t: 'Document : ' + (d.label || 'échéance') + (dd < 0 ? ' expiré' : ' dans ' + dd + ' j') }); });
    projectList().forEach(function (pr) { var dd = dayDiff(pr.due); if (pr.status !== 'termine' && dd != null && dd <= 7) out.push({ c: dd < 0 ? 'neg' : 'warn', t: 'Chantier : ' + (pr.name || 'projet') + (dd < 0 ? ' en retard' : ' dans ' + dd + ' j') }); });
    return out;
  }

  function decisionPanel() {
    var f = financeStats(), a = agricultureStats(), fa = familyStats(), p = patrimoine(), c = commerceStats();
    var alerts = buildAlerts();
    return kpis([
      kpi('CA de l’année', C(c.caYear)),
      kpi('Impayés', C(c.outstanding), c.outstanding ? 'warn' : ''),
      kpi('Solde finances', C(f.solde), f.solde < 0 ? 'neg' : ''),
      kpi('Marge agriculture', C(a.margin), a.margin < 0 ? 'neg' : ''),
      kpi('Solde famille', C(fa.budget - fa.depense), (fa.budget - fa.depense) < 0 ? 'neg' : ''),
      kpi('Patrimoine net', C(p.net), p.net < 0 ? 'neg' : '')
    ]) +
      '<div class="p31-sec"><h3>Points à regarder</h3><span class="p31-tag">' + alerts.length + '</span></div>' +
      (alerts.length ? alerts.map(function (x) {
        return '<div class="p31-alert ' + E(x.c) + '"><span class="p31-dot ' + E(x.c) + '"></span>' + E(x.t) + '</div>';
      }).join('') : empty('Rien d’urgent. Vos principaux indicateurs sont cohérents.')) +
      '<div class="p31-actions">' +
      '<button type="button" class="p31-btn primary" data-p31report="1">Rapport annuel</button>' +
      '<button type="button" class="p31-btn" data-p31csv="all">Exporter les journaux (CSV)</button>' +
      '<button type="button" class="p31-btn" data-p31dom="horizon">Horizon de vie</button>' +
      '<button type="button" class="p31-btn" data-p31go="gestion">Ouvrir la gestion</button>' +
      '</div>' +
      '<p class="hint">Ces indicateurs sont calculés localement à partir de vos saisies. Ils ne constituent ni une comptabilité officielle, ni une prévision garantie, ni un conseil fiscal ou juridique.</p>';
  }

  /* ------------------------------------------------------------------ *
   * 7. Horizon de vie — objectifs, patrimoine, transmission
   * ------------------------------------------------------------------ */
  function goalRow(g) {
    var pc = g.target > 0 ? Math.min(100, Math.round(N(g.current) / N(g.target) * 100)) : 0;
    var late = g.due && String(g.due).slice(0, 10) < todayISO() && pc < 100;
    return '<div class="p31-goal">' +
      '<div class="p31-goal-top"><b>' + E(g.label || 'Objectif') + '</b><span class="p31-tag">' + E((HORIZONS.filter(function (h) { return h[0] === g.horizon; })[0] || ['', 'Horizon'])[1]) + '</span></div>' +
      '<div class="p31-bar"><i style="width:' + pc + '%"></i></div>' +
      '<div class="p31-meta"><span>' + pc + ' %</span><span>' + C(g.current) + ' / ' + C(g.target) + '</span><span class="' + (late ? 'neg' : '') + '">' + (g.due ? 'échéance ' + dfrShort(g.due) : 'sans date') + '</span></div>' +
      (g.note ? '<p class="p31-note">' + E(g.note).replace(/\n/g, '<br>') + '</p>' : '') +
      '<div class="p31-row-actions"><button type="button" class="mini" data-p31goal="edit" data-id="' + E(g.id) + '">Modifier</button><button type="button" class="mini danger" data-p31goal="del" data-id="' + E(g.id) + '">Supprimer</button></div>' +
      '</div>';
  }

  function assetRow(a) {
    var cat = (ASSET_CATS.filter(function (c) { return c[0] === a.cat; })[0] || ['', 'Autre'])[1];
    return '<div class="p31-row"><div class="p31-row-main"><div class="p31-row-title"><b>' + E(a.label || 'Actif') + '</b><span class="p31-tag">' + E(cat) + '</span></div>' + (a.note ? '<p class="p31-note">' + E(a.note).replace(/\n/g, '<br>') + '</p>' : '') + '</div>' +
      '<div class="p31-row-side"><b>' + C(a.value) + '</b><span><button type="button" class="mini" data-p31asset="edit" data-id="' + E(a.id) + '">Modifier</button> <button type="button" class="mini danger" data-p31asset="del" data-id="' + E(a.id) + '">✕</button></span></div></div>';
  }

  function horizonPanel() {
    var x = ensure(), p = patrimoine(), gs = goalsStats();
    var groups = HORIZONS.map(function (h) {
      var list = x.goals.filter(function (g) { return g.horizon === h[0]; });
      return '<div class="p31-sec"><h3>' + h[1] + ' <span class="p31-tag">' + list.length + '</span></h3><button type="button" class="mini" data-p31goal="add" data-horizon="' + h[0] + '">+ Objectif</button></div>' +
        (list.length ? list.map(goalRow).join('') : '<p class="hint">Aucun objectif pour cet horizon. Un objectif utile a un chiffre et une date.</p>');
    }).join('');

    return kpis([
      kpi('Patrimoine net', C(p.net), p.net < 0 ? 'neg' : ''),
      kpi('Actifs', C(p.actifs)),
      kpi('Dettes', C(p.dettes), p.dettes > 0 ? 'warn' : ''),
      kpi('Objectifs atteints', gs.done + ' / ' + gs.total)
    ]) +
      '<p class="hint">Le patrimoine net = ce que vous possédez (terrain, maison, matériel, bétail, véhicule, épargne) moins ce que vous devez. Les dettes saisies dans Finances sont reprises ici.</p>' +
      '<div class="p31-sec"><h3>Patrimoine</h3><button type="button" class="mini" data-p31asset="add">+ Actif</button></div>' +
      (x.assets.length ? x.assets.map(assetRow).join('') : empty('Aucun actif enregistré. Commencez par ce que vous possédez déjà, même modestement.')) +
      '<div class="p31-sec"><h3>Objectifs par horizon</h3></div>' + groups +
      '<div class="p31-sec"><h3>Ce que je veux transmettre</h3><button type="button" class="mini" data-p31trans="1">Écrire</button></div>' +
      (x.transmission ? '<div class="p31-note p31-big">' + E(x.transmission).replace(/\n/g, '<br>') + '</div>' : '<p class="hint">Une phrase, une valeur, un savoir-faire ou un bien : ce qui doit continuer après vous. Cela reste dans votre sauvegarde, pas dans le cloud par défaut.</p>') +
      '<p class="hint">Un horizon de 10 ans n’est pas une promesse : c’est une direction. Revoyez-le une fois par an, sans culpabilité.</p>';
  }

  /* ------------------------------------------------------------------ *
   * 8. Rapports et exports
   * ------------------------------------------------------------------ */
  function csvFor(k) {
    var rs = records(k);
    var rows = [['Domaine', 'Type', 'Libellé', 'Date', 'Quantité', 'Montant (Ar)', 'Note']];
    rs.slice().sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); }).forEach(function (r) {
      rows.push([RECORDS[k].title, typeLabel(k, r.type), r.label || '', r.date || '', N(r.qty), N(r.amount), r.note || '']);
    });
    return rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
  }
  function csvAll() {
    var rows = [['Domaine', 'Type', 'Libellé', 'Date', 'Quantité', 'Montant (Ar)', 'Note']];
    RECORD_KEYS.forEach(function (k) {
      records(k).forEach(function (r) {
        rows.push([RECORDS[k].title, typeLabel(k, r.type), r.label || '', r.date || '', N(r.qty), N(r.amount), r.note || '']);
      });
    });
    return rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
  }
  function exportRecords(k) {
    var name = k === 'all' ? 'plateforme-journaux-' + todayISO() + '.csv' : 'journal-' + k + '-' + todayISO() + '.csv';
    download(name, '\ufeff' + (k === 'all' ? csvAll() : csvFor(k)), 'text/csv;charset=utf-8');
  }

  function annualReport() {
    var y = String(todayISO()).slice(0, 4), c = commerceStats(), p = patrimoine();
    var lines = [];
    lines.push('RAPPORT ANNUEL — MARKETING AUTOMATIQUE V3.2.4');
    lines.push('Année : ' + y + ' · édité le ' + dfrShort(todayISO()));
    lines.push('');
    lines.push('COMMERCE');
    lines.push('- Chiffre d’affaires de l’année : ' + C(c.caYear));
    lines.push('- Ventes enregistrées : ' + c.sales + ' · clients : ' + c.clients + ' · produits : ' + c.products);
    lines.push('- Reste à encaisser : ' + C(c.outstanding) + ' · dont échu : ' + C(c.overdue));
    lines.push('');
    RECORD_KEYS.forEach(function (k) {
      var rs = records(k).filter(function (r) { return inYear(r.date); });
      if (!rs.length) return;
      lines.push(RECORDS[k].title.toUpperCase());
      lines.push('- Entrées : ' + rs.length + ' · montant total : ' + C(sum(rs, function (r) { return r.amount; })));
      var q = sum(rs, function (r) { return r.qty; });
      if (q) lines.push('- Quantités cumulées : ' + q);
      var t = {};
      rs.forEach(function (r) { t[r.type] = (t[r.type] || 0) + N(r.amount); });
      Object.keys(t).forEach(function (key) { lines.push('- ' + typeLabel(k, key) + ' : ' + C(t[key])); });
      lines.push('');
    });
    var ps = projectList();
    if (ps.length) {
      var b = sum(ps, function (x) { return x.budget; });
      var sp = sum(ps, function (x) { return projectBudget(x).spent; });
      lines.push('CHANTIERS');
      lines.push('- ' + ps.length + ' chantier(s) · budget ' + C(b) + ' · consommé ' + C(sp) + ' · reste ' + C(b - sp));
      lines.push('');
    }
    var ds = documentList();
    if (ds.length) {
      lines.push('DOCUMENTS');
      lines.push('- ' + ds.length + ' document(s) suivi(s).');
      var nx = ds.slice().sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); })[0];
      if (nx && nx.date) lines.push('- Prochaine échéance : ' + (nx.label || 'document') + ' le ' + dfrShort(nx.date));
      lines.push('');
    }
    var gs = goalsStats(), p2 = patrimoine();
    lines.push('HORIZON');
    lines.push('- Objectifs : ' + gs.done + ' atteint(s) sur ' + gs.total + '.');
    lines.push('- Patrimoine net : ' + C(p2.net) + ' (actifs ' + C(p2.actifs) + ', dettes ' + C(p2.dettes) + ').');
    if (ensure().transmission) lines.push('- Transmission : ' + ensure().transmission.replace(/\n/g, ' ').slice(0, 400));
    lines.push('');
    lines.push('Rappel : document de travail local, non certifié. Les décisions fiscales, juridiques et commerciales restent de votre responsabilité.');
    var text = lines.join('\n');
    download('rapport-annuel-' + y + '-V3.2.4.txt', text, 'text/plain;charset=utf-8');
  }

  /* ------------------------------------------------------------------ *
   * 9. Saisie et édition
   * ------------------------------------------------------------------ */
  function recordFields(k, r) {
    var d = RECORDS[k];
    return [
      { label: 'Type', type: 'select', options: d.types, value: r.type || d.types[0][0] },
      { label: 'Libellé', value: r.label || '', ph: 'Ex. ' + d.singular + ' de la semaine' },
      { label: d.amount, type: 'number', value: r.amount == null ? '' : r.amount, ph: '0' },
      { label: d.qty, type: 'number', value: r.qty == null ? '' : r.qty, ph: '0' },
      { label: 'Date', type: 'date', value: r.date || todayISO() },
      { label: 'Note', type: 'textarea', value: r.note || '', ph: 'Détail utile : fournisseur, parcelle, personne…' }
    ];
  }

  function addRecord(k) {
    var d = RECORDS[k];
    ask('Nouvelle ' + d.singular + ' · ' + d.title, recordFields(k, {}), d.hint).then(function (vals) {
      if (!vals) return;
      var x = ensure();
      x.records[k] = arr(x.records[k]);
      x.records[k].push({
        id: uid(), type: vals[0] || d.types[0][0], label: clean(vals[1], 160),
        amount: N(vals[2]), qty: N(vals[3]), date: vals[4] || todayISO(),
        note: clean(vals[5], 1200), createdAt: Date.now()
      });
      saveRefresh(); notify('Entrée ajoutée dans ' + d.title + '.');
    });
  }

  function editRecord(k, id) {
    var d = RECORDS[k], r = records(k).find(function (z) { return z.id === id; });
    if (!r) return;
    ask('Modifier · ' + d.title, recordFields(k, r), d.hint).then(function (vals) {
      if (!vals) return;
      r.type = vals[0] || r.type; r.label = clean(vals[1], 160); r.amount = N(vals[2]);
      r.qty = N(vals[3]); r.date = vals[4] || r.date; r.note = clean(vals[5], 1200);
      saveRefresh(); notify('Entrée modifiée.');
    });
  }

  function delRecord(k, id) {
    yes('Supprimer cette entrée ?', 'Supprimer', 'Cette entrée sera retirée du journal local et de la sauvegarde.').then(function (ok) {
      if (!ok) return;
      var x = ensure();
      x.records[k] = arr(x.records[k]).filter(function (z) { return z.id !== id; });
      saveRefresh(); notify('Entrée supprimée.');
    });
  }

  function goalFields(g) {
    return [
      { label: 'Objectif', value: g.label || '', ph: 'Ex. Acheter un terrain, obtenir un diplôme…' },
      { label: 'Horizon', type: 'select', options: HORIZONS, value: g.horizon || '1a' },
      { label: 'Cible (montant ou nombre)', type: 'number', value: g.target == null ? '' : g.target, ph: '0' },
      { label: 'Déjà réalisé', type: 'number', value: g.current == null ? '' : g.current, ph: '0' },
      { label: 'Échéance', type: 'date', value: g.due || '' },
      { label: 'Note', type: 'textarea', value: g.note || '', ph: 'Pourquoi cet objectif ? Quelle première étape ?' }
    ];
  }
  function goalAdd(horizon) {
    ask('Nouvel objectif', goalFields({ horizon: horizon || '1a' }), 'Un objectif se mesure : un chiffre, une date, une première étape.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 140);
      if (!label) return notify('Donnez un nom à l’objectif.');
      ensure().goals.push({ id: uid(), label: label, horizon: vals[1] || '1a', target: N(vals[2]), current: N(vals[3]), due: vals[4] || '', note: clean(vals[5], 1200) });
      saveRefresh(); notify('Objectif ajouté.');
    });
  }
  function goalEdit(id) {
    var g = ensure().goals.find(function (z) { return z.id === id; });
    if (!g) return;
    ask('Modifier l’objectif', goalFields(g), 'Ajustez la cible ou l’avancement, sans effacer le chemin parcouru.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 140);
      if (!label) return notify('Donnez un nom à l’objectif.');
      g.label = label; g.horizon = vals[1] || g.horizon; g.target = N(vals[2]); g.current = N(vals[3]); g.due = vals[4] || ''; g.note = clean(vals[5], 1200);
      saveRefresh(); notify('Objectif mis à jour.');
    });
  }
  function goalDel(id) {
    yes('Supprimer cet objectif ?', 'Supprimer', 'L’objectif sera retiré de votre horizon. Les autres données ne changent pas.').then(function (ok) {
      if (!ok) return;
      ensure().goals = ensure().goals.filter(function (g) { return g.id !== id; });
      saveRefresh(); notify('Objectif supprimé.');
    });
  }

  function assetFields(a) {
    return [
      { label: 'Actif', value: a.label || '', ph: 'Ex. Terrain, moto, congélateur…' },
      { label: 'Catégorie', type: 'select', options: ASSET_CATS, value: a.cat || 'autre' },
      { label: 'Valeur estimée (Ar)', type: 'number', value: a.value == null ? '' : a.value, ph: '0' },
      { label: 'Note', type: 'textarea', value: a.note || '', ph: 'Titre, état, année, personne de confiance…' }
    ];
  }
  function assetAdd() {
    ask('Nouvel actif', assetFields({}), 'Estimez prudemment : un actif surestimé donne une fausse sécurité.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 120);
      if (!label) return notify('Donnez un nom à l’actif.');
      ensure().assets.push({ id: uid(), label: label, cat: vals[1] || 'autre', value: N(vals[2]), note: clean(vals[3], 1200) });
      saveRefresh(); notify('Actif ajouté.');
    });
  }
  function assetEdit(id) {
    var a = ensure().assets.find(function (z) { return z.id === id; });
    if (!a) return;
    ask('Modifier l’actif', assetFields(a), 'Mettez à jour la valeur quand elle change vraiment.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 120);
      if (!label) return notify('Donnez un nom à l’actif.');
      a.label = label; a.cat = vals[1] || a.cat; a.value = N(vals[2]); a.note = clean(vals[3], 1200);
      saveRefresh(); notify('Actif mis à jour.');
    });
  }
  function assetDel(id) {
    yes('Supprimer cet actif ?', 'Supprimer', 'L’actif sera retiré du patrimoine. Les dettes et les autres domaines ne changent pas.').then(function (ok) {
      if (!ok) return;
      ensure().assets = ensure().assets.filter(function (a) { return a.id !== id; });
      saveRefresh(); notify('Actif supprimé.');
    });
  }

  function editTransmission() {
    ask('Ce que je veux transmettre', [
      { label: 'Valeur, savoir ou bien', type: 'textarea', value: ensure().transmission, ph: 'Une phrase suffit. Ex. « Apprendre à cultiver avant de vendre. »' }
    ], 'Ce texte reste dans votre sauvegarde. Il peut être relu dans dix ans.').then(function (vals) {
      if (!vals) return;
      ensure().transmission = clean(vals[0], 2000);
      saveRefresh(); notify('Transmission enregistrée.');
    });
  }

  /* ------------------------------------------------------------------ *
   * 10. Filtres de journal (sans re-rendu)
   * ------------------------------------------------------------------ */
  function filterValues(k) {
    var box = document.querySelector('[data-p31f="type"][data-dom="' + k + '"]');
    var per = document.querySelector('[data-p31f="period"][data-dom="' + k + '"]');
    var q = document.querySelector('[data-p31f="q"][data-dom="' + k + '"]');
    return { type: box ? box.value : '', period: per ? per.value : 'year', q: q ? q.value.trim().toLowerCase() : '' };
  }

  function applyFilter(k) {
    var f = filterValues(k);
    var list = document.getElementById('p31-list-' + k);
    if (!list) return;
    var rows = list.querySelectorAll('.p31-row');
    var shown = 0, amount = 0, qty = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var ok = true;
      if (f.type && r.getAttribute('data-type') !== f.type) ok = false;
      if (ok && f.period !== 'all') {
        var d = r.getAttribute('data-date') || '';
        if (f.period === 'year' && d.slice(0, 4) !== String(todayISO()).slice(0, 4)) ok = false;
        if (f.period === 'month' && d.slice(0, 7) !== month(todayISO())) ok = false;
      }
      if (ok && f.q && (r.getAttribute('data-search') || '').indexOf(f.q) < 0) ok = false;
      r.hidden = !ok;
      if (ok) { shown++; amount += N(r.getAttribute('data-amount')); qty += N(r.getAttribute('data-qty')); }
    }
    var info = document.getElementById('p31-count-' + k);
    if (info) {
      var total = records(k).length;
      info.textContent = (shown === total ? shown + ' entrée(s) affichée(s)' : shown + ' sur ' + total + ' entrée(s)') +
        (shown ? ' · total ' + C(amount) + (qty ? ' · ' + qty + ' unité(s)' : '') + ' · période : ' + (f.period === 'all' ? 'tout' : f.period === 'year' ? 'année' : 'mois') : '');
    }
  }

  /* ------------------------------------------------------------------ *
   * 11. Styles
   * ------------------------------------------------------------------ */
  function injectCss() {
    if (document.getElementById('ma-p31-css')) return;
    var css = [
      '.p31-hero{overflow:hidden}',
      '.p31-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}',
      '.p31-eyebrow{font-size:.68em;font-weight:800;letter-spacing:.14em;color:var(--ac);text-transform:uppercase}',
      '.p31-badge{border:1px solid var(--ac);color:var(--ac);border-radius:999px;padding:3px 9px;font-size:.7em;font-weight:800;white-space:nowrap}',
      '.p31-grid{display:grid;grid-template-columns:1fr;gap:8px;margin-top:12px}',
      '.p31-domain{display:flex;align-items:center;gap:10px;text-align:left;background:var(--sf2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:11px;cursor:pointer;font:inherit;min-height:64px}',
      '.p31-domain:hover{border-color:var(--ac)}',
      '.p31-domain.neg{border-left:3px solid var(--bad,#b3261e)}',
      '.p31-domain.warn{border-left:3px solid #b26a00}',
      '.p31-ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:var(--sf);border:1px solid var(--line);color:var(--ac);font-size:1.05em;flex:0 0 auto}',
      '.p31-dmain{flex:1;min-width:0}.p31-dmain b{display:block;font-size:.9em}.p31-dmain small{display:block;color:var(--mut);font-size:.74em;line-height:1.3;margin-top:2px}',
      '.p31-count{font-size:.7em;color:var(--mut);white-space:nowrap;text-align:right}',
      '.p31-domain.neg .p31-count{color:var(--bad,#b3261e)}',
      '.p31-note{margin-top:12px;padding:10px 12px;border-left:3px solid var(--ac);background:var(--sf2);border-radius:8px;font-size:.8em;color:var(--mut);line-height:1.55}',
      '.p31-note code{font-size:.9em}',
      '.p31-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}',
      '.p31-kpi{border:1px solid var(--line);background:var(--sf2);border-radius:10px;padding:10px;min-width:0}',
      '.p31-kpi b{display:block;font-size:1.02em;line-height:1.2;overflow-wrap:anywhere}.p31-kpi span{display:block;margin-top:3px;color:var(--mut);font-size:.72em}',
      '.p31-kpi.neg b{color:var(--bad,#b3261e)}.p31-kpi.warn b{color:#b26a00}',
      '.p31-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:12px 0}',
      '.p31-top-actions{grid-template-columns:1fr 1fr}',
      '.p31-actions.p31-one{grid-template-columns:1fr}',
      '.p31-btn{background:var(--sf2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 10px;font:600 .8em/1.2 inherit;cursor:pointer;text-align:center;min-height:40px}',
      '.p31-btn.primary{background:var(--ac);color:var(--btnfg);border-color:var(--ac)}',
      '.p31-detailhead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.p31-sec{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px}',
      '.p31-sec h3{margin:0;font-size:1em}',
      '.p31-toolbar{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}',
      '.p31-toolbar input{grid-column:1/-1}',
      '.p31-toolbar select,.p31-toolbar input{min-height:38px;font-size:.82em}',
      '.p31-row{display:flex;gap:10px;justify-content:space-between;border-top:1px solid var(--line2);padding:10px 0}',
      '.p31-row[hidden]{display:none}',
      '.p31-row-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.p31-row-title b{font-size:.92em;overflow-wrap:anywhere}',
      '.p31-tag{border:1px solid var(--line);border-radius:999px;padding:2px 7px;font-size:.68em;color:var(--mut);white-space:nowrap}',
      '.p31-row-main{min-width:0;flex:1}.p31-row-main small{display:block;color:var(--mut);font-size:.72em;margin-top:3px}',
      '.p31-row-side{text-align:right;flex:0 0 auto}.p31-row-side b{display:block;font-size:.9em;white-space:nowrap}.p31-row-side span{display:flex;gap:4px;margin-top:4px;justify-content:flex-end}',
      '.p31-note{font-size:.76em;color:var(--mut);margin:4px 0 0;line-height:1.45}',
      '.p31-big{font-size:.85em;color:var(--ink)}',
      '.p31-line{display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--line2);padding:8px 0;font-size:.84em}.p31-line span{color:var(--mut);white-space:nowrap}',
      '.p31-next{margin-top:12px;border:1px solid var(--line);border-radius:10px;padding:8px 11px;background:var(--sf2)}',
      '.p31-empty{padding:12px;border:1px dashed var(--line);border-radius:10px;color:var(--mut);font-size:.82em;margin-top:8px}',
      '.p31-alertbox{margin-top:12px;border:1px solid var(--line);border-left:3px solid #b26a00;background:var(--sf2);border-radius:8px;padding:10px 12px;font-size:.8em}',
      '.p31-alertbox p{margin:4px 0 6px;color:var(--mut)}',
      '.p31-alert{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line2);padding:8px 0;font-size:.83em}',
      '.p31-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--mut)}.p31-dot.neg{background:var(--bad,#b3261e)}.p31-dot.warn{background:#b26a00}',
      '.p31-goal{border:1px solid var(--line);border-radius:11px;padding:10px 11px;margin:8px 0;background:var(--sf2)}',
      '.p31-goal-top{display:flex;justify-content:space-between;gap:8px;align-items:center}.p31-goal-top b{font-size:.9em;overflow-wrap:anywhere}',
      '.p31-bar{height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:8px 0 3px}.p31-bar i{display:block;height:100%;background:var(--ac);border-radius:99px}',
      '.p31-meta{display:flex;gap:8px;flex-wrap:wrap;font-size:.72em;color:var(--mut)}.p31-meta .neg{color:var(--bad,#b3261e)}',
      '.p31-row-actions{display:flex;gap:5px;margin-top:6px}',
      '.p31-home .p31-head{align-items:center}',
      '@media(min-width:640px){.p31-grid{grid-template-columns:1fr 1fr}.p31-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.p31-actions{grid-template-columns:repeat(4,minmax(0,1fr))}.p31-top-actions{grid-template-columns:repeat(4,minmax(0,1fr))}.p31-toolbar{grid-template-columns:1fr 1fr 2fr auto}.p31-toolbar input{grid-column:auto}}',
      '@media(max-width:380px){.p31-count{display:none}.p31-row{flex-direction:column}.p31-row-side{text-align:left}.p31-row-side span{justify-content:flex-start}.p31-actions{grid-template-columns:1fr}.p31-kpis{grid-template-columns:1fr}}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'ma-p31-css'; st.textContent = css;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------ *
   * 12. Navigation et marque
   * ------------------------------------------------------------------ */
  function patchBrand() {
    try {
      document.documentElement.setAttribute('data-app-version', '3.2.2');
      var m = document.querySelector('meta[name="app-version"]'); if (m) m.setAttribute('content', '3.2.2');
      var d = document.querySelector('meta[name="description"]');
      if (d) d.setAttribute('content', 'Marketing Automatique V3.2.4 Horizon — plateforme intégrée : commerce, finances, agriculture, éducation, famille, projets, documents, maison, transport, associations, apprentissage et intelligence décisionnelle. Le moteur de ventes, de facturation, de synchronisation et de sauvegarde existant est conservé.');
      document.title = 'Marketing Automatique · V3.2.4 · Horizon';
      var tag = document.getElementById('verTag');
      if (tag) tag.textContent = 'V3.2.4 · Horizon';
    } catch (e) {}
  }

  function addMenu() {
    var menu = document.getElementById('menu');
    if (!menu) return;
    if (!menu.querySelector('[data-g="univers"]')) {
      var a = document.createElement('a');
      a.setAttribute('data-g', 'univers'); a.setAttribute('role', 'menuitem');
      a.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>Plateforme &amp; domaines';
      var home = menu.querySelector('[data-g="home"]');
      if (home && home.nextSibling) menu.insertBefore(a, home.nextSibling); else menu.appendChild(a);
    }
    /* Réorganisation : Projets rejoint le groupe « suivi », pas la fin du menu. */
    var pr = menu.querySelector('[data-g="projets"]');
    var tasks = menu.querySelector('[data-g="taches"]');
    if (pr && tasks && pr.parentNode === tasks.parentNode) tasks.parentNode.insertBefore(pr, tasks);
    var grp = menu.querySelectorAll('.menu-group');
    if (grp.length) {
      if (grp[0]) grp[0].textContent = '01 · Pilotage';
      if (grp[1]) grp[1].textContent = '02 · Commerce & approvisionnement';
      if (grp[2]) grp[2].textContent = '03 · Clients & ventes';
      if (grp[3]) grp[3].textContent = '04 · Projets, quotidien & clôture';
      if (grp[4]) grp[4].textContent = '05 · Réglages & données';
    }
  }

  function homeCard() {
    var x = ensure();
    var entries = RECORD_KEYS.reduce(function (a, k) { return a + records(k).length; }, 0);
    var g = goalsStats();
    var p = patrimoine();
    return '<div class="card p31-home"><div class="p31-head"><div><div class="p31-eyebrow">PLATEFORME 360 · V3.2.4</div><b>Commerce, finances, agriculture, éducation, famille…</b></div><button type="button" class="mini" data-g="univers">Ouvrir</button></div>' +
      '<div class="p31-kpis">' + kpi('Domaines de vie', entries + ' entrées') + kpi('Objectifs', g.done + ' / ' + g.total) + kpi('Patrimoine net', C(p.net), p.net < 0 ? 'neg' : '') + '</div>' +
      '<p class="hint" style="margin-top:6px">Onze domaines reliés au même logiciel, à la même sauvegarde et à la même synchronisation. Les ventes et factures restent dans leur moteur historique.</p></div>';
  }

  function init() {
    if (window.__MA_P31_READY) return;
    if (typeof VIEWS === 'undefined' || typeof TITLES === 'undefined') { setTimeout(init, 100); return; }
    window.__MA_P31_READY = true;
    ensure(); injectCss(); addMenu();
    try {
      VIEWS.univers = univers;
      TITLES.univers = 'Plateforme & domaines';
      if (typeof TITLES_V31 !== 'undefined' && TITLES_V31) TITLES_V31.univers = 'Plateforme & domaines';
    } catch (e) {}
    if (A.addHomeCard) A.addHomeCard(homeCard);
    patchBrand();
    setTimeout(patchBrand, 900);
    setTimeout(function () { addMenu(); }, 1200);
  }

  /* ------------------------------------------------------------------ *
   * 13. Événements
   * ------------------------------------------------------------------ */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var back = t.closest('[data-p31back]');
    if (back) { e.preventDefault(); ensure().domain = ''; saveRefresh(); window.scrollTo(0, 0); return; }

    var dom = t.closest('[data-p31dom]');
    if (dom) {
      e.preventDefault();
      ensure().domain = dom.getAttribute('data-p31dom');
      saveRefresh(); window.scrollTo(0, 0); return;
    }

    var g = t.closest('[data-p31go]');
    if (g) { e.preventDefault(); goView(g.getAttribute('data-p31go')); return; }

    var v3 = t.closest('[data-p31v3]');
    if (v3) { e.preventDefault(); goV3(v3.getAttribute('data-p31v3')); return; }

    var guides = t.closest('[data-p31guides]');
    if (guides) { e.preventDefault(); openGuides(guides.getAttribute('data-p31guides')); return; }

    var add = t.closest('[data-p31add]');
    if (add) { e.preventDefault(); addRecord(add.getAttribute('data-p31add')); return; }

    var edit = t.closest('[data-p31edit]');
    if (edit) { e.preventDefault(); editRecord(edit.getAttribute('data-p31edit'), edit.getAttribute('data-id')); return; }

    var del = t.closest('[data-p31del]');
    if (del) { e.preventDefault(); delRecord(del.getAttribute('data-p31del'), del.getAttribute('data-id')); return; }

    var csv = t.closest('[data-p31csv]');
    if (csv) { e.preventDefault(); exportRecords(csv.getAttribute('data-p31csv')); return; }

    var rep = t.closest('[data-p31report]');
    if (rep) { e.preventDefault(); annualReport(); return; }

    var goal = t.closest('[data-p31goal]');
    if (goal) {
      e.preventDefault();
      var act = goal.getAttribute('data-p31goal'), id = goal.getAttribute('data-id');
      if (act === 'add') goalAdd(goal.getAttribute('data-horizon'));
      else if (act === 'edit') goalEdit(id);
      else if (act === 'del') goalDel(id);
      return;
    }

    var asset = t.closest('[data-p31asset]');
    if (asset) {
      e.preventDefault();
      var aa = asset.getAttribute('data-p31asset'), aid = asset.getAttribute('data-id');
      if (aa === 'add') assetAdd();
      else if (aa === 'edit') assetEdit(aid);
      else if (aa === 'del') assetDel(aid);
      return;
    }

    var tr = t.closest('[data-p31trans]');
    if (tr) { e.preventDefault(); editTransmission(); return; }
  }, false);

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-p31f')) applyFilter(t.getAttribute('data-dom'));
  }, false);

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-p31f') === 'q') applyFilter(t.getAttribute('data-dom'));
  }, false);

  /* ------------------------------------------------------------------ *
   * 14. Démarrage
   * ------------------------------------------------------------------ */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
