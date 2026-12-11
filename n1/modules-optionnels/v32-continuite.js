/* Marketing Automatique — V3.2 « Continuité ».
   Corrige les limites de la V3.1 :
   1. cloud dépendant d'Internet/CDN  → bibliothèque Supabase chargée avec secours (copie locale, jsDelivr, unpkg),
      rechargement au retour d'Internet, rappel des envois en attente, diagnostic ;
   2. conformité = simples rappels     → échéancier unique (obligations, documents, entretien, créances) + récurrences ;
   3. rapport annuel non certifié      → dossier pour l'expert-comptable (empreinte SHA-256, bloc de validation, CSV) ;
   4. service worker HTTPS/localhost   → diagnostic guidé + serveur local Windows fourni.
   Ajoute 4 projets du quotidien (eau & énergie, fonds d'urgence, carnet d'entretien, plan cyclone).
   Données dans S.v32 : sauvegarde JSON / AES-GCM et synchronisation existantes. Aucune table, aucune migration. */
(function () {
  'use strict';
  var A = window.__MA_V553_API;
  if (!A || !A.state || !A.ask) return;
  var N = A.num, E = A.esc, arr = A.arr, C = A.money, uid = A.uid, clean = A.clean, ask = A.ask, notify = A.notify;

  function S() { return A.state(); }
  function sr() { A.save(); A.render(); }
  function iso(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function td() { return iso(new Date()); }
  function dt(s) { return new Date(s + 'T00:00:00'); }
  function plus(s, n) { var x = dt(s); x.setDate(x.getDate() + n); return iso(x); }
  function addM(s, m) { var x = dt(s), d = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + m); x.setDate(Math.min(d, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return iso(x); }
  function left(s) { return Math.round((dt(s) - dt(td())) / 864e5); }
  function fr(s) { return s ? String(s).slice(0, 10).split('-').reverse().join('/') : ''; }
  function sum(a, f) { return arr(a).reduce(function (t, x) { return t + N(f(x)); }, 0); }
  function kpi(l, v, t) { return '<div class="p31-kpi' + (t ? ' ' + t : '') + '"><b>' + v + '</b><span>' + l + '</span></div>'; }
  function btn(a, id, l) { return '<button type="button" class="mini" data-p32a="' + a + '"' + (id ? ' data-id="' + id + '"' : '') + '>' + l + '</button> '; }
  function row(t, s, b) { return '<div class="p32-row"><div>' + t + (s ? '<small>' + s + '</small>' : '') + '</div><div>' + b + '</div></div>'; }
  function empty(t) { return '<div class="p31-empty">' + E(t) + '</div>'; }
  function sure(m) { return Promise.resolve(A.yes ? A.yes(m) : confirm(m)); }
  function form(title, fields, hint, fn) { ask(title, fields, hint).then(function (v) { if (v) fn(v); }).catch(function () {}); }

  var FREQ = [['once', 'Une fois'], ['m', 'Chaque mois'], ['q', 'Chaque trimestre'], ['y', 'Chaque année']];
  var TPL = [['Sauvegarde complète du logiciel (JSON)', 'm'], ['Déclaration fiscale périodique — date à confirmer', 'm'], ['Cotisations sociales du personnel — date à confirmer', 'q'], ['Renouvellement licence / patente — date à confirmer', 'y'], ['Assurance de la boutique et du matériel', 'y'], ['Inventaire physique du stock', 'q']];
  var CYC = ['Réserve d’eau potable (au moins 3 L par personne et par jour)', 'Riz, huile, sel et conserves pour 7 jours', 'Bougies, allumettes, lampe torche et piles', 'Radio à piles pour suivre les alertes', 'Téléphone et batterie externe chargés', 'Papiers importants dans un sac plastique fermé', 'Médicaments courants et trousse de secours', 'Argent liquide de secours', 'Toit, portes et fenêtres vérifiés et attachés', 'Stock de la boutique surélevé et protégé', 'Sauvegarde du logiciel faite et copiée hors de la maison'];
  var EAU = [['eau', 'Eau (m³)'], ['elec', 'Électricité (kWh)'], ['solaire', 'Solaire / batterie'], ['carb', 'Carburant (L)']];

  /* ---------- État (dans la sauvegarde et la synchronisation existantes) ---------- */
  function X() {
    var s = S();
    if (!s.v32 || typeof s.v32 !== 'object' || Array.isArray(s.v32)) s.v32 = {};
    var x = s.v32;
    if (!Array.isArray(x.oblig)) x.oblig = [];
    if (!x.reg || typeof x.reg !== 'object' || Array.isArray(x.reg)) x.reg = {};
    ['eau', 'entretien', 'epargne'].forEach(function (k) { if (!Array.isArray(x.reg[k])) x.reg[k] = []; });
    if (!Array.isArray(x.cyc)) x.cyc = CYC.map(function (t) { return { id: uid(), t: t, ok: false }; });
    if (typeof x.tab !== 'string') x.tab = '';
    return x;
  }

  /* ---------- 1. Continuité : SDK cloud de secours, hors ligne, stockage ---------- */
  var SDKS = ['./vendor/supabase.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js'];
  var SRC = '', P = null, D = { cache: null, persist: null };
  function has() { return !!(window.supabase && window.supabase.createClient); }
  function sdk() {
    if (has()) return Promise.resolve(SRC || 'page');
    if (P) return P;
    P = new Promise(function (res, rej) {
      var i = 0;
      (function next() {
        if (has()) return res(SRC || 'page');
        if (i >= SDKS.length) { P = null; return rej(new Error('Bibliothèque Supabase introuvable')); }
        var u = SDKS[i++], s = document.createElement('script');
        s.src = u;
        s.onload = function () { if (has()) { SRC = u.indexOf('blob:') === 0 ? 'copie mémorisée' : u.indexOf('./') === 0 ? 'copie locale' : u.split('/')[2]; res(SRC); } else next(); };
        s.onerror = function () { s.remove(); next(); };
        document.head.appendChild(s);
      })();
    });
    return P;
  }
  function secure() { return !!window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1'; }
  function pending() {
    var n = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('mkt_v31_outbox_') === 0) { var o = JSON.parse(localStorage.getItem(k) || '{}'); if (o && o.status === 'pending') n++; } } } catch (e) {}
    return n;
  }
  function diag() {
    var j = [];
    if (window.caches) j.push(caches.keys().then(function (k) { D.cache = k.some(function (n) { return n.indexOf('mkt-auto-shell-') === 0; }); }).catch(function () {}));
    if (navigator.storage && navigator.storage.persisted) j.push(navigator.storage.persisted().then(function (v) { D.persist = v; }).catch(function () {}));
    return Promise.all(j);
  }
  function sw() {
    if (!('serviceWorker' in navigator)) return ['bad', 'non pris en charge par ce navigateur'];
    if (!secure()) return ['bad', 'bloqué : adresse non sécurisée'];
    return navigator.serviceWorker.controller ? ['ok', 'actif'] : ['warn', 'installé, actif après rechargement'];
  }
  function kv(l, st, t) { return '<div class="kv"><span>' + l + '</span><b class="' + (st === 'ok' ? 'pos' : st === 'bad' ? 'neg' : '') + '">' + t + '</b></div>'; }

  function tabContinuite() {
    var w = sw(), adv = [];
    if (!secure()) adv.push('Adresse non sécurisée : le navigateur désactive l’installation hors ligne. Sous Windows, lancez « Lancer-en-local.bat » (adresse localhost, rien à installer). Pour le téléphone, publiez le dossier sur un hébergement HTTPS gratuit (GitHub Pages, Netlify ou Cloudflare Pages).');
    if (!has()) adv.push('Bibliothèque cloud absente : le bouton ci-dessous essaie la copie locale puis deux sources. Pour la garder en permanence, lancez une fois « Telecharger-sdk-supabase.ps1 » avec Internet.');
    if (D.persist === false) adv.push('Stockage non durable : appuyez sur « Stockage durable » et gardez une sauvegarde JSON chaque semaine.');
    return '<div class="card"><h2>Contrôle de continuité</h2><p class="sub">Ce qui permet au logiciel de travailler sans réseau et de se resynchroniser ensuite.</p>' +
      kv('Adresse sécurisée (HTTPS ou localhost)', secure() ? 'ok' : 'bad', secure() ? 'oui' : 'non') +
      kv('Service worker', w[0], w[1]) +
      kv('Coquille hors ligne en cache', D.cache ? 'ok' : 'warn', D.cache ? 'prête' : 'pas encore prête') +
      kv('Bibliothèque cloud', has() ? 'ok' : 'warn', has() ? 'disponible (' + (SRC || 'page') + ')' : 'absente') +
      kv('Internet', navigator.onLine ? 'ok' : 'warn', navigator.onLine ? 'connecté' : 'hors ligne — les données restent locales') +
      kv('Stockage durable', D.persist ? 'ok' : 'warn', D.persist ? 'accordé' : D.persist === false ? 'non accordé' : 'inconnu') +
      kv('Envois cloud en attente', pending() ? 'warn' : 'ok', String(pending())) +
      adv.map(function (t) { return '<div class="p32-adv">' + E(t) + '</div>'; }).join('') +
      '<div class="p32-btns">' + btn('diag', '', 'Vérifier') + btn('sdk', '', 'Charger la bibliothèque cloud') + btn('persist', '', 'Stockage durable') + '</div></div>' +
      '<div class="card"><h2>Ce que le mode hors ligne garantit</h2><p class="hint">Ventes, achats, stock, factures, caisse, projets et ces nouveaux écrans fonctionnent sans Internet. Le cloud n’est utilisé que pour envoyer ou récupérer une copie. En cas d’échec, rien n’est perdu : la copie locale reste la référence.</p></div>';
  }

  /* ---------- 2. Échéancier unique (synchronise obligations, documents, entretien, créances) ---------- */
  function nextMaint(v) { return v.last && N(v.every) > 0 ? plus(v.last, N(v.every)) : ''; }
  function feed() {
    var s = S(), x = X(), o = [];
    x.oblig.forEach(function (v) { o.push({ d: v.next, t: v.label, src: 'Obligation' }); });
    arr(s.v3 && s.v3.compliance).forEach(function (v) { if (v.date) o.push({ d: String(v.date).slice(0, 10), t: v.label || 'Document', src: 'Document' }); });
    x.reg.entretien.forEach(function (v) { var n = nextMaint(v); if (n) o.push({ d: n, t: 'Entretien : ' + v.label, src: 'Entretien' }); });
    arr(s.invoices).forEach(function (iv) { var r = A.invoiceRemaining(iv); if (r > 0.5 && iv.ech) o.push({ d: String(iv.ech).slice(0, 10), t: 'Facture ' + iv.no + ' · ' + (iv.clientName || 'client') + ' · reste ' + C(r), src: 'Créance' }); });
    arr(window.MA32 && window.MA32.feeds).forEach(function (f) { try { arr(f()).forEach(function (v) { o.push(v); }); } catch (e) {} });
    return o.filter(function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(v.d || ''); }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  }
  function when(d) { var l = left(d); return l < 0 ? '<span class="neg">en retard de ' + (-l) + ' j</span>' : l === 0 ? '<b>aujourd’hui</b>' : 'dans ' + l + ' j'; }
  function tabEcheances() {
    var f = feed(), x = X();
    return '<div class="card"><h2>Échéancier unique</h2><p class="sub">Tout ce qui arrive, classé par date : obligations, documents, entretien et factures à encaisser.</p>' +
      (f.length ? f.slice(0, 40).map(function (v) { return row(E(v.t), E(v.src) + ' · ' + fr(v.d), when(v.d)); }).join('') : empty('Aucune échéance. Ajoutez une obligation ci-dessous.')) + '</div>' +
      '<div class="card"><h2>Mes obligations récurrentes</h2><p class="hint">Rappels personnels : confirmez chaque date auprès de l’administration. Ce n’est pas un avis juridique ou fiscal.</p>' +
      (x.oblig.length ? x.oblig.map(function (v) { return row(E(v.label), 'Prochaine : ' + fr(v.next) + ' · ' + (FREQ.filter(function (q) { return q[0] === v.freq; })[0] || ['', ''])[1] + (v.ref ? ' · ' + E(v.ref) : ''), btn('done-obl', v.id, 'Fait ✓') + btn('del-obl', v.id, '🗑')); }).join('') : empty('Aucune obligation.')) +
      '<div class="p32-btns">' + btn('add-obl', '', '+ Obligation') + btn('tpl-obl', '', 'Ajouter les modèles courants') + '</div></div>';
  }

  /* ---------- 3. Foyer : eau & énergie, fonds d'urgence ---------- */
  function tabFoyer() {
    var x = X(), m = td().slice(0, 7), pm = addM(td(), -1).slice(0, 7);
    var eau = x.reg.eau, byT = EAU.map(function (t) { var r = eau.filter(function (v) { return v.type === t[0]; }), c = sum(r, function (v) { return v.amount; }), q = sum(r, function (v) { return v.qty; }); return row(t[1], q > 0 ? 'Coût moyen : ' + C(c / q) + ' par unité' : '', '<b>' + C(c) + '</b>'); }).join('');
    var cm = sum(eau.filter(function (v) { return String(v.date).slice(0, 7) === m; }), function (v) { return v.amount; });
    var cp = sum(eau.filter(function (v) { return String(v.date).slice(0, 7) === pm; }), function (v) { return v.amount; });
    var ep = x.reg.epargne, bal = sum(ep, function (v) { return (v.type === 'retrait' ? -1 : 1) * N(v.amount); }), fix = sum(S().charges, function (v) { return v.amt; });
    return '<div class="card"><h2>Eau & énergie du foyer</h2><p class="sub">Notez chaque facture ou plein : le coût par unité révèle les dérives (fuite, groupe électrogène, tarif).</p><div class="p31-kpis">' + kpi('Ce mois', C(cm)) + kpi('Mois précédent', C(cp), cm > cp && cp > 0 ? 'neg' : '') + '</div>' + byT +
      eau.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8).map(function (v) { return row(E(v.label || 'Relevé'), fr(v.date) + (v.qty ? ' · ' + N(v.qty) + ' unité(s)' : ''), C(v.amount) + ' ' + btn('del-eau', v.id, '🗑')); }).join('') +
      '<div class="p32-btns">' + btn('add-eau', '', '+ Relevé') + '</div></div>' +
      '<div class="card"><h2>Fonds d’urgence</h2><p class="sub">Une réserve séparée de la caisse de la boutique, pour les imprévus (panne, maladie, cyclone).</p><div class="p31-kpis">' + kpi('Réserve', C(bal), bal < 0 ? 'neg' : '') + kpi('Couverture', fix > 0 ? (bal / fix).toFixed(1) + ' × charges fixes' : '—') + '</div>' +
      ep.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8).map(function (v) { return row(v.type === 'retrait' ? 'Retrait' : 'Versement', fr(v.date) + (v.note ? ' · ' + E(v.note) : ''), C(v.amount) + ' ' + btn('del-epa', v.id, '🗑')); }).join('') +
      '<div class="p32-btns">' + btn('add-epa', '', '+ Versement / retrait') + '</div></div>';
  }

  /* ---------- 4. Carnet d'entretien ---------- */
  function tabEntretien() {
    var l = X().reg.entretien.slice().sort(function (a, b) { return (nextMaint(a) || '9') < (nextMaint(b) || '9') ? -1 : 1; });
    return '<div class="card"><h2>Carnet d’entretien</h2><p class="sub">Pompe, groupe électrogène, moto, réfrigérateur, toiture : la prochaine date se calcule seule et alimente l’échéancier.</p>' +
      (l.length ? l.map(function (v) { var n = nextMaint(v); return row(E(v.label), 'Dernier : ' + fr(v.last) + ' · tous les ' + N(v.every) + ' j' + (v.cost ? ' · ' + C(v.cost) : ''), (n ? when(n) : '—') + ' ' + btn('done-ent', v.id, 'Fait aujourd’hui') + btn('del-ent', v.id, '🗑')); }).join('') : empty('Aucun équipement suivi.')) +
      '<div class="p32-btns">' + btn('add-ent', '', '+ Équipement') + '</div></div>';
  }

  /* ---------- 5. Plan cyclone & urgences ---------- */
  function tabCyclone() {
    var c = X().cyc, ok = c.filter(function (v) { return v.ok; }).length, p = c.length ? Math.round(ok / c.length * 100) : 0;
    return '<div class="card"><h2>Plan cyclone & urgences</h2><p class="sub">À préparer avant la saison cyclonique (en général de novembre à avril à Madagascar). Cochez au fur et à mesure.</p><div class="p31-kpis">' + kpi('Préparation', p + ' %', p < 50 ? 'neg' : '') + kpi('Faits', ok + ' / ' + c.length) + '</div>' +
      c.map(function (v) { return row((v.ok ? '✅ ' : '⬜ ') + E(v.t), '', btn('tog-cyc', v.id, v.ok ? 'Annuler' : 'Fait') + btn('del-cyc', v.id, '🗑')); }).join('') +
      '<div class="p32-btns">' + btn('add-cyc', '', '+ Point') + btn('rst-cyc', '', 'Tout décocher') + '</div></div>';
  }

  /* ---------- 6. Dossier pour l'expert-comptable (non certifié par le logiciel) ---------- */
  function sha(t) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('indisponible (contexte non sécurisé)');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  function save(name, text, type) { var a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: type })); a.href = u; a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1500); }
  function figures(y) {
    var s = S(), inv = arr(s.invoices).filter(function (v) { return String(v.date || '').slice(0, 4) === y; });
    var ex = arr(s.expenses).filter(function (v) { return String(v.date || '').slice(0, 4) === y; });
    var d = { inv: inv, n: inv.length, total: sum(inv, function (v) { return v.total; }), paid: sum(inv, function (v) { return v.paid; }), rest: sum(inv, function (v) { return A.invoiceRemaining(v); }), dep: sum(ex, function (v) { return v.amt != null ? v.amt : v.amount; }), fix: sum(s.charges, function (v) { return v.amt; }) };
    d.res = d.paid - d.dep;
    return d;
  }
  function report(y) {
    var d = figures(y), nm = (S().inv && S().inv.name) || 'Marketing Automatique';
    sha(JSON.stringify({ y: y, t: d.total, p: d.paid, r: d.rest, e: d.dep, f: d.fix, i: d.inv.map(function (v) { return [v.no, v.date, v.total, v.paid]; }) })).then(function (h) {
      var tr = function (l, v) { return '<tr><td>' + l + '</td><td>' + C(v) + '</td></tr>'; };
      var html = '<!doctype html><meta charset="utf-8"><title>Dossier comptable ' + y + '</title><style>body{font:14px/1.5 system-ui,Arial;max-width:760px;margin:24px auto;padding:0 16px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #bbb;padding:6px 8px;text-align:left}td:last-child{text-align:right}.n{border:2px solid #b45309;background:#fffbeb;padding:10px;margin:12px 0}.v{display:flex;gap:16px;margin-top:28px}.v div{flex:1;border-top:1px solid #333;padding-top:6px;min-height:64px}code{word-break:break-all;font-size:11px}</style>' +
        '<h1>Dossier de travail pour l’expert-comptable — ' + y + '</h1><p><b>' + E(nm) + '</b> · édité le ' + fr(td()) + ' par Marketing Automatique V3.2.4</p>' +
        '<div class="n"><b>Document non certifié.</b> Ces chiffres viennent des saisies du logiciel ; ils doivent être contrôlés et validés par un expert-comptable avant tout usage officiel.</div>' +
        '<table><tr><th>Activité commerciale</th><th>Montant</th></tr>' + tr('Factures émises (' + d.n + ')', d.total) + tr('Encaissé', d.paid) + tr('Reste à encaisser', d.rest) + tr('Dépenses enregistrées', d.dep) + tr('Résultat indicatif (encaissé − dépenses)', d.res) + tr('Charges fixes enregistrées', d.fix) + '</table>' +
        '<p>Empreinte d’intégrité SHA-256 des chiffres ci-dessus : <code>' + h + '</code></p>' +
        '<div class="v"><div>Établi par :</div><div>Contrôlé et validé par l’expert-comptable :<br>Date et cachet :</div></div>';
      save('dossier-comptable-' + y + '-V3.2.4.html', html, 'text/html;charset=utf-8');
      notify('Dossier téléchargé : ouvrez-le puis « Imprimer › Enregistrer en PDF ».');
    });
  }
  function csvInvoices(y) {
    var q = function (v) { var t = String(v == null ? '' : v).replace(/"/g, '""'); return /[";\n\r]/.test(t) ? '"' + t + '"' : t; };
    var l = ['Numéro;Date;Client;Total;Payé;Reste;Échéance'].concat(figures(y).inv.map(function (v) { return [v.no, String(v.date || '').slice(0, 10), v.clientName, N(v.total), N(v.paid), A.invoiceRemaining(v), String(v.ech || '').slice(0, 10)].map(q).join(';'); }));
    save('journal-factures-' + y + '-V3.2.4.csv', '\ufeff' + l.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function tabComptable() {
    var y = td().slice(0, 4), p = String(N(y) - 1), d = figures(y);
    return '<div class="card"><h2>Dossier pour l’expert-comptable</h2><p class="sub">Le logiciel ne peut pas certifier des comptes. Il prépare un dossier propre, daté, avec une empreinte SHA-256 et un bloc de validation à faire signer.</p><div class="p31-kpis">' + kpi('Facturé ' + y, C(d.total)) + kpi('Encaissé', C(d.paid)) + kpi('Reste', C(d.rest), d.rest > 0 ? 'neg' : '') + '</div>' +
      '<div class="p32-btns">' + btn('rep', y, 'Dossier ' + y) + btn('rep', p, 'Dossier ' + p) + btn('csv', y, 'Factures ' + y + ' (CSV)') + btn('csv', p, 'Factures ' + p + ' (CSV)') + '</div></div>';
  }

  /* ---------- Vue, menu, carte d'accueil ---------- */
  var TABS = [['continuite', 'Continuité', tabContinuite], ['echeances', 'Échéancier', tabEcheances], ['foyer', 'Eau & épargne', tabFoyer], ['entretien', 'Entretien', tabEntretien], ['cyclone', 'Cyclone', tabCyclone], ['comptable', 'Dossier comptable', tabComptable]];
  function view() {
    var t = X().tab || 'continuite', cur = TABS.filter(function (a) { return a[0] === t; })[0] || TABS[0];
    return '<div class="card"><h2>Continuité & projets du quotidien</h2><p class="sub">V3.2.4 : le logiciel reste utilisable sans réseau, rappelle vos échéances et prépare vos documents.</p><div class="p32-tabs">' +
      TABS.map(function (a) { return '<button type="button" class="mini' + (a[0] === cur[0] ? ' on' : '') + '" data-p32tab="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div></div>' + cur[2]();
  }
  function homeCard() {
    var f = feed(), c = X().cyc, ok = c.filter(function (v) { return v.ok; }).length;
    var late = f.filter(function (v) { return left(v.d) < 0; }).length, wk = f.filter(function (v) { var l = left(v.d); return l >= 0 && l <= 7; }).length;
    return '<div class="card p31-home"><div class="p31-head"><div><div class="p31-eyebrow">CONTINUITÉ · V3.2.4</div><b>Échéances, hors ligne, foyer, entretien, cyclone</b></div><button type="button" class="mini" data-p32go="echeances">Ouvrir</button></div><div class="p31-kpis">' +
      kpi('En retard', late, late ? 'neg' : '') + kpi('Sous 7 jours', wk) + kpi('Cyclone prêt', c.length ? Math.round(ok / c.length * 100) + ' %' : '—') + kpi('Envois cloud en attente', pending()) + '</div></div>';
  }
  function css() {
    if (document.getElementById('ma-p32-css')) return;
    var s = document.createElement('style'); s.id = 'ma-p32-css';
    s.textContent = '.p32-tabs,.p32-btns{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.p32-tabs .mini.on{background:var(--acc,#2563eb);color:#fff}.p32-row{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-top:1px solid rgba(128,128,128,.25)}.p32-row>div:last-child{text-align:right;flex-shrink:0}.p32-row small{display:block;opacity:.75}.p32-adv{border-left:4px solid #b45309;padding:6px 10px;margin:8px 0;background:rgba(180,83,9,.08)}';
    document.head.appendChild(s);
  }
  function menu() {
    var m = document.getElementById('menu');
    if (!m || m.querySelector('[data-g="v32"]')) return;
    var a = document.createElement('a'); a.setAttribute('data-g', 'v32'); a.setAttribute('role', 'menuitem');
    a.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>Continuité &amp; projets';
    var u = m.querySelector('[data-g="univers"]');
    if (u && u.nextSibling) m.insertBefore(a, u.nextSibling); else m.appendChild(a);
  }
  function brand() {
    try {
      document.documentElement.setAttribute('data-app-version', '3.2.1');
      var m = document.querySelector('meta[name="app-version"]'); if (m) m.setAttribute('content', '3.2.1');
      document.title = 'Marketing Automatique · V3.2.4 · Horizon';
      var d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', 'Marketing Automatique V3.2.4 Horizon : commerce, finances, projets du quotidien, documents, agriculture et apprentissage réunis dans une seule application.');
      var t = document.getElementById('verTag'); if (t) t.textContent = 'V3.2.4 · Horizon';
    } catch (e) {}
  }

  /* ---------- Actions ---------- */
  function byId(l, id) { return arr(l).filter(function (v) { return v.id === id; })[0]; }
  function drop(l, id, msg) { sure(msg).then(function (ok) { if (!ok) return; var i = l.findIndex(function (v) { return v.id === id; }); if (i >= 0) { l.splice(i, 1); sr(); } }); }
  var ACT = {
    diag: function () { diag().then(function () { A.render(); }); },
    sdk: function () { notify('Chargement de la bibliothèque cloud…'); sdk().then(function (s) { notify('Bibliothèque cloud prête (' + s + ').'); A.render(); }, function () { notify('Cloud indisponible : vos données restent sur cet appareil. Réessayez avec Internet.'); }); },
    persist: function () { if (!(navigator.storage && navigator.storage.persist)) return notify('Non pris en charge par ce navigateur.'); navigator.storage.persist().then(function (v) { D.persist = v; notify(v ? 'Stockage durable accordé.' : 'Refusé par le navigateur : gardez une sauvegarde JSON chaque semaine.'); A.render(); }); },
    'add-obl': function () { form('Nouvelle obligation', [{ label: 'Libellé', value: '', ph: 'Ex. renouvellement de licence' }, { label: 'Rythme', type: 'select', options: FREQ, value: 'y' }, { label: 'Prochaine échéance', type: 'date', value: plus(td(), 30) }, { label: 'Organisme / référence', value: '' }], 'Confirmez la date auprès de l’administration.', function (v) { var l = clean(v[0], 120); if (!l) return; X().oblig.push({ id: uid(), label: l, freq: v[1] || 'y', next: v[2] || plus(td(), 30), ref: clean(v[3], 100), hist: [] }); sr(); }); },
    'tpl-obl': function () { var x = X(); TPL.forEach(function (t) { if (!x.oblig.some(function (v) { return v.label === t[0]; })) x.oblig.push({ id: uid(), label: t[0], freq: t[1], next: plus(td(), 30), ref: '', hist: [] }); }); sr(); },
    'done-obl': function (id) { var x = X(), v = byId(x.oblig, id); if (!v) return; v.hist = arr(v.hist).concat(td()).slice(-24); if (v.freq === 'once') x.oblig = x.oblig.filter(function (q) { return q.id !== id; }); else v.next = addM(v.next > td() ? v.next : td(), v.freq === 'm' ? 1 : v.freq === 'q' ? 3 : 12); sr(); },
    'del-obl': function (id) { drop(X().oblig, id, 'Supprimer cette obligation ?'); },
    'add-eau': function () { form('Relevé eau / énergie', [{ label: 'Type', type: 'select', options: EAU, value: 'eau' }, { label: 'Libellé', value: '', ph: 'Ex. facture du mois' }, { label: 'Montant (Ar)', type: 'number', value: '' }, { label: 'Quantité consommée', type: 'number', value: '' }, { label: 'Date', type: 'date', value: td() }], '', function (v) { X().reg.eau.push({ id: uid(), type: v[0] || 'eau', label: clean(v[1], 80), amount: N(v[2]), qty: N(v[3]), date: v[4] || td() }); sr(); }); },
    'del-eau': function (id) { drop(X().reg.eau, id, 'Supprimer ce relevé ?'); },
    'add-epa': function () { form('Fonds d’urgence', [{ label: 'Opération', type: 'select', options: [['versement', 'Versement'], ['retrait', 'Retrait']], value: 'versement' }, { label: 'Montant (Ar)', type: 'number', value: '' }, { label: 'Date', type: 'date', value: td() }, { label: 'Note', value: '' }], '', function (v) { if (!(N(v[1]) > 0)) return; X().reg.epargne.push({ id: uid(), type: v[0] || 'versement', amount: N(v[1]), date: v[2] || td(), note: clean(v[3], 120) }); sr(); }); },
    'del-epa': function (id) { drop(X().reg.epargne, id, 'Supprimer cette opération ?'); },
    'add-ent': function () { form('Nouvel équipement', [{ label: 'Équipement', value: '', ph: 'Ex. pompe à eau' }, { label: 'Dernier entretien', type: 'date', value: td() }, { label: 'Tous les (jours)', type: 'number', value: '90' }, { label: 'Coût habituel (Ar)', type: 'number', value: '' }], '', function (v) { var l = clean(v[0], 80); if (!l) return; X().reg.entretien.push({ id: uid(), label: l, last: v[1] || td(), every: N(v[2]) || 90, cost: N(v[3]) }); sr(); }); },
    'done-ent': function (id) { var v = byId(X().reg.entretien, id); if (v) { v.last = td(); sr(); } },
    'del-ent': function (id) { drop(X().reg.entretien, id, 'Supprimer cet équipement ?'); },
    'add-cyc': function () { form('Nouveau point', [{ label: 'Point à préparer', value: '' }], '', function (v) { var t = clean(v[0], 140); if (t) { X().cyc.push({ id: uid(), t: t, ok: false }); sr(); } }); },
    'tog-cyc': function (id) { var v = byId(X().cyc, id); if (v) { v.ok = !v.ok; sr(); } },
    'del-cyc': function (id) { drop(X().cyc, id, 'Supprimer ce point ?'); },
    'rst-cyc': function () { X().cyc.forEach(function (v) { v.ok = false; }); sr(); },
    rep: function (y) { report(y); },
    csv: function (y) { csvInvoices(y); }
  };
  function go(tab) { var s = S(); X().tab = tab || 'continuite'; s.view = 'v32'; s.pid = null; sr(); window.scrollTo(0, 0); }

  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var sb = t.closest('[data-sbact]');
    if (sb && !has() && ['clear-config', 'logout'].indexOf(sb.dataset.sbact) < 0) {
      e.stopImmediatePropagation(); e.preventDefault();
      notify('Chargement de la bibliothèque cloud…');
      sdk().then(function () { sb.click(); }, function () { notify('Cloud indisponible : vos données restent enregistrées sur cet appareil. Réessayez avec Internet.'); });
      return;
    }
    var tb = t.closest('[data-p32tab]'); if (tb) { e.preventDefault(); X().tab = tb.dataset.p32tab; sr(); return; }
    var g = t.closest('[data-p32go]'); if (g) { e.preventDefault(); go(g.dataset.p32go); return; }
    var b = t.closest('[data-p32a]'); if (b && ACT[b.dataset.p32a]) { e.preventDefault(); ACT[b.dataset.p32a](b.dataset.id); }
  }, true);

  window.addEventListener('online', function () {
    sdk().catch(function () {});
    var n = pending();
    if (n) notify('Internet est revenu : ' + n + ' envoi(s) cloud en attente. Ouvrez Paramètres › Entreprises & synchronisation › Envoyer.');
  });
  window.addEventListener('load', function () { setTimeout(function () { sdk().catch(function () {}); diag(); }, 1500); });

  window.MA32 = { tabs: TABS, X: X, feeds: [], act: ACT, u: { td: td, plus: plus, left: left, fr: fr, sum: sum, kpi: kpi, btn: btn, row: row, kv: kv, when: when, form: form, sr: sr, drop: drop, byId: byId, sdk: sdk, has: has, SDKS: SDKS, figures: figures, sha: sha } };

  function init() {
    if (window.__MA_P32) return;
    if (typeof VIEWS === 'undefined' || typeof TITLES === 'undefined') { setTimeout(init, 120); return; }
    window.__MA_P32 = true;
    X(); css();
    VIEWS.v32 = view; TITLES.v32 = 'Continuité & projets';
    try { if (typeof TITLES_V31 !== 'undefined' && TITLES_V31) TITLES_V31.v32 = 'Continuité & projets'; } catch (e) {}
    if (A.addHomeCard) A.addHomeCard(homeCard);
    menu(); setTimeout(menu, 1300);
    setTimeout(brand, 1500); setTimeout(brand, 3500);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (v) { D.persist = v; }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
