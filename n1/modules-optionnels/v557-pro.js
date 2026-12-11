/* =============================================================================
   Marketing Automatique — V55.7 « Édition Pro »
   Module additif et non destructif.

   Principes :
   - aucune fonction métier existante n'est remplacée : les fonctions d'écran
     sont enveloppées (patch additif) après le chargement de l'application ;
   - les calculs purs sont exportés pour être testés hors navigateur ;
   - toute écriture de données passe par les fonctions existantes save()/logA()
     et reste donc chiffrée, sauvegardée et synchronisée comme le reste.
   ========================================================================== */
(function () {
  'use strict';

  const VERSION = '55.7';
  const EPS = 0.5;
  const ERR_KEY = 'mkt15_errors';
  const MAX_ERR = 25;

  const asArray = (v) => (Array.isArray(v) ? v : []);
  const toNum = (v) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  };
  const isoDay = (v) => String(v == null ? '' : v).slice(0, 10);
  const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

  function shiftIso(iso, delta) {
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
    if (Number.isNaN(d.getTime())) return iso;
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  function shiftMonth(ym, delta) {
    const y = Number(String(ym).slice(0, 4));
    const m = Number(String(ym).slice(5, 7)) - 1;
    const d = new Date(Date.UTC(y, m + delta, 1));
    return d.toISOString().slice(0, 7);
  }

  /* ------------------------------------------------------------------ */
  /* 1. Stock et rythme de vente                                        */
  /* ------------------------------------------------------------------ */
  function stockOf(p) {
    let bought = 0;
    let sold = 0;
    asArray(p && p.buys).forEach((b) => { bought += toNum(b.qty); });
    asArray(p && p.sales).forEach((s) => { sold += toNum(s.qty); });
    return toNum(p && p.stock) + bought - sold;
  }

  function soldInWindow(p, days, today) {
    const end = isoDay(today);
    const start = shiftIso(end, -(days - 1));
    let qty = 0;
    asArray(p && p.sales).forEach((s) => {
      const d = isoDay(s.date);
      if (d >= start && d <= end) qty += toNum(s.qty);
    });
    return qty;
  }

  function salesVelocity(p, days, today) {
    const span = Math.max(1, Number(days) || 30);
    return soldInWindow(p, span, today) / span;
  }

  function reorderPlan(p, opts) {
    opts = opts || {};
    const today = opts.today || new Date().toISOString().slice(0, 10);
    const windowDays = Math.max(7, Number(opts.windowDays) || 30);
    const coverDays = Math.max(7, Number(opts.coverDays) || 21);
    const daily = salesVelocity(p, windowDays, today);
    const stock = stockOf(p);
    const cover = daily > 0 ? stock / daily : Infinity;
    const floor = Math.max(toNum(p && p.minStock) * 2, daily > 0 ? daily * 7 : 0);
    const target = Math.max(daily * coverDays, floor);
    const suggested = Math.max(0, Math.ceil(target - stock));
    let urgency = 'ok';
    if (stock < -EPS) urgency = 'rupture';
    else if (stock <= 0 && daily > 0) urgency = 'rupture';
    else if (cover < 7) urgency = 'critique';
    else if (cover < 14) urgency = 'bas';
    return {
      daily: Math.round(daily * 100) / 100,
      stock: Math.round(stock * 100) / 100,
      cover: Number.isFinite(cover) ? Math.round(cover * 10) / 10 : null,
      suggested,
      urgency,
      windowDays,
      coverDays
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. Audit d'intégrité (lecture seule + une réparation sûre)         */
  /* ------------------------------------------------------------------ */
  function auditState(state) {
    const items = [];
    const add = (level, code, message, extra) => {
      items.push(Object.assign({ level, code, message }, extra || {}));
    };
    const products = asArray(state && state.products);
    const clients = asArray(state && state.clients);
    const invoices = asArray(state && state.invoices);
    const tasks = asArray(state && state.tasks);
    const users = asArray(state && state.users);
    const expenses = asArray(state && state.expenses);

    const checkIds = (list, label, code) => {
      const seen = new Set();
      list.forEach((row, i) => {
        const id = row && row.id;
        if (!id) {
          add('warn', code + '_NO_ID', label + ' n° ' + (i + 1) + ' sans identifiant interne.', { entity: label, index: i });
          return;
        }
        if (seen.has(id)) add('error', code + '_DUP_ID', label + ' en double : « ' + (row.name || row.no || id) + ' ».', { entity: label, id });
        seen.add(id);
      });
    };

    checkIds(products, 'Produit', 'PRODUCT');
    checkIds(clients, 'Client', 'CLIENT');
    checkIds(invoices, 'Facture', 'INVOICE');
    checkIds(tasks, 'Tâche', 'TASK');
    checkIds(users, 'Compte', 'USER');

    products.forEach((p) => {
      const stock = stockOf(p);
      if (stock < -EPS) {
        add('warn', 'NEGATIVE_STOCK', 'Stock négatif calculé pour « ' + (p.name || 'sans nom') + ' » : ' + stock + ' ' + (p.unit || ''), { entity: 'Produit', id: p.id });
      }
      if (!String(p.name || '').trim()) add('warn', 'PRODUCT_NO_NAME', 'Un produit n’a pas de nom.', { entity: 'Produit', id: p.id });
    });

    const invoiceNos = new Set();
    invoices.forEach((iv) => {
      const no = String(iv.no || '').trim();
      if (no) {
        if (invoiceNos.has(no)) add('error', 'INVOICE_DUP_NO', 'Numéro de facture en double : ' + no + '.', { entity: 'Facture', id: iv.id });
        invoiceNos.add(no);
      }
      const date = isoDay(iv.date);
      if (date && !isIso(date)) add('warn', 'INVOICE_BAD_DATE', 'Date invalide sur la facture ' + (no || iv.id) + '.', { entity: 'Facture', id: iv.id });
      if (Array.isArray(iv.payments)) {
        const paid = iv.payments.reduce((a, p) => a + toNum(p.amt), 0);
        if (Math.abs(paid - toNum(iv.paid)) > EPS) {
          add('warn', 'PAID_MISMATCH', 'Facture ' + (no || iv.id) + ' : « payé » affiché ' + toNum(iv.paid) + ', paiements réellement enregistrés ' + paid + '.', { entity: 'Facture', id: iv.id, fix: 'paid' });
        }
        const open = toNum(iv.total) + toNum(iv.avoir) + EPS;
        if (paid > open) add('warn', 'OVERPAID', 'Facture ' + (no || iv.id) + ' : paiements supérieurs au total.', { entity: 'Facture', id: iv.id });
        iv.payments.forEach((p, i) => {
          if (toNum(p.amt) < 0) add('warn', 'NEGATIVE_PAYMENT', 'Paiement négatif sur la facture ' + (no || iv.id) + '.', { entity: 'Facture', id: iv.id, index: i });
        });
      }
      if (iv.clientId && clients.length && !clients.some((c) => c.id === iv.clientId)) {
        add('info', 'ORPHAN_CLIENT', 'Facture ' + (no || iv.id) + ' liée à un client absent de la liste (historique conservé).', { entity: 'Facture', id: iv.id });
      }
    });

    users.forEach((u) => {
      if (u && !u.pin) add('error', 'USER_NO_PIN', 'Compte sans PIN : ' + (u.name || u.id) + '.', { entity: 'Compte', id: u.id });
      if (u && !['owner', 'manager', 'seller'].includes(u.role)) add('warn', 'USER_BAD_ROLE', 'Rôle inconnu pour ' + (u.name || u.id) + '.', { entity: 'Compte', id: u.id });
    });

    expenses.forEach((x) => {
      if (toNum(x.amt) < 0) add('warn', 'NEGATIVE_EXPENSE', 'Dépense négative : ' + (x.label || x.id) + '.', { entity: 'Dépense', id: x.id });
      if (isoDay(x.date) && !isIso(isoDay(x.date))) add('warn', 'EXPENSE_BAD_DATE', 'Date de dépense invalide : ' + (x.label || x.id) + '.', { entity: 'Dépense', id: x.id });
    });

    const order = { error: 0, warn: 1, info: 2 };
    items.sort((a, b) => order[a.level] - order[b.level]);
    const summary = {
      errors: items.filter((x) => x.level === 'error').length,
      warnings: items.filter((x) => x.level === 'warn').length,
      infos: items.filter((x) => x.level === 'info').length,
      total: items.length
    };
    return { items, summary };
  }

  function repairPaid(state) {
    let fixed = 0;
    asArray(state && state.invoices).forEach((iv) => {
      if (!Array.isArray(iv.payments)) return;
      const paid = iv.payments.reduce((a, p) => a + toNum(p.amt), 0);
      if (Math.abs(paid - toNum(iv.paid)) > EPS) {
        iv.paid = paid;
        fixed += 1;
      }
    });
    return fixed;
  }

  /* ------------------------------------------------------------------ */
  /* 3. Comparatif mensuel                                              */
  /* ------------------------------------------------------------------ */
  function monthSummary(state, ym) {
    const invoices = asArray(state && state.invoices).filter((iv) => isoDay(iv.date).slice(0, 7) === ym);
    const expenses = asArray(state && state.expenses).filter((x) => isoDay(x.date).slice(0, 7) === ym);
    const ca = invoices.reduce((a, iv) => a + toNum(iv.total) - toNum(iv.avoir), 0);
    const collected = asArray(state && state.invoices).reduce(
      (a, iv) => a + asArray(iv.payments).filter((p) => isoDay(p.date).slice(0, 7) === ym).reduce((b, p) => b + toNum(p.amt), 0),
      0
    );
    const dep = expenses.reduce((a, x) => a + toNum(x.amt), 0);
    return { invoices: invoices.length, ca, collected, expenses: dep, result: ca - dep };
  }

  function deltaPct(current, previous) {
    if (!previous) return null;
    return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  }

  function monthCompare(state, ym) {
    const current = monthSummary(state, ym);
    const previous = monthSummary(state, shiftMonth(ym, -1));
    return {
      current,
      previous,
      deltas: {
        ca: deltaPct(current.ca, previous.ca),
        collected: deltaPct(current.collected, previous.collected),
        expenses: deltaPct(current.expenses, previous.expenses),
        result: deltaPct(current.result, previous.result),
        invoices: deltaPct(current.invoices, previous.invoices)
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 4. Journal financier et conformité                                 */
  /* ------------------------------------------------------------------ */
  function financeRows(state) {
    const rows = [];
    asArray(state && state.invoices).forEach((iv) => {
      rows.push({
        date: isoDay(iv.date),
        type: 'Facture',
        ref: String(iv.no || ''),
        party: String(iv.clientName || 'Client'),
        debit: toNum(iv.total),
        credit: 0,
        mode: ''
      });
      asArray(iv.payments).forEach((p) => {
        rows.push({
          date: isoDay(p.date || iv.date),
          type: 'Encaissement',
          ref: String(iv.no || ''),
          party: String(iv.clientName || 'Client'),
          debit: 0,
          credit: toNum(p.amt),
          mode: String(p.mode || '')
        });
      });
    });
    asArray(state && state.expenses).forEach((x) => {
      rows.push({
        date: isoDay(x.date),
        type: 'Dépense',
        ref: String(x.label || x.cat || 'Dépense'),
        party: String(x.cat || ''),
        debit: toNum(x.amt),
        credit: 0,
        mode: ''
      });
    });
    return rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type.localeCompare(b.type)));
  }

  function complianceItems(state) {
    const c = (state && state.inv) || {};
    return [
      { key: 'name', label: 'Nom de l’entreprise', required: true, ok: !!String(c.name || '').trim() },
      { key: 'addr', label: 'Adresse complète', required: true, ok: !!String(c.addr || '').trim() },
      { key: 'phone', label: 'Téléphone', required: true, ok: !!String(c.phone || '').trim() },
      { key: 'nif', label: 'NIF (identifiant fiscal)', required: true, ok: !!String(c.nif || '').trim() },
      { key: 'stat', label: 'STAT', required: true, ok: !!String(c.stat || '').trim() },
      { key: 'rcs', label: 'RCS', required: false, ok: !!String(c.rcs || '').trim() },
      { key: 'conditions', label: 'Conditions de paiement', required: false, ok: !!String(c.conditions || '').trim() },
      { key: 'payInfo', label: 'Moyens de paiement acceptés', required: false, ok: !!String(c.payInfo || '').trim() }
    ];
  }

  const API = {
    VERSION,
    shiftIso,
    shiftMonth,
    stockOf,
    soldInWindow,
    salesVelocity,
    reorderPlan,
    auditState,
    repairPaid,
    monthSummary,
    deltaPct,
    monthCompare,
    financeRows,
    complianceItems
  };

  if (typeof window !== 'undefined') window.MA557 = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return;

  /* ================================================================== */
  /* Partie navigateur                                                   */
  /* ================================================================== */
  if (window.__MA557_PRO_LOADED) return;
  window.__MA557_PRO_LOADED = true;

  const icon = (n) => (typeof ic === 'function' ? ic(n) : '');
  const moneyF = (v) => (typeof money === 'function' ? money(v) : String(Math.round(toNum(v))));
  const escF = (v) => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v));
  const state = () => (typeof S !== 'undefined' ? S : {});

  function ensureStyle() {
    if (document.getElementById('ma557-style')) return;
    const style = document.createElement('style');
    style.id = 'ma557-style';
    style.textContent = [
      '.pro-out{margin-top:10px;display:grid;gap:6px}',
      '.pro-row{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--bg)}',
      '.pro-badge{flex:none;font-size:.68em;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:3px 7px;border-radius:99px}',
      '.pro-badge.err{background:rgba(240,131,117,.16);color:var(--bad)}',
      '.pro-badge.warn{background:rgba(231,180,92,.16);color:#A97616}',
      '.pro-badge.info{background:var(--ac-soft);color:var(--ac)}',
      '.pro-row b{font-size:.86em}.pro-row p{margin:2px 0 0;color:var(--mut);font-size:.76em}',
      '.pro-ok{padding:10px 12px;border-radius:9px;background:var(--ac-soft);color:var(--ac);font-size:.84em}',
      '.pro-banner{position:fixed;left:10px;right:10px;bottom:calc(82px + env(safe-area-inset-bottom));z-index:940;background:var(--sf);border:1px solid var(--ac);border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.28);padding:11px 12px;display:flex;align-items:center;gap:10px}',
      '.pro-banner p{margin:0;flex:1;font-size:.82em}',
      '.pro-table{width:100%;border-collapse:collapse;font-size:.84em}.pro-table th,.pro-table td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:right}.pro-table th:first-child,.pro-table td:first-child{text-align:left}',
      '.pro-up{color:var(--ac);font-weight:700}.pro-down{color:var(--bad);font-weight:700}',
      '@media(max-width:520px){.pro-banner{bottom:calc(76px + env(safe-area-inset-bottom));flex-wrap:wrap}.pro-banner button{width:100%}}',
      /* Correctifs d’affichage V55.7.1 */
      'button,input,select,textarea{font-family:inherit}',
      'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}',
      '.settings-tabs{position:sticky;top:var(--ma-settings-top,92px);z-index:24;background:var(--bg);padding:8px 0 10px;margin:0 0 12px;border-bottom:1px solid var(--line);box-shadow:0 10px 16px -18px rgba(0,0,0,.45)}',
      '.settings-tabs button{font-family:inherit;font-size:clamp(12px,.84em,15px);font-weight:600;line-height:1.25;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:left}',
      '#recov button{font-family:inherit;font-size:.9em;font-weight:600}',
      '#toast .undo{font-family:inherit;font-size:.95em;font-weight:600}',
      '.mdl-prev{background:var(--sf2)!important;border:1px solid var(--line);border-radius:12px;padding:12px;overflow:auto;max-height:80vh;position:sticky;top:calc(var(--ma-settings-top,92px) + 58px)}',
      '.ma-preview-tag{display:flex;align-items:center;gap:6px;margin:0 0 10px;padding:6px 9px;border-radius:8px;background:var(--ac-soft);color:var(--ac);font-size:.74em;font-weight:700;letter-spacing:.02em}',
      '[data-th=dark] .rendu{background:var(--ac-soft);border-color:var(--ac);color:var(--ink)}',
      '[data-th=dark] .rendu b{color:var(--ac)}',
      ':root{color-scheme:light}[data-th=dark]{color-scheme:dark}',
      '@media(min-width:1500px){main>*{max-width:1320px}}@media(min-width:1900px){main>*{max-width:1560px}}'
    ].join('');
    document.head.appendChild(style);
  }

  /* ---------- Correctifs V55.7.1 : thème, sticky, compatibilité ----- */
  function syncThemeChrome() {
    const dark = document.documentElement.dataset.th === 'dark';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#070C0A' : '#0D6B4F');
  }

  function syncLayoutOffsets() {
    const top = document.getElementById('top');
    if (!top) return;
    const height = Math.max(0, Math.round(top.getBoundingClientRect().height) - 1);
    document.documentElement.style.setProperty('--ma-settings-top', height + 'px');
  }

  function watchLayout() {
    syncThemeChrome();
    syncLayoutOffsets();
    const top = document.getElementById('top');
    if (top && typeof ResizeObserver === 'function') {
      try { new ResizeObserver(syncLayoutOffsets).observe(top); } catch (e) { /* ignore */ }
    }
    window.addEventListener('resize', syncLayoutOffsets, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(syncLayoutOffsets, 250), { passive: true });
    if (typeof MutationObserver === 'function') {
      new MutationObserver(syncThemeChrome).observe(document.documentElement, { attributes: true, attributeFilter: ['data-th'] });
    }
    if (typeof applyTheme === 'function') {
      const oldApplyTheme = applyTheme;
      applyTheme = function () { oldApplyTheme(); syncThemeChrome(); };
    }
  }

  function compatCard() {
    const cfg = (typeof v31SbCfg === 'function') ? v31SbCfg() : {};
    const configured = !!(cfg && cfg.url && cfg.key);
    return '<div class="card" id="ma-compat">'
      + '<h2>' + icon('check') + 'Compatibilité Supabase · migrations 001 → 010</h2>'
      + '<p class="sub">Cette version est une surcouche d’interface. Elle n’exécute <b>aucune commande SQL de création, modification ou suppression</b> de table. Vos migrations 001 à 010, vos données et vos policies restent la référence.</p>'
      + '<div class="kv"><span>Schéma attendu</span><b>001 → 010</b></div>'
      + '<div class="kv"><span>DDL exécuté par l’application</span><b>Aucun</b></div>'
      + '<div class="kv"><span>Tables lues / écrites</span><b>workspace_members · workspace_snapshots</b></div>'
      + '<div class="kv"><span>Fonction d’écriture</span><b>save_workspace_snapshot_compressed (migration 008)</b></div>'
      + '<div class="kv"><span>Connecteur</span><b>' + (configured ? 'Configuré sur cet appareil' : 'Non configuré — la vérification nécessite une connexion') + '</b></div>'
      + '<button class="btn s" type="button" data-pro="schema-check" style="margin-top:10px">Vérifier la base (lecture seule)</button>'
      + '<p class="hint" id="ma-compat-status" role="status">La vérification lit une ligne de workspace_snapshots et contrôle la présence des colonnes revision, snapshot, snapshot_gzip. Elle n’écrit rien.</p>'
      + '</div>';
  }

  async function schemaCheck() {
    const out = document.getElementById('ma-compat-status');
    const btn = document.querySelector('[data-pro="schema-check"]');
    if (!out) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Vérification…'; }
    out.style.color = 'var(--mut)';
    out.textContent = 'Connexion à Supabase et lecture seule en cours…';
    try {
      if (typeof v31SbClient !== 'function' || typeof v31SbQuery !== 'function' || typeof v31SbWorkspace !== 'function') {
        throw new Error('Fonctions Supabase indisponibles dans cette version.');
      }
      const client = v31SbClient();
      const auth = await v31SbWithTimeout(client.auth.getUser(), V31_SB_TIMEOUT_MS);
      if (auth.error || !auth.data || !auth.data.user) throw new Error('Connectez-vous d’abord à votre compte Supabase.');
      const workspace = await v31SbWorkspace(client, auth.data.user);
      const result = await v31SbQuery(
        () => client.from('workspace_snapshots').select('workspace_id,revision,snapshot,snapshot_gzip,updated_at').eq('workspace_id', workspace.workspace_id).limit(1),
        'Vérification de compatibilité'
      );
      if (result.error) throw result.error;
      out.style.color = 'var(--ac)';
      out.textContent = '✅ Base compatible avec les migrations 001 → 010 : table workspace_snapshots accessible, colonnes revision / snapshot / snapshot_gzip présentes. Aucune écriture effectuée.';
    } catch (e) {
      out.style.color = 'var(--bad)';
      out.textContent = '❌ Vérification impossible : ' + String((e && e.message) || e || 'erreur inconnue').replace(/\.$/, '') + '. Aucune modification n’a été effectuée.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Vérifier la base (lecture seule)'; }
    }
  }

  /* ---------- Contrôle approfondi (complète integScan) ------------- */
  const EXTRA_CODES = [
    'PRODUCT_DUP_ID','PRODUCT_NO_ID','PRODUCT_NO_NAME',
    'CLIENT_DUP_ID','CLIENT_NO_ID',
    'INVOICE_DUP_ID','INVOICE_NO_ID','INVOICE_DUP_NO','INVOICE_BAD_DATE',
    'TASK_DUP_ID','TASK_NO_ID','USER_DUP_ID','USER_NO_ID','USER_NO_PIN','USER_BAD_ROLE',
    'ORPHAN_CLIENT','NEGATIVE_EXPENSE','EXPENSE_BAD_DATE'
  ];

  function integExtraFindings() {
    const audit = auditState(state());
    return audit.items
      .filter((x) => EXTRA_CODES.includes(x.code))
      .map((x) => ({
        lvl: x.level === 'error' ? 'crit' : x.level === 'warn' ? 'warn' : 'info',
        title: x.message,
        body: 'Contrôle approfondi · ' + x.code
      }));
  }

  function techCard() {
    return '<div class="card"><h2>' + icon('note') + 'Rapport technique & journal financier</h2>'
      + '<p class="sub">Le contrôle approfondi (identifiants, numéros de facture, dates, rôles) est fusionné dans « Contrôle d’intégrité » ci-dessus. Exportez ici un rapport lisible ou le journal des opérations pour votre comptable.</p>'
      + '<div class="sr" style="flex-wrap:wrap">'
      + '<button class="btn s" type="button" data-pro="report">Rapport de diagnostic .txt</button>'
      + '<button class="btn" type="button" data-pro="journal">Journal financier CSV</button>'
      + '</div></div>';
  }

  /* ---------- Comparatif mensuel ----------------------------------- */
  function monthCompareCard() {
    if (typeof monthStats !== 'function' || typeof todayISO !== 'function') return '';
    const ym = todayISO().slice(0, 7);
    const cmp = monthCompare(state(), ym);
    const a = cmp.current;
    const b = cmp.previous;
    if (!a.invoices && !b.invoices && !a.expenses && !b.expenses) return '';
    const fmtDelta = (v) => (v == null ? '<span class="hint">—</span>' : '<span class="' + (v >= 0 ? 'pro-up' : 'pro-down') + '">' + (v >= 0 ? '+' : '') + String(v).replace('.', ',') + ' %</span>');
    const rows = [
      ['Chiffre d’affaires', a.ca, b.ca, cmp.deltas.ca],
      ['Encaissé', a.collected, b.collected, cmp.deltas.collected],
      ['Dépenses', a.expenses, b.expenses, cmp.deltas.expenses],
      ['Résultat (CA − dépenses)', a.result, b.result, cmp.deltas.result],
      ['Factures', a.invoices, b.invoices, cmp.deltas.invoices]
    ];
    const line = (label, cur, prev, delta, isMoney) => '<tr><td>' + label + '</td><td>' + (isMoney ? moneyF(cur) : String(cur)) + '</td><td>' + (isMoney ? moneyF(prev) : String(prev)) + '</td><td>' + fmtDelta(delta) + '</td></tr>';
    return '<div class="card"><h2>' + icon('trend') + 'Comparatif mensuel — ' + escF(ym) + '</h2>'
      + '<p class="sub">Mois en cours comparé au mois précédent (' + escF(shiftMonth(ym, -1)) + '). Les dépenses sont les sorties enregistrées ; les charges fixes ne sont pas déduites ici.</p>'
      + '<div style="overflow-x:auto"><table class="pro-table"><thead><tr><th>Indicateur</th><th>' + escF(ym) + '</th><th>' + escF(shiftMonth(ym, -1)) + '</th><th>Écart</th></tr></thead><tbody>'
      + rows.map((r) => line(r[0], r[1], r[2], r[3], r[0] !== 'Factures')).join('')
      + '</tbody></table></div></div>';
  }

  /* ---------- Conformité des factures ------------------------------ */
  function complianceCard() {
    const items = complianceItems(state());
    const missing = items.filter((x) => x.required && !x.ok);
    const rows = items.map((x) => {
      const status = x.ok
        ? '<span class="pro-up">✓ Renseigné</span>'
        : x.required
          ? '<span class="pro-down">À compléter</span>'
          : '<span class="hint">Facultatif</span>';
      return '<tr><td>' + escF(x.label) + '</td><td>' + status + '</td></tr>';
    }).join('');
    return '<div class="card"><h2>' + icon('note') + 'Conformité des mentions de facture</h2>'
      + '<p class="sub">Contrôle des mentions professionnelles attendues. Le logiciel n’invente aucune donnée : les champs se complètent dans le modèle ci-dessus.</p>'
      + '<div style="overflow-x:auto"><table class="pro-table"><thead><tr><th>Mention</th><th>État</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      + (missing.length
        ? '<p class="hint" style="color:var(--bad)">' + missing.length + ' mention(s) obligatoire(s) manquante(s) : ' + escF(missing.map((x) => x.label).join(', ')) + '. Une facture sans NIF/STAT reste utilisable en interne, mais peut être refusée par un client ou l’administration.</p>'
        : '<div class="pro-ok" style="margin-top:8px">✓ Les mentions obligatoires sont renseignées.</div>')
      + '</div>';
  }

  /* ---------- PWA : mise à jour visible ---------------------------- */
  function setupPwa() {
    if (!('serviceWorker' in navigator)) return;
    let registration = null;
    let reloading = false;

    function showBanner(reg) {
      if (document.getElementById('proUpd')) return;
      const box = document.createElement('div');
      box.id = 'proUpd';
      box.className = 'pro-banner';
      box.setAttribute('role', 'status');
      box.innerHTML = '<p><b>Nouvelle version disponible.</b><br>Rechargez pour l’installer sans perdre vos données.</p><button class="btn" type="button" id="proUpdBtn">Recharger</button>';
      document.body.appendChild(box);
      const btn = box.querySelector('#proUpdBtn');
      btn.onclick = () => {
        btn.disabled = true;
        reloading = true;
        const waiting = (registration && registration.waiting) || (reg && reg.waiting);
        if (waiting) {
          waiting.postMessage({ type: 'SKIP_WAITING' });
          setTimeout(() => { if (reloading) location.reload(); }, 1800);
        } else {
          location.reload();
        }
      };
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) location.reload();
    });

    navigator.serviceWorker.ready.then((reg) => {
      registration = reg;
      if (reg.waiting && navigator.serviceWorker.controller) showBanner(reg);
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) showBanner(reg);
        });
      });
      const timer = setInterval(() => { reg.update().catch(() => {}); }, 6 * 3600 * 1000);
      window.addEventListener('beforeunload', () => clearInterval(timer));
    }).catch(() => {});
  }

  /* ---------- Capture des erreurs techniques ----------------------- */
  function setupErrors() {
    function record(kind, message, stack) {
      try {
        let list = JSON.parse(localStorage.getItem(ERR_KEY) || '[]');
        if (!Array.isArray(list)) list = [];
        list.unshift({
          at: new Date().toISOString(),
          kind: String(kind || 'error'),
          message: String(message || 'Erreur inconnue').slice(0, 300),
          stack: String(stack || '').slice(0, 600)
        });
        localStorage.setItem(ERR_KEY, JSON.stringify(list.slice(0, MAX_ERR)));
      } catch (e) { /* le stockage peut être plein : on n'aggrave pas l'erreur */ }
    }
    window.addEventListener('error', (e) => {
      if (!e) return;
      const msg = e.message || '';
      if (/ResizeObserver loop/i.test(msg)) return;
      record('error', msg, e.error && e.error.stack);
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e && e.reason;
      record('promise', (r && r.message) || String(r || 'Promesse rejetée'), r && r.stack);
    });
  }

  /* ---------- Branchement additif ---------------------------------- */
  ensureStyle();

  if (typeof dataCard === 'function') {
    const oldDataCard = dataCard;
    dataCard = function () { return oldDataCard() + techCard(); };
  }
  if (typeof integScan === 'function') {
    const oldIntegScan = integScan;
    integScan = function () {
      let base = [];
      try { base = oldIntegScan() || []; } catch (e) { base = []; }
      return base.concat(integExtraFindings());
    };
  }
  if (typeof modeleView === 'function') {
    const oldModeleView = modeleView;
    modeleView = function () {
      const base = oldModeleView();
      const tagged = base.replace('<div class="mdl-prev" id="mdlPrev">', '<div class="mdl-prev" id="mdlPrev"><div class="ma-preview-tag">Aperçu imprimable — fond clair volontaire</div>');
      return tagged + complianceCard();
    };
  }
  if (typeof v31TenantsView === 'function') {
    const oldTenantsView = v31TenantsView;
    v31TenantsView = function () { return oldTenantsView() + compatCard(); };
  }
  if (typeof homeTop === 'function') {
    const oldHomeTop = homeTop;
    homeTop = function () { return oldHomeTop() + monthCompareCard(); };
  }

  document.addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('[data-pro]');
    if (!b) return;
    const action = b.dataset.pro;
    if (action === 'report') downloadText('diagnostic-marketing-automatique-' + new Date().toISOString().slice(0, 10) + '.txt', reportText());
    else if (action === 'journal') journalCsv();
    else if (action === 'schema-check') schemaCheck();
  });

  setupErrors();
  setupPwa();
  watchLayout();

  if (typeof curUser === 'function' && curUser() && typeof refresh === 'function') {
    setTimeout(() => { try { refresh(); } catch (e) { /* écran verrouillé : le prochain rendu appliquera les cartes */ } }, 30);
  }
})();
/* V55.8 : correctifs d'affichage clair/sombre + outils du quotidien */
(function(){
  'use strict';
  var css=[
   '.ma-quickbar{position:static!important;display:flex;gap:8px;overflow-x:auto;padding:8px 2px 10px;margin:8px 0;background:transparent!important;border:0!important;box-shadow:none!important;-webkit-overflow-scrolling:touch}',
   '.ma-quickbar button{flex:0 0 auto!important;min-width:0!important;padding:9px 14px!important;border:1px solid var(--line)!important;border-radius:10px!important;background:var(--sf2)!important;color:var(--ink)!important;font:600 .86em/1.2 inherit;white-space:nowrap;cursor:pointer}',
   '#ma-v553-modules input,#ma-v553-modules select,#ecrituresContainer input,#ecrituresContainer select,.ma-tools input{box-sizing:border-box;width:100%;max-width:100%;min-height:44px;padding:10px 12px;margin:6px 0;border:1px solid var(--line);border-radius:10px;background:var(--sf);color:var(--ink);font:inherit}',
   '#ecrituresContainer button,.ma-tools button{min-height:44px;padding:10px 16px;margin:6px 0;border:1px solid var(--ac);border-radius:10px;background:var(--ac);color:var(--btnfg);font:600 .92em inherit;cursor:pointer}',
   '#ecrituresContainer h2{font-size:1.15em;margin:18px 0 6px}',
   '#ma-v553-graphique{display:block;width:100%;background:var(--sf);border:1px solid var(--line);border-radius:12px;margin:10px 0}',
   '.ma-tools{margin:14px 0;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--sf)}.ma-tools h3{margin:0 0 4px;font-size:1.05em}.ma-tools .out{font-weight:600;color:var(--ac);min-height:1.4em}',
   '.ma-tools .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
  ].join('\n');
  function injectCss(){if(document.getElementById('ma-v558-css'))return;var st=document.createElement('style');st.id='ma-v558-css';st.textContent=css;document.head.appendChild(st)}
  var n=function(id){return parseFloat(String(document.getElementById(id).value).replace(/\s/g,'').replace(',','.'))||0};
  var f=function(x){return Math.round(x).toLocaleString('fr-FR')+' Ar'};
  var calcs={
   marge:function(){var a=n('t-achat'),m=n('t-marge'),fr=n('t-frais');var pv=(a+fr)*(1+m/100);return 'Prix de revente conseillé : '+f(pv)+' · gain par unité : '+f(pv-a-fr)},
   epargne:function(){var o=n('t-objectif'),d=n('t-deja'),m=n('t-mois')||1;return 'À mettre de côté : '+f(Math.max(o-d,0)/m)+' par mois pendant '+m+' mois'},
   budget:function(){var r=n('t-revenu');return 'Besoins (50 %) : '+f(r*.5)+' · Envies (30 %) : '+f(r*.3)+' · Épargne (20 %) : '+f(r*.2)},
   remise:function(){var p=n('t-prix'),d=n('t-remise');return 'Prix après remise : '+f(p*(1-d/100))+' · le client économise '+f(p*d/100)}
  };
  function toolsHtml(){return '<section class="ma-tools" id="ma-tools"><h3>Outils du quotidien</h3><p class="hint">Calculs simples, sans internet, sans rien enregistrer.</p>'
   +'<details><summary>Prix de revente et marge</summary><div class="row"><input id="t-achat" inputmode="decimal" placeholder="Prix d’achat (Ar)"><input id="t-frais" inputmode="decimal" placeholder="Frais (Ar)"></div><input id="t-marge" inputmode="decimal" placeholder="Marge voulue (%)"><button type="button" data-ma-calc="marge">Calculer</button><div class="out" id="o-marge"></div></details>'
   +'<details><summary>Objectif d’épargne</summary><input id="t-objectif" inputmode="decimal" placeholder="Objectif (Ar)"><div class="row"><input id="t-deja" inputmode="decimal" placeholder="Déjà épargné (Ar)"><input id="t-mois" inputmode="numeric" placeholder="Nombre de mois"></div><button type="button" data-ma-calc="epargne">Calculer</button><div class="out" id="o-epargne"></div></details>'
   +'<details><summary>Budget du foyer (50/30/20)</summary><input id="t-revenu" inputmode="decimal" placeholder="Revenu du mois (Ar)"><button type="button" data-ma-calc="budget">Calculer</button><div class="out" id="o-budget"></div></details>'
   +'<details><summary>Remise sur un prix</summary><div class="row"><input id="t-prix" inputmode="decimal" placeholder="Prix (Ar)"><input id="t-remise" inputmode="decimal" placeholder="Remise (%)"></div><button type="button" data-ma-calc="remise">Calculer</button><div class="out" id="o-remise"></div></details></section>'}
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ma-calc]');if(!b)return;var k=b.getAttribute('data-ma-calc');try{document.getElementById('o-'+k).textContent=calcs[k]()}catch(x){}});
  function mount(){injectCss();var sec=document.getElementById('ma-v553-modules');if(sec&&!document.getElementById('ma-tools')){var anchor=sec.querySelector('#ecrituresContainer');var d=document.createElement('div');d.innerHTML=toolsHtml();(anchor||sec).parentNode===sec?sec.insertBefore(d.firstChild,anchor||null):sec.appendChild(d.firstChild)}}
  injectCss();
  new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
  mount();
})();

