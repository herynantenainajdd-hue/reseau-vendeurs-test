/* Marketing Automatique — V3.2.5 « Modules 8.1 à 8.6 » (DEV-31).
   Six modules enfichables, tous branchés sur le noyau commun (produits, clients,
   factures, tâches, calendrier, transactions) et sur le bus d'événements local.
   Données dans S.v323 : même sauvegarde, même chiffrement, même instantané. */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[V3.2.5] noyau absent : modules non chargés'); return; }
  if (window.__MA323MOD) return;
  window.__MA323MOD = true;

  var X = M.X, E = M.E, C = M.C, N = M.N, U = M.U, arr = M.arr, sum = M.sum;
  var today = M.today, fmtDate = M.fmtDate, fmtDT = M.fmtDT, daysBetween = M.daysBetween;
  var card = M.card, kpi = M.kpi, empty = M.empty, icon = M.icon, go = M.go, save = M.save, render = M.render;
  var toast = M.toast, confirmApp = M.confirm, ask = M.ask, hist = M.hist, trash = M.trash, bus = M.bus;
  var canManage = M.canManage, prefs = M.prefs;

  function ST() { try { if (typeof S !== 'undefined') return S; } catch (e) { } return null; }
  function tabOf(key, list) { var x = X(); var v = x['tab_' + key]; return list.indexOf(v) >= 0 ? v : list[0]; }
  function setTab(key, v) { X()['tab_' + key] = v; save(); render(); }
  function qtyFmt(v) { try { if (typeof fmtQty === 'function') return fmtQty(v); } catch (e) { } return String(Math.round(N(v) * 100) / 100); }
  function input(id, type, ph, val) { return '<input id="' + id + '" type="' + (type || 'text') + '" placeholder="' + E(ph || '') + '" value="' + E(val == null ? '' : val) + '">'; }
  function select(id, opts, val) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + E(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + E(o[1]) + '</option>'; }).join('') + '</select>'; }
  function btnTxt(label, act, id, cls) { return '<button class="' + (cls || 'mini') + '" data-p323="' + act + '"' + (id ? ' data-id="' + E(id) + '"' : '') + '>' + E(label) + '</button>'; }
  function need(id) { return document.getElementById(id); }
  function val(id) { var e = need(id); return e ? e.value : ''; }
  function numv(id) { return N(val(id)); }

  /* ================================================================== */
  /* 8.1 — PILOTE AUTOMATIQUE (marketing)                               */
  /* ================================================================== */
  function rules() { var x = X(); if (!x.rules.length) seedRules(); return x.rules; }
  function seedRules() {
    var x = X();
    x.rules = [
      { id: U(), name: 'Client inactif depuis 30 jours', type: 'inactive', days: 30, action: 'message', active: true },
      { id: U(), name: 'Stock supérieur à 20 unités', type: 'stock', n: 20, action: 'promo', active: true },
      { id: U(), name: 'Facture impayée depuis 7 jours', type: 'unpaid', days: 7, action: 'message', active: true }
    ];
  }
  function clientLast(cl) {
    var s = ST(), last = '';
    arr(cl.ops).forEach(function (o) { if (o.date && o.date > last) last = o.date; });
    arr(s.invoices).forEach(function (i) { if (i.clientId === cl.id && i.date > last) last = i.date; });
    return last;
  }
  function clientValue(cl) { return sum(arr(cl.ops), function (o) { return o.mt; }); }
  function segments() {
    var s = ST(), out = { inactive: [], vip: [], newc: [] };
    arr(s.clients).forEach(function (c) {
      var l = clientLast(c);
      if (!l || daysBetween(l, today()) >= 30) out.inactive.push(c);
      if (clientValue(c) >= 500000) out.vip.push(c);
      if (l && daysBetween(l, today()) <= 30) out.newc.push(c);
    });
    return out;
  }
  function evalRules() {
    var s = ST(), out = [];
    rules().filter(function (r) { return r.active; }).forEach(function (r) {
      if (r.type === 'inactive') {
        var list = arr(s.clients).filter(function (c) { var l = clientLast(c); return !l || daysBetween(l, today()) >= N(r.days, 30); });
        if (list.length) out.push({ rule: r, title: list.length + ' client(s) sans achat depuis ' + N(r.days, 30) + ' jours', detail: list.slice(0, 3).map(function (c) { return c.name; }).join(', ') + (list.length > 3 ? '…' : ''), kind: 'message', targets: list.map(function (c) { return c.id; }) });
      }
      if (r.type === 'stock') {
        var ps = arr(s && s.products).filter(function (p) { return (typeof prodAgg === 'function') && prodAgg(p).stock >= N(r.n, 20); });
        if (ps.length) out.push({ rule: r, title: ps.length + ' produit(s) à plus de ' + N(r.n, 20) + ' unités', detail: ps.slice(0, 3).map(function (p) { return p.name + ' (' + prodAgg(p).stock + ')'; }).join(', '), kind: 'promo', targets: ps.map(function (p) { return p.id; }) });
      }
      if (r.type === 'unpaid') {
        var inv = arr(s.invoices).filter(function (i) {
          var rest = N(i.total) - sum(arr(i.payments), function (p) { return p.amt; });
          return rest > 0.5 && i.ech && daysBetween(i.ech, today()) >= N(r.days, 7);
        });
        if (inv.length) out.push({ rule: r, title: inv.length + ' facture(s) impayée(s) depuis ' + N(r.days, 7) + ' jours', detail: inv.slice(0, 3).map(function (i) { return i.no; }).join(', '), kind: 'message', targets: inv.map(function (i) { return i.id; }) });
      }
    });
    return out;
  }
  function viewAuto() {
    var tab = tabOf('auto', ['regles', 'suggestions', 'campagnes', 'modeles', 'segments']);
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('marketing') + ' · 8.1</p><h1>' + M.t('pilote') + '</h1><p>Des règles « si… alors… » sans programmation. Le logiciel prépare, vous validez.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('+ Règle', 'auto-rule-new', null, 'btn') + '</div></div>';
    h += '<div class="p323-tabs">' + [['regles', 'Règles'], ['suggestions', 'Suggestions'], ['campagnes', 'Campagnes'], ['modeles', 'Modèles'], ['segments', 'Segments']].map(function (tb) {
      return '<button class="' + (tab === tb[0] ? 'on' : '') + '" data-p323="auto-tab" data-v="' + tb[0] + '">' + tb[1] + (tb[0] === 'suggestions' && evalRules().length ? ' <b>' + evalRules().length + '</b>' : '') + '</button>';
    }).join('') + '</div>';

    if (tab === 'regles') {
      h += '<div class="p323-list">' + rules().map(function (r) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(r.name) + '</b><small>' + ruleText(r) + ' · ' + (r.active ? 'active' : 'en pause') + '</small></div>' +
          '<div class="p323-ia">' + btnTxt(r.active ? 'Pause' : 'Activer', 'auto-rule-toggle', r.id) + btnTxt('🗑', 'auto-rule-del', r.id) + '</div></div>';
      }).join('') + '</div>' + card('Comment fonctionne une règle ?', '<p>Le moteur lit vos contacts, vos factures et votre stock <b>sur l’appareil</b>. Quand une condition est remplie, il propose une action : créer une tâche ou préparer un message. Rien n’est envoyé sans votre accord.</p>');
    }
    if (tab === 'suggestions') {
      var sug = evalRules();
      h += sug.length ? '<div class="p323-list">' + sug.map(function (s2, i) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(s2.title) + '</b><small>' + E(s2.detail) + '</small></div><div class="p323-ia">' +
          btnTxt('Créer la tâche', 'auto-to-task', String(i)) + btnTxt(s2.kind === 'promo' ? 'Préparer la promo' : 'Préparer le message', 'auto-prepare', String(i)) + '</div></div>';
      }).join('') + '</div>' : '<div class="p323-empty">Aucune suggestion : vos règles ne déclenchent rien pour le moment.</div>';
      h += '<div class="p323-actions">' + btnTxt('Tout recalculer', 'auto-run', null) + '</div>';
    }
    if (tab === 'campagnes') {
      var camps = arr(X().campaigns);
      h += camps.length ? '<div class="p323-list">' + camps.map(function (c) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(c.title) + '</b><small>' + E(c.channel || 'WhatsApp') + ' · ' + E(c.status) + ' · ' + fmtDate(new Date(c.at).toISOString()) + '</small>' +
          (c.body ? '<details><summary>Voir le message</summary><p class="p323-msg">' + E(c.body) + '</p></details>' : '') + '</div>' +
          '<div class="p323-ia">' + btnTxt('Copier', 'camp-copy', c.id) + btnTxt('WhatsApp', 'camp-wa', c.id) + (c.status !== 'sent' ? btnTxt('Marquer envoyée', 'camp-sent', c.id) : '') + '</div></div>';
      }).join('') + '</div>' : empty('Aucune campagne. Préparez-en une depuis les suggestions.');
      h += '<div class="p323-actions">' + btnTxt('+ Campagne libre', 'camp-new', null) + '</div>';
    }
    if (tab === 'modeles') {
      var tpl = arr(X().templates);
      h += tpl.length ? '<div class="p323-list">' + tpl.map(function (t2) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(t2.name) + '</b><small>' + E(t2.channel || 'WhatsApp') + '</small><p class="p323-msg">' + E(t2.body) + '</p></div>' +
          '<div class="p323-ia">' + btnTxt('🗑', 'tpl-del', t2.id) + '</div></div>';
      }).join('') + '</div>' : empty('Aucun modèle.');
      h += '<div class="p323-actions">' + btnTxt('+ Modèle', 'tpl-new', null) + '</div>';
    }
    if (tab === 'segments') {
      var sg = segments();
      h += '<div class="p323-kpis">' + kpi('Inactifs 30 j', sg.inactive.length) + kpi('Gros acheteurs', sg.vip.length) + kpi('Actifs récents', sg.newc.length) + '</div>';
      h += '<div class="p323-list">' + [['Inactifs (30 jours et plus)', sg.inactive], ['Gros acheteurs', sg.vip], ['Actifs (30 derniers jours)', sg.newc]].map(function (g) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(g[0]) + '</b><small>' + (g[1].length ? g[1].map(function (c) { return c.name; }).join(', ') : 'Personne pour le moment') + '</small></div></div>';
      }).join('') + '</div>';
    }
    return h;
  }
  function ruleText(r) {
    if (r.type === 'inactive') return 'Si aucun achat depuis ' + N(r.days, 30) + ' jours → préparer une relance';
    if (r.type === 'stock') return 'Si stock ≥ ' + N(r.n, 20) + ' unités → proposer une promotion';
    if (r.type === 'unpaid') return 'Si facture impayée depuis ' + N(r.days, 7) + ' jours → préparer un rappel';
    return '';
  }
  async function ruleNew() {
    var v = await ask('Nouvelle règle', [
      { label: 'Nom', type: 'text', ph: 'Relance des clients inactifs' },
      { label: 'Condition', type: 'select', options: [['inactive', 'Client sans achat depuis X jours'], ['stock', 'Stock supérieur à X unités'], ['unpaid', 'Facture impayée depuis X jours']] },
      { label: 'Seuil (jours ou unités)', type: 'number', value: 30 },
      { label: 'Action', type: 'select', options: [['message', 'Préparer un message'], ['task', 'Créer une tâche'], ['promo', 'Proposer une promotion']] }
    ]);
    if (!v) return;
    var r = { id: U(), name: String(v[0] || 'Règle').slice(0, 80), type: v[1], action: v[3], active: true };
    if (r.type === 'stock') r.n = N(v[2], 1); else r.days = N(v[2], 1);
    X().rules.push(r); M.qpush('règle créée'); save(); render(); toast('Règle ajoutée');
  }
  function makeMessage(kind, targets) {
    var s = ST(), body = '';
    if (kind === 'promo') {
      var p = (s.products || []).find(function (x) { return x.id === targets[0]; });
      body = 'Offre spéciale : ' + (p ? p.name : 'nos produits') + ' à prix réduit cette semaine. Stock limité, réservez vite !';
    } else {
      var c = (s.clients || []).find(function (x) { return x.id === targets[0]; });
      body = 'Bonjour' + (c ? ' ' + c.name : '') + ', nous ne vous avons pas vu récemment. Une nouveauté ou une offre peut vous intéresser : passez nous voir quand vous voulez.';
    }
    return body;
  }
  async function prepare(kind, targets, title) {
    var v = await ask('Préparer le message', [{ label: 'Titre de la campagne', type: 'text', value: title.slice(0, 70) }, { label: 'Message', type: 'textarea', value: makeMessage(kind, targets) }]);
    if (!v) return;
    X().campaigns.unshift({ id: U(), title: String(v[0] || 'Campagne'), body: String(v[1] || ''), channel: 'WhatsApp', status: 'draft', at: Date.now(), targets: targets || [] });
    bus('campaign.drafted', { n: (targets || []).length }); M.qpush('campagne préparée'); save(); render();
    toast('Campagne en brouillon créée'); setTab('auto', 'campagnes');
  }
  function shareWA(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); }
  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Copié'); }, function () { toast('Copie impossible'); });
    else { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); toast('Copié'); }
  }

  /* ================================================================== */
  /* 8.2 — BOUTIQUE ET CAISSE (commerce)                                */
  /* ================================================================== */
  function shopCart() {
    var x = X();
    if (!x.shop.cart || !Array.isArray(x.shop.cart.lines)) x.shop.cart = { lines: [], cname: '', mode: 'Espèces', q: '' };
    return x.shop.cart;
  }
  function priceOf(p) { try { return (typeof defPrice === 'function') ? defPrice(p) : 0; } catch (e) { return 0; } }
  function stockOf(p) { try { return (typeof prodAgg === 'function') ? prodAgg(p).stock : N(p.stock); } catch (e) { return N(p.stock); } }
  function cartTotal() {
    var c = shopCart();
    return sum(c.lines, function (l) { return N(l.qty) * N(l.pu); });
  }
  function viewShop() {
    var s = ST(), x = X(), c = shopCart();
    var q = String(c.q || '').toLowerCase();
    var list = arr(s && s.products).filter(function (p) { return !q || (p.name + ' ' + (p.sku || '') + ' ' + (p.barcode || '')).toLowerCase().indexOf(q) >= 0; });
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('commerce') + ' · 8.2</p><h1>' + M.t('boutique') + '</h1><p>Catalogue unique, encaissement en trois touchers, stock et facture mis à jour ensemble.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('Ventes & factures', 'go', null, 'btn s') + '</div></div>';
    h += '<div class="p323-shop"><div class="p323-cat">';
    h += '<div class="p323-shopbar">' + input('shop-q', 'search', 'Chercher un produit, un code-barres…', c.q) + '<button class="mini" data-p323="shop-filter">Filtrer</button><button class="mini" data-p323="shop-reset">Tout</button></div>';
    h += '<div class="p323-prods">' + (list.length ? list.slice(0, 60).map(function (p) {
      var st = stockOf(p), low = N(p.minStock, 0) > 0 && st <= N(p.minStock, 0);
      return '<button class="p323-prod' + (st <= 0 ? ' out' : '') + '" data-p323="shop-add" data-id="' + p.id + '"><b>' + E(p.name) + '</b><small>' + C(priceOf(p)) + ' · ' + E(qtyFmt(st)) + ' ' + E(p.unit) + '</small>' + (low ? '<i>stock bas</i>' : '') + '</button>';
    }).join('') : empty('Aucun produit. Créez d’abord une fiche dans Produits.')) + '</div></div>';
    h += '<div class="p323-cart"><h2>Panier</h2>';
    if (!c.lines.length) h += empty('Touchez un produit pour l’ajouter.');
    else h += c.lines.map(function (l) {
      var p = arr(s && s.products).find(function (x2) { return x2.id === l.pid; });
      return '<div class="p323-crow"><div><b>' + E(p ? p.name : '—') + '</b><small>' + C(l.pu) + ' × ' + l.qty + '</small></div>' +
        '<div class="p323-qty"><button data-p323="shop-qty" data-id="' + l.pid + '" data-v="-1">−</button><b>' + l.qty + '</b><button data-p323="shop-qty" data-id="' + l.pid + '" data-v="1">+</button></div>' +
        '<b class="mono">' + C(N(l.qty) * N(l.pu)) + '</b></div>';
    }).join('');
    h += '<div class="p323-csum"><span>Total</span><b>' + C(cartTotal()) + '</b></div>';
    h += '<label class="fld">Client (facultatif)</label>' + input('shop-client', 'text', 'Nom du client', c.cname);
    h += '<label class="fld">Paiement</label>' + select('shop-mode', [['Espèces', 'Espèces'], ['MVola', 'MVola'], ['Orange Money', 'Orange Money'], ['Airtel Money', 'Airtel Money'], ['Crédit (à payer plus tard)', 'Crédit client']], c.mode);
    h += '<div class="p323-actions"><button class="btn" data-p323="shop-checkout">' + M.t('encaisser') + '</button><button class="mini" data-p323="shop-clear">Vider</button></div>';
    h += '<p class="sub">La vente crée une facture numérotée, met à jour le stock et la fiche client. Le reçu peut être partagé par WhatsApp ou SMS.</p></div></div>';
    var low = arr(s && s.products).filter(function (p) { return N(p.minStock, 0) > 0 && stockOf(p) <= N(p.minStock, 0); });
    if (low.length) h += '<div class="card"><h2>Alertes de seuil</h2><div class="p323-list">' + low.map(function (p) {
      return '<div class="p323-item"><div class="p323-it"><b>' + E(p.name) + '</b><small>' + E(qtyFmt(stockOf(p))) + ' ' + E(p.unit) + ' · seuil ' + E(p.minStock) + '</small></div><div class="p323-ia">' + btnTxt('Commander', 'go-produit', p.id) + '</div></div>';
    }).join('') + '</div></div>';
    var recent = arr(s.invoices).filter(function (i) { return i.note && i.note.indexOf('Boutique') >= 0; }).slice(0, 5);
    if (recent.length) h += '<div class="card"><h2>Derniers reçus</h2><div class="p323-list">' + recent.map(function (i) {
      return '<div class="p323-item"><div class="p323-it"><b>' + E(i.no) + ' · ' + E(i.clientName) + '</b><small>' + C(i.total) + ' · ' + fmtDate(i.date) + '</small></div><div class="p323-ia">' +
        btnTxt('Ouvrir', 'inv-open', i.id) + btnTxt('WhatsApp', 'receipt-wa', i.id) + btnTxt('SMS', 'receipt-sms', i.id) + '</div></div>';
    }).join('') + '</div></div>';
    h += card('Sobriété', '<p>Chaque toucher ne déclenche qu’un calcul local. Aucun appel serveur pendant la vente : la synchronisation se fait ensuite, par lots.</p>');
    return h;
  }
  function shopAdd(id) {
    var p = arr(ST().products).find(function (x) { return x.id === id; }); if (!p) return;
    var c = shopCart(), l = c.lines.find(function (x) { return x.pid === id; });
    if (l) l.qty = N(l.qty) + 1; else c.lines.push({ pid: id, qty: 1, pu: priceOf(p) });
    save(); render();
  }
  function shopQty(id, d) {
    var c = shopCart(), l = c.lines.find(function (x) { return x.pid === id; }); if (!l) return;
    l.qty = N(l.qty) + N(d);
    if (l.qty <= 0) c.lines = c.lines.filter(function (x) { return x.pid !== id; });
    save(); render();
  }
  function shopClear() { X().shop.cart = { lines: [], cname: '', mode: 'Espèces', q: '' }; save(); render(); }
  function shopCheckout() {
    var s = ST(), c = shopCart();
    if (!c.lines.length) return toast('Le panier est vide');
    var cart = (typeof newCart === 'function') ? newCart() : null;
    if (!cart) return toast('Caisse indisponible');
    cart.lines = c.lines.map(function (l) { return { id: U(), pid: l.pid, qty: N(l.qty), pu: N(l.pu), rem: 0 }; });
    cart.cname = String(c.cname || '').trim();
    cart.pm = 'all'; cart.mode = c.mode || 'Espèces'; cart.date = today();
    cart.cur = s.dev || 'MGA'; cart.tva = (s.inv && s.inv.showTva) ? N(s.inv.tva) : 0; cart.remG = 0; cart.frais = 0; cart.ech = '';
    cart.note = 'Vente boutique V3.2.4'; cart.editId = ''; cart.requestId = '';
    s.cart = cart;
    var r = null;
    try { r = (typeof commitCart === 'function') ? commitCart() : null; } catch (e) { console.warn(e); }
    if (!r || !r.ok) { toast((r && r.msg) || 'Vente non enregistrée'); return; }
    s.cart = (typeof newCart === 'function') ? newCart() : null;
    var x = X();
    x.shop.cart = { lines: [], cname: '', mode: c.mode, q: '' };
    x.shop.last = r.iv.id;
    bus('sale.recorded', { invoice: r.iv.id, total: r.iv.total });
    M.qpush('vente ' + r.iv.no);
    try { if (typeof logA === 'function') logA('Boutique : vente ' + r.iv.no + ' · ' + C(r.iv.total)); } catch (e) { }
    save(); render();
    toast('Vente enregistrée · ' + r.iv.no + ' · ' + C(r.iv.total));
    if (r.iv && x.shop.receipt) { }
  }
  function receiptText(iv) {
    var lines = arr(iv.lines).map(function (l) { return '• ' + l.name + ' × ' + l.qty + ' = ' + C(l.amt); }).join('\n');
    return 'Reçu ' + iv.no + '\n' + fmtDate(iv.date) + '\n' + (iv.clientName || '') + '\n' + lines + '\nTotal : ' + C(iv.total);
  }

  /* ================================================================== */
  /* 8.3 — GESTION CLAIRE (gestion)                                     */
  /* ================================================================== */
  function viewMoney() {
    var s = ST(), x = X(), tab = tabOf('money', ['tableau', 'devis', 'impayes', 'export']);
    var m = today().slice(0, 7);
    var rec = sum(arr(s.invoices).filter(function (i) { return String(i.date || '').slice(0, 7) === m && !i.cpt; }), function (i) { return i.total; });
    var enc = sum(arr(s.invoices), function (i) { return sum(arr(i.payments).filter(function (p) { return String(p.date || '').slice(0, 7) === m; }), function (p) { return p.amt; }); });
    var dep = sum(arr(s.expenses).filter(function (d) { return String(d.date || '').slice(0, 7) === m; }), function (d) { return d.amt; });
    var unpaid = arr(s.invoices).filter(function (i) { return N(i.total) - sum(arr(i.payments), function (p) { return p.amt; }) > 0.5; });
    var unpaidTotal = sum(unpaid, function (i) { return N(i.total) - sum(arr(i.payments), function (p) { return p.amt; }); });
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('commerce') + ' · 8.3</p><h1>' + M.t('gestion') + '</h1><p>Savoir chaque jour où en est l’activité : recettes, dépenses, devis, impayés.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('+ Dépense', 'money-expense', null, 'btn s') + btnTxt('+ Devis', 'money-quote-new', null, 'btn') + '</div></div>';
    h += '<div class="p323-kpis">' + kpi('Recettes du mois', C(rec)) + kpi('Encaissé ce mois', C(enc)) + kpi('Dépenses du mois', C(dep)) + kpi('Impayés', C(unpaidTotal), unpaidTotal ? 'warn' : '') + '</div>';
    h += '<div class="p323-tabs">' + [['tableau', 'Tableau'], ['devis', 'Devis'], ['impayes', 'Impayés'], ['export', 'Export comptable']].map(function (tb) {
      return '<button class="' + (tab === tb[0] ? 'on' : '') + '" data-p323="money-tab" data-v="' + tb[0] + '">' + tb[1] + '</button>';
    }).join('') + '</div>';
    if (tab === 'tableau') {
      var rows = [];
      arr(s.invoices).forEach(function (i) { if (!i.cpt && String(i.date || '').slice(0, 7) === m) rows.push({ d: i.date, t: 'Recette', ref: i.no, who: i.clientName, amt: i.total }); });
      arr(s.expenses).forEach(function (d) { if (String(d.date || '').slice(0, 7) === m) rows.push({ d: d.date, t: 'Dépense', ref: d.cat || '—', who: d.note || '', amt: -N(d.amt) }); });
      rows.sort(function (a, b) { return String(b.d).localeCompare(String(a.d)); });
      h += '<div class="card"><h2>Mouvements de ' + E(new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })) + '</h2>' +
        (rows.length ? '<div class="tbl"><table><thead><tr><th>Date</th><th>Type</th><th>Référence</th><th>Libellé</th><th>Montant</th></tr></thead><tbody>' +
          rows.slice(0, 40).map(function (r) { return '<tr><td>' + fmtDate(r.d) + '</td><td>' + r.t + '</td><td>' + E(r.ref) + '</td><td>' + E(r.who) + '</td><td class="mono" style="text-align:right">' + C(r.amt) + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('Aucun mouvement ce mois.')) +
        '<p class="sub">Solde du mois : <b>' + C(rec - dep) + '</b> (recettes facturées moins dépenses enregistrées).</p></div>';
    }
    if (tab === 'devis') {
      var qs = arr(x.quotes);
      h += '<div class="card"><h2>Devis</h2>' + (qs.length ? '<div class="p323-list">' + qs.map(function (q2) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(q2.no) + ' · ' + E(q2.clientName || 'Client') + '</b><small>' + C(q2.total) + ' · ' + fmtDate(q2.date) + ' · ' + statusLabel(q2.status) + '</small></div><div class="p323-ia">' +
          (q2.status !== 'invoiced' ? btnTxt('→ Facture', 'quote-invoice', q2.id) : '') + btnTxt('Voir', 'quote-view', q2.id) + btnTxt('🗑', 'quote-del', q2.id) + '</div></div>';
      }).join('') + '</div>' : empty('Aucun devis. Créez-en un : il devient facture en un clic.')) + '</div>';
    }
    if (tab === 'impayes') {
      h += '<div class="card"><h2>Factures impayées</h2>' + (unpaid.length ? '<div class="p323-list">' + unpaid.map(function (i) {
        var rest = N(i.total) - sum(arr(i.payments), function (p) { return p.amt; });
        return '<div class="p323-item"><div class="p323-it"><b>' + E(i.no) + ' · ' + E(i.clientName) + '</b><small>Reste ' + C(rest) + ' · échéance ' + fmtDate(i.ech) + (i.ech && i.ech < today() ? ' · en retard' : '') + '</small></div><div class="p323-ia">' +
          btnTxt('Encaisser', 'inv-open', i.id) + btnTxt('Relancer', 'unpaid-remind', i.id) + '</div></div>';
      }).join('') + '</div>' : empty('Aucune facture impayée.')) + '</div>';
    }
    if (tab === 'export') {
      h += '<div class="card"><h2>Export comptable</h2><p class="sub">CSV prêt pour un tableur ou votre comptable : factures, encaissements et dépenses.</p>' +
        '<div class="p323-actions">' + btnTxt('CSV comptable (mois en cours)', 'money-csv') + btnTxt('Journal complet CSV', 'money-csv-all') + '</div>' +
        '<p class="sub">Le fichier est produit localement ; aucune donnée ne quitte l’appareil.</p></div>';
      h += card('Dossier pour le comptable', '<p>Joignez l’export CSV à la sauvegarde JSON : le comptable dispose des montants et de la structure. Les pièces justificatives restent à votre charge.</p>');
    }
    return h;
  }
  function statusLabel(s2) { return ({ draft: 'brouillon', sent: 'envoyé', accepted: 'accepté', invoiced: 'facturé' })[s2] || s2; }
  async function quoteNew() {
    var s = ST();
    var clients = [['', '— nouveau client —']].concat(arr(s.clients).map(function (c) { return [c.id, c.name]; }));
    var v = await ask('Nouveau devis', [
      { label: 'Client existant', type: 'select', options: clients },
      { label: 'Nom (si nouveau)', type: 'text' },
      { label: 'Description', type: 'text', ph: 'Prestation ou produit' },
      { label: 'Quantité', type: 'number', value: 1 },
      { label: 'Prix unitaire', type: 'number', value: 0 }
    ], 'Vous pourrez ajouter d’autres lignes ensuite.');
    if (!v) return;
    var cl = arr(s.clients).find(function (c) { return c.id === v[0]; });
    var qty = N(v[3], 0), pu = N(v[4], 0);
    if (!qty || !pu) return toast('Quantité et prix doivent être supérieurs à zéro');
    var year = today().slice(0, 4);
    var x = X();
    var seq = arr(x.quotes).filter(function (q2) { return String(q2.no).indexOf('DEV-' + year) === 0; }).length + 1;
    var q = { id: U(), no: 'DEV-' + year + '-' + ('000' + seq).slice(-4), date: today(), clientId: cl ? cl.id : '', clientName: cl ? cl.name : (v[1] || 'Client'), lines: [{ id: U(), name: String(v[2] || 'Prestation'), qty: qty, pu: pu }], status: 'draft', total: qty * pu };
    x.quotes.unshift(q); M.qpush('devis ' + q.no); save(); render(); toast('Devis ' + q.no + ' créé');
  }
  async function quoteAddLine(id) {
    var x = X(), q2 = x.quotes.find(function (v) { return v.id === id; }); if (!q2) return;
    var v = await ask('Ajouter une ligne', [{ label: 'Description', type: 'text' }, { label: 'Quantité', type: 'number', value: 1 }, { label: 'Prix unitaire', type: 'number', value: 0 }]);
    if (!v) return;
    q2.lines.push({ id: U(), name: String(v[0] || 'Ligne'), qty: N(v[1], 0), pu: N(v[2], 0) });
    q2.total = sum(q2.lines, function (l) { return N(l.qty) * N(l.pu); });
    save(); render();
  }
  function quoteInvoice(id) {
    var x = X(), q2 = x.quotes.find(function (v) { return v.id === id; }); if (!q2) return;
    var s = ST();
    var cart = (typeof newCart === 'function') ? newCart() : null; if (!cart) return;
    // prestation sans stock : produit de service dédié, aucun mouvement de stock
    var product = arr(s && s.products).find(function (p2) { return p2.cls === 'service' && p2.name === 'Prestation (devis)'; });
    if (!product) {
      product = (typeof mkProduct === 'function') ? mkProduct({ name: 'Prestation (devis)', cls: 'service', unit: 'prestation', stock: 0, minStock: 0 }) : null;
      if (!product) return toast('Catalogue indisponible');
      s.products.push(product);
    }
    cart.lines = [{ id: U(), pid: product.id, qty: 1, pu: q2.total, rem: 0 }];
    cart.cname = q2.clientName || ''; cart.cid = q2.clientId || ''; cart.pm = 'all'; cart.mode = 'Espèces'; cart.cur = s.dev;
    cart.tva = 0; cart.note = 'Devis ' + q2.no + ' transformé en facture'; cart.editId = '';
    s.cart = cart;
    var r = null;
    try { r = (typeof commitCart === 'function') ? commitCart() : null; } catch (e) { }
    if (!r || !r.ok) return toast((r && r.msg) || 'Facture non créée');
    s.cart = (typeof newCart === 'function') ? newCart() : null;
    q2.status = 'invoiced'; q2.invoiceId = r.iv.id;
    bus('quote.invoiced', { no: q2.no, invoice: r.iv.id });
    save(); render(); toast('Facture ' + r.iv.no + ' créée depuis le devis');
  }
  function exportMoneyCsv(all) {
    var s = ST(), rows = [['Date', 'Type', 'Référence', 'Client / libellé', 'HT', 'TVA', 'Total', 'Payé', 'Reste']];
    var m = today().slice(0, 7);
    arr(s.invoices).forEach(function (i) {
      if (!all && String(i.date || '').slice(0, 7) !== m) return;
      var paid = sum(arr(i.payments), function (p) { return p.amt; });
      rows.push([i.date, i.cpt ? 'Ticket comptoir' : 'Facture', i.no, i.clientName, i.sub, i.tva, i.total, paid, Math.max(0, N(i.total) - paid)]);
    });
    arr(s.expenses).forEach(function (d) {
      if (!all && String(d.date || '').slice(0, 7) !== m) return;
      rows.push([d.date, 'Dépense', d.cat || '', d.note || '', d.amt, 0, -N(d.amt), -N(d.amt), 0]);
    });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(';'); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'comptabilite-v323-' + today() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
    toast('Export comptable créé');
  }

  /* ================================================================== */
  /* 8.4 — ACADÉMIE (éducation)                                         */
  /* ================================================================== */
  var SEED = [
    {
      id: 'l1', title: 'Trouver ses 20 premiers clients', domain: 'marketing', dur: 4, level: 'Débutant',
      content: ['Vos 20 premiers clients sont déjà autour de vous : anciens camarades, voisins, commerçants du marché, groupes WhatsApp de quartier.', 'Parlez d’un bénéfice concret, pas d’une liste de caractéristiques. « Je livre le riz en 2 heures » vaut mieux que « je vends du riz ».', 'Notez chaque contact dans le module Clients, même celui qui n’achète pas encore : c’est votre premier capital commercial.'],
      quiz: [{ q: 'Où trouver ses premiers clients ?', opts: ['Dans son entourage et son quartier', 'Uniquement en publicité payante', 'En attendant qu’ils viennent'], a: 0 }, { q: 'Que faut-il noter après un premier contact ?', opts: ['Rien', 'Le contact dans le module Clients', 'Seulement le montant'], a: 1 }]
    },
    {
      id: 'l2', title: 'Fixer un prix qui laisse une marge', domain: 'gestion', dur: 5, level: 'Débutant',
      content: ['Le prix de vente doit couvrir le coût d’achat, le transport, les frais et votre marge. Un prix « au feeling » efface souvent la marge sans qu’on le voie.', 'Utilisez la fiche produit : le logiciel calcule le coût moyen réel, transport et frais inclus, puis propose un prix selon la marge cible.', 'Contrôlez la marge une fois par mois : si elle baisse, soit le coût a monté, soit une remise est trop forte.'],
      quiz: [{ q: 'Que doit couvrir le prix de vente ?', opts: ['Seulement l’achat', 'Achat, transport, frais et marge', 'La TVA uniquement'], a: 1 }]
    },
    {
      id: 'l3', title: 'Encaisser proprement, même à crédit', domain: 'vente', dur: 4, level: 'Débutant',
      content: ['Trois modes suffisent : espèces, mobile money et crédit. Pour chaque vente, la facture indique le payé et le reste.', 'Le crédit client n’est pas un oubli : c’est une créance à suivre. Une échéance claire évite les malentendus.', 'Le soir, comparez la caisse physique avec les encaissements en espèces du logiciel : l’écart est une information, pas une faute.'],
      quiz: [{ q: 'Que faire pour une vente à crédit ?', opts: ['Ne rien noter', 'Créer une facture avec échéance et reste à payer', 'Baisser le prix'], a: 1 }]
    },
    {
      id: 'l4', title: 'Tenir un stock sans rupture', domain: 'gestion', dur: 5, level: 'Intermédiaire',
      content: ['Un seuil d’alerte par produit évite de découvrir la rupture le jour de la vente. Mettez-le au niveau de votre consommation pendant le délai de livraison.', 'Le stock du logiciel se met à jour à chaque vente et à chaque achat. Un inventaire physique mensuel corrige les écarts.', 'Un stock trop élevé immobilise de l’argent : mieux vaut commander souvent en petite quantité quand c’est possible.'],
      quiz: [{ q: 'À quoi sert le seuil d’alerte ?', opts: ['À décorer la fiche', 'À être prévenu avant la rupture', 'À augmenter le prix'], a: 1 }]
    },
    {
      id: 'l5', title: 'Planifier une culture et vendre au bon moment', domain: 'agriculture', dur: 5, level: 'Intermédiaire',
      content: ['Notez la parcelle, la date de semis et la date de récolte prévue : le calendrier cultural devient un outil de décision, pas un souvenir.', 'Additionnez les dépenses par culture (semences, engrais, main-d’œuvre) pour connaître la marge réelle, pas seulement le chiffre d’affaires.', 'Comparez le prix du marché à la date de récolte : vendre en pleine abondance donne souvent le prix le plus bas.'],
      quiz: [{ q: 'Que faut-il additionner pour connaître la marge d’une culture ?', opts: ['Seulement les recettes', 'Toutes les dépenses de la culture', 'Le prix du marché'], a: 1 }]
    },
    {
      id: 'l6', title: 'Relancer un client sans être insistant', domain: 'marketing', dur: 3, level: 'Débutant',
      content: ['Un message court, utile et personnel vaut mieux qu’une publicité générale. Rappelez un service, une nouveauté ou une échéance.', 'Le pilote automatique repère les clients inactifs et prépare un brouillon : vous relisez, vous adaptez, vous envoyez.', 'Une relance sans réponse ne se répète pas trois fois la même semaine. Espacez et changez l’angle.'],
      quiz: [{ q: 'Quel est le bon rythme de relance ?', opts: ['Trois fois par semaine', 'Espacé, avec un angle différent', 'Jamais'], a: 1 }]
    },
    {
      id: 'l7', title: 'Sauvegarder : le geste qui évite le désastre', domain: 'numerique', dur: 3, level: 'Débutant',
      content: ['Un téléphone perdu, un navigateur réinitialisé, et des mois de données disparaissent. Une sauvegarde est un fichier que vous gardez ailleurs.', 'Une fois par semaine : export JSON ou coffre chiffré, puis copie sur une clé USB ou un espace personnel.', 'Testez la restauration sur une copie avant d’en avoir besoin : une sauvegarde jamais testée n’est pas une sauvegarde.'],
      quiz: [{ q: 'Où conserver la sauvegarde ?', opts: ['Sur le même téléphone uniquement', 'Hors de l’appareil, sur une clé ou un espace personnel', 'Nulle part'], a: 1 }]
    },
    {
      id: 'l8', title: 'Gérer l’argent du ménage et celui de l’activité', domain: 'quotidien', dur: 4, level: 'Débutant',
      content: ['Mélanger la caisse de l’activité et l’argent du ménage empêche de savoir si l’activité est rentable.', 'Fixez une somme mensuelle que vous vous versez, et notez-la comme dépense de l’activité. Le reste appartient à l’entreprise.', 'Le budget familial du module Mon quotidien est séparé : il ne fausse ni les recettes ni les dépenses professionnelles.'],
      quiz: [{ q: 'Pourquoi séparer les deux argents ?', opts: ['Pour faire joli', 'Pour savoir si l’activité est rentable', 'Pour payer moins d’impôts'], a: 1 }]
    }
  ];
  function lessons() {
    var x = X();
    if (!x.lessons.length) { x.lessons = JSON.parse(JSON.stringify(SEED)); }
    return x.lessons;
  }
  function viewAcademy() {
    var x = X(), tab = tabOf('academy', ['lecons', 'progression', 'formateur']);
    var ls = lessons();
    var done = Object.keys(x.progress).filter(function (k) { return x.progress[k] && x.progress[k].done; }).length;
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('apprendre') + ' · 8.4</p><h1>' + M.t('academie') + '</h1><p>Micro-leçons de 3 à 5 minutes, quiz, progression — tout fonctionne hors ligne.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('+ Cours', 'acad-course', null, 'btn s') + '</div></div>';
    h += '<div class="p323-kpis">' + kpi('Leçons', ls.length) + kpi('Terminées', done) + kpi('Progression', Math.round(done / Math.max(1, ls.length) * 100) + ' %') + '</div>';
    h += '<div class="p323-tabs">' + [['lecons', 'Toutes les leçons'], ['progression', 'Ma progression'], ['formateur', 'Espace formateur']].map(function (tb) {
      return '<button class="' + (tab === tb[0] ? 'on' : '') + '" data-p323="acad-tab" data-v="' + tb[0] + '">' + tb[1] + '</button>';
    }).join('') + '</div>';
    if (tab === 'lecons') {
      h += '<div class="p323-list">' + ls.map(function (l) {
        var pr = x.progress[l.id] || {};
        return '<div class="p323-item"><div class="p323-it"><b>' + E(l.title) + '</b><small>' + E(l.domain) + ' · ' + l.dur + ' min · ' + E(l.level || '') + (pr.done ? ' · terminée' : '') + '</small></div><div class="p323-ia">' + btnTxt(pr.done ? 'Relire' : 'Ouvrir', 'acad-open', l.id) + '</div></div>';
      }).join('') + '</div>';
    }
    if (tab === 'progression') {
      h += '<div class="card"><h2>Progression</h2><div class="p323-grid2">' + ls.map(function (l) {
        var pr = x.progress[l.id] || {};
        return '<div class="p323-g"><div class="p323-gh"><span>' + E(l.title) + '</span><b class="' + (pr.done ? 'ok' : 'warn') + '">' + (pr.score != null ? pr.score + '/100' : (pr.done ? 'fait' : 'à faire')) + '</b></div><div class="p323-bar"><i class="' + (pr.done ? 'ok' : 'warn') + '" style="width:' + (pr.done ? 100 : 0) + '%"></i></div><small>' + E(l.domain) + '</small></div>';
      }).join('') + '</div></div>';
    }
    if (tab === 'formateur') {
      h += '<div class="card"><h2>Créer un cours</h2><p class="sub">Vos cours restent locaux et suivent la sauvegarde. Un formateur peut suivre la progression de ses apprenants sur cet appareil.</p>' +
        '<label class="fld">Titre du cours</label>' + input('acad-t', 'text', 'Ex. Vendre sur WhatsApp') +
        '<label class="fld">Domaine</label>' + select('acad-d', [['marketing', 'Marketing'], ['vente', 'Vente'], ['gestion', 'Gestion'], ['agriculture', 'Agriculture'], ['numerique', 'Numérique'], ['quotidien', 'Quotidien']]) +
        '<label class="fld">Contenu (une idée par ligne)</label><textarea id="acad-c" rows="4" placeholder="Première idée\nDeuxième idée"></textarea>' +
        '<div class="p323-actions">' + btnTxt('Publier la leçon', 'acad-create', null, 'btn') + '</div></div>';
      h += '<div class="card"><h2>Mes cours</h2>' + (arr(x.courses).length ? '<div class="p323-list">' + x.courses.map(function (c) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(c.title) + '</b><small>' + E(c.domain) + ' · ' + c.lines + ' leçon(s)</small></div></div>';
      }).join('') + '</div>' : empty('Aucun cours créé.')) + '</div>';
    }
    return h;
  }
  function openLesson(id) {
    var x = X(), l = lessons().find(function (v) { return v.id === id; }); if (!l) return;
    var pr = x.progress[id] || {};
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + E(l.domain) + ' · ' + l.dur + ' min</p><h1>' + E(l.title) + '</h1><p>' + E(l.level || '') + '</p></div>' +
      '<div class="p323-heroacts"><button class="mini" data-p323="acad-back">← Toutes les leçons</button></div></div>';
    h += card('Leçon', l.content.map(function (p) { return '<p>' + E(p) + '</p>'; }).join(''));
    if (l.quiz && l.quiz.length) {
      h += '<div class="card"><h2>Quiz</h2>' + l.quiz.map(function (q2, qi) {
        return '<div class="p323-quiz"><b>' + (qi + 1) + '. ' + E(q2.q) + '</b>' + q2.opts.map(function (o, oi) {
          return '<label><input type="radio" name="q' + qi + '" value="' + oi + '"> ' + E(o) + '</label>';
        }).join('') + '</div>';
      }).join('') + '<div class="p323-actions">' + btnTxt('Valider le quiz', 'acad-quiz', id, 'btn') + (pr.done ? '<span class="p323-ok">Leçon terminée</span>' : '') + '</div></div>';
    } else {
      h += '<div class="p323-actions">' + btnTxt('Marquer terminée', 'acad-done', id, 'btn') + '</div>';
    }
    x.openLesson = id;
    return h;
  }
  function viewLesson() { return openLesson(X().openLesson || 'l1'); }
  function acadQuiz(id) {
    var l = lessons().find(function (v) { return v.id === id; }); if (!l) return;
    var good = 0;
    (l.quiz || []).forEach(function (q2, qi) {
      var sel = document.querySelector('input[name="q' + qi + '"]:checked');
      if (sel && N(sel.value) === q2.a) good++;
    });
    var score = Math.round(good / Math.max(1, (l.quiz || []).length) * 100);
    var x = X();
    x.progress[id] = { done: score >= 60, score: score, at: Date.now() };
    bus('academy.quiz', { lesson: id, score: score }); save(); render();
    toast('Score : ' + score + '/100' + (score >= 60 ? ' · leçon validée' : ' · réessayez'));
  }

  /* ================================================================== */
  /* 8.5 — CHAMP CONNECTÉ (agriculture)                                 */
  /* ================================================================== */
  function viewFarm() {
    var x = X(), tab = tabOf('farm', ['parcelles', 'calendrier', 'prix', 'cooperative']);
    var plots = arr(x.plots), crops = arr(x.crops);
    var area = sum(plots, function (p) { return p.area; });
    var exp = sum(crops, function (c) { return c.amt; });
    var forecast = sum(plots, function (p) { return N(p.yieldQty) * N(p.price); });
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('commerce') + ' · 8.5</p><h1>' + M.t('champ') + '</h1><p>Relier la production à la vente : parcelles, dépenses, récolte, prix du marché.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('+ Parcelle', 'farm-plot', null, 'btn') + '</div></div>';
    h += '<div class="p323-kpis">' + kpi('Parcelles', plots.length) + kpi('Surface suivie', area.toFixed(1) + ' ha') + kpi('Dépenses cultures', C(exp)) + kpi('Récolte prévue', C(forecast)) + '</div>';
    h += '<div class="p323-tabs">' + [['parcelles', 'Parcelles'], ['calendrier', 'Calendrier cultural'], ['prix', 'Prix du marché'], ['cooperative', 'Coopérative']].map(function (tb) {
      return '<button class="' + (tab === tb[0] ? 'on' : '') + '" data-p323="farm-tab" data-v="' + tb[0] + '">' + tb[1] + '</button>';
    }).join('') + '</div>';
    if (tab === 'parcelles') {
      h += '<div class="p323-list">' + (plots.length ? plots.map(function (p) {
        var cost = sum(crops.filter(function (c) { return c.plotId === p.id; }), function (c) { return c.amt; });
        var rev = N(p.yieldQty) * N(p.price);
        return '<div class="p323-item"><div class="p323-it"><b>' + E(p.name) + ' · ' + E(p.crop || '') + '</b><small>' + p.area + ' ' + E(p.areaUnit || 'ha') + ' · semis ' + fmtDate(p.plantDate) + ' · récolte ' + fmtDate(p.harvestDate) + '<br>Marge estimée : ' + C(rev - cost) + ' (' + C(cost) + ' de dépenses)</small></div>' +
          '<div class="p323-ia">' + btnTxt('Dépense', 'farm-exp', p.id) + btnTxt('Récolte', 'farm-harvest', p.id) + btnTxt('Vendre', 'farm-sell', p.id) + btnTxt('🗑', 'farm-del', p.id) + '</div></div>';
      }).join('') : empty('Aucune parcelle. Ajoutez la première : nom, surface, culture, dates.')) + '</div>';
    }
    if (tab === 'calendrier') {
      var events = [];
      plots.forEach(function (p) {
        if (p.plantDate) events.push({ d: p.plantDate, t: 'Semis', p: p });
        if (p.harvestDate) events.push({ d: p.harvestDate, t: 'Récolte', p: p });
      });
      events.sort(function (a, b) { return String(a.d).localeCompare(String(b.d)); });
      h += '<div class="card"><h2>Prochaines étapes</h2>' + (events.length ? '<div class="p323-list">' + events.slice(0, 12).map(function (e) {
        var d = daysBetween(today(), e.d);
        return '<div class="p323-item"><div class="p323-it"><b>' + e.t + ' · ' + E(e.p.name) + '</b><small>' + fmtDate(e.d) + ' · ' + (d < 0 ? 'en retard de ' + (-d) + ' j' : d === 0 ? 'aujourd’hui' : 'dans ' + d + ' j') + '</small></div><div class="p323-ia">' + (d <= 7 ? btnTxt('Créer une tâche', 'farm-task', e.p.id) : '') + '</div></div>';
      }).join('') + '</div>' : empty('Renseignez les dates de semis et de récolte.')) + '</div>';
    }
    if (tab === 'prix') {
      h += '<div class="card"><h2>Prix constatés</h2>' + (arr(x.marketPrices).length ? '<div class="tbl"><table><thead><tr><th>Produit</th><th>Prix</th><th>Marché</th><th>Date</th></tr></thead><tbody>' + arr(x.marketPrices).slice(0, 15).map(function (p) {
        return '<tr><td>' + E(p.crop) + '</td><td class="mono">' + C(p.price) + ' / ' + E(p.unit || 'kg') + '</td><td>' + E(p.market || '') + '</td><td>' + fmtDate(p.date) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : empty('Aucun relevé de prix.')) + '<div class="p323-actions">' + btnTxt('+ Relevé de prix', 'farm-price') + '</div></div>';
    }
    if (tab === 'cooperative') {
      var mem = arr(x.coopMembers);
      var total = sum(mem, function (m) { return m.apport; });
      h += '<div class="p323-kpis">' + kpi('Membres', mem.length) + kpi('Apports totaux', C(total)) + '</div>';
      h += '<div class="card"><h2>Répartition</h2>' + (mem.length ? '<div class="tbl"><table><thead><tr><th>Membre</th><th>Apport</th><th>Part</th><th></th></tr></thead><tbody>' + mem.map(function (m) {
        return '<tr><td>' + E(m.name) + '</td><td class="mono">' + C(m.apport) + '</td><td>' + (total > 0 ? (m.apport / total * 100).toFixed(1) : '0') + ' %</td><td>' + btnTxt('🗑', 'coop-del', m.id) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : empty('Aucun membre.')) + '<div class="p323-actions">' + btnTxt('+ Membre / apport', 'coop-add') + '</div><p class="sub">La répartition est indicative : elle sert au dialogue interne, pas à un acte juridique.</p></div>';
    }
    return h;
  }
  async function farmPlot() {
    var v = await ask('Nouvelle parcelle', [
      { label: 'Nom', type: 'text', ph: 'Parcelle basse' },
      { label: 'Surface', type: 'number', value: 1 },
      { label: 'Unité', type: 'select', options: [['ha', 'hectare'], ['are', 'are'], ['m2', 'm²']] },
      { label: 'Culture', type: 'text', ph: 'Riz, maïs, manioc…' },
      { label: 'Date de semis', type: 'date', value: today() },
      { label: 'Récolte prévue', type: 'date', value: M.today() }
    ]);
    if (!v || !String(v[0]).trim()) return;
    X().plots.push({ id: U(), name: String(v[0]).slice(0, 60), area: N(v[1]), areaUnit: v[2], crop: String(v[3] || '').slice(0, 40), plantDate: v[4], harvestDate: v[5], yieldQty: 0, price: 0, status: 'active' });
    M.qpush('parcelle créée'); save(); render(); toast('Parcelle ajoutée');
  }
  async function farmExpense(plotId) {
    var v = await ask('Dépense de culture', [{ label: 'Libellé', type: 'text', ph: 'Semences, engrais, main-d’œuvre…' }, { label: 'Montant', type: 'number' }, { label: 'Date', type: 'date', value: today() }]);
    if (!v || !N(v[1])) return;
    X().crops.push({ id: U(), plotId: plotId || '', label: String(v[0] || 'Dépense'), amt: N(v[1]), date: v[2] || today() });
    save(); render(); toast('Dépense enregistrée');
  }
  async function farmHarvest(plotId) {
    var p = X().plots.find(function (x) { return x.id === plotId; }); if (!p) return;
    var v = await ask('Récolte prévue', [{ label: 'Quantité attendue', type: 'number', value: p.yieldQty || 0 }, { label: 'Prix de vente prévu / unité', type: 'number', value: p.price || 0 }], 'Ces valeurs servent à estimer la marge, pas à créer une vente.');
    if (!v) return;
    p.yieldQty = N(v[0]); p.price = N(v[1]); p.status = 'harvest';
    save(); render(); toast('Récolte mise à jour');
  }
  async function farmSell(plotId) {
    var x = X(), p = x.plots.find(function (v) { return v.id === plotId; }); if (!p) return;
    var qty = N(p.yieldQty), price = N(p.price);
    if (!qty || !price) return toast('Renseignez d’abord la récolte prévue et le prix');
    if (!(await confirmApp('Mettre en vente ' + qty + ' unités de ' + p.crop + ' ?', 'Mettre en vente', 'Un produit sera créé dans le catalogue de la boutique.'))) return;
    var s = ST();
    var prod = { id: U(), name: (p.crop || p.name) + (p.name !== p.crop ? ' · ' + p.name : ''), cls: 'kg', unit: 'kg', desc: 'Récolte ' + p.name, category: 'Agriculture', barcode: '', sku: '', source: 'local', condition: 'new', manufacturer: '', batch: '', expiryDate: '', stock: qty, minStock: 0, targetMargin: null, suppliers: [], buys: [], sales: [], lots: (typeof blankLots === 'function' ? blankLots() : []), prices: (typeof blankPrices === 'function' ? blankPrices() : []), grid: (typeof blankGrid === 'function' ? blankGrid() : []), createdAt: Date.now() };
    if (Array.isArray(prod.prices) && prod.prices[0]) prod.prices[0] = [price, Math.round(price * 0.97), Math.round(price * 1.03), Math.round(price * 1.06)];
    s.products.push(prod);
    p.productId = prod.id; p.status = 'selling';
    bus('harvest.listed', { product: prod.id }); M.qpush('récolte mise en vente'); save(); render();
    toast('Produit créé dans le catalogue : ' + prod.name);
  }

  /* ================================================================== */
  /* 8.6 — MON QUOTIDIEN (vie quotidienne)                              */
  /* ================================================================== */
  function daily() {
    var x = X();
    if (!x.daily || typeof x.daily !== 'object') x.daily = { budget: [], expenses: [] };
    if (!Array.isArray(x.daily.budget)) x.daily.budget = [];
    if (!Array.isArray(x.daily.expenses)) x.daily.expenses = [];
    return x.daily;
  }
  function viewDaily() {
    var x = X(), d = daily(), tab = tabOf('daily', ['budget', 'epargne', 'rappels', 'courses']);
    var m = today().slice(0, 7);
    var spent = sum(d.expenses.filter(function (e) { return String(e.date || '').slice(0, 7) === m; }), function (e) { return e.amt; });
    var limit = sum(d.budget, function (b) { return b.limit; });
    var saveTotal = sum(arr(x.savings), function (s2) { return s2.saved; });
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + M.t('accueil') + ' · 8.6</p><h1>' + M.t('quotidien') + '</h1><p>Budget familial, épargne, rappels et courses — strictement séparés de l’activité.</p></div>' +
      '<div class="p323-heroacts">' + btnTxt('+ Dépense', 'daily-exp', null, 'btn s') + '</div></div>';
    h += '<div class="p323-kpis">' + kpi('Budget du mois', C(limit)) + kpi('Dépensé', C(spent), spent > limit && limit > 0 ? 'warn' : '') + kpi('Reste', C(Math.max(0, limit - spent))) + kpi('Épargne', C(saveTotal)) + '</div>';
    h += '<div class="p323-tabs">' + [['budget', 'Budget'], ['epargne', 'Épargne'], ['rappels', 'Rappels'], ['courses', 'Courses']].map(function (tb) {
      return '<button class="' + (tab === tb[0] ? 'on' : '') + '" data-p323="daily-tab" data-v="' + tb[0] + '">' + tb[1] + '</button>';
    }).join('') + '</div>';
    if (tab === 'budget') {
      h += '<div class="card"><h2>Enveloppes mensuelles</h2>' + (d.budget.length ? d.budget.map(function (b) {
        var sp = sum(d.expenses.filter(function (e) { return e.cat === b.name && String(e.date || '').slice(0, 7) === m; }), function (e) { return e.amt; });
        var p = b.limit > 0 ? Math.min(100, sp / b.limit * 100) : 0;
        return '<div class="p323-g"><div class="p323-gh"><span>' + E(b.name) + '</span><b class="' + (p > 90 ? 'bad' : p > 70 ? 'warn' : 'ok') + '">' + C(sp) + ' / ' + C(b.limit) + '</b></div><div class="p323-bar"><i class="' + (p > 90 ? 'bad' : p > 70 ? 'warn' : '') + '" style="width:' + p + '%"></i></div></div>';
      }).join('') : empty('Aucune enveloppe. Ajoutez « Alimentation », « Transport », « Loyer »…')) + '<div class="p323-actions">' + btnTxt('+ Enveloppe', 'daily-budget') + '</div></div>';
      var exps = d.expenses.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 12);
      h += '<div class="card"><h2>Dernières dépenses personnelles</h2>' + (exps.length ? '<div class="p323-list">' + exps.map(function (e) {
        return '<div class="p323-item"><div class="p323-it"><b>' + E(e.label) + '</b><small>' + E(e.cat || '') + ' · ' + fmtDate(e.date) + '</small></div><div class="p323-ia"><b class="mono">' + C(e.amt) + '</b> ' + btnTxt('🗑', 'daily-exp-del', e.id) + '</div></div>';
      }).join('') + '</div>' : empty('Aucune dépense enregistrée.')) + '</div>';
    }
    if (tab === 'epargne') {
      h += '<div class="p323-list">' + (arr(x.savings).length ? arr(x.savings).map(function (s2) {
        var p = s2.target > 0 ? Math.min(100, s2.saved / s2.target * 100) : 0;
        return '<div class="p323-item"><div class="p323-it"><b>' + E(s2.name) + '</b><small>' + C(s2.saved) + ' / ' + C(s2.target) + (s2.deadline ? ' · ' + fmtDate(s2.deadline) : '') + '</small><div class="p323-bar"><i class="ok" style="width:' + p + '%"></i></div></div><div class="p323-ia">' + btnTxt('+ Versement', 'sav-add', s2.id) + btnTxt('🗑', 'sav-del', s2.id) + '</div></div>';
      }).join('') : empty('Aucun objectif d’épargne.')) + '</div><div class="p323-actions">' + btnTxt('+ Objectif', 'sav-new') + '</div>';
    }
    if (tab === 'rappels') {
      h += '<div class="p323-list">' + (arr(x.reminders).length ? arr(x.reminders).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).map(function (r) {
        var d2 = daysBetween(today(), r.date);
        return '<div class="p323-item"><div class="p323-it"><b>' + E(r.label) + '</b><small>' + fmtDate(r.date) + ' · ' + (r.amount ? C(r.amount) + ' · ' : '') + (d2 < 0 ? 'passé' : d2 === 0 ? 'aujourd’hui' : 'dans ' + d2 + ' j') + (r.done ? ' · fait' : '') + '</small></div><div class="p323-ia">' + (r.done ? '' : btnTxt('Fait', 'rem-done', r.id)) + btnTxt('🗑', 'rem-del', r.id) + '</div></div>';
      }).join('') : empty('Aucun rappel.')) + '</div><div class="p323-actions">' + btnTxt('+ Rappel', 'rem-new') + '</div>';
    }
    if (tab === 'courses') {
      var items = arr(x.shopping);
      var est = sum(items.filter(function (i) { return !i.done; }), function (i) { return i.est; });
      h += '<div class="card"><h2>Liste de courses</h2><p class="sub">Estimation : ' + C(est) + ' · reliée au budget « Alimentation » si vous le souhaitez.</p>' +
        (items.length ? '<div class="p323-list">' + items.map(function (i) {
          return '<div class="p323-item"><div class="p323-it"><b style="' + (i.done ? 'text-decoration:line-through;opacity:.6' : '') + '">' + E(i.label) + '</b><small>' + (i.qty || 1) + ' × ' + C(i.est) + '</small></div><div class="p323-ia">' + btnTxt(i.done ? '↺' : '✓', 'shop-check', i.id) + btnTxt('🗑', 'shop-del', i.id) + '</div></div>';
        }).join('') + '</div>' : empty('Liste vide.')) +
        '<div class="p323-actions">' + btnTxt('+ Article', 'list-new') + (items.filter(function (i) { return i.done; }).length ? btnTxt('Passer en dépense', 'list-to-exp') : '') + '</div></div>';
    }
    return h;
  }

  /* ================================================================== */
  /* Actions                                                            */
  /* ================================================================== */
  var ACT = {
    /* pilote */
    'auto-tab': function (b) { setTab('auto', b.getAttribute('data-v')); },
    'auto-rule-new': function () { ruleNew(); },
    'auto-rule-toggle': function (b) { var r = rules().find(function (x) { return x.id === b.getAttribute('data-id'); }); if (r) { r.active = !r.active; save(); render(); } },
    'auto-rule-del': async function (b) { if (!await confirmApp('Supprimer cette règle ?', 'Supprimer')) return; var x = X(), id = b.getAttribute('data-id'); x.rules = x.rules.filter(function (r) { return r.id !== id; }); save(); render(); },
    'auto-run': function () { bus('rules.run', { n: evalRules().length }); save(); render(); toast('Règles recalculées'); },
    'auto-to-task': function (b) {
      var s2 = evalRules()[N(b.getAttribute('data-id'))]; if (!s2) return;
      var t2 = (typeof mkTask === 'function') ? mkTask({ title: s2.title, due: today(), note: s2.detail }) : { id: U(), title: s2.title, due: today(), done: false, priority: 'moyenne' };
      ST().tasks.push(t2); bus('task.created', { from: 'rule' }); M.qpush('tâche créée'); save(); render(); toast('Tâche créée');
    },
    'auto-prepare': function (b) { var s2 = evalRules()[N(b.getAttribute('data-id'))]; if (s2) prepare(s2.kind, s2.targets, s2.title); },
    'camp-new': async function () {
      var v = await ask('Nouvelle campagne', [{ label: 'Titre', type: 'text' }, { label: 'Message', type: 'textarea' }]);
      if (!v) return;
      X().campaigns.unshift({ id: U(), title: String(v[0] || 'Campagne'), body: String(v[1] || ''), channel: 'WhatsApp', status: 'draft', at: Date.now() });
      save(); render(); toast('Campagne créée');
    },
    'camp-copy': function (b) { var c = arr(X().campaigns).find(function (x) { return x.id === b.getAttribute('data-id'); }); if (c) copy(c.body || c.title); },
    'camp-wa': function (b) { var c = arr(X().campaigns).find(function (x) { return x.id === b.getAttribute('data-id'); }); if (c) shareWA(c.body || c.title); },
    'camp-sent': function (b) { var c = arr(X().campaigns).find(function (x) { return x.id === b.getAttribute('data-id'); }); if (c) { c.status = 'sent'; c.sentAt = Date.now(); save(); render(); toast('Campagne marquée envoyée'); } },
    'tpl-new': async function () {
      var v = await ask('Nouveau modèle', [{ label: 'Nom', type: 'text' }, { label: 'Message', type: 'textarea' }]);
      if (!v) return; X().templates.push({ id: U(), name: String(v[0] || 'Modèle'), body: String(v[1] || ''), channel: 'WhatsApp' }); save(); render();
    },
    'tpl-del': function (b) { var x = X(), id = b.getAttribute('data-id'); x.templates = x.templates.filter(function (t2) { return t2.id !== id; }); save(); render(); },

    /* boutique */
    'shop-filter': function () { var c = shopCart(); c.q = val('shop-q'); save(); render(); },
    'shop-reset': function () { var c = shopCart(); c.q = ''; c.lines = []; save(); render(); },
    'shop-add': function (b) { shopAdd(b.getAttribute('data-id')); },
    'shop-qty': function (b) { shopQty(b.getAttribute('data-id'), N(b.getAttribute('data-v'))); },
    'shop-clear': function () { shopClear(); },
    'shop-checkout': function () { shopCheckout(); },
    'receipt-wa': function (b) { var iv = arr(ST().invoices).find(function (i) { return i.id === b.getAttribute('data-id'); }); if (iv) shareWA(receiptText(iv)); },
    'receipt-sms': function (b) { var iv = arr(ST().invoices).find(function (i) { return i.id === b.getAttribute('data-id'); }); if (iv) window.location.href = 'sms:?&body=' + encodeURIComponent(receiptText(iv)); },
    'go-produit': function (b) { ST().pid = b.getAttribute('data-id'); go('produit'); },

    /* gestion */
    'money-tab': function (b) { setTab('money', b.getAttribute('data-v')); },
    'money-quote-new': function () { quoteNew(); },
    'quote-invoice': function (b) { quoteInvoice(b.getAttribute('data-id')); },
    'quote-view': function (b) {
      var q2 = arr(X().quotes).find(function (x) { return x.id === b.getAttribute('data-id'); }); if (!q2) return;
      alert('Devis ' + q2.no + '\n' + q2.clientName + '\n\n' + q2.lines.map(function (l) { return l.name + ' × ' + l.qty + ' = ' + C(l.qty * l.pu); }).join('\n') + '\n\nTotal : ' + C(q2.total));
    },
    'quote-del': async function (b) {
      if (!await confirmApp('Supprimer ce devis ?', 'Supprimer')) return;
      var x = X(), id = b.getAttribute('data-id'), q2 = x.quotes.find(function (v) { return v.id === id; });
      if (q2) trash('p323.quotes', q2, 'Devis ' + q2.no);
      x.quotes = x.quotes.filter(function (v) { return v.id !== id; }); save(); render();
    },
    'money-expense': async function () {
      var v = await ask('Nouvelle dépense', [{ label: 'Catégorie', type: 'select', options: (typeof CHARGE_CATS !== 'undefined' ? CHARGE_CATS : ['Loyer', 'Transport', 'Autre']).map(function (c) { return [c, c]; }) }, { label: 'Montant', type: 'number' }, { label: 'Note', type: 'text' }, { label: 'Date', type: 'date', value: today() }]);
      if (!v || !N(v[1])) return;
      ST().expenses.push({ id: U(), cat: v[0], amt: N(v[1]), note: v[2], date: v[3] || today() });
      M.qpush('dépense'); save(); render(); toast('Dépense enregistrée');
    },
    'money-csv': function () { exportMoneyCsv(false); },
    'money-csv-all': function () { exportMoneyCsv(true); },
    'unpaid-remind': function (b) {
      var iv = arr(ST().invoices).find(function (i) { return i.id === b.getAttribute('data-id'); }); if (!iv) return;
      var rest = N(iv.total) - sum(arr(iv.payments), function (p) { return p.amt; });
      shareWA('Bonjour ' + iv.clientName + ', petit rappel amical : la facture ' + iv.no + ' présente un reste de ' + C(rest) + '. Merci à vous.');
    },

    /* académie */
    'acad-tab': function (b) { setTab('academy', b.getAttribute('data-v')); },
    'acad-open': function (b) { X().openLesson = b.getAttribute('data-id'); go('p323-lesson'); },
    'acad-back': function () { go('p323-academy'); },
    'acad-done': function (b) { var x = X(), id = b.getAttribute('data-id'); x.progress[id] = { done: true, at: Date.now() }; bus('academy.done', { id: id }); save(); render(); toast('Leçon terminée'); },
    'acad-quiz': function (b) { acadQuiz(b.getAttribute('data-id')); },
    'acad-create': function () {
      var title = val('acad-t').trim(), dom = val('acad-d'), content = val('acad-c').split('\n').filter(function (l) { return l.trim(); });
      if (!title || !content.length) return toast('Titre et contenu requis');
      var x = X();
      x.lessons.unshift({ id: U(), title: title.slice(0, 90), domain: dom, dur: Math.max(3, Math.round(content.length * 1.2)), level: 'Créé localement', content: content, quiz: [], custom: true });
      x.courses.push({ id: U(), title: title, domain: dom, lines: 1, at: Date.now() });
      M.qpush('leçon créée'); save(); render(); toast('Leçon publiée');
    },

    /* champ */
    'farm-tab': function (b) { setTab('farm', b.getAttribute('data-v')); },
    'farm-plot': function () { farmPlot(); },
    'farm-exp': function (b) { farmExpense(b.getAttribute('data-id')); },
    'farm-harvest': function (b) { farmHarvest(b.getAttribute('data-id')); },
    'farm-sell': function (b) { farmSell(b.getAttribute('data-id')); },
    'farm-del': async function (b) { if (!await confirmApp('Supprimer cette parcelle ?', 'Mettre à la corbeille')) return; var x = X(), id = b.getAttribute('data-id'), p = x.plots.find(function (v) { return v.id === id; }); if (p) trash('p323.plots', p, 'Parcelle ' + p.name); x.plots = x.plots.filter(function (v) { return v.id !== id; }); x.crops = x.crops.filter(function (c) { return c.plotId !== id; }); save(); render(); },
    'farm-task': function (b) {
      var p = arr(X().plots).find(function (v) { return v.id === b.getAttribute('data-id'); }); if (!p) return;
      var t2 = (typeof mkTask === 'function') ? mkTask({ title: 'Récolte : ' + (p.crop || p.name), due: p.harvestDate || today() }) : { id: U(), title: 'Récolte ' + p.name, due: p.harvestDate || today(), done: false };
      ST().tasks.push(t2); save(); render(); toast('Tâche créée');
    },
    'farm-price': async function () {
      var v = await ask('Relevé de prix', [{ label: 'Produit', type: 'text' }, { label: 'Prix', type: 'number' }, { label: 'Unité', type: 'select', options: [['kg', 'kg'], ['pièce', 'pièce'], ['sac', 'sac'], ['litre', 'litre']] }, { label: 'Marché', type: 'text' }, { label: 'Date', type: 'date', value: today() }]);
      if (!v || !N(v[1])) return; X().marketPrices.unshift({ id: U(), crop: String(v[0] || ''), price: N(v[1]), unit: v[2], market: String(v[3] || ''), date: v[4] || today() }); save(); render();
    },
    'coop-add': async function () {
      var v = await ask('Membre de la coopérative', [{ label: 'Nom', type: 'text' }, { label: 'Apport', type: 'number' }]);
      if (!v || !String(v[0]).trim()) return; X().coopMembers.push({ id: U(), name: String(v[0]).slice(0, 60), apport: N(v[1]) }); save(); render();
    },
    'coop-del': function (b) { var x = X(), id = b.getAttribute('data-id'); x.coopMembers = x.coopMembers.filter(function (m) { return m.id !== id; }); save(); render(); },

    /* quotidien */
    'daily-tab': function (b) { setTab('daily', b.getAttribute('data-v')); },
    'daily-exp': async function () {
      var d = daily();
      var cats = d.budget.length ? d.budget.map(function (b) { return [b.name, b.name]; }) : [['Alimentation', 'Alimentation'], ['Transport', 'Transport'], ['Santé', 'Santé'], ['Autre', 'Autre']];
      var v = await ask('Dépense personnelle', [{ label: 'Libellé', type: 'text' }, { label: 'Montant', type: 'number' }, { label: 'Catégorie', type: 'select', options: cats }, { label: 'Date', type: 'date', value: today() }]);
      if (!v || !N(v[1])) return;
      d.expenses.unshift({ id: U(), label: String(v[0] || 'Dépense'), amt: N(v[1]), cat: v[2], date: v[3] || today() });
      save(); render(); toast('Dépense enregistrée');
    },
    'daily-exp-del': function (b) { var d = daily(), id = b.getAttribute('data-id'); d.expenses = d.expenses.filter(function (e) { return e.id !== id; }); save(); render(); },
    'daily-budget': async function () {
      var v = await ask('Nouvelle enveloppe', [{ label: 'Nom', type: 'text', ph: 'Alimentation' }, { label: 'Plafond mensuel', type: 'number' }]);
      if (!v || !String(v[0]).trim()) return; daily().budget.push({ id: U(), name: String(v[0]).slice(0, 40), limit: N(v[1]) }); save(); render();
    },
    'sav-new': async function () {
      var v = await ask('Objectif d’épargne', [{ label: 'Nom', type: 'text', ph: 'Fonds d’urgence' }, { label: 'Montant cible', type: 'number' }, { label: 'Échéance', type: 'date', value: M.today() }]);
      if (!v || !String(v[0]).trim()) return; X().savings.push({ id: U(), name: String(v[0]).slice(0, 50), target: N(v[1]), saved: 0, deadline: v[2] }); save(); render();
    },
    'sav-add': async function (b) {
      var s2 = arr(X().savings).find(function (v) { return v.id === b.getAttribute('data-id'); }); if (!s2) return;
      var v = await ask('Versement', [{ label: 'Montant', type: 'number' }]); if (!v || !N(v[0])) return;
      s2.saved = N(s2.saved) + N(v[0]); save(); render(); toast('Versement enregistré');
    },
    'sav-del': function (b) { var x = X(), id = b.getAttribute('data-id'); x.savings = x.savings.filter(function (s2) { return s2.id !== id; }); save(); render(); },
    'rem-new': async function () {
      var v = await ask('Nouveau rappel', [{ label: 'Libellé', type: 'text', ph: 'Loyer, échéance…' }, { label: 'Date', type: 'date', value: M.today() }, { label: 'Montant (facultatif)', type: 'number' }]);
      if (!v || !String(v[0]).trim()) return; X().reminders.push({ id: U(), label: String(v[0]).slice(0, 60), date: v[1] || today(), amount: N(v[2]), done: false }); save(); render();
    },
    'rem-done': function (b) { var r = arr(X().reminders).find(function (v) { return v.id === b.getAttribute('data-id'); }); if (r) { r.done = true; save(); render(); } },
    'rem-del': function (b) { var x = X(), id = b.getAttribute('data-id'); x.reminders = x.reminders.filter(function (r) { return r.id !== id; }); save(); render(); },
    'list-new': async function () {
      var v = await ask('Article à acheter', [{ label: 'Article', type: 'text' }, { label: 'Quantité', type: 'number', value: 1 }, { label: 'Prix estimé', type: 'number' }]);
      if (!v || !String(v[0]).trim()) return; X().shopping.push({ id: U(), label: String(v[0]).slice(0, 60), qty: N(v[1], 1), est: N(v[2]), done: false }); save(); render();
    },
    'shop-check': function (b) { var i = arr(X().shopping).find(function (v) { return v.id === b.getAttribute('data-id'); }); if (i) { i.done = !i.done; save(); render(); } },
    'shop-del': function (b) { var x = X(), id = b.getAttribute('data-id'); x.shopping = x.shopping.filter(function (i) { return i.id !== id; }); save(); render(); },
    'list-to-exp': function () {
      var x = X(), d = daily();
      var done = arr(x.shopping).filter(function (i) { return i.done; });
      if (!done.length) return;
      var total = sum(done, function (i) { return N(i.est) * N(i.qty, 1); });
      d.expenses.unshift({ id: U(), label: 'Courses (' + done.length + ' article(s))', amt: total, cat: 'Alimentation', date: today() });
      x.shopping = arr(x.shopping).filter(function (i) { return !i.done; });
      save(); render(); toast('Courses passées en dépense : ' + C(total));
    }
  };

  /* ================================================================== */
  /* Câblage                                                            */
  /* ================================================================== */
  function css2() {
    if (document.getElementById('p323-mod-css')) return;
    var st = document.createElement('style'); st.id = 'p323-mod-css';
    st.textContent = [
      '.p323-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}',
      '.p323-tabs button{border:1px solid var(--line);background:var(--sf);color:var(--ink);border-radius:999px;padding:7px 13px;font:inherit;font-size:.84em;cursor:pointer}',
      '.p323-tabs button.on{background:var(--ac);border-color:var(--ac);color:#fff}',
      '.p323-tabs button b{background:var(--warn);color:#fff;border-radius:999px;padding:1px 5px;font-size:.8em;margin-left:4px}',
      '.p323-shop{display:grid;grid-template-columns:1.4fr .9fr;gap:12px;align-items:start}',
      '.p323-cat,.p323-cart{background:var(--sf);border:1px solid var(--line);border-radius:14px;padding:12px}',
      '.p323-shopbar{display:flex;gap:6px;margin-bottom:10px}.p323-shopbar input{flex:1;min-width:0}',
      '.p323-prods{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;max-height:520px;overflow:auto}',
      '.p323-prod{text-align:left;border:1px solid var(--line);background:var(--sf2);border-radius:10px;padding:9px;cursor:pointer;color:var(--ink);font:inherit;display:flex;flex-direction:column;gap:3px}',
      '.p323-prod:hover{border-color:var(--ac)}.p323-prod b{font-size:.86em;line-height:1.25}.p323-prod small{color:var(--mut);font-size:.74em}',
      '.p323-prod i{font-style:normal;font-size:.68em;color:var(--warn)}.p323-prod.out{opacity:.45}',
      '.p323-cart h2{font-size:1em;margin:0 0 8px}.p323-crow{display:flex;align-items:center;gap:6px;justify-content:space-between;border-bottom:1px solid var(--line2);padding:6px 0}',
      '.p323-crow b{font-size:.86em}.p323-crow small{display:block;color:var(--mut);font-size:.74em}',
      '.p323-qty{display:flex;align-items:center;gap:4px}.p323-qty button{width:24px;height:24px;border-radius:6px;border:1px solid var(--line);background:var(--sf2);color:var(--ink);cursor:pointer}',
      '.p323-csum{display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:1.05em}.p323-csum b{font-size:1.2em}',
      '.p323-cart label.fld{margin-top:6px}.p323-cart input,.p323-cart select{width:100%;padding:9px;border-radius:9px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}',
      '.p323-msg{white-space:pre-wrap;font-size:.84em;background:var(--sf2);border:1px solid var(--line2);border-radius:8px;padding:8px;margin:6px 0}',
      '.p323-quiz{border:1px solid var(--line2);border-radius:10px;padding:10px;margin:8px 0;background:var(--sf2)}.p323-quiz b{display:block;margin-bottom:6px;font-size:.9em}',
      '.p323-quiz label{display:block;font-size:.86em;padding:3px 0;cursor:pointer}',
      '.p323-quiz input{margin-right:6px}',
      '@media (max-width:820px){.p323-shop{grid-template-columns:1fr}.p323-cart{position:static}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  M.reg('p323-auto', viewAuto, 'Pilote automatique');
  M.reg('p323-shop', viewShop, 'Boutique et caisse');
  M.reg('p323-money', viewMoney, 'Gestion claire');
  M.reg('p323-academy', viewAcademy, 'Académie');
  M.reg('p323-lesson', viewLesson, 'Leçon');
  M.reg('p323-farm', viewFarm, 'Champ connecté');
  M.reg('p323-daily', viewDaily, 'Mon quotidien');

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-p323]');
    if (!b) return;
    var a = b.getAttribute('data-p323');
    if (!ACT[a]) return;
    e.preventDefault(); e.stopPropagation();
    try { ACT[a](b); } catch (err) { console.error('[V3.2.5 module] ' + a, err); toast('Action impossible : ' + (err.message || 'erreur')); }
  }, true);

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t && t.id === 'shop-q') { shopCart().q = t.value; M.save(); }
  });

  function boot() { css2(); lessons(); rules(); daily(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  console.info('[V3.2.5] modules 8.1 à 8.6 chargés');
})();