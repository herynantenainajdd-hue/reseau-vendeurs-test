/* Marketing Automatique — V3.2.5 / DEV-80 — Panneau « Santé du système »
   Un seul écran qui répond à : « tout est-il en ordre, partout ? »
   - Contrôles LOCAUX (sans réseau) : socle, protection du noyau, traductions, version, cache hors ligne.
   - Contrôles BASE (propriétaire connecté, via M.reseau.rpc) : vague 5 / 048, registre des migrations / 061,
     maturité production / 054, protection RLS / 052. Lecture seule : aucune donnée n'est modifiée.
   Module autonome : s'enregistre comme écran « v80-sante » (menu « Liaison réseau », tuile d'accueil). */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Santé] noyau absent'); return; }
  if (window.__V80SANTE) return;
  window.__V80SANTE = true;

  var E = M.E;
  var ST = { busy: false, ran: false, at: null, cloud: {}, errs: {}, version: null, cache: null, reponses: 0, al: { creees: 0, resolues: 0, derniere: null, err: null } };

  /* ---------- styles (variables du thème existant, clair / sombre automatiques) ---------- */
  (function () {
    if (document.getElementById('v80-css')) return;
    var st = document.createElement('style'); st.id = 'v80-css';
    st.textContent = [
      '.v80-hero{position:relative;overflow:hidden;display:flex;gap:18px;align-items:center;flex-wrap:wrap;padding:20px;border-radius:var(--r,14px);color:var(--panel-ink,#fff);background:linear-gradient(135deg,var(--ac2,#0A5540),var(--ac,#0D6B4F) 60%,#2a8d6c);box-shadow:var(--sh)}',
      '.v80-hero:after{content:"";position:absolute;right:-60px;top:-60px;width:220px;height:220px;border-radius:50%;background:rgba(255,255,255,.08)}',
      '.v80-ring{position:relative;width:104px;height:104px;flex:0 0 104px}',
      '.v80-ring svg{width:104px;height:104px;transform:rotate(-90deg)}',
      '.v80-ring circle{fill:none;stroke-width:9;stroke-linecap:round}',
      '.v80-ring .bg{stroke:rgba(255,255,255,.22)}',
      '.v80-ring .fg{stroke:#fff;transition:stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)}',
      '.v80-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:1.55rem;font-weight:800;letter-spacing:-.02em}',
      '.v80-hero h1{margin:0 0 4px;font-size:1.35rem;line-height:1.2}',
      '.v80-hero p{margin:0;opacity:.9;font-size:.92rem}',
      '.v80-hero .v80-eyebrow{font-size:.72rem;letter-spacing:.09em;text-transform:uppercase;opacity:.8;margin-bottom:6px}',
      '.v80-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
      '.v80-btn{appearance:none;border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);color:#fff;border-radius:999px;padding:9px 15px;font:inherit;font-weight:700;font-size:.88rem;cursor:pointer;transition:background .15s,transform .1s}',
      '.v80-btn:hover{background:rgba(255,255,255,.26)}.v80-btn:active{transform:scale(.97)}',
      '.v80-btn[disabled]{opacity:.6;cursor:progress}',
      '.v80-sec{margin:20px 2px 8px;font-size:.78rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut,#5C6A63)}',
      '.v80-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}',
      '.v80-tile{position:relative;background:var(--sf,#fff);border:1px solid var(--line,#D2D9D1);border-left:5px solid var(--ot,#5C6A63);border-radius:var(--r,14px);padding:14px 14px 12px;box-shadow:var(--sh)}',
      '.v80-tile.ok{border-left-color:var(--ac,#0D6B4F)}.v80-tile.warn{border-left-color:var(--warn,#9C6209)}.v80-tile.ko{border-left-color:var(--bad,#A93A2E)}',
      '.v80-tile h3{margin:0 0 6px;font-size:.95rem;display:flex;align-items:center;gap:8px;justify-content:space-between}',
      '.v80-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:.72rem;font-weight:800;white-space:nowrap;background:var(--ot-soft,#E7EBE6);color:var(--ot,#5C6A63)}',
      '.v80-chip.ok{background:var(--ac-soft,#DDEAE2);color:var(--ac2,#0A5540)}.v80-chip.warn{background:var(--warn-soft,#F8EBD2);color:var(--warn,#9C6209)}.v80-chip.ko{background:var(--bad-soft,#F6DDD8);color:var(--bad,#A93A2E)}',
      '.v80-val{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;line-height:1.15;color:var(--ink,#0E1613)}',
      '.v80-val small{font-size:.78rem;font-weight:600;color:var(--mut,#5C6A63);letter-spacing:0;margin-left:4px}',
      '.v80-det{margin:6px 0 0;font-size:.82rem;line-height:1.4;color:var(--mut,#5C6A63);word-break:break-word}',
      '.v80-note{margin:16px 2px 0;font-size:.8rem;color:var(--mut,#5C6A63)}',
      '.v80-alerte{margin-top:14px;background:var(--sf,#fff);border:1px solid var(--line,#D2D9D1);border-radius:var(--r,14px);padding:12px 14px;box-shadow:var(--sh)}',
      '.v80-lien{appearance:none;border:0;background:none;color:var(--ac,#0D6B4F);font:inherit;font-weight:700;cursor:pointer;text-decoration:underline;padding:0 0 0 6px}',
      '.v80-skel{height:1.5rem;width:46%;border-radius:8px;background:linear-gradient(90deg,var(--line2,#E5EAE2),var(--sf2,#F3F6F0),var(--line2,#E5EAE2));background-size:200% 100%;animation:v80sk 1.2s linear infinite}',
      '@keyframes v80sk{to{background-position:-200% 0}}',
      '@media (prefers-reduced-motion:reduce){.v80-ring .fg,.v80-skel{transition:none;animation:none}}',
      '@media (max-width:480px){.v80-hero{padding:16px}.v80-grid{grid-template-columns:1fr}}'
    ].join('');
    document.head.appendChild(st);
  })();

  /* ---------- utilitaires ---------- */
  function fmt(n) { try { return Number(n).toLocaleString('fr-FR'); } catch (e) { return String(n); } }
  /* Les fonctions 048 à 061 ont des paramètres NOMMÉS (p_workspace…) : on passe par rpcNamed, jamais par p_payload. */
  function rpc(nom, args) {
    var R = M.reseau;
    if (!R || !R.rpcNamed) return Promise.reject(new Error('Supabase non connecté'));
    return R.rpcNamed(nom, args || {});
  }
  function Tx(t) { try { var R = window.RESEAU && window.RESEAU.traduction; return R && R.traduireTexte ? R.traduireTexte(t) : t; } catch (e) { return t; } }
  function optAlertes() { try { return localStorage.getItem('v80_alertes_auto') !== '0'; } catch (e) { return true; } }
  /* Une coupure réseau, une session expirée ou un compte non propriétaire ne sont PAS une panne du système : pas d'alerte. */
  function reseauErr(m) { return !navigator.onLine || /failed to fetch|networkerror|network|réseau|timeout|abort|non connecté|authentication_required|session_expiree|no_session|jwt|permission_refusee|not_owner|forbidden|HTTP 40[13]/i.test(String(m)); }
  function brut(h) { return String(h).replace(/<[^>]+>/g, ''); }
  function lienChiffre(n, unite) { return '<span class="v80-val"><b>' + E(typeof n === 'number' ? fmt(n) : String(n)) + '</b><small>' + E(unite) + '</small></span>'; }

  /* ---------- contrôles locaux ---------- */
  var REQUIS = ['cloudKvGet', 'cloudKvSet', 'cloudBulkMigrate', 'cloudFetchFxPublic', 'cloudPublishFx', 'slugify', 'isValidPhoneMG', 'generateOrderCode', 'calcShippingRegionMG', 'validateCouponPublic', 'i18nExt', 'i18nDev60', 'i18nDev66', 'i18nDev80', 'tr', 'reseauOfficiel', 'reglesOr'];
  function controlesLocaux() {
    var SF = window.SOCLE_FEDERATEUR, out = [];
    if (!SF) {
      out.push({ id: 'socle', titre: 'Socle fédérateur', etat: 'ko', val: 'Absent', det: 'Le fichier socle-federateur.js ne s’est pas chargé.' });
      return out;
    }
    var manque = REQUIS.filter(function (k) { return SF[k] === undefined; });
    var gele = Object.isFrozen(SF);
    out.push({
      id: 'socle', titre: 'Socle fédérateur', etat: (!manque.length && !gele) ? 'ok' : 'ko',
      val: lienChiffre(Object.keys(SF).length, 'fonctions actives'),
      det: manque.length ? ('Manque : ' + manque.slice(0, 6).join(', ')) : (gele ? 'Objet gelé : les extensions ne peuvent pas s’y attacher.' : 'Toutes les extensions sont chargées.')
    });
    var d = Object.getOwnPropertyDescriptor(SF, 'reseauOfficiel');
    out.push({
      id: 'noyau', titre: 'Noyau protégé', etat: (d && d.writable === false && d.configurable === false) ? 'ok' : 'ko',
      val: (d && d.writable === false) ? 'Verrouillé' : 'Modifiable',
      det: 'Le réseau officiel et les règles d’or ne peuvent être ni remplacés ni supprimés.'
    });
    var f = (typeof SF.i18nFusion === 'function') ? SF.i18nFusion() : { fr: {}, mg: {}, en: {} };
    var base = window.RESEAU_I18N || {}, nFr = Object.keys(f.fr).length, nApp = Object.keys(base.fr || {}).length;
    var noms = Object.keys(SF).filter(function (k) { return /^i18n(Ext|Dev\d+)?$/.test(k); });
    var trou = 0;
    noms.forEach(function (n) {
      var dct = SF[n] || {}, cles = Object.keys(dct.fr || {});
      ['mg', 'en'].forEach(function (l) { cles.forEach(function (c) { if (!dct[l] || !String(dct[l][c] || '').trim()) trou++; }); });
    });
    ['mg', 'en'].forEach(function (l) { Object.keys(base.fr || {}).forEach(function (c) { if (!base[l] || !String(base[l][c] || '').trim()) trou++; }); });
    out.push({
      id: 'trad', titre: 'Traductions FR · MG · EN', etat: trou ? 'warn' : 'ok',
      val: lienChiffre(nFr + nApp, 'libellés'),
      det: trou ? (trou + ' traduction(s) manquante(s) dans les dictionnaires.') : 'Les trois langues sont complètes pour chaque libellé.'
    });
    out.push({
      id: 'ver', titre: 'Version du logiciel', etat: ST.version ? 'ok' : 'na',
      val: ST.version ? E('V' + (ST.version.version || '?')) : '…',
      det: ST.version ? ('Build ' + (ST.version.build || '—') + ' · ' + (ST.version.date || '')) : 'Lecture en cours…'
    });
    var c = ST.cache;
    out.push({
      id: 'cache', titre: 'Cache hors ligne', etat: c === null ? 'na' : (c ? (/dev80/.test(c) ? 'ok' : 'warn') : 'warn'),
      val: c === null ? '…' : (c ? 'Actif' : 'Aucun'),
      det: c === null ? 'Lecture en cours…' : (c ? (/dev80/.test(c) ? 'Version à jour : ' + c : 'Ancienne version : fermez puis rouvrez l’application.') : 'Le mode hors ligne n’est pas encore installé sur cet appareil.')
    });
    out.push({
      id: 'net', titre: 'Connexion', etat: navigator.onLine ? 'ok' : 'warn',
      val: navigator.onLine ? 'En ligne' : 'Hors ligne',
      det: (M.reseau && M.reseau.rpc) ? 'Base Supabase connectée.' : 'Base Supabase non connectée sur cet appareil.'
    });
    return out;
  }

  /* ---------- contrôles base de données ---------- */
  function controlesBase() {
    var out = [], c = ST.cloud, er = ST.errs;
    function inconnu(id, titre, nomRpc) {
      var e = er[id];
      if (ST.busy) return { id: id, titre: titre, etat: 'na', val: '<span class="v80-skel"></span>', det: 'Contrôle en cours…' };
      if (e && e.r) return { id: id, titre: titre, etat: 'warn', val: 'Injoignable', det: 'La base n’a pas répondu (réseau ou connexion au compte) : réessayez en ligne.' };
      if (e) return { id: id, titre: titre, etat: 'ko', val: 'Erreur', det: String(e.m).slice(0, 140) + ' · fonction ' + nomRpc };
      return { id: id, titre: titre, etat: 'na', val: '—', det: 'Lancez les contrôles.' };
    }
    var m = c.master;
    out.push(m ? {
      id: 'm48', titre: 'Vague 5 — modules & chaîne (048)', etat: m.status === 'BLOC_BETON_2800_OK' ? 'ok' : 'warn',
      val: lienChiffre(m.modules_total || 0, 'modules'),
      det: 'Protection RLS ' + (m.rls_tables_ok || 0) + '/' + (m.rls_tables_expected || 0) + ' · chaîne d’audit ' + ((m.chain_verification && m.chain_verification.ok) ? 'intègre' : 'à vérifier') + ' (' + ((m.chain_verification && m.chain_verification.checked_entries) || 0) + ' entrée(s)) · accès anonyme ' + (m.anon_blocked_on_048_rpcs ? 'bloqué' : 'OUVERT')
    } : inconnu('m48', 'Vague 5 — modules & chaîne (048)', 'owner_suite_master_048'));
    var v = c.verify;
    out.push(v ? {
      id: 'v61', titre: 'Registre des migrations (061)', etat: v.ok ? 'ok' : 'ko',
      val: lienChiffre(v.checked || 0, 'objets vérifiés'),
      det: v.ok ? ('Aucun objet manquant · ' + (v.ledger_count || 0) + ' migrations inscrites.') : ('Manquent : ' + (v.missing || []).slice(0, 5).map(function (x) { return x.object + ' (' + x.migration + ')'; }).join(', '))
    } : inconnu('v61', 'Registre des migrations (061)', 'owner_schema_verify_061'));
    var r = c.ready;
    out.push(r ? {
      id: 'r54', titre: 'Maturité production (054)', etat: r.status === 'PRODUCTION_READY' ? 'ok' : 'warn',
      val: lienChiffre(r.readiness_score || 0, '/ 100'),
      det: Object.keys(r.components || {}).filter(function (k) { return !r.components[k]; }).length ? ('Composants absents : ' + Object.keys(r.components).filter(function (k) { return !r.components[k]; }).join(', ')) : 'Coupons, alertes, chaîne d’audit, catalogue et cloud sont en place.'
    } : inconnu('r54', 'Maturité production (054)', 'owner_final_readiness_054'));
    var s = c.rls;
    var tabs = s && Array.isArray(s.tables) ? s.tables : null;
    var sans = tabs ? tabs.filter(function (t) { return !t.rls_enabled; }) : [];
    out.push(tabs ? {
      id: 's52', titre: 'Protection des tables (052)', etat: sans.length ? 'ko' : 'ok',
      val: lienChiffre(tabs.length - sans.length + ' / ' + tabs.length, 'tables protégées'),
      det: sans.length ? ('Sans RLS : ' + sans.map(function (t) { return t.table_name; }).join(', ')) : 'Chaque table sensible refuse l’accès hors des règles prévues.'
    } : inconnu('s52', 'Protection des tables (052)', 'owner_rls_audit_052'));
    return out;
  }

  /* ---------- score global ---------- */
  function score(liste) {
    var n = 0, p = 0;
    liste.forEach(function (x) { if (x.etat === 'na') return; n++; p += x.etat === 'ok' ? 1 : (x.etat === 'warn' ? 0.5 : 0); });
    return n ? Math.round(100 * p / n) : null;
  }
  var CHIP = { ok: '✓ OK', warn: '⚠ À surveiller', ko: '✕ Problème', na: '… En attente' };

  function tuile(x) {
    return '<div class="v80-tile ' + x.etat + '"><h3><span>' + E(x.titre) + '</span><span class="v80-chip ' + x.etat + '">' + E(CHIP[x.etat]) + '</span></h3>' +
      '<div>' + (/^</.test(String(x.val)) ? x.val : '<span class="v80-val">' + E(x.val) + '</span>') + '</div>' +
      '<p class="v80-det">' + E(x.det) + '</p></div>';
  }

  /* ---------- exécution ---------- */
  function rafraichir() { if (document.querySelector('[data-v80-root]') && M.go) M.go('v80-sante'); }
  function lireLocalAsync() {
    var p1 = fetch('./version.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { ST.version = j; }).catch(function () { ST.version = null; });
    var p2 = (window.caches && caches.keys) ? caches.keys().then(function (k) { var n = k.filter(function (x) { return x.indexOf('mkt-auto-shell-') === 0; }); ST.cache = n.length ? n[n.length - 1] : ''; }).catch(function () { ST.cache = ''; }) : Promise.resolve().then(function () { ST.cache = ''; });
    return Promise.all([p1, p2]);
  }
  function tous() { return controlesLocaux().concat(controlesBase()); }
  /* Contrôles qui méritent une alerte : rouge (critique) ; pour la base seulement, orange (avertissement) quand ce n'est pas une simple coupure réseau. */
  function candidatsAlertes() {
    var out = [];
    controlesBase().forEach(function (x) { if (x.etat === 'ko') out.push({ id: x.id, sev: 'critical', x: x }); else if (x.etat === 'warn' && !(ST.errs[x.id])) out.push({ id: x.id, sev: 'warn', x: x }); });
    controlesLocaux().forEach(function (x) { if (x.etat === 'ko') out.push({ id: x.id, sev: 'critical', x: x }); });
    return out;
  }
  function syncAlertes() {
    if (!optAlertes() || !ST.reponses) return Promise.resolve();
    return rpc('owner_list_alerts', { p_include_done: false }).then(function (r) {
      var ouvertes = {};
      ((r && r.alerts) || []).forEach(function (a) { if (/^sante-/.test(a.category)) (ouvertes[a.category] = ouvertes[a.category] || []).push(a); });
      var taches = [], cr = 0, re = 0, vus = {}, titres = [];
      candidatsAlertes().forEach(function (c) {
        var cat = 'sante-' + c.id; vus[cat] = 1;
        if (ouvertes[cat]) return;                                     /* déjà signalée : jamais de doublon */
        taches.push(rpc('owner_create_alert', { p_source_app: 'SYS', p_severity: c.sev, p_category: cat,
          p_message: ('Santé du système — ' + c.x.titre + ' : ' + brut(c.x.val) + '. ' + c.x.det).slice(0, 480),
          p_meta: { origine: 'v80-sante', controle: c.id, build: 'DEV-80' } }).then(function () { cr++; titres.push(Tx(c.x.titre)); }));
      });
      tous().forEach(function (x) {                                   /* le contrôle est redevenu vert : on referme l'alerte */
        var cat = 'sante-' + x.id;
        if (x.etat === 'ok' && !vus[cat] && ouvertes[cat]) ouvertes[cat].forEach(function (a) { taches.push(rpc('owner_resolve_alert', { p_alert_id: a.id }).then(function () { re++; })); });
      });
      return Promise.all(taches).then(function () {
        ST.al.creees += cr; ST.al.resolues += re; ST.al.derniere = new Date(); ST.al.err = null;
        if (cr) { M.toast('Santé du système : ' + cr + ' alerte(s) créée(s)', true); if (window.V80_NOTIF) V80_NOTIF.notifier('⚠ Santé du système', Tx(cr + ' alerte(s) créée(s)') + ' : ' + titres.join(', '), { tag: 'v80-sante', renotify: true, vue: 'v80-sante' }); }
        else if (re) M.toast('Santé du système : ' + re + ' alerte(s) résolue(s) ✓');
      });
    }).catch(function (e) { ST.al.err = (e && e.message) || String(e); });
  }
  function lancer(opt) {
    var silencieux = !!(opt && opt.silencieux);
    if (ST.busy) return Promise.resolve();
    ST.busy = true; ST.errs = {};
    if (!silencieux) rafraichir();
    function un(id, nom, cle) {
      return rpc(nom).then(function (r) { ST.cloud[cle] = r; })
        .catch(function (e) { var m = (e && e.message) || String(e); ST.cloud[cle] = null; ST.errs[id] = { m: m, r: reseauErr(m) }; });
    }
    return Promise.all([
      lireLocalAsync(),
      un('m48', 'owner_suite_master_048', 'master'),
      un('v61', 'owner_schema_verify_061', 'verify'),
      un('r54', 'owner_final_readiness_054', 'ready'),
      un('s52', 'owner_rls_audit_052', 'rls')
    ]).then(function () {
      ST.reponses = ['master', 'verify', 'ready', 'rls'].filter(function (k) { return ST.cloud[k]; }).length;
      ST.busy = false; ST.ran = true; ST.at = new Date();
      return syncAlertes();
    }).then(function () { rafraichir(); });
  }
  /* Surveillance automatique : une fois par jour au plus, en arrière-plan, si la base répond (lecture seule + alertes). */
  function auto() {
    if (!optAlertes() || ST.busy) return;
    var R = M.reseau; if (!R || !R.rpcNamed || !navigator.onLine) return;
    var jour = new Date().toISOString().slice(0, 10), deja = null;
    try { deja = localStorage.getItem('v80_auto_jour'); } catch (e) { /* stockage indisponible */ }
    if (deja === jour) return;
    lancer({ silencieux: true }).then(function () { if (ST.reponses) { try { localStorage.setItem('v80_auto_jour', jour); } catch (e) { /* ignoré */ } } });
  }
  setTimeout(auto, 12000);
  window.addEventListener('online', function () { setTimeout(auto, 3000); });
  function rapport() {
    var l = tous();
    return ['=== SANTÉ DU SYSTÈME — ' + (ST.at || new Date()).toLocaleString('fr-FR') + ' ===']
      .concat(l.map(function (x) { return '[' + x.etat.toUpperCase() + '] ' + x.titre + ' : ' + String(x.val).replace(/<[^>]+>/g, '') + ' — ' + x.det; }))
      .concat(['Score global : ' + score(l) + ' %']).join('\n');
  }

  /* ---------- écran ---------- */
  function vue() {
    if (!ST.ran && !ST.busy) {
      lireLocalAsync().then(rafraichir);
      setTimeout(lancer, 0);
    }
    var loc = controlesLocaux(), bas = controlesBase(), tous = loc.concat(bas), sc = score(tous);
    var r = 46, circ = 2 * Math.PI * r, off = sc === null ? circ : circ * (1 - sc / 100);
    var titre = ST.busy ? 'Contrôle en cours…' : (sc === null ? 'En attente des contrôles' : (sc === 100 ? 'Tout est en ordre' : (sc >= 75 ? 'Presque parfait' : 'À corriger')));
    var sous = ST.busy ? 'Lecture de la base et du poste, sans rien modifier.' : (ST.at ? ('Dernière vérification : ' + ST.at.toLocaleString('fr-FR')) : 'Lancez les contrôles pour voir l’état réel.');
    return '<div data-v80-root>' +
      '<div class="v80-hero"><div class="v80-ring" aria-label="Score de santé"><svg viewBox="0 0 104 104"><circle class="bg" cx="52" cy="52" r="' + r + '"/><circle class="fg" cx="52" cy="52" r="' + r + '" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><b>' + (sc === null ? '…' : sc + '%') + '</b></div>' +
      '<div style="flex:1;min-width:200px"><p class="v80-eyebrow">Santé du système</p><h1>' + E(titre) + '</h1><p>' + E(sous) + '</p>' +
      '<div class="v80-actions"><button type="button" class="v80-btn" data-v80="run"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Contrôle en cours…' : '🛡️ Lancer tous les contrôles') + '</button>' +
      '<button type="button" class="v80-btn" data-v80="copy">📋 Copier le rapport</button></div></div></div>' +
      '<div class="v80-alerte"><p class="v80-det"><b>🔔 Alertes automatiques</b> : <b>' + (optAlertes() ? 'activées' : 'désactivées') + '</b> <button type="button" class="v80-lien" data-v80="alertes">' + (optAlertes() ? 'Désactiver' : 'Activer') + '</button></p>' +
      '<p class="v80-det">Une alerte est créée dans la boîte d’alertes quand un contrôle passe au rouge, et résolue d’elle-même quand il redevient vert, sans doublon.</p>' +
      '<p class="v80-det">📱 <b>Notification sur ce téléphone</b> : <b>' + (window.V80_NOTIF && V80_NOTIF.actif() ? 'activée' : 'désactivée') + '</b> <button type="button" class="v80-lien" data-v80="langues">Régler</button></p>' +
      (ST.al.derniere ? '<p class="v80-det">' + E(ST.al.creees + ' alerte(s) créée(s) · ' + ST.al.resolues + ' résolue(s)') + '</p>' : '') +
      (ST.al.err ? '<p class="v80-det">' + E('Alertes non synchronisées : ' + String(ST.al.err).slice(0, 120)) + '</p>' : '') + '</div>' +
      '<div class="v80-sec">Sur cet appareil</div><div class="v80-grid">' + loc.map(tuile).join('') + '</div>' +
      '<div class="v80-sec">Base de données Supabase</div><div class="v80-grid">' + bas.map(tuile).join('') + '</div>' +
      '<p class="v80-note">Lecture seule : ces contrôles ne modifient aucune donnée. En cas d’écart, le nom de la fonction ou de la migration concernée est indiqué sur la carte.</p>' +
      '</div>';
  }
  M.reg('v80-sante', vue, 'Santé du système');
  /* Écran « Langues et notifications » (les autres logiciels l'ouvrent par le bouton 🌐) */
  M.reg('v80-langues', function () { return '<div data-v80l-root style="max-width:640px">' + (window.LANGUES_AUTO ? window.LANGUES_AUTO.panneauHTML() : '<p>Module indisponible</p>') + '</div>'; }, 'Langues et notifications');
  var minuterie = 0;
  if (window.LANGUES_AUTO) window.LANGUES_AUTO.abonner(function () { clearTimeout(minuterie); minuterie = setTimeout(function () { if (document.querySelector('[data-v80l-root]') && M.go) M.go('v80-langues'); }, 150); });

  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-v80]') : null;
    if (!b) return;
    ev.preventDefault();
    var a = b.getAttribute('data-v80');
    if (a === 'run') { ST.ran = false; lancer(); }
    if (a === 'langues' && M.go) M.go('v80-langues');
    if (a === 'alertes') { try { localStorage.setItem('v80_alertes_auto', optAlertes() ? '0' : '1'); } catch (e) { /* ignoré */ } rafraichir(); }
    if (a === 'copy') {
      var t = rapport();
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { M.toast('Rapport copié ✓'); }).catch(function () { M.toast('Copie impossible : sélectionnez le texte manuellement', true); });
    }
  });
})();
