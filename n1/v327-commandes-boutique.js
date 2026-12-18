/* Marketing Automatique — V3.2.5 / module « Commandes Boutique N°3 » (lecture seule)
   Affiche en direct les commandes web de `public.boutique_orders` dans le tableau de bord N°1.
   Sécurité :
   - Lecture seule stricte côté N°1 (les transitions de statut restent exclusives à N°4 via `n4_transition_order`).
   - Utilise la session propriétaire Supabase Auth existante (`ma323_reseau_sess_v1`), zéro clé secrète.
   - Zéro donnée métier en localStorage. Protection XSS (`esc`) et anti-injection de formules CSV. */
(function () {
  'use strict';
  if (window.__MA_CMD_BOUTIQUE_N3) return;
  window.__MA_CMD_BOUTIQUE_N3 = true;

  var CFG_KEY = 'ma323_reseau_cfg_v1';
  var SES_KEY = 'ma323_reseau_sess_v1';
  var _sf = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel) || {};
  var DEFAULT_URL = _sf.url || 'https://dyjnkmpqxmcdelhgtllx.supabase.co';
  var DEFAULT_KEY = _sf.clePublique || 'sb_publishable_g5oBiucWle7hdUB3_SJUlw_fVgpricu';

  var STATUTS = {
    ATTENTE_VERIF_DEPOT: { lbl: 'À vérifier (dépôt)', bg: '#fef3c7', fg: '#92400e', bd: '#fcd34d' },
    EN_DOUTE:            { lbl: 'En doute',           bg: '#fee2e2', fg: '#991b1b', bd: '#fca5a5' },
    DEPOT_VALIDE:        { lbl: 'Dépôt validé',       bg: '#dbeafe', fg: '#1e40af', bd: '#93c5fd' },
    PREPARATION_N1:      { lbl: 'Préparation N°1',    bg: '#e0e7ff', fg: '#3730a3', bd: '#a5b4fc' },
    PRET_A_LIVRER:       { lbl: 'Prête à livrer',     bg: '#d1fae5', fg: '#065f46', bd: '#6ee7b7' },
    LIVRAISON_OK:        { lbl: 'Livrée',             bg: '#dcfce7', fg: '#166534', bd: '#86efac' },
    ANNULEE:             { lbl: 'Annulée',            bg: '#f1f5f9', fg: '#475569', bd: '#cbd5e1' }
  };

  var state = {
    open: false,
    loading: false,
    error: '',
    orders: [],
    filter: 'ALL',
    search: '',
    lastSync: null
  };
  var pollTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function fmtMGA(n) {
    var num = Number(n || 0);
    if (!isFinite(num)) num = 0;
    return Math.round(num).toLocaleString('fr-FR') + ' Ar';
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return String(iso); }
  }

  function safeTel(t) {
    return String(t || '').replace(/[^\d+]/g, '');
  }

  function waLink(tel, ref, statut) {
    var digits = String(tel || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.indexOf('0') === 0 && digits.length === 10) digits = '261' + digits.slice(1);
    var st = (STATUTS[statut] && STATUTS[statut].lbl) || statut || '';
    var msg = 'Bonjour, concernant votre commande ' + ref + ' (statut : ' + st + ').';
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(msg);
  }

  function csvSafe(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function getCfg() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { c = {}; }
    var url = (c.url || DEFAULT_URL).replace(/\/+$/, '');
    var key = c.anon || DEFAULT_KEY;
    if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.estCleSecrete && window.SOCLE_FEDERATEUR.estCleSecrete(key)) {
      key = DEFAULT_KEY;
    }
    return { url: url, key: key };
  }

  function getSess() {
    try { return JSON.parse(localStorage.getItem(SES_KEY) || 'null'); } catch (e) { return null; }
  }

  function saveSess(s) {
    try { if (s) localStorage.setItem(SES_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function refreshIfNeeded(cfg, sess) {
    if (!sess) return Promise.resolve(null);
    if (sess.access && (!sess.exp || sess.exp > Date.now() + 30000)) return Promise.resolve(sess);
    if (!sess.refresh) return Promise.resolve(sess.access ? sess : null);
    return fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: sess.refresh })
    }).then(function (r) {
      if (!r.ok) return null;
      return r.json();
    }).then(function (j) {
      if (!j || !j.access_token) return null;
      var ns = {
        access: j.access_token,
        refresh: j.refresh_token || sess.refresh,
        exp: Date.now() + ((j.expires_in || 3600) * 1000),
        email: sess.email || (j.user && j.user.email) || '',
        uid: (j.user && j.user.id) || sess.uid || ''
      };
      saveSess(ns);
      return ns;
    }).catch(function () { return null; });
  }

  function fetchOrders(silent) {
    var cfg = getCfg();
    var sess = getSess();
    if (!sess || (!sess.access && !sess.refresh)) {
      state.orders = [];
      state.error = 'NO_SESSION';
      updateBadge();
      if (state.open) renderBody();
      return Promise.resolve();
    }
    if (!silent) {
      state.loading = true;
      state.error = '';
      if (state.open) renderBody();
    }
    return refreshIfNeeded(cfg, sess).then(function (valid) {
      if (!valid || !valid.access) {
        state.loading = false;
        state.error = 'EXPIRED';
        if (state.open) renderBody();
        return;
      }
      return fetch(cfg.url + '/rest/v1/boutique_orders?select=*&order=created_at.desc&limit=200', {
        headers: {
          apikey: cfg.key,
          Authorization: 'Bearer ' + valid.access
        }
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (rows) {
        state.orders = Array.isArray(rows) ? rows : [];
        state.lastSync = new Date();
        state.loading = false;
        state.error = '';
        updateBadge();
        if (state.open) renderBody();
      });
    }).catch(function (err) {
      state.loading = false;
      state.error = err && err.message ? err.message : 'Erreur réseau Supabase';
      if (state.open) renderBody();
    });
  }

  function injectStyles() {
    if (document.getElementById('ma-cmd-n3-css')) return;
    var st = document.createElement('style');
    st.id = 'ma-cmd-n3-css';
    st.textContent = [
      '#ma-cmd-n3-fab{position:fixed;right:16px;bottom:78px;z-index:9990;display:inline-flex;align-items:center;gap:8px;padding:10px 14px;border-radius:999px;border:1px solid #1e3a8a;background:#1d4ed8;color:#fff;font:600 13px/1.1 system-ui,-apple-system,sans-serif;box-shadow:0 6px 20px rgba(29,78,216,.35);cursor:pointer;transition:transform .15s}',
      '#ma-cmd-n3-fab:hover{transform:translateY(-1px);background:#1e40af}',
      '#ma-cmd-n3-badge{display:none;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#ef4444;color:#fff;font-size:11px;font-weight:700;align-items:center;justify-content:center}',
      '#ma-cmd-n3-overlay{position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;padding:12px}',
      '#ma-cmd-n3-overlay.open{display:flex}',
      '#ma-cmd-n3-modal{width:100%;max-width:960px;max-height:90vh;background:#fff;color:#0f172a;border-radius:16px;box-shadow:0 24px 60px rgba(15,23,42,.35);display:flex;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,sans-serif}',
      '.ma-cn3-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #e2e8f0;background:#f8fafc}',
      '.ma-cn3-hd h3{margin:0;font-size:16px;font-weight:700}',
      '.ma-cn3-hd small{display:block;color:#64748b;font-size:12px;margin-top:2px}',
      '.ma-cn3-hd-acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.ma-cn3-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:5px}',
      '.ma-cn3-btn:hover{background:#f1f5f9}',
      '.ma-cn3-btn.pri{background:#1d4ed8;color:#fff;border-color:#1d4ed8}',
      '.ma-cn3-btn.pri:hover{background:#1e40af}',
      '.ma-cn3-body{padding:14px 18px;overflow-y:auto;flex:1}',
      '.ma-cn3-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px}',
      '.ma-cn3-kpi{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#f8fafc}',
      '.ma-cn3-kpi b{display:block;font-size:18px;color:#0f172a}',
      '.ma-cn3-kpi span{font-size:11px;color:#64748b}',
      '.ma-cn3-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}',
      '.ma-cn3-search{flex:1;min-width:190px;border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;font-size:13px}',
      '.ma-cn3-pills{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}',
      '.ma-cn3-pill{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer}',
      '.ma-cn3-pill.active{background:#0f172a;color:#fff;border-color:#0f172a}',
      '.ma-cn3-card{border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px;background:#fff}',
      '.ma-cn3-card-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px}',
      '.ma-cn3-tag{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid transparent}',
      '.ma-cn3-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;font-size:12.5px;color:#334155}',
      '.ma-cn3-items{margin-top:8px;padding:8px 10px;background:#f8fafc;border-radius:8px;font-size:12px;color:#1e293b}',
      '.ma-cn3-foot{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}',
      '.ma-cn3-msg{padding:22px;text-align:center;border:1px dashed #cbd5e1;border-radius:12px;color:#475569;font-size:13.5px}',
      '@media(max-width:600px){#ma-cmd-n3-fab{bottom:74px;right:12px;padding:9px 12px;font-size:12px}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function updateBadge() {
    var b = document.getElementById('ma-cmd-n3-badge');
    if (!b) return;
    var n = state.orders.filter(function (o) {
      return o.statut_op === 'ATTENTE_VERIF_DEPOT' || o.statut_op === 'EN_DOUTE';
    }).length;
    if (n > 0) {
      b.textContent = String(n);
      b.style.display = 'inline-flex';
    } else {
      b.style.display = 'none';
    }
  }

  function getFiltered() {
    var q = state.search.trim().toLowerCase();
    return state.orders.filter(function (o) {
      if (state.filter !== 'ALL' && o.statut_op !== state.filter) return false;
      if (!q) return true;
      var hay = [o.ref, o.client_nom, o.tel, o.zone, o.adresse, o.trans_id, o.operateur_mm].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function exportCsv() {
    var rows = getFiltered();
    var headers = ['Reference', 'Date', 'Statut', 'Client', 'Telephone', 'Zone', 'Adresse', 'Operateur', 'Trans_ID', 'Sous_Total_MGA', 'Frais_MGA', 'Total_MGA', 'Depot_MGA', 'Solde_MGA'];
    var lines = [headers.map(csvSafe).join(';')];
    rows.forEach(function (o) {
      lines.push([
        o.ref, o.created_at, o.statut_op, o.client_nom, o.tel, o.zone, o.adresse,
        o.operateur_mm, o.trans_id, o.sous_total, o.frais_livraison, o.total, o.depot_50, o.solde_50
      ].map(csvSafe).join(';'));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'commandes-boutique-n3-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function renderBody() {
    var body = document.getElementById('ma-cmd-n3-body');
    var syncLbl = document.getElementById('ma-cmd-n3-sync');
    if (!body) return;
    if (syncLbl) {
      syncLbl.textContent = state.lastSync
        ? 'Synchronisé à ' + state.lastSync.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' — lecture seule'
        : 'Lecture seule en direct depuis Supabase (boutique_orders)';
    }

    if (state.loading && !state.orders.length) {
      body.innerHTML = '<div class="ma-cn3-msg">Chargement des commandes Boutique N°3 depuis Supabase…</div>';
      return;
    }
    if (state.error === 'NO_SESSION' || state.error === 'EXPIRED') {
      body.innerHTML = '<div class="ma-cn3-msg"><strong>Connexion propriétaire requise</strong><br><br>' +
        'Connectez-vous d’abord dans l’onglet <b>Réseau vendeurs</b> de N°1 pour consulter en direct les commandes de la Boutique N°3.<br><br>' +
        '<a class="ma-cn3-btn pri" href="../livreur/" target="_blank" rel="noopener">Ouvrir le Logiciel N°4 (Livreur)</a></div>';
      return;
    }
    if (state.error) {
      body.innerHTML = '<div class="ma-cn3-msg">Impossible de lire <code>boutique_orders</code> : ' + esc(state.error) +
        '<br><br><button type="button" class="ma-cn3-btn pri" id="ma-cn3-retry">Réessayer</button></div>';
      var rt = document.getElementById('ma-cn3-retry');
      if (rt) rt.addEventListener('click', function () { fetchOrders(false); });
      return;
    }

    var total = state.orders.length;
    var attente = 0, doute = 0, pretes = 0, livrees = 0, ca = 0;
    state.orders.forEach(function (o) {
      if (o.statut_op === 'ATTENTE_VERIF_DEPOT') attente++;
      else if (o.statut_op === 'EN_DOUTE') doute++;
      else if (o.statut_op === 'PRET_A_LIVRER') pretes++;
      else if (o.statut_op === 'LIVRAISON_OK') livrees++;
      if (o.statut_op !== 'ANNULEE') ca += Number(o.total || 0);
    });

    var filtered = getFiltered();
    var pills = [
      ['ALL', 'Toutes (' + total + ')'],
      ['ATTENTE_VERIF_DEPOT', 'À vérifier (' + attente + ')'],
      ['EN_DOUTE', 'En doute (' + doute + ')'],
      ['DEPOT_VALIDE', 'Dépôt validé'],
      ['PREPARATION_N1', 'Préparation'],
      ['PRET_A_LIVRER', 'Prêtes (' + pretes + ')'],
      ['LIVRAISON_OK', 'Livrées (' + livrees + ')'],
      ['ANNULEE', 'Annulées']
    ];

    var activeId = document.activeElement && document.activeElement.id;
    var selStart = activeId === 'ma-cn3-q' ? document.activeElement.selectionStart : null;

    var html = '' +
      '<div class="ma-cn3-kpis">' +
        '<div class="ma-cn3-kpi"><b>' + total + '</b><span>Total commandes</span></div>' +
        '<div class="ma-cn3-kpi"><b>' + attente + '</b><span>Dépôts à vérifier</span></div>' +
        '<div class="ma-cn3-kpi"><b>' + pretes + '</b><span>Prêtes à livrer</span></div>' +
        '<div class="ma-cn3-kpi"><b>' + livrees + '</b><span>Livrées</span></div>' +
        '<div class="ma-cn3-kpi"><b>' + esc(fmtMGA(ca)) + '</b><span>CA hors annulées</span></div>' +
      '</div>' +
      '<div class="ma-cn3-bar">' +
        '<input id="ma-cn3-q" class="ma-cn3-search" type="search" placeholder="Rechercher par réf, client, téléphone, zone ou Trans ID…" value="' + esc(state.search) + '">' +
        '<button type="button" class="ma-cn3-btn" id="ma-cn3-csv">⬇ Export CSV</button>' +
      '</div>' +
      '<div class="ma-cn3-pills">' +
        pills.map(function (p) {
          return '<button type="button" class="ma-cn3-pill' + (state.filter === p[0] ? ' active' : '') + '" data-flt="' + p[0] + '">' + esc(p[1]) + '</button>';
        }).join('') +
      '</div>';

    if (!filtered.length) {
      html += '<div class="ma-cn3-msg">Aucune commande trouvée pour ce filtre.</div>';
    } else {
      html += filtered.map(function (o) {
        var meta = STATUTS[o.statut_op] || { lbl: o.statut_op, bg: '#f1f5f9', fg: '#334155', bd: '#cbd5e1' };
        var items = Array.isArray(o.items) ? o.items : [];
        var itemsTxt = items.length
          ? items.map(function (it) {
              return esc((it.qty || it.qte || 1) + '× ' + (it.nom || it.name || it.id || 'Article')) +
                (it.prix ? ' (' + esc(fmtMGA(it.prix)) + ')' : '');
            }).join(' · ')
          : 'Détail articles non renseigné';
        var telClean = safeTel(o.tel);
        var wa = waLink(o.tel, o.ref, o.statut_op);
        return '' +
          '<div class="ma-cn3-card">' +
            '<div class="ma-cn3-card-top">' +
              '<div><strong>' + esc(o.ref) + '</strong> · <span style="color:#64748b;font-size:12px">' + esc(fmtDate(o.created_at)) + '</span></div>' +
              '<span class="ma-cn3-tag" style="background:' + meta.bg + ';color:' + meta.fg + ';border-color:' + meta.bd + '">' + esc(meta.lbl) + '</span>' +
            '</div>' +
            '<div class="ma-cn3-grid">' +
              '<div><b>Client :</b> ' + esc(o.client_nom) + '<br><b>Tél :</b> ' + esc(o.tel) + '</div>' +
              '<div><b>Zone :</b> ' + esc(o.zone || '—') + '<br><b>Adresse :</b> ' + esc(o.adresse || '—') + '</div>' +
              '<div><b>Total :</b> ' + esc(fmtMGA(o.total)) + '<br><b>Dépôt :</b> ' + esc(fmtMGA(o.depot_50)) + ' · <b>Solde :</b> ' + esc(fmtMGA(o.solde_50)) + '</div>' +
              '<div><b>Opérateur :</b> ' + esc(o.operateur_mm || '—') + '<br><b>Trans ID :</b> ' + esc(o.trans_id || '—') + '</div>' +
            '</div>' +
            '<div class="ma-cn3-items">' + itemsTxt + '</div>' +
            '<div class="ma-cn3-foot">' +
              (telClean ? '<a class="ma-cn3-btn" href="tel:' + esc(telClean) + '">📞 Appeler</a>' : '') +
              (wa ? '<a class="ma-cn3-btn" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 WhatsApp</a>' : '') +
              '<a class="ma-cn3-btn pri" href="../livreur/" target="_blank" rel="noopener">Traiter dans N°4</a>' +
            '</div>' +
          '</div>';
      }).join('');
    }

    body.innerHTML = html;

    var qInp = document.getElementById('ma-cn3-q');
    if (qInp) {
      qInp.addEventListener('input', function () {
        state.search = qInp.value;
        renderBody();
      });
      if (activeId === 'ma-cn3-q') {
        qInp.focus();
        try { if (selStart !== null) qInp.setSelectionRange(selStart, selStart); } catch (e) {}
      }
    }
    var csvBtn = document.getElementById('ma-cn3-csv');
    if (csvBtn) csvBtn.addEventListener('click', exportCsv);
    body.querySelectorAll('.ma-cn3-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filter = btn.getAttribute('data-flt') || 'ALL';
        renderBody();
      });
    });
  }

  function openModal() {
    state.open = true;
    var ov = document.getElementById('ma-cmd-n3-overlay');
    if (ov) ov.classList.add('open');
    fetchOrders(false);
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(function () { if (state.open) fetchOrders(true); }, 45000);
  }

  function closeModal() {
    state.open = false;
    var ov = document.getElementById('ma-cmd-n3-overlay');
    if (ov) ov.classList.remove('open');
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function mount() {
    injectStyles();
    if (!document.getElementById('ma-cmd-n3-fab')) {
      var fab = document.createElement('button');
      fab.id = 'ma-cmd-n3-fab';
      fab.type = 'button';
      fab.setAttribute('aria-label', 'Commandes Boutique N°3');
      fab.innerHTML = '🛍 Commandes N°3 <span id="ma-cmd-n3-badge">0</span>';
      fab.addEventListener('click', openModal);
      document.body.appendChild(fab);
    }
    if (!document.getElementById('ma-cmd-n3-overlay')) {
      var ov = document.createElement('div');
      ov.id = 'ma-cmd-n3-overlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Commandes Boutique N°3');
      ov.innerHTML = '' +
        '<div id="ma-cmd-n3-modal">' +
          '<div class="ma-cn3-hd">' +
            '<div><h3>🛍 Commandes Boutique N°3</h3><small id="ma-cmd-n3-sync">Lecture seule en direct depuis Supabase (boutique_orders)</small></div>' +
            '<div class="ma-cn3-hd-acts">' +
              '<button type="button" class="ma-cn3-btn" id="ma-cn3-refresh">↻ Actualiser</button>' +
              '<a class="ma-cn3-btn" href="../boutique/" target="_blank" rel="noopener">Boutique N°3</a>' +
              '<a class="ma-cn3-btn pri" href="../livreur/" target="_blank" rel="noopener">Livreur N°4</a>' +
              '<button type="button" class="ma-cn3-btn" id="ma-cn3-close" aria-label="Fermer">✕</button>' +
            '</div>' +
          '</div>' +
          '<div class="ma-cn3-body" id="ma-cmd-n3-body"></div>' +
        '</div>';
      ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
      document.body.appendChild(ov);
      document.getElementById('ma-cn3-close').addEventListener('click', closeModal);
      document.getElementById('ma-cn3-refresh').addEventListener('click', function () { fetchOrders(false); });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) closeModal();
    });
    // Chargement silencieux du badge au démarrage si déjà connecté
    fetchOrders(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