/* V55.8b : revue Achats / Produits / Ventes / Clients (téléphone) */
(function(){
  'use strict';
  var VUES={achats:1,produits:1,ventes:1,clients:1,factures:1};
  var css=[
   '@media(max-width:639px){',
   '.kpis>.kpi:last-child:nth-child(odd){grid-column:1/-1}',
   '#v .card h2{font-size:clamp(1.05rem,4.8vw,1.3rem);line-height:1.25;overflow-wrap:anywhere}',
   '#v table.ma-stack{display:block!important;min-width:0!important;width:100%!important;max-width:100%;table-layout:auto!important;border-collapse:separate;border-spacing:0}',
   '#v table.ma-stack thead{display:none}',
   '#v table.ma-stack tbody,#v table.ma-stack tr,#v table.ma-stack td{display:block;width:auto!important}',
   '#v table.ma-stack tr{margin:0 0 10px;padding:8px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sf)}',
   '#v table.ma-stack td{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 0!important;border:0!important;text-align:right!important;position:static!important;background:transparent!important;white-space:normal!important;min-width:0}',
   '#v table.ma-stack td::before{content:attr(data-label);flex:none;max-width:42%;font:600 .74em "IBM Plex Sans",Roboto,Arial,sans-serif;color:var(--mut);text-align:left}',
   '#v table.ma-stack td:empty{display:none}',
   '#v table.ma-stack tfoot td{font-weight:600}',
   '}',
   '#v input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),#v select,#v textarea{background:var(--sf);color:var(--ink);border:1px solid var(--line);border-radius:10px;font:inherit}',
   '#v input::placeholder,#v textarea::placeholder{color:var(--mut);opacity:.85}',
   '#bcIn{min-height:44px;padding:10px 12px;box-sizing:border-box}',
   '#mkt-v55-install{max-width:46vw}'
  ].join('\n');
  function vue(){var b=document.querySelector('#nav button.on');return b?b.getAttribute('data-g'):''}
  function stack(){
    if(!document.getElementById('ma-v558b-css')){var s=document.createElement('style');s.id='ma-v558b-css';s.textContent=css;document.head.appendChild(s)}
    if(!VUES[vue()])return;
    document.querySelectorAll('#v table').forEach(function(t){
      if(t.classList.contains('ma-stack'))return;
      var th=[].map.call(t.querySelectorAll('thead th'),function(h){return (h.textContent||'').trim()});
      if(th.length<3)return;
      t.querySelectorAll('tbody tr, tfoot tr').forEach(function(tr){[].forEach.call(tr.children,function(td,i){if(td.tagName==='TD'&&th[i])td.setAttribute('data-label',th[i])})});
      t.classList.add('ma-stack');
    });
  }
  var q=0;new MutationObserver(function(){clearTimeout(q);q=setTimeout(stack,60)}).observe(document.documentElement,{childList:true,subtree:true});
  stack();
})();
