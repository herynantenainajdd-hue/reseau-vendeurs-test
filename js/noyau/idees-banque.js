/* ======================================================================
   IDEES-BANQUE DEV-83 — Visualiseur partagé des 600 idées (N1/N2/N3/N4)
   - Source locale instantanée (idees-banque-data.js) + synchronisation Supabase
     via RPC ideas_list (migration 064).
   - Bouton flottant, filtres par logiciel/catégorie/priorité, recherche,
     mise à jour du statut (RPC ideas_set_status pour les membres).
   - Aucune dépendance, aucun appel réseau bloquant.
   ====================================================================== */
(function () {
  'use strict';
  if (window.__IDEES_BANQUE__) return;
  window.__IDEES_BANQUE__ = true;

  var I18N = {
    fr: { title: 'Banque d’idées', sub: '600 idées synchronisées · N°1 · N°2 · N°3 · N°4', all: 'Tous', search: 'Rechercher une idée…', cat: 'Catégorie', prio: 'Priorité', status: 'Statut', high: 'Haute', mid: 'Moyenne', low: 'Basse', empty: 'Aucune idée ne correspond.', source: 'Source :', local: 'hors ligne (données intégrées)', cloud: 'Supabase synchronisé', close: 'Fermer', count: 'idée(s)', road: 'Feuille de route' },
    mg: { title: 'Tahiry hevitra', sub: 'Hevi-javatra 600 mirindra · N°1 · N°2 · N°3 · N°4', all: 'Rehetra', search: 'Mitady hevitra…', cat: 'Sokajy', prio: 'Laharam-pahamehana', status: 'Sata', high: 'Avo', mid: 'Antonony', low: 'Iva', empty: 'Tsy misy hevitra mifanaraka.', source: 'Loharano :', local: 'tsisy Internet (ao anatiny)', cloud: 'Supabase mirindra', close: 'Akatona', count: 'hevitra', road: 'Lalana fandrosoana' },
    en: { title: 'Ideas Bank', sub: '600 synchronized ideas · #1 · #2 · #3 · #4', all: 'All', search: 'Search an idea…', cat: 'Category', prio: 'Priority', status: 'Status', high: 'High', mid: 'Medium', low: 'Low', empty: 'No idea matches.', source: 'Source:', local: 'offline (built-in data)', cloud: 'Supabase synced', close: 'Close', count: 'idea(s)', road: 'Roadmap' }
  };
  function lang() {
    var l = (document.documentElement.getAttribute('data-langue') || localStorage.getItem('n4_lang') || localStorage.getItem('socle_dev31_lang') || 'fr');
    return I18N[l] ? l : 'fr';
  }
  function t(k) { return (I18N[lang()] && I18N[lang()][k]) || I18N.fr[k] || k; }

  var STATE = { app: 'ALL', cat: 'ALL', prio: 'ALL', q: '', items: (window.IDEES_BANQUE || []).slice(), source: 'local' };
  try {
    var sauve = JSON.parse(localStorage.getItem('idees_statuts_v1') || '{}');
    STATE.items.forEach(function (x) { if (sauve[x.sync_key]) x.statut = sauve[x.sync_key]; });
  } catch (e) {}

  function cfg() {
    var SF = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel) || {};
    var url = '', anon = '';
    try { if (window.RESEAU && RESEAU.config && RESEAU.config.supabase) { url = RESEAU.config.supabase.url; anon = RESEAU.config.supabase.clePublique; } } catch (e) {}
    if (!url && window.CFG) { url = window.CFG.supabaseUrl; anon = window.CFG.supabaseAnonKey; }
    if (!url) { url = SF.url || ''; anon = SF.clePublique || ''; }
    return { url: String(url || '').replace(/\/+$/, ''), anon: anon || '' };
  }
  function rpc(fn, body) {
    var c = cfg();
    if (!c.url) return Promise.reject(new Error('no supabase'));
    return fetch(c.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: c.anon, Authorization: 'Bearer ' + c.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error('rpc ' + r.status); return j; }); });
  }
  function syncCloud() {
    return rpc('ideas_list', { p_app: 'ALL', p_statut: null }).then(function (rows) {
      if (Array.isArray(rows) && rows.length) {
        STATE.items = rows.map(function (r) {
          return { app: r.app, categorie: r.categorie, titre: r.titre, description: r.description, priorite: r.priorite, effort: r.effort, statut: r.statut, sync_key: r.sync_key };
        });
        STATE.source = 'cloud'; render();
      }
    }).catch(function () { STATE.source = 'local'; });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cats() {
    var m = {};
    STATE.items.forEach(function (x) { m[x.categorie] = 1; });
    return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }
  function filtered() {
    var q = STATE.q.trim().toLowerCase();
    return STATE.items.filter(function (x) {
      if (STATE.app !== 'ALL' && x.app !== STATE.app) return false;
      if (STATE.cat !== 'ALL' && x.categorie !== STATE.cat) return false;
      if (STATE.prio !== 'ALL' && x.priorite !== STATE.prio) return false;
      if (q && (x.titre.toLowerCase().indexOf(q) < 0 && (x.description || '').toLowerCase().indexOf(q) < 0 && x.categorie.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
  }
  var PRIO_CLS = { 'Haute': 'ib-h', 'Moyenne': 'ib-m', 'Basse': 'ib-l' };
  var STATUTS = ['Idée', 'À tester', 'Planifiée', 'En cours', 'Réalisée'];

  function card(x) {
    var statusSel = '<select class="ib-stat" data-key="' + esc(x.sync_key || '') + '" aria-label="statut">' +
      STATUTS.map(function (s) { return '<option' + (s === (x.statut || 'Idée') ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>';
    return '<article class="ib-card">' +
      '<div class="ib-card-top"><span class="ib-app ib-app-' + x.app + '">N°' + x.app.slice(1) + '</span>' +
      '<span class="ib-cat">' + esc(x.categorie) + '</span>' +
      '<span class="ib-prio ' + (PRIO_CLS[x.priorite] || '') + '">' + esc(x.priorite) + '</span></div>' +
      '<h4>' + esc(x.titre) + '</h4>' +
      (x.description ? '<p>' + esc(x.description) + '</p>' : '') +
      '<div class="ib-card-foot"><span class="ib-effort">⏱ ' + esc(x.effort || 'Moyen') + '</span>' + statusSel + '</div>' +
      '</article>';
  }

  function render() {
    var body = document.getElementById('ib-body');
    if (!body) return;
    var list = filtered();
    var counts = { ALL: STATE.items.length, N1: 0, N2: 0, N3: 0, N4: 0 };
    STATE.items.forEach(function (x) { counts[x.app] = (counts[x.app] || 0) + 1; });
    var tabs = ['ALL', 'N1', 'N2', 'N3', 'N4'].map(function (a) {
      return '<button class="ib-tab' + (STATE.app === a ? ' on' : '') + '" data-app="' + a + '">' +
        (a === 'ALL' ? t('all') : 'N°' + a.slice(1)) + ' <b>' + counts[a] + '</b></button>';
    }).join('');
    var catOpts = '<option value="ALL">' + t('cat') + ' : ' + t('all') + '</option>' + cats().map(function (c) {
      return '<option value="' + esc(c) + '"' + (STATE.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    body.innerHTML =
      '<div class="ib-tabs">' + tabs + '</div>' +
      '<div class="ib-filters">' +
        '<input id="ib-q" type="search" placeholder="' + esc(t('search')) + '" value="' + esc(STATE.q) + '">' +
        '<select id="ib-cat">' + catOpts + '</select>' +
        '<select id="ib-prio"><option value="ALL">' + t('prio') + ' : ' + t('all') + '</option>' +
          '<option value="Haute"' + (STATE.prio === 'Haute' ? ' selected' : '') + '>' + t('high') + '</option>' +
          '<option value="Moyenne"' + (STATE.prio === 'Moyenne' ? ' selected' : '') + '>' + t('mid') + '</option>' +
          '<option value="Basse"' + (STATE.prio === 'Basse' ? ' selected' : '') + '>' + t('low') + '</option></select>' +
      '</div>' +
      '<div class="ib-meta"><span>' + list.length + ' ' + t('count') + '</span><span class="ib-src">' + t('source') + ' ' + (STATE.source === 'cloud' ? t('cloud') : t('local')) + '</span></div>' +
      '<div class="ib-grid">' + (list.length ? list.map(card).join('') : '<p class="ib-empty">' + t('empty') + '</p>') + '</div>';
    bind();
  }

  function saveStatuts() {
    try {
      var m = {};
      STATE.items.forEach(function (x) { if (x.statut && x.statut !== 'Idée') m[x.sync_key] = x.statut; });
      localStorage.setItem('idees_statuts_v1', JSON.stringify(m));
    } catch (e) {}
  }
  function bind() {
    var body = document.getElementById('ib-body');
    body.querySelectorAll('.ib-tab').forEach(function (b) {
      b.onclick = function () { STATE.app = b.getAttribute('data-app'); render(); };
    });
    var q = document.getElementById('ib-q');
    q.oninput = function () { STATE.q = q.value; render(); var nq = document.getElementById('ib-q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); };
    document.getElementById('ib-cat').onchange = function (e) { STATE.cat = e.target.value; render(); };
    document.getElementById('ib-prio').onchange = function (e) { STATE.prio = e.target.value; render(); };
    body.querySelectorAll('.ib-stat').forEach(function (sel) {
      sel.onchange = function () {
        var key = sel.getAttribute('data-key'), val = sel.value;
        var item = STATE.items.find(function (x) { return x.sync_key === key; });
        if (item) item.statut = val;
        saveStatuts();
        rpc('ideas_set_status', { p_sync_key: key, p_statut: val }).catch(function () { /* repli local : la mise à jour reste visible */ });
      };
    });
  }

  function open() {
    var ov = document.getElementById('ib-overlay');
    if (ov) { ov.classList.add('on'); render(); return; }
    injectCss();
    ov = document.createElement('div');
    ov.id = 'ib-overlay';
    ov.className = 'ib-overlay';
    ov.innerHTML = '<div class="ib-modal" role="dialog" aria-modal="true" aria-label="Ideas Bank">' +
      '<div class="ib-head"><div><h3>💡 ' + t('title') + '</h3><p>' + t('sub') + '</p></div>' +
      '<button id="ib-close" aria-label="' + t('close') + '">✕</button></div>' +
      '<div id="ib-body"></div></div>';
    document.body.appendChild(ov);
    ov.classList.add('on');
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('on'); });
    ov.querySelector('#ib-close').onclick = function () { ov.classList.remove('on'); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ov.classList.remove('on'); });
    render();
    syncCloud();
  }

  function injectCss() {
    if (document.getElementById('ib-css')) return;
    var st = document.createElement('style');
    st.id = 'ib-css';
    st.textContent = [
      '#ib-fab{position:fixed;left:14px;bottom:14px;z-index:99998;width:52px;height:52px;border-radius:50%;border:0;cursor:pointer;font-size:22px;background:linear-gradient(135deg,#0d6b4f,#12a37a);color:#fff;box-shadow:0 8px 24px rgba(13,107,79,.4);}',
      '#ib-fab:hover{transform:translateY(-2px)}',
      '.ib-overlay{position:fixed;inset:0;background:rgba(4,20,16,.55);z-index:99999;display:none;padding:14px;}',
      '.ib-overlay.on{display:block}',
      '.ib-modal{max-width:1080px;margin:18px auto;background:var(--bg,#f6f8f7);border-radius:18px;overflow:hidden;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.35)}',
      '.ib-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:16px 20px;background:linear-gradient(135deg,#0d6b4f,#0e8a68);color:#fff}',
      '.ib-head h3{margin:0;font-size:18px}.ib-head p{margin:4px 0 0;font-size:12.5px;opacity:.9}',
      '.ib-head button{background:rgba(255,255,255,.18);border:0;color:#fff;width:34px;height:34px;border-radius:10px;font-size:15px;cursor:pointer}',
      '#ib-body{padding:14px 18px 22px;overflow:auto}',
      '.ib-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}',
      '.ib-tab{border:1px solid #d7e2dd;background:#fff;border-radius:999px;padding:7px 13px;font-size:13px;cursor:pointer;color:#234}',
      '.ib-tab b{margin-left:4px;color:#0d6b4f}.ib-tab.on{background:#0d6b4f;color:#fff;border-color:#0d6b4f}.ib-tab.on b{color:#dff7ee}',
      '.ib-filters{display:grid;grid-template-columns:1fr 180px 150px;gap:8px;margin-bottom:8px}',
      '.ib-filters input,.ib-filters select{padding:10px 12px;border:1px solid #cfded8;border-radius:10px;font-size:13.5px;background:#fff}',
      '.ib-meta{display:flex;justify-content:space-between;font-size:12px;color:#5a7269;margin:6px 2px 12px}',
      '.ib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}',
      '.ib-card{background:#fff;border:1px solid #e2ece8;border-radius:14px;padding:13px 14px;display:flex;flex-direction:column;gap:7px}',
      '.ib-card-top{display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
      '.ib-app{font-size:11px;font-weight:800;color:#fff;border-radius:7px;padding:2px 8px;background:#0d6b4f}',
      '.ib-app-N2{background:#2563eb}.ib-app-N3{background:#d97706}.ib-app-N4{background:#7c3aed}',
      '.ib-cat{font-size:11px;color:#5a7269;background:#eef5f1;border-radius:7px;padding:2px 8px}',
      '.ib-prio{margin-left:auto;font-size:11px;font-weight:700;border-radius:7px;padding:2px 8px}',
      '.ib-h{background:#fde8e8;color:#b91c1c}.ib-m{background:#fef3c7;color:#92400e}.ib-l{background:#e6f4ea;color:#166534}',
      '.ib-card h4{margin:0;font-size:14.5px;line-height:1.35;color:#102a22}',
      '.ib-card p{margin:0;font-size:12.5px;color:#51685f;line-height:1.45}',
      '.ib-card-foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:8px}',
      '.ib-effort{font-size:11.5px;color:#7a8f87}',
      '.ib-stat{font-size:12px;padding:5px 8px;border:1px solid #cfded8;border-radius:8px;background:#fff}',
      '.ib-empty{grid-column:1/-1;text-align:center;color:#7a8f87;padding:40px}',
      '@media(max-width:640px){.ib-filters{grid-template-columns:1fr}.ib-modal{margin:6px;max-height:96vh}.ib-grid{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(st);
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
    if (document.getElementById('ib-fab')) return;
    injectCss();
    var fab = document.createElement('button');
    fab.id = 'ib-fab';
    fab.type = 'button';
    fab.title = t('title');
    fab.setAttribute('aria-label', t('title'));
    fab.textContent = '💡';
    fab.onclick = open;
    document.body.appendChild(fab);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  window.IDEES_BANQUE_UI = { open: open, sync: syncCloud };
})();
