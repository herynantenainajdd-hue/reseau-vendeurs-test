/* Marketing Automatique — V3.2.4 révision 3 « Horizon ».
   Internet (lorsqu’il est disponible et autorisé) aide à maintenir le logiciel à jour dans la durée :
   - bibliothèque Supabase mémorisée sur l'appareil (plus de dépendance au CDN après le 1er chargement) ;
   - envoi cloud automatique des modifications (après un premier envoi ou une première récupération manuelle) ;
   - vérification des mises à jour (version.json) et des règles/modèles (regles.json, adresse modifiable) ;
   - archives figées des chiffres annuels (empreinte SHA-256) pour n'importe quelle année ;
   - 3 projets : contrats/abonnements/garanties, prêts et dettes entre proches, concours et examens.
   Données dans S.v32 (sauvegarde JSON et synchronisation existantes). Aucune table, aucune migration. */
(function () {
  'use strict';
  var M = window.MA32, A = window.__MA_V553_API;
  if (!M || !A) return;
  var u = M.u, X = M.X, N = A.num, E = A.esc, arr = A.arr, C = A.money, uid = A.uid, clean = A.clean, notify = A.notify;
  var td = u.td, fr = u.fr, kpi = u.kpi, btn = u.btn, row = u.row, sr = u.sr, kv = u.kv, REV = 3;
  function g(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function st(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function J(k) { try { return JSON.parse(g(k, 'null')); } catch (e) { return null; } }

  /* ---- 1. Bibliothèque cloud mémorisée ---- */
  var SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js', SK = 'mkt-sdk-v1', HAVE = false;
  function mount() {
    if (!window.caches || HAVE) return;
    caches.open(SK).then(function (c) { return c.match('sdk'); }).then(function (r) { return r && r.text(); }).then(function (t) {
      if (t && /createClient/.test(t) && !HAVE) { HAVE = true; u.SDKS.splice(1, 0, URL.createObjectURL(new Blob([t], { type: 'text/javascript' }))); }
    }).catch(function () {});
  }
  function keep() {
    if (!navigator.onLine || !window.caches || !window.fetch) return;
    if (HAVE && Date.now() - N(g('mkt_v32_sdkat', '0')) < 6048e5) return;
    fetch(SDK_URL, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      if (t.length < 5e4 || !/createClient/.test(t)) return;
      return caches.open(SK).then(function (c) { return c.put('sdk', new Response(t, { headers: { 'Content-Type': 'text/javascript' } })); }).then(function () { st('mkt_v32_sdkat', String(Date.now())); mount(); });
    }).catch(function () {});
  }

  /* ---- 2. Envoi cloud automatique (détection exacte des modifications) ---- */
  var LH = g('mkt_v32_lh', ''), BO = 0, busy = false;
  function hs(t) { var h = 5381, i = t.length; while (i) h = (h * 33) ^ t.charCodeAt(--i); return (h >>> 0).toString(36) + '.' + t.length; }
  function on() { return g('mkt_v32_auto', '1') !== '0'; }
  function hook() {
    if (typeof v31SbSaveState !== 'function' || v31SbSaveState.__p32) return;
    var o = v31SbSaveState;
    v31SbSaveState = function (p) { var r = o.apply(this, arguments); try { if (p && (p.lastAction === 'push' || p.lastAction === 'pull')) { LH = hs(snapshot()); st('mkt_v32_lh', LH); } } catch (e) {} return r; };
    v31SbSaveState.__p32 = 1;
  }
  function tick() {
    if (!on() || busy || !navigator.onLine || Date.now() < BO || typeof v31SbAction !== 'function' || typeof snapshot !== 'function') return;
    try { var c = v31SbCfg(); if (!c || !c.url || !c.key || !A.ready()) return; } catch (e) { return; }
    if (!LH || hs(snapshot()) === LH) return;
    busy = true;
    u.sdk().then(function () { return v31SbClient().auth.getSession(); }).then(function (r) {
      if (!r || !r.data || !r.data.session) throw 0;
      var before = LH;
      return Promise.resolve(v31SbAction('push')).then(function () { if (LH === before) BO = Date.now() + 36e5; else st('mkt_v32_la', String(Date.now())); });
    }).catch(function () { BO = Date.now() + 36e5; }).then(function () { busy = false; });
  }

  /* ---- 3. Mises à jour et règles en ligne ---- */
  var RU = 'mkt_v32_rulesurl';
  function check(manual) {
    if (!navigator.onLine) { if (manual) notify('Hors ligne : vérification impossible.'); return Promise.resolve(); }
    if (!manual && g('mkt_v32_chk', '') === td()) return Promise.resolve();
    st('mkt_v32_chk', td());
    var a = fetch('./version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) return;
      st('mkt_v32_upd', JSON.stringify({ rev: N(j.revision), v: String(j.version || '').slice(0, 12), at: td() }));
      if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); });
      if (N(j.revision) > REV) notify('Mise à jour disponible : rechargez la page pour l’appliquer.'); else if (manual) notify('Le logiciel est à jour.');
    }).catch(function () {});
    var b = fetch(g(RU, '') || './regles.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) return;
      var m = arr(j.modeles).filter(function (v) { return v && typeof v.label === 'string' && /^(once|m|q|y)$/.test(v.freq); }).slice(0, 40).map(function (v) { return { label: clean(v.label, 120), freq: v.freq, note: clean(v.note || '', 200) }; });
      var c = arr(j.cyclone).filter(function (v) { return typeof v === 'string'; }).slice(0, 40).map(function (v) { return clean(v, 140); });
      st('mkt_v32_rules', JSON.stringify({ v: String(j.version || ''), at: td(), m: m, c: c }));
      var x = X(), add = 0;
      c.forEach(function (t) { if (t && !x.cyc.some(function (q) { return q.t === t; })) { x.cyc.push({ id: uid(), t: t, ok: false }); add++; } });
      if (add) A.save();
    }).catch(function () {});
    return Promise.all([a, b]).then(function () { if (manual) A.render(); });
  }
  var oldTpl = M.act['tpl-obl'];
  M.act['tpl-obl'] = function () {
    var r = J('mkt_v32_rules');
    if (!(r && r.m && r.m.length)) return oldTpl();
    var x = X();
    r.m.forEach(function (t) { if (!x.oblig.some(function (v) { return v.label === t.label; })) x.oblig.push({ id: uid(), label: t.label, freq: t.freq, next: u.plus(td(), 30), ref: t.note, hist: [] }); });
    sr();
  };

  /* ---- Carte « Continuité renforcée » (onglet Continuité) ---- */
  var EST = null;
  function est() { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { EST = e; }).catch(function () {}); }
  function lsz() { var n = 0; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) {} return n; }
  function mb(b) { return (b / 1048576).toFixed(1) + ' Mo'; }
  function cardIllimite() {
    var z = lsz(), up = J('mkt_v32_upd'), ru = J('mkt_v32_rules'), la = N(g('mkt_v32_la', '0'));
    return '<div class="card"><h2>Continuité renforcée</h2><p class="sub">Le logiciel reste exploitable localement ; la connexion interne facilite la reprise cloud, les mises à jour et les règles. Les quotas Internet, du navigateur, de l’hébergement et de Supabase restent applicables : aucun service externe ne peut être déclaré illimité.</p>' +
      kv('Envoi cloud automatique', on() ? 'ok' : 'warn', on() ? 'activé (toutes les 5 min, si Internet et modifications)' : 'désactivé') +
      kv('Dernier envoi automatique', la ? 'ok' : 'warn', la ? new Date(la).toLocaleString('fr-FR') : 'aucun — faites d’abord un envoi manuel') +
      kv('Bibliothèque cloud mémorisée', HAVE ? 'ok' : 'warn', HAVE ? 'oui, utilisable sans CDN' : 'pas encore (dès qu’Internet est là)') +
      kv('Version installée', up && up.rev > REV ? 'warn' : 'ok', 'V3.2.4 révision ' + REV + (up ? (up.rev > REV ? ' — mise à jour disponible' : ' — à jour') + ' (vérifié le ' + fr(up.at) + ')' : '')) +
      kv('Règles et modèles', ru ? 'ok' : 'warn', ru ? 'version ' + E(ru.v) + ' du ' + fr(ru.at) : 'copie intégrée') +
      kv('Données dans localStorage', z > 3.5 * 1048576 ? 'bad' : 'ok', mb(z) + ' (ce compteur ne mesure pas IndexedDB ni le quota total du navigateur)' + (z > 3.5 * 1048576 ? ' — exportez une sauvegarde et nettoyez les éléments inutiles' : '')) +
      (EST && EST.quota ? kv('Stockage navigateur estimé', 'ok', mb(EST.usage || 0) + ' utilisés sur ' + mb(EST.quota) + ' · estimation variable selon le navigateur') : '') + '<p class="hint">La sauvegarde IndexedDB de secours est distincte du compteur localStorage. Faites régulièrement une sauvegarde JSON, conservez-en une copie hors de l’appareil et vérifiez vos restaurations.</p>' +
      '<div class="p32-btns">' + btn('auto', '', on() ? 'Désactiver l’envoi auto' : 'Activer l’envoi auto') + btn('chk', '', 'Vérifier les mises à jour') + btn('reload', '', 'Recharger') + btn('rules-url', '', 'Adresse des règles') + '</div></div>';
  }
  M.act.auto = function () { st('mkt_v32_auto', on() ? '0' : '1'); sr(); };
  M.act.chk = function () { check(true); };
  M.act.reload = function () { location.reload(); };
  M.act['rules-url'] = function () {
    u.form('Adresse des règles', [{ label: 'Fichier regles.json (https://…)', value: g(RU, '') }], 'Laissez vide pour la copie livrée avec le logiciel. Le site doit autoriser la lecture (CORS).', function (v) {
      var a = String(v[0] || '').trim();
      if (a && !/^https:\/\//.test(a)) return notify('Adresse https obligatoire.');
      st(RU, a); check(true);
    });
  };
  var t0 = M.tabs[0], o0 = t0[2]; t0[2] = function () { return o0() + cardIllimite(); };

  /* ---- 4. Dossier comptable : toute année + archives figées ---- */
  function AR() { var x = X(); if (!Array.isArray(x.arch)) x.arch = []; return x.arch; }
  function yrs() { var y = {}; y[td().slice(0, 4)] = 1; arr(A.state().invoices).forEach(function (v) { var q = String(v.date || '').slice(0, 4); if (/^\d{4}$/.test(q)) y[q] = 1; }); AR().forEach(function (v) { y[v.y] = 1; }); return Object.keys(y).sort().reverse(); }
  function dg(y) { var d = u.figures(y); return u.sha(JSON.stringify({ y: y, t: d.total, p: d.paid, r: d.rest, e: d.dep, f: d.fix, i: d.inv.map(function (v) { return [v.no, v.date, v.total, v.paid]; }) })); }
  function tabCompta() {
    var x = X(), ys = yrs(), y = x.cy && ys.indexOf(x.cy) >= 0 ? x.cy : td().slice(0, 4), d = u.figures(y), ar = AR();
    return '<div class="card"><h2>Dossier pour l’expert-comptable</h2><p class="sub">Choisissez l’année. Le logiciel prépare le dossier et peut figer les chiffres avec leur empreinte ; seul un expert-comptable peut certifier.</p><div class="p32-tabs">' +
      ys.map(function (q) { return '<button type="button" class="mini' + (q === y ? ' on' : '') + '" data-p32a="cy" data-id="' + q + '">' + q + '</button>'; }).join('') + '</div><div class="p31-kpis">' + kpi('Facturé', C(d.total)) + kpi('Encaissé', C(d.paid)) + kpi('Reste', C(d.rest), d.rest > 0 ? 'neg' : '') + '</div>' +
      '<div class="p32-btns">' + btn('rep', y, 'Dossier ' + y) + btn('csv', y, 'Factures (CSV)') + btn('arch', y, 'Figer ces chiffres') + '</div></div>' +
      '<div class="card"><h2>Archives figées</h2><p class="hint">Une archive garde les chiffres et leur empreinte dans votre sauvegarde. « Vérifier » dit si quelque chose a changé depuis.</p>' +
      (ar.length ? ar.slice().reverse().map(function (a) { return row('Année ' + E(a.y) + ' · ' + C(a.paid) + ' encaissé', 'Figé le ' + fr(a.at) + ' · ' + E(String(a.h).slice(0, 16)) + '…', btn('chk-arch', a.id, 'Vérifier') + btn('del-arch', a.id, '🗑')); }).join('') : '<div class="p31-empty">Aucune archive.</div>') + '</div>';
  }
  M.tabs.forEach(function (t) { if (t[0] === 'comptable') t[2] = tabCompta; });
  M.act.cy = function (y) { X().cy = y; sr(); };
  M.act.arch = function (y) { dg(y).then(function (h) { var d = u.figures(y); AR().push({ id: uid(), y: y, at: td(), h: h, n: d.n, total: d.total, paid: d.paid, dep: d.dep }); sr(); notify('Chiffres ' + y + ' figés.'); }); };
  M.act['chk-arch'] = function (id) { var a = u.byId(AR(), id); if (!a) return; dg(a.y).then(function (h) { notify(h === a.h ? 'Identique à l’archive du ' + fr(a.at) + '.' : 'Les chiffres de ' + a.y + ' ont changé depuis le ' + fr(a.at) + ' (facture, paiement ou dépense modifié).'); }); };
  M.act['del-arch'] = function (id) { u.drop(AR(), id, 'Supprimer cette archive ?'); };

  /* ---- 5. Trois nouveaux projets ---- */
  function RG(k) { var x = X(); if (!Array.isArray(x.reg[k])) x.reg[k] = []; return x.reg[k]; }
  var REGS = [
    { k: 'abo', t: 'Contrats, abonnements & garanties', s: 'Internet, assurance, licence, garantie d’un équipement : la date de fin alimente l’échéancier.',
      f: [{ label: 'Type', type: 'select', options: [['abo', 'Abonnement'], ['ctr', 'Contrat'], ['gar', 'Garantie']], value: 'abo' }, { label: 'Libellé', value: '' }, { label: 'Coût par mois (Ar), 0 pour une garantie', type: 'number', value: '' }, { label: 'Date de fin ou de renouvellement', type: 'date', value: '' }],
      m: function (v) { return { type: v[0] || 'abo', label: clean(v[1], 80), amount: N(v[2]), date: v[3] || '' }; },
      line: function (v) { return [E(v.label), ({ abo: 'Abonnement', ctr: 'Contrat', gar: 'Garantie' }[v.type] || '') + (v.amount ? ' · ' + C(v.amount) + ' / mois' : ''), v.date]; },
      kp: function (l) { return kpi('Coût mensuel', C(u.sum(l, function (v) { return v.type === 'gar' ? 0 : v.amount; }))); },
      ft: function (v) { return 'Fin : ' + v.label; }, src: 'Contrat' },
    { k: 'pret', t: 'Prêts & dettes entre proches', s: 'Qui vous doit, à qui vous devez : montants et échéances suivis au même endroit.',
      f: [{ label: 'Sens', type: 'select', options: [['du', 'On me doit'], ['doit', 'Je dois']], value: 'du' }, { label: 'Personne', value: '' }, { label: 'Montant (Ar)', type: 'number', value: '' }, { label: 'Échéance', type: 'date', value: '' }],
      m: function (v) { return { type: v[0] || 'du', label: clean(v[1], 80), amount: N(v[2]), date: v[3] || '' }; },
      line: function (v) { return [E(v.label), (v.type === 'doit' ? 'Je dois ' : 'On me doit ') + C(v.amount), v.date]; },
      kp: function (l) { var n = u.sum(l, function (v) { return (v.type === 'doit' ? -1 : 1) * v.amount; }); return kpi('Solde net', C(n), n < 0 ? 'neg' : ''); },
      ft: function (v) { return (v.type === 'doit' ? 'À rembourser : ' : 'À recevoir : ') + v.label + ' · ' + C(v.amount); }, src: 'Prêt' },
    { k: 'conc', t: 'Concours & examens', s: 'Date de l’épreuve, heures de révision visées et faites : la préparation devient mesurable.',
      f: [{ label: 'Concours ou examen', value: '' }, { label: 'Date de l’épreuve', type: 'date', value: '' }, { label: 'Heures de révision visées', type: 'number', value: '' }, { label: 'Heures déjà faites', type: 'number', value: '0' }],
      m: function (v) { return { label: clean(v[0], 80), date: v[1] || '', target: N(v[2]), done: N(v[3]) }; },
      line: function (v) { return [E(v.label), 'Révision ' + N(v.done) + ' / ' + N(v.target) + ' h' + (v.target > 0 ? ' (' + Math.min(100, Math.round(N(v.done) / v.target * 100)) + ' %)' : ''), v.date]; },
      kp: function (l) { var n = l.filter(function (v) { return v.date && u.left(v.date) >= 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0]; return kpi('Prochaine épreuve', n ? 'dans ' + u.left(n.date) + ' j' : '—'); },
      ft: function (v) { return 'Épreuve : ' + v.label; }, src: 'Concours' }
  ];
  function reg(k) { return REGS.filter(function (r) { return r.k === k; })[0]; }
  function tabPlus() {
    return REGS.map(function (r) {
      var l = RG(r.k);
      return '<div class="card"><h2>' + r.t + '</h2><p class="sub">' + r.s + '</p>' + (l.length ? '<div class="p31-kpis">' + r.kp(l) + '</div>' : '') +
        (l.length ? l.map(function (v) { var q = r.line(v); return row(q[0], q[1] + (q[2] ? ' · ' + fr(q[2]) : ''), (q[2] ? u.when(q[2]) + ' ' : '') + (r.k === 'conc' ? btn('g-h', v.id, '+1 h') : '') + btn('g-del', v.id + '|' + r.k, '🗑')); }).join('') : '<div class="p31-empty">Rien pour l’instant.</div>') +
        '<div class="p32-btns">' + btn('g-add', r.k, '+ Ajouter') + '</div></div>';
    }).join('');
  }
  M.tabs.splice(M.tabs.length - 1, 0, ['plus', 'Autres projets', tabPlus]);
  M.act['g-add'] = function (k) { var r = reg(k); u.form('Nouveau · ' + r.t, r.f, '', function (v) { var m = r.m(v); if (!m.label) return; m.id = uid(); RG(k).push(m); sr(); }); };
  M.act['g-del'] = function (id) { var p = id.split('|'); u.drop(RG(p[1]), p[0], 'Supprimer cet élément ?'); };
  M.act['g-h'] = function (id) { var v = u.byId(RG('conc'), id); if (v) { v.done = N(v.done) + 1; sr(); } };
  M.feeds.push(function () { var o = []; REGS.forEach(function (r) { RG(r.k).forEach(function (v) { if (v.date) o.push({ d: v.date, t: r.ft(v), src: r.src }); }); }); return o; });

  /* ---- Démarrage ---- */
  M.tick = tick;
  mount(); hook();
  window.addEventListener('online', function () { hook(); keep(); tick(); check(false); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  setInterval(tick, 3e5);
  window.addEventListener('load', function () { setTimeout(function () { hook(); mount(); keep(); est(); check(false); }, 3000); });
})();
