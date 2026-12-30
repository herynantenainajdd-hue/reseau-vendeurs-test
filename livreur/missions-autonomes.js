/* ======================================================================
   MISSIONS-AUTONOMES DEV-85 — Tâches / missions / objectifs automatiques
   - Planifie les 600 fonctions (fonctions-600.js) à cadence régulière.
   - Missions d'arrière-plan : synchro stock, commandes N4, file N2, santé.
   - Pause quand l'onglet est masqué ou hors ligne (sauf mission locale),
     reprise immédiate au retour / reconnexion, exécution single-flight.
   - État et historique en localStorage ; aucun appel réseau imposé.
   ====================================================================== */
(function () {
  'use strict';
  if (window.__MISSIONS_AUTO__) return;
  window.__MISSIONS_AUTO__ = true;

  var CLE = 'missions_autonomes_v1';
  var F = window.FONCTIONS_600;

  function lire() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) { return {}; } }
  function ecrire(s) { try { localStorage.setItem(CLE, JSON.stringify(s)); } catch (e) {} }
  var ETAT = Object.assign({ plans: {}, historique: [], objectifs: {} }, lire());

  function maintenant() { return Date.now(); }
  function fmtTemps(ts) { if (!ts) return '—'; var d = new Date(ts); return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

  /* Missions par défaut : certaines s'appuient sur les hooks réels des apps
     quand ils existent (N3 actualiserBoutique, N4 fetchFromSupabase). */
  var DEFAUT = [
    { id: 'M-STOCK', app: 'N1', nom: 'Synchronisation du stock réel', cadence: 300, local: false, fn: 'FN-N1-0001', hook: 'actualiserBoutique', desc: 'Calcule le plan de conflit local/distant et rafraîchit la boutique N3 si présente.' },
    { id: 'M-N4', app: 'N4', nom: 'Polling commandes livreur', cadence: 30, local: false, hook: 'fetchFromSupabase', desc: 'Rafraîchit les commandes N4 (session + visible + en ligne).' },
    { id: 'M-N2-FILE', app: 'N2', nom: 'Traitement de la file vendeurs', cadence: 60, local: false, fn: 'FN-N2-0001', desc: 'Rejoue la file d’attente idempotente quand le réseau revient.' },
    { id: 'M-SANTE', app: 'ALL', nom: 'Vérification d’intégrité du bloc', cadence: 600, local: true, fn: null, desc: 'Vérifie les 600 fonctions et le Service Worker.' },
    { id: 'M-RESEAU', app: 'ALL', nom: 'Reprise après reconnexion', cadence: 0, local: false, event: 'online', fn: 'FN-N1-0001', desc: 'Déclenche immédiatement les missions dues au retour du réseau.' }
  ];

  function missionsActives() {
    return DEFAUT.map(function (m) {
      var p = ETAT.plans[m.id] || {};
      return Object.assign({}, m, { active: p.active !== false, lastRun: p.lastRun || null, lastOk: p.lastOk == null ? null : p.lastOk, lastMsg: p.lastMsg || '', runCount: p.runCount || 0 });
    }).concat(Object.keys(ETAT.plans).filter(function (k) { return k.indexOf('P-') === 0; }).map(function (k) {
      return ETAT.plans[k];
    }));
  }

  function enregistrer(mission, ok, msg, resultat) {
    var p = ETAT.plans[mission.id] || { active: mission.active !== false, cadence: mission.cadence, fn: mission.fn, nom: mission.nom, app: mission.app, custom: !!mission.custom };
    p.lastRun = maintenant(); p.lastOk = ok; p.lastMsg = msg; p.runCount = (p.runCount || 0) + 1;
    ETAT.plans[mission.id] = p;
    ETAT.historique.unshift({ t: maintenant(), id: mission.id, nom: mission.nom, ok: ok, msg: msg });
    ETAT.historique = ETAT.historique.slice(0, 30);
    ecrire(ETAT);
  }

  var enCours = {};
  function executer(mission) {
    if (enCours[mission.id]) return Promise.resolve();
    enCours[mission.id] = true;
    var fin = function (ok, msg, res) {
      enCours[mission.id] = false;
      enregistrer(mission, ok, msg, res);
      rafraichir();
    };
    try {
      // Hook applicatif réel si disponible
      if (mission.hook && typeof window[mission.hook] === 'function') {
        try { window[mission.hook](false); fin(true, 'hook ' + mission.hook + '() appelé'); return Promise.resolve(); }
        catch (e) { fin(false, 'hook: ' + e.message); return Promise.resolve(); }
      }
      // Santé : comptage du registre
      if (mission.id === 'M-SANTE') {
        var n = F ? F.REGISTRE.length : 0;
        var sw = 'serviceWorker' in navigator ? 'SW ' + (navigator.serviceWorker.controller ? 'actif' : 'en attente') : 'non supporté';
        fin(n === 600, n + '/600 fonctions · ' + sw);
        return Promise.resolve();
      }
      // Fonction mappée
      if (mission.fn && F) {
        var r = F.executer(mission.fn, {});
        fin(r.ok, r.ok ? 'exécutée en ' + r.dureeMs + ' ms' : r.erreur, r.resultat);
        return Promise.resolve();
      }
      fin(true, 'mission planifiée (aucune action réseau requise)');
      return Promise.resolve();
    } catch (e) { fin(false, e.message); return Promise.resolve(); }
  }

  function due(m) {
    if (!m.active) return false;
    if (m.event) return false; // événement only
    if (!m.cadence || m.cadence <= 0) return false;
    var p = ETAT.plans[m.id];
    if (!p || !p.lastRun) return true;
    return (maintenant() - p.lastRun) / 1000 >= m.cadence;
  }

  function tick() {
    if (document.hidden) return;
    var online = navigator.onLine !== false;
    missionsActives().forEach(function (m) {
      if (!m.active) return;
      if (!m.local && !online) return;
      if (due(m)) executer(m);
    });
  }

  function planifierFonction(fnId, cadence) {
    var fn = F.trouver(fnId); if (!fn) return false;
    var id = 'P-' + fnId;
    ETAT.plans[id] = { id: id, custom: true, app: fn.app, nom: 'Planifiée · ' + fn.libelle, fn: fnId, cadence: cadence, active: true, lastRun: null, lastOk: null, lastMsg: '', runCount: 0 };
    ecrire(ETAT); rafraichir(); return true;
  }
  function basculer(id) {
    var m = missionsActives().find(function (x) { return x.id === id; });
    var p = ETAT.plans[id] || { active: true, cadence: m ? m.cadence : 300, fn: m ? m.fn : null, nom: m ? m.nom : id, app: m ? m.app : 'ALL', custom: id.indexOf('P-') === 0 };
    p.active = !(p.active !== false);
    ETAT.plans[id] = p; ecrire(ETAT); rafraichir();
  }
  function supprimerPlan(id) { if (id.indexOf('P-') === 0) { delete ETAT.plans[id]; ecrire(ETAT); rafraichir(); } }

  /* -------------------------------- UI -------------------------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function css() {
    if (document.getElementById('mis-css')) return;
    var st = document.createElement('style'); st.id = 'mis-css';
    st.textContent = [
      '#mis-fab{position:fixed;left:14px;bottom:138px;z-index:99998;width:52px;height:52px;border-radius:50%;border:0;cursor:pointer;font-size:21px;background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;box-shadow:0 8px 24px rgba(15,118,110,.4)}',
      '.mis-ov{position:fixed;inset:0;background:rgba(3,20,18,.55);z-index:99999;display:none;padding:14px}.mis-ov.on{display:block}',
      '.mis-modal{max-width:980px;margin:16px auto;background:#f4faf8;border-radius:18px;overflow:hidden;max-height:93vh;display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.35)}',
      '.mis-head{padding:16px 20px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;display:flex;justify-content:space-between;gap:10px;align-items:flex-start}',
      '.mis-head h3{margin:0;font-size:18px}.mis-head p{margin:4px 0 0;font-size:12.5px;opacity:.92}.mis-head button{background:rgba(255,255,255,.18);border:0;color:#fff;width:34px;height:34px;border-radius:10px;cursor:pointer}',
      '#mis-body{padding:14px 18px 22px;overflow:auto}',
      '.mis-obj{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}.mis-kpi{background:#fff;border:1px solid #d7efe9;border-radius:12px;padding:11px 13px}.mis-kpi b{font-size:19px;color:#0f766e;display:block}.mis-kpi span{font-size:11.5px;color:#55756e}',
      '.mis-bar{height:8px;background:#e2f2ee;border-radius:99px;overflow:hidden;margin-top:7px}.mis-bar i{display:block;height:100%;background:linear-gradient(90deg,#14b8a6,#0f766e)}',
      '.mis-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}.mis-card{background:#fff;border:1px solid #dff0eb;border-radius:14px;padding:13px 14px;display:flex;flex-direction:column;gap:8px}',
      '.mis-top{display:flex;align-items:center;gap:8px}.mis-app{font-size:11px;font-weight:800;color:#fff;background:#0f766e;border-radius:7px;padding:2px 8px}.mis-app-N2{background:#1d4ed8}.mis-app-N3{background:#d97706}.mis-app-N4{background:#7c3aed}',
      '.mis-sw{margin-left:auto;position:relative;width:42px;height:23px}.mis-sw input{opacity:0;width:0;height:0}.mis-sl{position:absolute;inset:0;background:#cbd5e1;border-radius:99px;cursor:pointer;transition:.2s}.mis-sl:before{content:"";position:absolute;width:17px;height:17px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}.mis-sw input:checked+.mis-sl{background:#0f766e}.mis-sw input:checked+.mis-sl:before{transform:translateX(19px)}',
      '.mis-card h4{margin:0;font-size:14px;color:#0c2e29}.mis-card p{margin:0;font-size:12.5px;color:#4d6b64;line-height:1.45}',
      '.mis-meta{font-size:11.5px;color:#7a938d;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.mis-ok{color:#15803d;font-weight:700}.mis-err{color:#b91c1c;font-weight:700}',
      '.mis-actions{display:flex;gap:8px}.mis-btn{border:0;border-radius:9px;padding:7px 13px;font-size:12.5px;cursor:pointer;background:#0f766e;color:#fff}.mis-btn.ghost{background:#e6f4f1;color:#0f766e}.mis-btn.danger{background:#fde8e8;color:#b91c1c}',
      '.mis-plan{display:grid;grid-template-columns:1fr 130px auto;gap:8px;margin:14px 0}.mis-plan select,.mis-plan input{padding:10px 12px;border:1px solid #cde7e0;border-radius:10px;font-size:13px;background:#fff}',
      '.mis-hist{margin-top:16px}.mis-hist h4{margin:0 0 8px;font-size:14px;color:#0c2e29}.mis-hist li{font-size:12px;color:#4d6b64;padding:5px 0;border-bottom:1px dashed #dff0eb;list-style:none}.mis-hist ul{margin:0;padding:0;max-height:180px;overflow:auto}',
      '@media(max-width:640px){.mis-obj{grid-template-columns:repeat(2,1fr)}.mis-plan{grid-template-columns:1fr}.mis-modal{margin:6px;max-height:96vh}.mis-grid{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function objectifs() {
    var total = F ? F.REGISTRE.length : 600;
    var actives = missionsActives().filter(function (m) { return m.active; }).length;
    var reussies = ETAT.historique.filter(function (h) { return h.ok; }).length;
    var ideesStatut = 0; try { ideesStatut = Object.keys(JSON.parse(localStorage.getItem('idees_statuts_v1') || '{}')).length; } catch (e) {}
    return { total: total, actives: actives, reussies: reussies, ideesStatut: ideesStatut };
  }

  function render() {
    var body = document.getElementById('mis-body'); if (!body) return;
    var o = objectifs();
    var missions = missionsActives();
    var options = F ? F.REGISTRE.map(function (f) { return '<option value="' + f.id + '">[' + f.app + '] ' + esc(f.libelle).slice(0, 70) + '</option>'; }).join('') : '';
    body.innerHTML =
      '<div class="mis-obj">' +
        '<div class="mis-kpi"><b>' + o.total + '</b><span>Fonctions codées</span><div class="mis-bar"><i style="width:100%"></i></div></div>' +
        '<div class="mis-kpi"><b>' + o.actives + '</b><span>Missions actives</span><div class="mis-bar"><i style="width:' + Math.min(100, o.actives * 12) + '%"></i></div></div>' +
        '<div class="mis-kpi"><b>' + o.reussies + '</b><span>Exécutions réussies (30 derniers)</span></div>' +
        '<div class="mis-kpi"><b>' + o.ideesStatut + '</b><span>Idées suivies</span><div class="mis-bar"><i style="width:' + Math.min(100, o.ideesStatut / 6) + '%"></i></div></div>' +
      '</div>' +
      '<div class="mis-plan"><select id="mis-fn">' + options + '</select>' +
        '<input id="mis-cad" type="number" min="10" step="10" value="300" title="Cadence en secondes">' +
        '<button class="mis-btn" id="mis-add">➕ Planifier cette fonction</button></div>' +
      '<div class="mis-grid">' + missions.map(function (m) {
        var statut = m.lastRun ? (m.lastOk ? '<span class="mis-ok">✓ ' + esc(m.lastMsg || 'OK') + '</span>' : '<span class="mis-err">✗ ' + esc(m.lastMsg || 'erreur') + '</span>') : '<span style="color:#7a938d">en attente</span>';
        return '<article class="mis-card"><div class="mis-top"><span class="mis-app mis-app-' + m.app + '">N°' + (m.app === 'ALL' ? 'Tous' : m.app.slice(1)) + '</span>' +
          '<label class="mis-sw"><input type="checkbox" data-toggle="' + m.id + '"' + (m.active ? ' checked' : '') + '><span class="mis-sl"></span></label></div>' +
          '<h4>' + esc(m.nom) + '</h4><p>' + esc(m.desc || '') + '</p>' +
          '<div class="mis-meta"><span>⏱ ' + (m.cadence ? m.cadence + ' s' : 'événement') + '</span><span>' + fmtTemps(m.lastRun) + ' · ' + (m.runCount || 0) + ' exéc.</span></div>' +
          '<div class="mis-meta">' + statut + '</div>' +
          '<div class="mis-actions"><button class="mis-btn" data-run="' + m.id + '">▶ Exécuter</button>' +
          (m.custom ? '<button class="mis-btn danger" data-del="' + m.id + '">Supprimer</button>' : '') + '</div></article>';
      }).join('') + '</div>' +
      '<div class="mis-hist"><h4>Historique récent</h4><ul>' +
        (ETAT.historique.length ? ETAT.historique.map(function (h) { return '<li>' + fmtTemps(h.t) + ' · ' + esc(h.nom) + ' — ' + (h.ok ? '<span class="mis-ok">OK</span>' : '<span class="mis-err">Échec</span>') + ' ' + esc(h.msg) + '</li>'; }).join('') : '<li>Aucune exécution pour le moment.</li>') +
      '</ul></div>';
    body.querySelectorAll('[data-toggle]').forEach(function (el) { el.onchange = function () { basculer(el.dataset.toggle); }; });
    body.querySelectorAll('[data-run]').forEach(function (b) { b.onclick = function () { var m = missionsActives().find(function (x) { return x.id === b.dataset.run; }); if (m) executer(m); }; });
    body.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { supprimerPlan(b.dataset.del); }; });
    document.getElementById('mis-add').onclick = function () {
      var id = document.getElementById('mis-fn').value, cad = Math.max(10, parseInt(document.getElementById('mis-cad').value, 10) || 300);
      if (planifierFonction(id, cad)) { alert('Mission planifiée : ' + id + ' toutes les ' + cad + ' s.'); }
    };
  }
  function rafraichir() { if (document.getElementById('mis-ov') && document.getElementById('mis-ov').classList.contains('on')) render(); }

  function open() {
    css();
    var ov = document.getElementById('mis-ov');
    if (ov) { ov.classList.add('on'); render(); return; }
    ov = document.createElement('div'); ov.id = 'mis-ov'; ov.className = 'mis-ov';
    ov.innerHTML = '<div class="mis-modal" role="dialog" aria-modal="true"><div class="mis-head"><div><h3>🤖 Missions autonomes</h3><p>Tâches d’arrière-plan, objectifs et planification des 600 fonctions — même bloc synchronisé.</p></div><button id="mis-close">✕</button></div><div id="mis-body"></div></div>';
    document.body.appendChild(ov);
    ov.classList.add('on');
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('on'); });
    ov.querySelector('#mis-close').onclick = function () { ov.classList.remove('on'); };
    render();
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
    if (document.getElementById('mis-fab')) return;
    css();
    var fab = document.createElement('button'); fab.id = 'mis-fab'; fab.type = 'button'; fab.title = 'Missions autonomes'; fab.textContent = '🤖';
    fab.onclick = open; document.body.appendChild(fab);
    setInterval(tick, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    window.addEventListener('online', function () {
      missionsActives().forEach(function (m) { if (m.event === 'online' || due(m)) executer(m); });
    });
    setTimeout(tick, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.MISSIONS_AUTO = { open: open, executer: executer, missions: missionsActives, planifier: planifierFonction };
})();
