/* Marketing Automatique — V3.2.5 « Noyau unique » (DEV-31).
   Couche d'évolution : noyau commun, bus d'événements interne, file de synchronisation,
   machine à remonter le temps, coffre-fort de sauvegarde, tableau de bord Pouls,
   mode connexion faible, assistant de démarrage, multilingue, rapport hebdomadaire,
   carnet d'idées, mode équipe, recherche universelle et cinq espaces de navigation.

   Principes : aucun stockage parallèle ; toutes les données vivent dans S.v323 et suivent
   donc la sauvegarde JSON, le chiffrement local, l'instantané Supabase et les migrations
   existantes. Aucune table, aucune migration SQL nouvelle. */
(function () {
  'use strict';
  if (window.__MA323) return;

  /* ------------------------------------------------------------------ */
  /* 0. Accès au noyau existant                                          */
  /* ------------------------------------------------------------------ */
  var VERSION = '3.2.5';
  /* Objet partagé avec les modules 8.1 à 8.6 : déclaré AVANT init() (corrige « M is not defined »). */
  var M = window.MA323 = window.MA323 || {};
  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function E(v) { return (typeof esc === 'function') ? esc(v) : String(v == null ? '' : v).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  function U() { return (typeof uid === 'function') ? uid() : Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function C(v) { return (typeof money === 'function') ? money(v) : (Math.round(+v || 0)).toLocaleString('fr-FR') + ' Ar'; }
  function N(v, lo, hi) { var n = Number(v); if (!isFinite(n)) n = 0; if (lo != null && n < lo) n = lo; if (hi != null && n > hi) n = hi; return n; }
  function today() { return (typeof todayISO === 'function') ? todayISO() : new Date().toISOString().slice(0, 10); }
  function addDays(iso, n) { return (typeof window.addDays === 'function') ? window.addDays(iso, n) : iso; }
  function fmtDate(iso) { if (!iso) return '—'; var p = String(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso); }
  function fmtDT(ts) { var d = new Date(ts); return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function daysBetween(a, b) { var x = new Date(String(a).slice(0, 10) + 'T00:00:00'); var y = new Date(String(b).slice(0, 10) + 'T00:00:00'); return Math.round((y - x) / 864e5); }
  function sum(arr, f) { return (arr || []).reduce(function (a, x) { return a + N(f ? f(x) : x); }, 0); }
  function uniq(arr) { var o = {}, r = []; (arr || []).forEach(function (x) { if (!o[x]) { o[x] = 1; r.push(x); } }); return r; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function state() { return (typeof S !== 'undefined') ? S : null; }
  function saveApp() { try { if (typeof save === 'function') save(); } catch (e) { } }
  function renderApp() { try { if (typeof refresh === 'function') refresh(); else if (typeof render === 'function') render(); } catch (e) { console.warn('[V' + VERSION + '] rendu', e); } }
  function toastApp(m, u) { try { if (typeof toast === 'function') return toast(m, u); } catch (e) { } }
  function confirmApp(m, ok, d) { try { if (typeof yes === 'function') return yes(m, ok, d); } catch (e) { } return Promise.resolve(window.confirm(m)); }
  function promptApp(title, fields, desc) { try { if (typeof ask === 'function') return ask(title, fields, desc); } catch (e) { } return Promise.resolve(null); }
  function logApp(m) { try { if (typeof logA === 'function') logA('[V' + VERSION + '] ' + m); } catch (e) { } }
  function user() { try { return (typeof curUser === 'function') ? curUser() : null; } catch (e) { return null; } }
  function canManageRole() { try { if (typeof canManage !== 'undefined' && typeof canManage === 'function') return canManage(); } catch (e) { } return true; }
  function roleLabel(r) { return ({ owner: 'Propriétaire', manager: 'Gérant', seller: 'Vendeur', employee: 'Employé', reader: 'Lecteur' })[r] || r || '—'; }

  /* ------------------------------------------------------------------ */
  /* 1. État : un seul objet, dans la sauvegarde existante               */
  /* ------------------------------------------------------------------ */
  function X() {
    var s = state(); if (!s) return null;
    if (!s.v323 || typeof s.v323 !== 'object' || Array.isArray(s.v323)) s.v323 = {};
    var x = s.v323;
    if (!x.v) x.v = 1;
    if (!x.lang) x.lang = 'fr';
    if (!x.onboard || typeof x.onboard !== 'object') x.onboard = { done: false, profile: '', size: '', goals: [] };
    if (!x.modules || typeof x.modules !== 'object') x.modules = {};
    ['auto', 'shop', 'money', 'academy', 'farm', 'daily'].forEach(function (k) { if (x.modules[k] == null) x.modules[k] = true; });
    if (!x.prefs || typeof x.prefs !== 'object') x.prefs = {};
    if (x.prefs.weak == null) x.prefs.weak = false;
    if (x.prefs.autoBak == null) x.prefs.autoBak = false;
    if (x.prefs.weekly == null) x.prefs.weekly = true;
    if (!x.prefs.lastWeekly) x.prefs.lastWeekly = '';
    if (!x.prefs.lastBak) x.prefs.lastBak = '';
    ['bus', 'hist', 'trash', 'rules', 'campaigns', 'templates', 'segments', 'quotes', 'expenses', 'ideas', 'comments', 'activity', 'lessons', 'courses', 'plots', 'crops', 'coopMembers', 'marketPrices', 'budget', 'savings', 'reminders', 'shopping', 'notices'].forEach(function (k) { if (!Array.isArray(x[k])) x[k] = []; });
    if (!x.quiz || typeof x.quiz !== 'object') x.quiz = {};
    if (!x.progress || typeof x.progress !== 'object') x.progress = {};
    if (!x.sync || typeof x.sync !== 'object') x.sync = { queue: [], lastPush: 0, lastPull: 0, pending: 0 };
    if (!Array.isArray(x.sync.queue)) x.sync.queue = [];
    if (!x.metrics || typeof x.metrics !== 'object') x.metrics = { writes: 0, pushes: 0, pulls: 0, bytesOut: 0 };
    if (!x.shop || typeof x.shop !== 'object') x.shop = { threshold: 5, receipts: [] };
    if (!x.money || typeof x.money !== 'object') x.money = { tvaDefault: 0 };
    if (!x.team || typeof x.team !== 'object') x.team = { assignments: {} };
    return x;
  }
  function prefs() { var x = X(); return x ? x.prefs : {}; }

  /* ------------------------------------------------------------------ */
  /* 2. i18n — fichiers de traduction séparés (fr / mg / en)             */
  /* ------------------------------------------------------------------ */
  var DIC = {
    accueil: { fr: 'Accueil', mg: 'Fandraisana', en: 'Home' },
    liaison: { fr: 'Liaison', mg: 'Fifandraisana', en: 'Link' },
    marketing: { fr: 'Marketing', mg: 'Varotra sy dokambarotra', en: 'Marketing' },
    commerce: { fr: 'Commerce et gestion', mg: 'Varotra sy fitantanana', en: 'Commerce & management' },
    apprendre: { fr: 'Apprendre', mg: 'Fianarana', en: 'Learn' },
    reglages: { fr: 'Réglages', mg: 'Fandrindrana', en: 'Settings' },
    mkt_t: { fr: 'Faire tourner le marketing sans y penser', mg: 'Ataovy mandeha ny marketing tsy misy eritreritra', en: 'Run marketing without thinking about it' },
    mkt_s: { fr: 'Règles, campagnes et relances branchées sur les contacts, le stock et le calendrier.', mg: 'Fitsipika, fanentanana ary fanarahamaso mifandray amin’ny mpanjifa, ny tahiry sy ny kalandrie.', en: 'Rules, campaigns and follow-ups wired to contacts, stock and calendar.' },
    com_t: { fr: 'Vendre, encaisser, suivre', mg: 'Mivarotra, mandray vola, manara-maso', en: 'Sell, collect, track' },
    com_s: { fr: 'Un noyau unique : produits, clients, transactions et documents partagés par tous les modules.', mg: 'Fototra tokana : vokatra, mpanjifa, fifanakalozana ary antontan-taratasy zarain’ny modules rehetra.', en: 'One core: products, customers, transactions and documents shared by every module.' },
    aca_t: { fr: 'Apprendre dans le logiciel', mg: 'Mianatra ao anatin’ny rindranasa', en: 'Learn inside the app' },
    aca_s: { fr: 'Micro-leçons de 3 à 5 minutes, quiz, progression — utilisables hors ligne.', mg: 'Lesona fohy 3 ka hatramin’ny 5 minitra, fanadinana, fandrosoana — azo ampiasaina tsy misy internet.', en: '3–5 minute micro-lessons, quizzes, progress — usable offline.' },
    reg_t: { fr: 'Réglages du noyau', mg: 'Fandrindrana ny fototra', en: 'Core settings' },
    reg_s: { fr: 'Langue, modules, sauvegarde, équipe, quotas et traçabilité.', mg: 'Fiteny, modules, fitehirizana, ekipa, fetra ary fanarahan-dia.', en: 'Language, modules, backup, team, quotas and traceability.' },
    aujourdhui: { fr: 'Aujourd’hui', mg: 'Androany', en: 'Today' },
    bonjour: { fr: 'Bonjour', mg: 'Manao ahoana', en: 'Hello' },
    rechercher: { fr: 'Rechercher partout', mg: 'Hikaroka amin’ny rehetra', en: 'Search everywhere' },
    modules: { fr: 'Modules', mg: 'Singa fiasa', en: 'Modules' },
    langue: { fr: 'Langue', mg: 'Fiteny', en: 'Language' },
    sauvegarde: { fr: 'Sauvegarde', mg: 'Fitahirizana', en: 'Backup' },
    restaurer: { fr: 'Restaurer', mg: 'Avereno', en: 'Restore' },
    equipe: { fr: 'Équipe', mg: 'Ekipa', en: 'Team' },
    idee: { fr: 'Carnet d’idées', mg: 'Boky hevitra', en: 'Idea notebook' },
    quotidien: { fr: 'Mon quotidien', mg: 'Ny andavanandro', en: 'Daily life' },
    academie: { fr: 'Académie', mg: 'Akademia', en: 'Academy' },
    boutique: { fr: 'Boutique et caisse', mg: 'Fivarotana sy vola', en: 'Shop & till' },
    gestion: { fr: 'Gestion claire', mg: 'Fitantanana mazava', en: 'Clear accounting' },
    champ: { fr: 'Champ connecté', mg: 'Saha mifandray', en: 'Connected field' },
    pilote: { fr: 'Pilote automatique', mg: 'Mpanampy mandeha ho azy', en: 'Autopilot' },
    pouls: { fr: 'Pouls', mg: 'Fitempon’ny asa', en: 'Pulse' },
    rapport: { fr: 'Rapport hebdomadaire', mg: 'Tatitra isan-kerinandro', en: 'Weekly report' },
    historique: { fr: 'Machine à remonter le temps', mg: 'Milina mamerina ny lasa', en: 'Time machine' },
    versions: { fr: 'Journal des versions', mg: 'Diary ny kinova', en: 'Version log' },
    aide: { fr: 'Aide intégrée', mg: 'Fanampiana', en: 'Help' },
    ajouter: { fr: 'Ajouter', mg: 'Ampio', en: 'Add' },
    enregistrer: { fr: 'Enregistrer', mg: 'Tehirizo', en: 'Save' },
    annuler: { fr: 'Annuler', mg: 'Ajanona', en: 'Cancel' },
    supprimer: { fr: 'Supprimer', mg: 'Fafao', en: 'Delete' },
    modifier: { fr: 'Modifier', mg: 'Ovay', en: 'Edit' },
    vendre: { fr: 'Vendre', mg: 'Varoy', en: 'Sell' },
    encaisser: { fr: 'Encaisser', mg: 'Handray vola', en: 'Take payment' },
    total: { fr: 'Total', mg: 'Fitambarany', en: 'Total' },
    quantite: { fr: 'Quantité', mg: 'Habetsaka', en: 'Quantity' },
    prix: { fr: 'Prix', mg: 'Vidiny', en: 'Price' },
    stock: { fr: 'Stock', mg: 'Tahiry', en: 'Stock' },
    clients: { fr: 'Clients', mg: 'Mpanjifa', en: 'Customers' },
    produits: { fr: 'Produits', mg: 'Vokatra', en: 'Products' },
    ventes: { fr: 'Ventes', mg: 'Varotra', en: 'Sales' },
    taches: { fr: 'Tâches', mg: 'Asa', en: 'Tasks' },
    depenses: { fr: 'Dépenses', mg: 'Fandaniana', en: 'Expenses' },
    recettes: { fr: 'Recettes', mg: 'Vola miditra', en: 'Income' },
    objectif: { fr: 'Objectif', mg: 'Tanjona', en: 'Goal' },
    epargne: { fr: 'Épargne', mg: 'Fitahirizam-bola', en: 'Savings' },
    rappels: { fr: 'Rappels', mg: 'Fampahatsiahivana', en: 'Reminders' },
    lecon: { fr: 'Leçon', mg: 'Lesona', en: 'Lesson' },
    progression: { fr: 'Progression', mg: 'Fandrosoana', en: 'Progress' },
    parcelle: { fr: 'Parcelle', mg: 'Tanim-boly', en: 'Plot' },
    culture: { fr: 'Culture', mg: 'Volena', en: 'Crop' },
    recolte: { fr: 'Récolte', mg: 'Vokatra', en: 'Harvest' },
    cooperative: { fr: 'Coopérative', mg: 'Koperativa', en: 'Cooperative' },
    devis: { fr: 'Devis', mg: 'Tolotra', en: 'Quote' },
    facture: { fr: 'Facture', mg: 'Faktiora', en: 'Invoice' },
    semaine: { fr: 'Semaine', mg: 'Herinandro', en: 'Week' },
    mois: { fr: 'Mois', mg: 'Volana', en: 'Month' },
    journal: { fr: 'Journal des décisions', mg: 'Diary fanapahan-kevitra', en: 'Decision log' },
    faible: { fr: 'Mode connexion faible', mg: 'Mode fifandraisana malemy', en: 'Weak connection mode' },
    fermer: { fr: 'Fermer', mg: 'Hidio', en: 'Close' },
    retour: { fr: 'Retour', mg: 'Hiverina', en: 'Back' },
    oui: { fr: 'Oui', mg: 'Eny', en: 'Yes' },
    non: { fr: 'Non', mg: 'Tsia', en: 'No' },
    pont: { fr: 'Liaison réseau N°1 ⇄ N°2', mg: 'Fifandraisana tambajotra N°1 ⇄ N°2', en: 'Network Link #1 ⇄ #2' },
    codes: { fr: 'Studio QR Code & Codes-barres', mg: 'Studio Kaody QR & Kaody bara', en: 'QR Code & Barcode Studio' },
    messages: { fr: 'Messagerie Équipe Pro', mg: 'Hafatra Ekipa Matihanina', en: 'Pro Team Messaging' },
    demandes: { fr: 'Demandes & messages', mg: 'Fangatahana & hafatra', en: 'Requests & Messages' },
    actualiser: { fr: 'Actualiser', mg: 'Havaozina', en: 'Refresh' },
    rafraichirPull: { fr: 'Tirer vers le bas pour actualiser', mg: 'Tariho midina hanavao', en: 'Pull down to refresh' },
    profils: { fr: 'Profils équipe', mg: 'Mombamomba ny ekipa', en: 'Team Profiles' },
    vendeurs: { fr: 'Vendeurs N°1–N°5', mg: 'Mpivarotra N°1–N°5', en: 'Sellers #1–#5' },
    appareils: { fr: 'Appareils', mg: 'Fitaovana', en: 'Devices' },
    prixP1P4: { fr: 'Prix P1–P4', mg: 'Vidiny P1–P4', en: 'Prices P1–P4' },
    groupe: { fr: 'Groupe équipe', mg: 'Vondrona ekipa', en: 'Team Group' },
    nonLus: { fr: 'Non lus', mg: 'Tsy mbola voavaky', en: 'Unread' },
    enLigne: { fr: 'En ligne', mg: 'Mavitrika', en: 'Online' },
    tous: { fr: 'Tous', mg: 'Rehetra', en: 'All' },
    modeJour: { fr: 'Mode Jour', mg: 'Maody Atoandro', en: 'Day Mode' },
    modeNuit: { fr: 'Mode Nuit', mg: 'Maody Alina', en: 'Night Mode' }
  };
  function t(k, d) {
    var x = X(); var lg = (x && x.lang) || 'fr'; var r = DIC[k];
    if (r) return r[lg] || r.fr || d || k;
    var S = window.SOCLE_FEDERATEUR;
    if (S && typeof S.tr === 'function') {
      var ts = S.tr(k, lg);
      if (ts && ts !== k) return ts;
    }
    return d || k;
  }
  function lang() { var x = X(); return (x && x.lang) || 'fr'; }

  /* ------------------------------------------------------------------ */
  /* 3. Bus d'événements, historique, corbeille, file                    */
  /* ------------------------------------------------------------------ */
  function bus(type, payload) {
    var x = X(); if (!x) return;
    x.bus.unshift({ id: U(), at: Date.now(), type: type, payload: payload || {} });
    if (x.bus.length > 120) x.bus.length = 120;
    try { window.dispatchEvent(new CustomEvent('ma323:' + type, { detail: payload || {} })); } catch (e) { }
  }
  function hist(coll, rec, label) {
    var x = X(); if (!x || !rec) return;
    x.hist.unshift({ id: U(), at: Date.now(), coll: coll, ref: rec.id || '', label: String(label || 'Modification'), rec: JSON.parse(JSON.stringify(rec)), by: (user() || {}).name || '' });
    if (x.hist.length > 60) x.hist.length = 60;
  }
  function pathGet(path) {
    var s = state(), p = String(path).split('.'), cur = s;
    for (var i = 0; i < p.length; i++) { if (!cur) return null; cur = cur[p[i]]; }
    return cur;
  }
  function pathSet(path, val) {
    var s = state(), p = String(path).split('.'), cur = s;
    for (var i = 0; i < p.length - 1; i++) { if (!cur[p[i]]) cur[p[i]] = {}; cur = cur[p[i]]; }
    cur[p[p.length - 1]] = val;
  }
  function trash(coll, rec, label) {
    var x = X(); if (!x || !rec) return;
    x.trash.unshift({ id: U(), at: Date.now(), coll: coll, label: String(label || ''), rec: JSON.parse(JSON.stringify(rec)) });
    if (x.trash.length > 120) x.trash.length = 120;
  }
  function purge() {
    var x = X(); if (!x) return { hist: 0, trash: 0 };
    var lim = Date.now() - 30 * 864e5, n = 0;
    var before = x.trash.length;
    x.trash = x.trash.filter(function (e) { return (+e.at || 0) > lim; });
    n = before - x.trash.length;
    if (x.hist.length > 60) x.hist.length = 60;
    return { trash: n };
  }
  function qpush(op) {
    var x = X(); if (!x) return;
    x.sync.queue.unshift({ id: U(), at: Date.now(), op: String(op || '').slice(0, 120), status: 'pending' });
    if (x.sync.queue.length > 40) x.sync.queue.length = 40;
    x.sync.pending = x.sync.queue.filter(function (o) { return o.status === 'pending'; }).length;
    x.metrics.writes++;
  }
  function qcount() {
    var x = X(); if (!x) return 0;
    return x.sync.queue.filter(function (o) { return o.status === 'pending'; }).length;
  }
  async function qflush(silent) {
    var x = X(); var n = qcount();
    if (!n) { if (!silent) toastApp('Aucune modification en attente'); return false; }
    var cfg = {};
    try { cfg = (typeof v31ReadSyncCfg === 'function') ? v31ReadSyncCfg() : {}; } catch (e) { }
    if (!navigator.onLine) { if (!silent) toastApp('Hors ligne : les modifications restent dans la file'); return false; }
    if (!cfg || !cfg.enabled) {
      qmark('local');
      if (!silent) toastApp('File conservée localement : aucun serveur de synchronisation activé');
      return false;
    }
    try {
      if (typeof window.v31SbAction === 'function') { await window.v31SbAction('push'); qmark('sent'); if (!silent) toastApp('Lot de ' + n + ' modification(s) envoyé'); return true; }
    } catch (e) { qmark('error'); if (!silent) toastApp('Envoi impossible : ' + (e.message || 'erreur réseau')); return false; }
    qmark('manual');
    if (!silent) toastApp('Ouvrez Réglages → Synchronisation pour envoyer le lot');
    return false;
  }
  function qmark(status) {
    var x = X(); if (!x) return;
    x.sync.queue.forEach(function (o) { if (o.status === 'pending') o.status = status; });
    x.sync.pending = 0; x.sync.lastPush = Date.now();
    if (status === 'sent') { x.metrics.pushes++; x.metrics.bytesOut += Math.round(JSON.stringify(state()).length / 1024); }
  }

  /* ------------------------------------------------------------------ */
  /* 4. Coffre-fort de sauvegarde (chiffrement AES-GCM)                  */
  /* ------------------------------------------------------------------ */
  function b64(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function dl(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function hasCrypto() { return !!(window.crypto && crypto.subtle && crypto.getRandomValues); }
  async function vaultExport(pass) {
    var s = state(); if (!s) return false;
    var payload = { format: 'marketing-automatique-vault', version: 1, appVersion: VERSION, createdAt: new Date().toISOString(), tenant: (typeof v31ActiveTenant === 'function' && v31ActiveTenant() ? v31ActiveTenant().name : (s.inv && s.inv.name) || ''), data: s };
    var json = JSON.stringify(payload);
    if (!pass) {
      dl(new Blob([json], { type: 'application/json' }), 'sauvegarde-v323-' + today() + '.json');
      markBak(); return true;
    }
    if (!hasCrypto()) { toastApp('Chiffrement indisponible sur ce navigateur : export non chiffré proposé'); return false; }
    var enc = new TextEncoder(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    var base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(json));
    var out = { format: 'marketing-automatique-vault', version: 1, encrypted: true, kdf: 'PBKDF2-SHA256-120000', cipher: 'AES-GCM-256', salt: b64(salt), iv: b64(iv), ct: b64(ct), createdAt: payload.createdAt, appVersion: VERSION };
    dl(new Blob([JSON.stringify(out)], { type: 'application/json' }), 'coffre-v323-' + today() + '.json');
    markBak(); logApp('Coffre chiffré exporté'); return true;
  }
  function markBak() {
    var x = X(); if (!x) return;
    x.prefs.lastBak = today(); saveApp();
  }
  async function vaultImport(file, pass) {
    var txt = await file.text();
    var raw = JSON.parse(txt);
    var data = raw;
    if (raw && raw.format === 'marketing-automatique-vault' && raw.encrypted) {
      if (!pass) throw new Error('Ce fichier est chiffré : un mot de passe est nécessaire.');
      var enc = new TextEncoder();
      var base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
      var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(raw.salt), iterations: 120000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(raw.iv) }, key, unb64(raw.ct));
      data = JSON.parse(new TextDecoder().decode(plain));
    }
    if (data && data.format === 'marketing-automatique-vault' && data.data) data = data.data;
    if (data && data.format === 'marketing-automatique-backup' && data.data) data = data.data;
    if (!data || typeof data !== 'object' || !Array.isArray(data.products)) throw new Error('Structure de sauvegarde non reconnue.');
    return data;
  }
  async function restoreVault() {
    var input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async function () {
      var f = input.files && input.files[0]; if (!f) return;
      if (f.size > 40 * 1024 * 1024) { toastApp('Fichier trop volumineux (40 Mo maximum)'); return; }
      var pass = null;
      try {
        var head = await f.slice(0, 400).text();
        if (head.indexOf('"encrypted":true') >= 0) {
          var pv = await promptApp('Coffre chiffré', [{ label: 'Mot de passe du coffre', type: 'password' }], 'Sans ce mot de passe, le fichier reste illisible.');
          pass = pv && pv[0]; if (!pass) return;
        }
      } catch (e) { }
      try {
        var data = await vaultImport(f, pass);
        var ok = await confirmApp('Restaurer cette sauvegarde ?', 'Restaurer', 'Une copie des données actuelles est conservée avant remplacement.');
        if (!ok) return;
        try { localStorage.setItem('mkt323_before_restore', JSON.stringify(state())); } catch (e) { }
        localStorage.setItem('mkt15_v1', JSON.stringify(data));
        if (typeof load === 'function') load();
        if (typeof refresh === 'function') refresh();
        toastApp('Sauvegarde restaurée');
      } catch (e) { toastApp('Restauration impossible : ' + (e.message || 'fichier invalide')); }
    };
    input.click();
  }

  /* ------------------------------------------------------------------ */
  /* 5. Pouls : jauges et alertes                                        */
  /* ------------------------------------------------------------------ */
  function localBytes() {
    var n = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) { }
    return n;
  }
  function snapshotBytes() { try { return JSON.stringify(state()).length * 2; } catch (e) { return 0; } }
  function gauge(label, used, limit, unit, note) {
    var p = limit > 0 ? Math.min(100, used / limit * 100) : 0;
    var cls = p >= 90 ? 'bad' : p >= 70 ? 'warn' : 'ok';
    return '<div class="p323-g">' +
      '<div class="p323-gh"><span>' + E(label) + '</span><b class="' + cls + '">' + p.toFixed(p < 10 ? 1 : 0) + ' %</b></div>' +
      '<div class="p323-bar"><i class="' + cls + '" style="width:' + p.toFixed(1) + '%"></i></div>' +
      '<small>' + E(used.toFixed(1)) + ' ' + E(unit) + ' / ' + E(limit.toFixed(0)) + ' ' + E(unit) + (note ? ' · ' + E(note) : '') + '</small></div>';
  }
  function poulsData() {
    var s = state(), x = X();
    var db = snapshotBytes() / 1048576;
    var files = 0;
    arr(s && s.products).forEach(function (p) { if (p.logoImg) files += (String(p.logoImg).length * 2) / 1048576; });
    arr(x && x.ideas).forEach(function (i) { if (i.photo) files += (String(i.photo).length * 2) / 1048576; });
    var out = (x.metrics.bytesOut || 0) / 1024;
    var dev = localBytes() / 1048576;
    return { db: db, files: files, out: out, dev: dev, pending: qcount() };
  }
  function poulsCard(compact) {
    var d = poulsData();
    var alerts = [];
    if (d.db / 500 > 0.7) alerts.push('Base estimée à ' + (d.db / 500 * 100).toFixed(0) + ' % du forfait Free : archivez les journaux.');
    if (d.files / 1024 > 0.7) alerts.push('Stockage de fichiers au-delà de 70 % : compressez les images.');
    if (d.dev > 4) alerts.push('Stockage du navigateur très utilisé (' + d.dev.toFixed(1) + ' Mo) : exportez puis purgez.');
    return '<div class="card"><h2>Pouls du système</h2><p class="sub">Estimations locales. Les quotas Supabase réels se vérifient dans le tableau de bord Supabase.</p>' +
      '<div class="p323-grid2">' +
      gauge('Base de données (instantané)', d.db, 500, 'Mo', 'limite Free 500 Mo') +
      gauge('Stockage de fichiers', d.files, 1024, 'Mo', 'limite Free 1 Go') +
      gauge('Bande passante sortante (cumul local)', d.out, 5120, 'Mo', 'limite 5 Go / mois') +
      gauge('Stockage du navigateur', d.dev, 5, 'Mo', 'quota local indicatif') +
      '</div>' +
      '<div class="p323-kpis">' + kpi('File de synchronisation', d.pending + ' en attente') + kpi('Écritures locales', (X().metrics.writes || 0)) + kpi('Envois cloud', (X().metrics.pushes || 0)) + '</div>' +
      (alerts.length ? '<div class="p323-alert">' + alerts.map(function (a) { return '<div>⚠️ ' + E(a) + '</div>'; }).join('') + '</div>' : '<p class="p323-ok">Aucun seuil critique atteint.</p>') +
      '<div class="p323-actions"><button class="mini" data-p323="pouls-refresh">Actualiser</button><button class="mini" data-p323="purge">Archiver / purger les anciennes traces</button><button class="mini" data-p323="qflush">Envoyer la file</button></div>' +
      (compact ? '' : '<p class="sub">Réponse prévue aux limites du forfait : archivage, compression, purge des journaux, synchronisation par lots. Aucun contournement des conditions Supabase.</p>') +
      '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* 6. Composants HTML                                                  */
  /* ------------------------------------------------------------------ */
  function kpi(label, val, cls) { return '<div class="p323-kpi ' + (cls || '') + '"><b>' + E(val) + '</b><span>' + E(label) + '</span></div>'; }
  function card(title, body, sub) {
    return '<div class="card"><h2>' + E(title) + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + body + '</div>';
  }
  function tile(view, title, desc, badge) {
    return '<button class="p323-tile" data-p323="go" data-view="' + E(view) + '"><b>' + E(title) + '</b><span>' + E(desc) + '</span>' + (badge ? '<i>' + E(badge) + '</i>' : '') + '</button>';
  }
  function empty(txt) { return '<div class="p323-empty">' + E(txt) + '</div>'; }
  function money2(v) { return C(v); }
  function go(view, keep) {
    var s = state(); if (!s) return;
    s.view = view; s.pid = null;
    var menu = document.getElementById('menu323'), mb = document.getElementById('mb');
    if (menu) menu.classList.remove('open');
    if (mb) mb.setAttribute('aria-expanded', 'false');
    saveApp(); renderApp();
    if (!keep) window.scrollTo(0, 0);
  }
  function badgeNum(n) { return n > 99 ? '99+' : (n ? String(n) : ''); }

  /* ------------------------------------------------------------------ */
  /* 7. Espaces, navigation et menu (5 espaces)                          */
  /* ------------------------------------------------------------------ */
  var SPACES = [
    { k: 'p323-accueil', label: 'accueil', icon: 'home' },
    { k: 'p323-pont', label: 'liaison', icon: 'link' },
    { k: 'p323-marketing', label: 'marketing', icon: 'spark' },
    { k: 'p323-commerce', label: 'commerce', icon: 'box' },
    { k: 'p323-apprendre', label: 'apprendre', icon: 'book' },
    { k: 'p323-reglages', label: 'reglages', icon: 'gear' }
  ];
  var SPACE_OF = {
    'p323-accueil': 'p323-accueil', 'p323-pont': 'p323-pont', 'v80-sante': 'p323-pont', 'v80-langues': 'p323-pont', home: 'p323-accueil', taches: 'p323-accueil', 'p323-daily': 'p323-accueil', 'p323-ideas': 'p323-accueil', 'p323-report': 'p323-accueil',
    'p323-marketing': 'p323-marketing', 'p323-auto': 'p323-marketing', outils: 'p323-marketing', intelligence: 'p323-marketing', strategie2030: 'p323-marketing',
    'p323-commerce': 'p323-commerce', 'p323-shop': 'p323-commerce', 'p323-money': 'p323-commerce', 'p323-farm': 'p323-commerce', ventes: 'p323-commerce', factures: 'p323-commerce', produits: 'p323-commerce', produit: 'p323-commerce', achats: 'p323-commerce', clients: 'p323-commerce', gestion: 'p323-commerce', saisie: 'p323-commerce', projets: 'p323-commerce', univers: 'p323-commerce',
    'p323-apprendre': 'p323-apprendre', 'p323-academy': 'p323-apprendre', v32: 'p323-apprendre', 'p323-help': 'p323-apprendre',
    'p323-reglages': 'p323-reglages', param: 'p323-reglages', entreprises: 'p323-reglages', 'p323-pouls': 'p323-reglages', 'p323-backup': 'p323-reglages', 'p323-team': 'p323-reglages', 'p323-history': 'p323-reglages', 'p323-versions': 'p323-reglages', 'p323-decisions': 'p323-reglages'
  };
  var ICONS = {
    home: '<path d="M4 13a8 8 0 1116 0"/><path d="M12 13l4-4"/><path d="M4 17h16"/>',
    spark: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/>',
    box: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M3 8v8l9 4 9-4V8"/><path d="M12 12v8"/>',
    book: '<path d="M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2z"/><path d="M20 5a2 2 0 00-2-2h-5v18h5a2 2 0 002-2z"/>',
    link: '<path d="M9.5 14.5l5-5"/><path d="M7.6 11.9l-1.4 1.4a3.4 3.4 0 004.8 4.8l1.4-1.4"/><path d="M16.4 12.1l1.4-1.4a3.4 3.4 0 00-4.8-4.8l-1.4 1.4"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
    cart: '<path d="M3 3h2l2.4 12.2a1.5 1.5 0 001.5 1.2h7.7a1.5 1.5 0 001.5-1.2L21 7H6"/><circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/>',
    users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 20c0-3.3 2.7-5.4 6-5.4s6 2.1 6 5.4"/><path d="M16.2 5.2a3.3 3.3 0 010 6.6"/>',
    shield: '<path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    leaf: '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19c3-4 6-6 9-7"/>',
    wallet: '<path d="M3 7h15a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 7V5h12"/><circle cx="16" cy="13" r="1.4"/>'
  };
  function icon(k, cls) { return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[k] || ICONS.box) + '</svg>'; }

  function applyNav() {
    var legacy = q('#nav'); if (!legacy) return;
    var nav = q('#nav323');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'nav323';
      nav.setAttribute('role', 'tablist');
      nav.setAttribute('aria-label', 'Navigation principale');
      nav.className = legacy.className || 'nav';
      legacy.parentNode.insertBefore(nav, legacy.nextSibling);
      legacy.style.display = 'none';
    }
    if (nav.querySelector('button[data-g="accueil"]')) return;
    nav.innerHTML = SPACES.map(function (sp) {
      return '<button data-g="' + sp.k + '" role="tab">' + icon(sp.icon) + E(t(sp.label)) + '<span class="badge" data-badge323="' + sp.k + '"></span></button>';
    }).join('');
  }
  function menuGroup(title, items) {
    return '<div class="menu-group">' + E(title) + '</div>' + items.map(function (it) {
      return '<a data-g="' + E(it[0]) + '" role="menuitem">' + icon(it[2] || 'box') + E(it[1]) + '</a>';
    }).join('');
  }
  function applyMenu() {
    var legacy = q('#menu'); if (!legacy) return;
    var m = q('#menu323');
    if (!m) {
      m = document.createElement('div');
      m.id = 'menu323';
      m.setAttribute('role', 'menu');
      m.setAttribute('aria-label', 'Navigation et gestion');
      m.className = legacy.className || '';
      legacy.parentNode.insertBefore(m, legacy.nextSibling);
      legacy.style.display = 'none';
    }
    if (m.querySelector('a[data-g="p323-accueil"]')) return;
    m.innerHTML =
      menuGroup('00 · Liaison réseau (N°1 ⇄ N°2)', [
        ['p323-pont', 'Liaison N°1 ⇄ N°2 & Audit', 'link'],
        ['p323-reseau', 'Console réseau vendeurs', 'gear'],
        ['v80-sante', 'Santé du système', 'check'],
        ['v80-langues', 'Langues et notifications', 'gear']
      ]) +
      menuGroup('01 · ' + t('accueil'), [
        ['p323-accueil', 'Accueil & pilotage', 'home'],
        ['taches', 'Mes tâches', 'check'],
        ['p323-daily', t('quotidien'), 'wallet'],
        ['p323-ideas', t('idee'), 'bulb']
      ]) +
      menuGroup('02 · ' + t('marketing'), [
        ['p323-marketing', 'Marketing — vue d’ensemble', 'spark'],
        ['p323-auto', t('pilote'), 'spark'],
        ['outils', 'Outils & rapports', 'search'],
        ['strategie2030', 'Stratégie & objectifs', 'clock']
      ]) +
      menuGroup('03 · ' + t('commerce'), [
        ['p323-commerce', 'Commerce — vue d’ensemble', 'cart'],
        ['ventes', t('ventes') + ' & factures', 'cart'],
        ['produits', t('produits') + ', prix & stock', 'box'],
        ['achats', 'Achats & lots fournisseurs', 'box'],
        ['clients', t('clients') + ' & créances', 'users'],
        ['p323-money', t('gestion'), 'wallet'],
        ['p323-farm', t('champ'), 'leaf']
      ]) +
      menuGroup('04 · ' + t('apprendre'), [
        ['p323-apprendre', 'Apprendre — vue d’ensemble', 'book'],
        ['p323-academy', t('academie'), 'book'],
        ['p323-help', t('aide'), 'shield']
      ]) +
      menuGroup('05 · ' + t('reglages'), [
        ['p323-reglages', 'Réglages — vue d’ensemble', 'gear'],
        ['param', 'Paramètres, compte & réseau', 'gear'],
        ['p323-team', t('equipe'), 'users'],
        ['p323-backup', t('sauvegarde') + ' & export', 'shield'],
        ['p323-versions', t('versions') + ' & journal', 'book']
      ]) +
      menuGroup('06 · Modules historiques (conservés, stables)', [
        ['home', 'Pilotage classique (module historique)', 'clock'],
        ['gestion', 'Gestion classique (module historique)', 'wallet']
      ]);
  }
  function markSpace() {
    var s = state(); if (!s) return;
    var sp = SPACE_OF[s.view] || 'p323-accueil';
    qa('#nav323 button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-g') === sp); });
  }

  /* ------------------------------------------------------------------ */
  /* 8. Vues : accueil, hubs                                             */
  /* ------------------------------------------------------------------ */
  function monthLabel() { var d = new Date(); return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); }
  function monthAgg() {
    var s = state(); if (!s) return { ca: 0, paid: 0, due: 0 };
    var m = today().slice(0, 7);
    var inv = arr(s.invoices).filter(function (i) { return String(i.date || '').slice(0, 7) === m && !i.cpt; });
    var ca = sum(inv, function (i) { return i.total; });
    var paid = sum(inv, function (i) { return i.paid; });
    var due = sum(arr(s.invoices), function (i) {
      var rest = N(i.total) - sum(arr(i.payments), function (p) { return p.amt; });
      return rest > 0.5 ? rest : 0;
    });
    return { ca: ca, paid: paid, due: due };
  }
  function dayTasks() {
    var s = state(); if (!s) return [];
    return arr(s.tasks).filter(function (x) { return !x.done && (!x.due || String(x.due).slice(0, 10) <= today()); });
  }
  function alertsList() {
    var out = [], s = state(), x = X();
    if (!s) return out;
    var due = dayTasks(); if (due.length) out.push({ l: 'warn', t: due.length + ' tâche(s) à traiter aujourd’hui', v: 'taches' });
    var unpaid = arr(s.invoices).filter(function (i) { return N(i.total) - sum(arr(i.payments), function (p) { return p.amt; }) > 0.5 && i.ech && i.ech < today(); });
    if (unpaid.length) out.push({ l: 'bad', t: unpaid.length + ' facture(s) échue(s) à relancer', v: 'clients' });
    var low = arr(s.products).filter(function (p) { return (typeof prodAgg === 'function') && prodAgg(p).stock <= N(p.minStock, 0) && N(p.minStock, 0) > 0; });
    if (low.length) out.push({ l: 'warn', t: low.length + ' produit(s) sous le seuil de stock', v: 'produits' });
    if (qcount()) out.push({ l: 'warn', t: qcount() + ' modification(s) en attente de synchronisation', v: 'p323-pouls' });
    var onb = x.onboard;
    if (onb && !onb.done) out.push({ l: 'warn', t: 'Assistant de démarrage non terminé', v: 'p323-accueil' });
    return out;
  }

  function viewAccueil() {
    var s = state(), a = monthAgg(), u = user();
    var onb = X().onboard;
    var h = '<div class="p323-hero">' +
      '<div><p class="p323-eyebrow">' + E(new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</p>' +
      '<h1>' + t('bonjour') + (u ? ', ' + E(u.name) : '') + '</h1>' +
      '<p>' + E((s.inv && s.inv.name) || 'Mon entreprise') + ' · ' + E(monthLabel()) + '</p></div>' +
      '<div class="p323-heroacts"><button class="btn" data-p323="search">' + icon('search') + ' ' + t('rechercher') + '</button>' +
      '<button class="btn s" data-p323="go" data-view="p323-report">' + icon('clock') + ' ' + t('rapport') + '</button></div></div>';

    h += '<div class="p323-kpis">' + kpi('Chiffre d’affaires du mois', C(a.ca)) + kpi('Encaissé', C(a.paid)) + kpi('Créances totales', C(a.due), a.due > 0 ? 'warn' : '') + kpi('Tâches à traiter', dayTasks().length, dayTasks().length ? 'warn' : '') + '</div>';

    var al = alertsList();
    h += '<div class="card"><h2>À traiter maintenant</h2>' + (al.length ? al.map(function (x) {
      return '<button class="p323-alertrow ' + x.l + '" data-p323="go" data-view="' + x.v + '"><span class="dot"></span>' + E(x.t) + '<b>›</b></button>';
    }).join('') : '<p class="p323-ok">Rien d’urgent. Vous pouvez avancer sur vos projets.</p>') + '</div>';

    if (onb && !onb.done) h += '<div class="card p323-onb"><h2>Bienvenue dans la V3.2.5</h2><p class="sub">Trois questions suffisent pour adapter les menus, les modules et les modèles à votre activité.</p><button class="btn" data-p323="onboard">Démarrer l’assistant (2 min)</button> <button class="btn s" data-p323="onboard-skip">Plus tard</button></div>';

    h += '<div class="p323-sec">⚡ Réseau Vendeurs & Pilotage</div><div class="p323-tiles">' +
      tile('p323-reseau', 'Console réseau vendeurs', 'État, ventes, stock, prix P1–P4, appareils, équipe') +
      tile('p323-demandes', 'Boîte unifiée Demandes & Messages', 'Arbitrer les demandes et répondre au groupe') +
      tile('v80-sante', 'Santé du système', 'Base, migrations, sécurité et traductions en un coup d’œil') +
      '</div>';

    h += '<div class="p323-sec">🧩 Espaces de travail & Modules</div><div class="p323-tiles">' +
      tile('p323-shop', t('boutique'), 'Catalogue, encaissement, stock, reçu WhatsApp', X().modules.shop ? '' : 'désactivé') +
      tile('p323-daily', t('quotidien'), 'Budget familial, épargne, rappels, courses') +
      tile('p323-auto', t('pilote'), 'Règles « si… alors… » et campagnes') +
      tile('p323-academy', t('academie'), 'Leçons de 3 à 5 minutes et quiz') +
      tile('p323-farm', t('champ'), 'Parcelles, récoltes, prix du marché') +
      tile('p323-money', t('gestion'), 'Devis, factures, impayés, export') +
      tile('p323-ideas', t('idee'), 'Capturer, transformer en tâche ou campagne') +
      tile('p323-team', t('equipe'), 'Rôles, attribution, commentaires') +
      '</div>';

    h += weeklyCard();
    h += poulsCard(true);
    return h;
  }

  function viewMarketing() {
    var x = X(), s = state();
    var activeRules = arr(x.rules).filter(function (r) { return r.active; }).length;
    var drafts = arr(x.campaigns).filter(function (c) { return c.status === 'draft'; }).length;
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('marketing') + '</p><h1>' + t('mkt_t', 'Faire tourner le marketing sans y penser') + '</h1><p>' + t('mkt_s', 'Règles, campagnes et relances branchées sur les contacts, le stock et le calendrier.') + '</p></div></div>';
    h += '<div class="p323-kpis">' + kpi('Règles actives', activeRules) + kpi('Campagnes en brouillon', drafts) + kpi('Contacts', arr(s.clients).length) + kpi('Modèles de messages', arr(x.templates).length) + '</div>';
    h += '<div class="p323-tiles">' +
      tile('p323-auto', t('pilote'), 'Règles si… alors…, segmentation, calendrier de publications') +
      tile('p323-auto', 'Contacts & segments', 'Clients inactifs, gros acheteurs, nouveaux', 'segment') +
      tile('p323-auto', 'Modèles & campagnes', 'Messages types, brouillons, envoi manuel') +
      tile('outils', 'Outils & rapports', 'Analyse, prix, marché, exports') +
      tile('intelligence', 'Intelligence opérationnelle', 'Alertes et recommandations') +
      tile('strategie2030', 'Stratégie & objectifs', 'Feuille de route et objectifs annuels') +
      '</div>';
    h += card('Comment ça marche', '<p>Chaque module publie un événement local (« vente enregistrée », « contact créé », « récolte prévue »). Le pilote automatique écoute ces événements et prépare des actions, sans appel serveur supplémentaire.</p><p class="sub">Aucun message n’est envoyé automatiquement : le logiciel prépare le brouillon, vous validez l’envoi par WhatsApp ou SMS.</p>');
    return h;
  }
  function viewCommerce() {
    var s = state(), x = X();
    var stock = arr(s.products).reduce(function (a, p) { return a + ((typeof prodAgg === 'function') ? prodAgg(p).stockValue : 0); }, 0);
    var low = arr(s.products).filter(function (p) { return N(p.minStock, 0) > 0 && (typeof prodAgg === 'function') && prodAgg(p).stock <= N(p.minStock, 0); }).length;
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('commerce') + '</p><h1>' + t('com_t', 'Vendre, encaisser, suivre') + '</h1><p>' + t('com_s', 'Un noyau unique : produits, clients, transactions et documents partagés par tous les modules.') + '</p></div>' +
      '<div class="p323-heroacts"><button class="btn" data-p323="go" data-view="p323-shop">' + icon('cart') + ' ' + t('boutique') + '</button></div></div>';
    h += '<div class="p323-kpis">' + kpi('Valeur du stock', C(stock)) + kpi('Produits', arr(s.products).length) + kpi('Sous le seuil', low, low ? 'warn' : '') + kpi('Factures', arr(s.invoices).length) + '</div>';
    h += '<div class="p323-tiles">' +
      tile('p323-shop', t('boutique'), 'Caisse rapide, panier, stock, reçu partageable') +
      tile('p323-money', t('gestion'), 'Devis → facture, impayés, recettes/dépenses') +
      tile('ventes', t('ventes') + ' & factures', 'Écran historique complet') +
      tile('produits', t('produits'), 'Catalogue, prix, lots, codes-barres') +
      tile('achats', 'Achats & fournisseurs', 'Coûts réels, transport, frais') +
      tile('clients', t('clients') + ' & créances', 'Relances et historique') +
      tile('p323-farm', t('champ'), 'Production agricole reliée à la vente') +
      tile('saisie', 'Cycle & clôture', 'Clôture mensuelle et écarts') +
      tile('gestion', 'Gestion historique', 'Charges, loyer, fournisseurs') +
      '</div>';
    h += card('Une seule saisie, tous les effets', '<p>Une vente enregistrée met à jour le stock, la facture, la fiche client et le chiffre d’affaires — en une seule opération locale. C’est le bus d’événements interne qui relie les modules, sans appel serveur.</p>');
    return h;
  }
  function viewApprendre() {
    var x = X();
    var done = Object.keys(x.progress).filter(function (k) { return x.progress[k] && x.progress[k].done; }).length;
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('apprendre') + '</p><h1>' + t('aca_t', 'Apprendre dans le logiciel') + '</h1><p>' + t('aca_s', 'Micro-leçons de 3 à 5 minutes, quiz, progression — utilisables hors ligne.') + '</p></div></div>';
    h += '<div class="p323-kpis">' + kpi('Leçons', arr(x.lessons).length) + kpi('Terminées', done) + kpi('Cours créés', arr(x.courses).length) + '</div>';
    h += '<div class="p323-tiles">' + tile('p323-academy', t('academie'), 'Leçons, quiz, suivi, création de cours') +
      tile('p323-help', t('aide'), 'Guide rapide par module et raccourcis') +
      tile('v32', 'Continuité & projets', 'Documents, agriculture, apprentissage historique') +
      tile('univers', 'Plateforme & domaines', 'Tous les domaines du logiciel') + '</div>';
    return h;
  }
  function viewReglages() {
    var x = X();
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('reglages') + '</p><h1>' + t('reg_t', 'Réglages du noyau') + '</h1><p>' + t('reg_s', 'Langue, modules, sauvegarde, équipe, quotas et traçabilité.') + '</p></div></div>';
    h += '<div class="p323-tiles">' +
      tile('p323-pouls', t('pouls'), 'Jauges de quotas, file de synchronisation, archivage') +
      tile('p323-backup', t('sauvegarde'), 'Coffre chiffré, export, restauration, rappels') +
      tile('p323-team', t('equipe'), 'Rôles, attribution des tâches, activité') +
      tile('p323-history', t('historique'), 'Versions des fiches et corbeille 30 jours') +
      tile('param', 'Paramètres & compte', 'Entreprise, facture, sécurité, PIN') +
      tile('entreprises', 'Entreprises & synchronisation', 'Supabase, appareils, sessions') +
      tile('p323-versions', t('versions'), 'Historique des livraisons') +
      tile('p323-decisions', t('journal'), 'Choix techniques et justifications') +
      '</div>';
    h += card(t('langue'), '<div class="p323-actions">' + [['fr', 'Français'], ['mg', 'Malagasy'], ['en', 'English']].map(function (l) {
      return '<button class="mini ' + (lang() === l[0] ? 'on' : '') + '" data-p323="lang" data-v="' + l[0] + '">' + l[1] + '</button>';
    }).join('') + '</div><p class="sub">La couche V3.2.5 (espaces, modules 8.1 à 8.6, innovations, liaison N°1 ⇄ N°2) est traduite. Le moteur historique reste en français ; la traduction complète est planifiée.</p>');
    h += moduleSwitchCard();
    h += card(t('faible'), '<div class="srow"><div class="sl"><b>' + (prefs().weak ? 'Activé' : 'Désactivé') + '</b><small>Images à la demande, synchronisation texte seulement, envois lourds différés.</small></div><div class="sr"><button class="mini" data-p323="weak">' + (prefs().weak ? 'Désactiver' : 'Activer') + '</button></div></div>');
    return h;
  }
  function moduleSwitchCard() {
    var x = X();
    var list = [['auto', t('pilote')], ['shop', t('boutique')], ['money', t('gestion')], ['academy', t('academie')], ['farm', t('champ')], ['daily', t('quotidien')]];
    return card(t('modules'), '<p class="sub">Chaque module s’active ou se désactive sans réinstallation. Désactiver ne supprime jamais les données.</p>' + list.map(function (m) {
      return '<div class="srow"><div class="sl"><b>' + E(m[1]) + '</b><small>' + (x.modules[m[0]] ? 'Actif' : 'Désactivé') + '</small></div><div class="sr"><button class="mini ' + (x.modules[m[0]] ? 'on' : '') + '" data-p323="mod" data-k="' + m[0] + '">' + (x.modules[m[0]] ? 'Désactiver' : 'Activer') + '</button></div></div>';
    }).join(''));
  }

  /* ------------------------------------------------------------------ */
  /* 9. Rapport hebdomadaire                                             */
  /* ------------------------------------------------------------------ */
  function weekRange() {
    var d = new Date(); var day = (d.getDay() + 6) % 7; // lundi = 0
    d.setDate(d.getDate() - day);
    var start = d.toISOString().slice(0, 10);
    d.setDate(d.getDate() + 6);
    return { start: start, end: d.toISOString().slice(0, 10) };
  }
  function weekStats() {
    var s = state(), r = weekRange();
    var inv = arr(s.invoices).filter(function (i) { return !i.cpt && i.date >= r.start && i.date <= r.end; });
    var sales = sum(inv, function (i) { return i.total; });
    var paid = sum(inv, function (i) { return i.paid; });
    var exp = sum(arr(s.expenses).filter(function (e) { return (e.date || '') >= r.start && (e.date || '') <= r.end; }), function (e) { return e.amt; });
    var newClients = arr(s.clients).filter(function (c) { return (c.createdAt || 0) > Date.now() - 7 * 864e5; }).length;
    var late = arr(s.tasks).filter(function (x) { return !x.done && x.due && x.due < today(); }).length;
    var pubs = arr(s.log).filter(function (l) { return l.t > Date.now() - 7 * 864e5 && /publication|campagne/i.test(l.m || ''); }).length;
    return { start: r.start, end: r.end, sales: sales, paid: paid, exp: exp, newClients: newClients, late: late, pubs: pubs, count: inv.length };
  }
  function recommendations(st) {
    var s = state(), out = [];
    var unpaid = arr(s.invoices).filter(function (i) { var rest = N(i.total) - sum(arr(i.payments), function (p) { return p.amt; }); return rest > 0.5; });
    if (unpaid.length) out.push('Relancer ' + unpaid.length + ' facture(s) impayée(s) : ' + C(sum(unpaid, function (i) { return N(i.total) - sum(arr(i.payments), function (p) { return p.amt; }); })) + ' à récupérer.');
    var low = arr(s.products).filter(function (p) { return N(p.minStock, 0) > 0 && (typeof prodAgg === 'function') && prodAgg(p).stock <= N(p.minStock, 0); });
    if (low.length) out.push('Réapprovisionner ' + low.length + ' produit(s) sous le seuil, dont ' + low[0].name + '.');
    if (!st.count && st.newClients === 0) out.push('Aucune vente cette semaine : préparer une campagne de relance sur les contacts inactifs.');
    if (st.late > 0) out.push(st.late + ' tâche(s) en retard : en replanifier au moins une aujourd’hui.');
    var x = X();
    if (!x.prefs.lastBak || daysBetween(x.prefs.lastBak, today()) > 6) out.push('Sauvegarde : aucun coffre exporté cette semaine. Lancez un export chiffré.');
    return out.slice(0, 3);
  }
  function weeklyCard() {
    var st = weekStats(), recs = recommendations(st);
    return '<div class="card"><h2>' + t('rapport') + '</h2><p class="sub">Du ' + fmtDate(st.start) + ' au ' + fmtDate(st.end) + ' · généré localement, sans envoi de données.</p>' +
      '<div class="p323-kpis">' + kpi('Ventes', C(st.sales)) + kpi('Encaissé', C(st.paid)) + kpi('Dépenses', C(st.exp)) + kpi('Nouveaux contacts', st.newClients) + '</div>' +
      (recs.length ? '<ol class="p323-reco">' + recs.map(function (r) { return '<li>' + E(r) + '</li>'; }).join('') + '</ol>' : '<p class="p323-ok">Aucune action prioritaire cette semaine.</p>') +
      '<div class="p323-actions"><button class="mini" data-p323="weekly">Actualiser</button><button class="mini" data-p323="weekly-print">Imprimer / PDF</button></div></div>';
  }
  function viewReport() {
    return '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('rapport') + '</p><h1>Votre semaine en une page</h1><p>Chiffres calculés sur l’appareil, à partir de vos factures, dépenses, contacts et tâches.</p></div></div>' + weeklyCard() + card('Trois actions recommandées', '<p>Les recommandations sont produites par des règles locales, pas par un service externe. Elles restent des suggestions : vous décidez.</p>');
  }

  /* ------------------------------------------------------------------ */
  /* 10. Recherche universelle                                           */
  /* ------------------------------------------------------------------ */
  function indexAll() {
    var s = state(), x = X(), out = [];
    function add(type, id, title, sub, view) { out.push({ type: type, id: id, title: String(title || ''), sub: String(sub || ''), view: view }); }
    arr(s.products).forEach(function (p) { add('Produit', p.id, p.name, (p.sku ? 'SKU ' + p.sku + ' · ' : '') + (typeof prodAgg === 'function' ? (prodAgg(p).stock + ' ' + p.unit + ' en stock') : ''), 'produit'); });
    arr(s.clients).forEach(function (c) { add('Client', c.id, c.name, c.contact || '', 'clients'); });
    arr(s.invoices).forEach(function (i) { add('Facture', i.id, i.no + ' · ' + i.clientName, C(i.total) + ' · ' + fmtDate(i.date), 'factures'); });
    arr(s.tasks).forEach(function (t2) { add('Tâche', t2.id, t2.title, t2.due ? 'Échéance ' + fmtDate(t2.due) : '', 'taches'); });
    arr(x.ideas).forEach(function (i) { add('Idée', i.id, i.text, fmtDT(i.at), 'p323-ideas'); });
    arr(x.lessons).forEach(function (l) { add('Leçon', l.id, l.title, l.domain + ' · ' + l.dur + ' min', 'p323-academy'); });
    arr(x.quotes).forEach(function (q2) { add('Devis', q2.id, q2.no + ' · ' + (q2.clientName || ''), C(q2.total) + ' · ' + q2.status, 'p323-money'); });
    arr(x.plots).forEach(function (p) { add('Parcelle', p.id, p.name, p.crop || '', 'p323-farm'); });
    arr(x.savings).forEach(function (v) { add('Épargne', v.id, v.name, C(v.saved) + ' / ' + C(v.target), 'p323-daily'); });
    arr(x.reminders).forEach(function (r) { add('Rappel', r.id, r.label, fmtDate(r.date), 'p323-daily'); });
    return out;
  }
  function searchOpen() {
    var old = q('#p323-search'); if (old) old.remove();
    var o = document.createElement('div');
    o.id = 'p323-search'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="p323-sbox"><div class="p323-sbar">' + icon('search') + '<input id="p323-sq" placeholder="' + t('rechercher') + ' — produits, clients, factures, tâches, leçons, idées…" autocomplete="off"><button class="mini" data-p323="search-close">' + t('fermer') + '</button></div><div id="p323-sres" class="p323-sres"></div><p class="p323-shint">Astuce : tapez un nom, un numéro de facture ou un mot-clé. Tout est cherché localement.</p></div>';
    document.body.appendChild(o);
    var inp = q('#p323-sq');
    function run() {
      var v = inp.value.trim().toLowerCase(), box = q('#p323-sres');
      if (!box) return;
      if (!v) { box.innerHTML = '<p class="p323-empty">Commencez à taper…</p>'; return; }
      var res = indexAll().filter(function (r) { return (r.title + ' ' + r.sub + ' ' + r.type).toLowerCase().indexOf(v) >= 0; }).slice(0, 40);
      var views = Object.keys(typeof TITLES !== 'undefined' ? TITLES : {}).filter(function (k) { return (TITLES[k] || '').toLowerCase().indexOf(v) >= 0; }).slice(0, 6).map(function (k) { return { type: 'Écran', id: k, title: TITLES[k], sub: '', view: k }; });
      res = views.concat(res);
      box.innerHTML = res.length ? res.map(function (r, i) {
        return '<button class="p323-srow" data-p323="sgo" data-view="' + E(r.view) + '" data-id="' + E(r.id) + '" data-type="' + E(r.type) + '"><b>' + E(r.title) + '</b><small>' + E(r.type) + (r.sub ? ' · ' + E(r.sub) : '') + '</small></button>';
      }).join('') : '<p class="p323-empty">Aucun résultat.</p>';
    }
    inp.addEventListener('input', run); run(); setTimeout(function () { inp.focus(); }, 40);
    o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
  }

  /* ------------------------------------------------------------------ */
  /* 11. Assistant de démarrage                                          */
  /* ------------------------------------------------------------------ */
  var ONB = { step: 0, profile: '', size: '', goals: [] };
  function onboardOpen() {
    ONB = { step: 0, profile: '', size: '', goals: [] };
    renderOnb();
  }
  function renderOnb() {
    var old = q('#p323-onb'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'p323-onb'; o.className = 'p323-modal'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    var body = '';
    if (ONB.step === 0) {
      body = '<h2>Quelle est votre activité principale ?</h2><p class="sub">Cela configure les modules et les modèles adaptés.</p><div class="p323-choices">' +
        [['commerce', 'Commerçant / boutique'], ['agri', 'Agriculteur / producteur'], ['formation', 'Formateur / école'], ['association', 'Association / coopérative'], ['particulier', 'Particulier']].map(function (p) {
          return '<button class="p323-choice ' + (ONB.profile === p[0] ? 'on' : '') + '" data-p323="onb-p" data-v="' + p[0] + '">' + E(p[1]) + '</button>';
        }).join('') + '</div>';
    } else if (ONB.step === 1) {
      body = '<h2>Quelle est la taille de votre activité ?</h2><div class="p323-choices">' +
        [['solo', 'Je travaille seul'], ['small', '2 à 5 personnes'], ['team', '6 personnes ou plus']].map(function (p) {
          return '<button class="p323-choice ' + (ONB.size === p[0] ? 'on' : '') + '" data-p323="onb-s" data-v="' + p[0] + '">' + E(p[1]) + '</button>';
        }).join('') + '</div>';
    } else {
      body = '<h2>Que voulez-vous réussir en priorité ?</h2><p class="sub">Choisissez jusqu’à trois objectifs.</p><div class="p323-choices">' +
        [['sell', 'Vendre plus'], ['manage', 'Mieux gérer l’argent'], ['learn', 'Apprendre et me former'], ['harvest', 'Mieux vendre mes récoltes'], ['organize', 'M’organiser au quotidien']].map(function (p) {
          return '<button class="p323-choice ' + (ONB.goals.indexOf(p[0]) >= 0 ? 'on' : '') + '" data-p323="onb-g" data-v="' + p[0] + '">' + E(p[1]) + '</button>';
        }).join('') + '</div>';
    }
    o.innerHTML = '<div class="p323-mbox"><div class="p323-mhead"><span>Assistant de démarrage</span><button class="mini" data-p323="onb-close">' + t('fermer') + '</button></div>' + body +
      '<div class="p323-mfoot"><button class="mini" data-p323="onb-prev" ' + (ONB.step === 0 ? 'disabled' : '') + '>← ' + t('retour') + '</button><span>Étape ' + (ONB.step + 1) + ' / 3</span><button class="btn" data-p323="onb-next">' + (ONB.step === 2 ? 'Terminer' : 'Continuer') + '</button></div></div>';
    document.body.appendChild(o);
  }
  function onboardFinish() {
    var x = X();
    x.onboard = { done: true, profile: ONB.profile, size: ONB.size, goals: ONB.goals.slice(), at: Date.now() };
    var m = x.modules;
    // l'assistant met en avant un parcours, il ne retire jamais un module : tout reste accessible,
    // et chaque module peut être désactivé plus tard dans Réglages.
    ['auto', 'shop', 'money', 'academy', 'farm', 'daily'].forEach(function (k) { m[k] = true; });
    // modèle adapté : préfixe de facture et slogan
    if (state() && state().inv) {
      if (ONB.profile === 'agri') state().inv.slogan = 'Production agricole · vente directe';
      if (ONB.profile === 'formation') state().inv.slogan = 'Formation · accompagnement';
      if (ONB.profile === 'association') state().inv.slogan = 'Association · coopérative';
    }
    var o = q('#p323-onb'); if (o) o.remove();
    bus('onboarding.done', x.onboard);
    logApp('Assistant de démarrage terminé (' + ONB.profile + ')');
    saveApp(); renderApp();
    toastApp('Configuration appliquée : modules et modèles adaptés');
  }

  /* ------------------------------------------------------------------ */
  /* 12. Carnet d'idées                                                  */
  /* ------------------------------------------------------------------ */
  function viewIdeas() {
    var x = X(), list = arr(x.ideas);
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('idee') + '</p><h1>Ne jamais perdre une idée</h1><p>Capture rapide, puis transformation en tâche, campagne ou projet en un clic.</p></div><button class="btn" data-p323="idea-new">+ Nouvelle idée</button></div>';
    h += '<div class="p323-list">' + (list.length ? list.map(function (i) {
      return '<div class="p323-item"><div class="p323-it"><b>' + E(i.text) + '</b><small>' + fmtDT(i.at) + (i.photo ? ' · photo' : '') + (i.audio ? ' · note vocale' : '') + (i.converted ? ' · convertie en ' + E(i.converted) : '') + '</small>' +
        (i.photo ? '<img src="' + i.photo + '" alt="Illustration de l’idée" loading="lazy" class="p323-thumb">' : '') + '</div>' +
        '<div class="p323-ia"><button class="mini" data-p323="idea-task" data-id="' + i.id + '">→ Tâche</button><button class="mini" data-p323="idea-camp" data-id="' + i.id + '">→ Campagne</button><button class="mini" data-p323="idea-del" data-id="' + i.id + '">🗑</button></div></div>';
    }).join('') : empty('Aucune idée pour le moment.')) + '</div>';
    h += card('Capture', '<p class="sub">Photo compressée sur l’appareil (max 640 px). Note vocale locale limitée à 60 s et 250 Ko pour rester dans le quota du navigateur.</p>');
    return h;
  }
  async function ideaNew() {
    var v = await promptApp('Nouvelle idée', [{ label: 'Idée', type: 'textarea', ph: 'Une phrase suffit' }], 'Vous pourrez ajouter une photo ou une note vocale ensuite.');
    if (!v || !String(v[0]).trim()) return;
    var x = X();
    x.ideas.unshift({ id: U(), text: String(v[0]).trim().slice(0, 300), at: Date.now(), photo: '', audio: '', converted: '' });
    bus('idea.created', {}); qpush('idée créée'); saveApp(); renderApp(); toastApp('Idée enregistrée');
  }
  function ideaToTask(id) {
    var x = X(), it = x.ideas.find(function (i) { return i.id === id; }); if (!it) return;
    var t2 = (typeof mkTask === 'function') ? mkTask({ title: it.text.slice(0, 90), due: today() }) : { id: U(), title: it.text, due: today(), done: false, priority: 'moyenne', note: '', key: '' };
    state().tasks.push(t2); it.converted = 'tâche';
    hist('p323.ideas', it, 'Idée convertie en tâche');
    saveApp(); renderApp(); toastApp('Tâche créée');
  }
  function ideaToCampaign(id) {
    var x = X(), it = x.ideas.find(function (i) { return i.id === id; }); if (!it) return;
    x.campaigns.unshift({ id: U(), title: it.text.slice(0, 80), body: it.text, channel: 'WhatsApp', status: 'draft', at: Date.now() });
    it.converted = 'campagne'; saveApp(); renderApp(); toastApp('Campagne en brouillon créée');
  }

  /* ------------------------------------------------------------------ */
  /* 13. Équipe                                                          */
  /* ------------------------------------------------------------------ */
  function viewTeam() {
    var s = state(), x = X(), users = arr(s.users);
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('equipe') + '</p><h1>Travailler à plusieurs</h1><p>Rôles, attribution des tâches, commentaires et journal de qui a fait quoi.</p></div></div>';
    h += '<div class="card"><h2>Membres</h2>' + (users.length ? '<div class="tbl"><table><thead><tr><th>Nom</th><th>Rôle</th><th>Tâches assignées</th></tr></thead><tbody>' + users.map(function (u) {
      var n = arr(s.tasks).filter(function (t2) { return t2.assignedTo === u.id && !t2.done; }).length;
      return '<tr><td>' + E(u.name) + '</td><td>' + E(roleLabel(u.role)) + '</td><td>' + n + '</td></tr>';
    }).join('') + '</tbody></table></div>' : empty('Aucun membre.')) + '<p class="sub">La création et la modification des comptes se font dans Paramètres → Équipe de vendeurs (PIN et code de secours).</p><div class="p323-actions"><button class="mini" data-p323="go" data-view="param">Gérer les comptes</button></div></div>';
    var open = arr(s.tasks).filter(function (t2) { return !t2.done; }).slice(0, 12);
    h += '<div class="card"><h2>Attribution des tâches</h2>' + (open.length ? open.map(function (t2) {
      return '<div class="srow"><div class="sl"><b>' + E(t2.title) + '</b><small>' + (t2.due ? 'Échéance ' + fmtDate(t2.due) : 'Sans échéance') + '</small></div><div class="sr"><select data-p323-assign="' + t2.id + '">' + '<option value="">— personne —</option>' + users.map(function (u) { return '<option value="' + E(u.id) + '"' + (t2.assignedTo === u.id ? ' selected' : '') + '>' + E(u.name) + '</option>'; }).join('') + '</select></div></div>';
    }).join('') : empty('Aucune tâche ouverte.')) + '</div>';
    h += '<div class="card"><h2>Commentaires</h2><div class="p323-list">' + (arr(x.comments).length ? arr(x.comments).slice(0, 15).map(function (c) {
      return '<div class="p323-item"><div class="p323-it"><b>' + E(c.text) + '</b><small>' + E(c.by || '') + ' · ' + fmtDT(c.at) + (c.target ? ' · ' + E(c.target) : '') + '</small></div></div>';
    }).join('') : empty('Aucun commentaire.')) + '</div><div class="p323-actions"><button class="mini" data-p323="comment">+ Ajouter un commentaire</button></div></div>';
    h += '<div class="card"><h2>Journal d’activité</h2>' + (arr(s.log).length ? '<div class="p323-feed">' + arr(s.log).slice(0, 20).map(function (l) { return '<div><small>' + fmtDT(l.t) + '</small> ' + E(l.m) + ' <i>' + E(l.u || '') + '</i></div>'; }).join('') + '</div>' : empty('Journal vide.')) + '</div>';
    return h;
  }

  /* ------------------------------------------------------------------ */
  /* 14. Machine à remonter le temps                                     */
  /* ------------------------------------------------------------------ */
  function viewHistory() {
    var x = X(); var h = '';
    h += '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('historique') + '</p><h1>Rien ne se perd</h1><p>Chaque modification importante conserve une version. Les suppressions passent par une corbeille de 30 jours.</p></div></div>';
    h += '<div class="card"><h2>Versions récentes</h2>' + (x.hist.length ? '<div class="p323-list">' + x.hist.slice(0, 30).map(function (e) {
      return '<div class="p323-item"><div class="p323-it"><b>' + E(e.label) + '</b><small>' + fmtDT(e.at) + ' · ' + E(e.coll) + (e.by ? ' · ' + E(e.by) : '') + '</small></div><div class="p323-ia"><button class="mini" data-p323="hist-view" data-id="' + e.id + '">Voir</button><button class="mini" data-p323="hist-restore" data-id="' + e.id + '">Restaurer</button></div></div>';
    }).join('') + '</div>' : empty('Aucune version enregistrée pour le moment.')) + '</div>';
    h += '<div class="card"><h2>Corbeille (30 jours)</h2>' + (x.trash.length ? '<div class="p323-list">' + x.trash.slice(0, 30).map(function (e) {
      var dd = Math.ceil((e.at + 30 * 864e5 - Date.now()) / 864e5);
      return '<div class="p323-item"><div class="p323-it"><b>' + E(e.label || e.coll) + '</b><small>' + fmtDT(e.at) + ' · reste ' + Math.max(0, dd) + ' jour(s)</small></div><div class="p323-ia"><button class="mini" data-p323="trash-restore" data-id="' + e.id + '">Restaurer</button></div></div>';
    }).join('') + '</div>' : empty('Corbeille vide.')) + '<div class="p323-actions"><button class="mini" data-p323="purge">Purger les éléments de plus de 30 jours</button></div></div>';
    h += card('Journal d’événements du noyau', '<div class="p323-feed">' + (x.bus.length ? x.bus.slice(0, 20).map(function (b) { return '<div><small>' + fmtDT(b.at) + '</small> ' + E(b.type) + '</div>'; }).join('') : '<p class="sub">Aucun événement.</p>') + '</div>');
    return h;
  }

  /* ------------------------------------------------------------------ */
  /* 15. Coffre, Pouls, versions, décisions                              */
  /* ------------------------------------------------------------------ */
  function viewBackup() {
    var x = X(), last = x.prefs.lastBak;
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('sauvegarde') + '</p><h1>Coffre-fort de sauvegarde</h1><p>Le forfait Free ne fournit pas de sauvegardes automatiques : le logiciel les produit lui-même.</p></div></div>';
    h += '<div class="p323-kpis">' + kpi('Dernière sauvegarde', last ? fmtDate(last) : 'jamais') + kpi('Taille estimée', (snapshotBytes() / 1024).toFixed(0) + ' Ko') + kpi('Rappel automatique', x.prefs.autoBak ? 'activé' : 'désactivé') + '</div>';
    h += card('Exporter', '<div class="p323-actions"><button class="mini" data-p323="bak-json">Sauvegarde JSON complète</button><button class="mini" data-p323="bak-enc">Coffre chiffré (mot de passe)</button><button class="mini" data-p323="bak-auto">' + (x.prefs.autoBak ? 'Désactiver' : 'Activer') + ' l’export quotidien au premier clic</button></div>' +
      '<p class="sub">Le chiffrement utilise AES-GCM 256 avec une clé dérivée du mot de passe (PBKDF2-SHA256, 120 000 itérations). Si vous perdez le mot de passe, le coffre est irrécupérable.</p>');
    h += card('Restaurer', '<p>Restaurez un fichier JSON ou un coffre chiffré. Une copie de sécurité de l’état actuel est conservée avant remplacement.</p><div class="p323-actions"><button class="mini" data-p323="bak-restore">Choisir un fichier…</button><button class="mini" data-p323="go" data-view="param">Sauvegarde historique</button></div>');
    h += card('Bonnes pratiques', '<ul><li>Un export par semaine, conservé hors de l’appareil (clé USB, stockage personnel).</li><li>Avant toute mise à jour ou migration, export obligatoire.</li><li>Vérifiez qu’un fichier de restauration s’ouvre bien avant d’en avoir besoin.</li></ul>');
    return h;
  }
  function viewPouls() {
    var d = poulsData();
    var h = '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('pouls') + '</p><h1>Les limites ne surprennent jamais</h1><p>Une jauge par ressource, une alerte à 70 % et 90 %, et l’archivage proposé avant la limite.</p></div></div>';
    h += poulsCard(false);
    h += card('File de synchronisation', (X().sync.queue.length ? '<div class="p323-list">' + X().sync.queue.slice(0, 15).map(function (o) { return '<div class="p323-item"><div class="p323-it"><b>' + E(o.op) + '</b><small>' + fmtDT(o.at) + ' · ' + E(o.status) + '</small></div></div>'; }).join('') + '</div>' : empty('Aucune opération en file.')) + '<div class="p323-actions"><button class="mini" data-p323="qflush">Envoyer maintenant</button><button class="mini" data-p323="go" data-view="entreprises">Configurer la synchronisation</button></div>');
    h += card('Ce que le logiciel absorbe', '<ul><li>Compression des instantanés avant envoi.</li><li>Regroupement des écritures et envoi par lots.</li><li>Purge des journaux anciens et archivage des pièces lourdes en local.</li></ul><p class="sub">Aucun contournement des quotas : multi-comptes et détournement de quotas sont exclus.</p>');
    return h;
  }
  var VERSIONS = [
    { v: '3.2.5', d: '2026-12-13', t: 'DEV-31 : espace Liaison N°1 ⇄ N°2, navigation regroupée, versions alignées, « À propos » corrigé (001 → 030).' },
    { v: '3.2.4', d: '2026-12-08', t: 'DEV-08 : prix par palier P1–P4, modules et appareils par compte, appairage, réservation de stock, devis, rapports, clients avancés, file d’envoi, coffre chiffré ; migration 016 (à valider).' },
    { v: '3.2.3', d: '2026-12-06', t: 'Noyau unique, local d’abord, bus d’événements, 6 modules (8.1 à 8.6), 10 innovations, 5 espaces, multilingue FR/MG/EN, documentation complète.' },
    { v: '3.2.2', d: '2026-12-06', t: 'QR et codes-barres, étiquettes, traçabilité des produits importés et reconditionnés.' },
    { v: '3.2.1', d: '2026-12-05', t: 'Documents, agriculture, apprentissage, horizon de vie.' },
    { v: '3.2', d: '2026-12-04', t: 'Continuité : SDK de secours, échéancier unique, dossier comptable, serveur local.' },
    { v: '3.1', d: '2026-12-02', t: 'Plateforme multi-domaines, finances, agriculture, horizon de vie.' }
  ];
  var DECISIONS = [
    { d: '2026-12-06', t: 'Aucune nouvelle table Supabase. Les données V3.2.3 vivent dans S.v323, donc dans la sauvegarde, le chiffrement, l’instantané et les migrations existantes. Raison : continuité et réversibilité.' },
    { d: '2026-12-06', t: 'Les modules sont des vues enfichables déclarées par une fiche (nom, tables, événements, droits), activables sans réinstallation. Raison : ajouter sans modifier le noyau.' },
    { d: '2026-12-06', t: 'Le bus d’événements est local et synchrone ; aucun appel serveur n’est déclenché par une vente. Raison : sobriété et fonctionnement hors ligne.' },
    { d: '2026-12-06', t: 'Les envois marketing restent manuels (WhatsApp/SMS) : le logiciel prépare le message, l’utilisateur envoie. Raison : pas de passerelle payante et maîtrise du consentement.' },
    { d: '2026-12-06', t: 'La synchronisation reste un instantané compressé par lots ; le delta ligne à ligne exige un point d’API serveur, planifié en V3.3. Raison : ne pas casser les migrations 001 à 010.' },
    { d: '2026-12-06', t: 'L’export quotidien automatique se déclenche au premier clic de la journée : les navigateurs interdisent un téléchargement sans geste utilisateur.' }
  ];
  function viewVersions() {
    return '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('versions') + '</p><h1>Journal des versions</h1><p>Chaque livraison est datée et documentée.</p></div></div>' +
      '<div class="p323-list">' + VERSIONS.map(function (v) { return '<div class="p323-item"><div class="p323-it"><b>V' + v.v + ' · ' + fmtDate(v.d) + '</b><small>' + E(v.t) + '</small></div></div>'; }).join('') + '</div>';
  }
  function viewDecisions() {
    return '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('journal') + '</p><h1>Journal des décisions</h1><p>Transparence et reprise du projet par une autre équipe.</p></div></div>' +
      '<div class="p323-list">' + DECISIONS.map(function (d) { return '<div class="p323-item"><div class="p323-it"><b>' + fmtDate(d.d) + '</b><small>' + E(d.t) + '</small></div></div>'; }).join('') + '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* 16. Aide intégrée                                                   */
  /* ------------------------------------------------------------------ */
  function viewHelp() {
    var secs = [
      ['Démarrer', 'Créez le compte propriétaire (PIN), puis lancez l’assistant : activité, taille, objectifs. Les modules s’adaptent.'],
      ['Vendre', 'Boutique et caisse : touchez un produit, ajustez la quantité, encaissez. La facture, le stock et la fiche client se mettent à jour ensemble.'],
      ['Gérer', 'Gestion claire : créez un devis, transformez-le en facture, suivez les impayés, exportez le CSV comptable.'],
      ['Apprendre', 'Académie : leçons de 3 à 5 minutes, quiz, progression. Un formateur peut créer ses cours.'],
      ['Cultiver', 'Champ connecté : parcelles, calendrier cultural, dépenses par culture, récolte prévisionnelle, prix du marché, vente via la boutique.'],
      ['Quotidien', 'Mon quotidien : budget familial, épargne par objectif, rappels et liste de courses — séparés des données professionnelles.'],
      ['Sauvegarder', 'Réglages → Sauvegarde : export JSON ou coffre chiffré. Un export par semaine, conservé hors de l’appareil.'],
      ['Dépanner', 'Si l’écran reste vide : rechargez, vérifiez la console, restaurez la dernière sauvegarde. Les données restent dans le navigateur.']
    ];
    return '<div class="p323-hero"><div><p class="p323-eyebrow">' + t('aide') + '</p><h1>Guide rapide</h1><p>L’essentiel par module, sans quitter le logiciel.</p></div></div>' +
      secs.map(function (s) { return card(s[0], '<p>' + E(s[1]) + '</p>'); }).join('') +
      card('Raccourcis', '<ul><li><b>Ctrl + K</b> : recherche universelle.</li><li><b>Échap</b> : fermer une fenêtre.</li><li>Le bouton lune bascule le thème clair / sombre.</li></ul>');
  }

  /* ------------------------------------------------------------------ */
  /* 17. Vues enregistrées et routage                                    */
  /* ------------------------------------------------------------------ */
  function reg(view, fn, title) {
    if (typeof VIEWS !== 'undefined') VIEWS[view] = fn;
    if (typeof TITLES !== 'undefined') TITLES[view] = title;
    try { if (typeof TITLES_V31 !== 'undefined') TITLES_V31[view] = title; } catch (e) { }
  }
  reg('p323-accueil', viewAccueil, 'Accueil');
  reg('p323-marketing', viewMarketing, 'Marketing');
  reg('p323-commerce', viewCommerce, 'Commerce et gestion');
  reg('p323-apprendre', viewApprendre, 'Apprendre');
  reg('p323-reglages', viewReglages, 'Réglages');
  reg('p323-ideas', viewIdeas, 'Carnet d’idées');
  reg('p323-team', viewTeam, 'Mode équipe');
  reg('p323-history', viewHistory, 'Machine à remonter le temps');
  reg('p323-backup', viewBackup, 'Coffre-fort de sauvegarde');
  reg('p323-pouls', viewPouls, 'Pouls du système');
  reg('p323-versions', viewVersions, 'Journal des versions');
  reg('p323-decisions', viewDecisions, 'Journal des décisions');
  reg('p323-report', viewReport, 'Rapport hebdomadaire');
  reg('p323-help', viewHelp, 'Aide intégrée');

  /* ------------------------------------------------------------------ */
  /* 18. Actions                                                         */
  /* ------------------------------------------------------------------ */
  function findHist(id) { return X().hist.find(function (e) { return e.id === id; }); }
  function restoreHist(id) {
    var e = findHist(id); if (!e) return;
    var coll = pathGet(e.coll);
    if (!Array.isArray(coll)) { toastApp('Collection introuvable'); return; }
    var idx = coll.findIndex(function (r) { return r && r.id === e.ref; });
    if (idx >= 0) { hist(e.coll, coll[idx], 'Avant restauration'); coll[idx] = JSON.parse(JSON.stringify(e.rec)); }
    else coll.unshift(JSON.parse(JSON.stringify(e.rec)));
    saveApp(); renderApp(); toastApp('Version restaurée');
  }
  function restoreTrash(id) {
    var x = X(), e = x.trash.find(function (v) { return v.id === id; }); if (!e) return;
    var coll = pathGet(e.coll);
    if (!Array.isArray(coll)) { toastApp('Collection introuvable'); return; }
    coll.unshift(JSON.parse(JSON.stringify(e.rec)));
    x.trash = x.trash.filter(function (v) { return v.id !== id; });
    saveApp(); renderApp(); toastApp('Élément restauré');
  }
  function setLang(code) {
    var x = X(); if (!x) return;
    x.lang = code || 'fr'; try { localStorage.setItem('socle_lang', x.lang); } catch (e) {}
    var nav = q('#nav323'), m = q('#menu323');
    if (nav) nav.innerHTML = '';
    if (m) m.innerHTML = '';
    saveApp(); applyNav(); applyMenu(); renderApp();
    toastApp('Langue : ' + ({ fr: 'français', mg: 'malagasy', en: 'english' })[x.lang]);
  }

  var ACT = {
    go: function (b) { go(b.getAttribute('data-view')); },
    search: function () { searchOpen(); },
    'search-close': function () { var o = q('#p323-search'); if (o) o.remove(); },
    sgo: function (b) {
      var v = b.getAttribute('data-view'), id = b.getAttribute('data-id'), tp = b.getAttribute('data-type');
      var o = q('#p323-search'); if (o) o.remove();
      if (tp === 'Produit') { state().pid = id; go('produit'); return; }
      if (tp === 'Facture') { if (typeof openInv === 'function') openInv(id); return; }
      go(v);
    },
    lang: function (b) { setLang(b.getAttribute('data-v')); },
    mod: function (b) { var k = b.getAttribute('data-k'), x = X(); x.modules[k] = !x.modules[k]; bus('module.toggle', { k: k, on: x.modules[k] }); saveApp(); renderApp(); },
    weak: function () { var p = prefs(); p.weak = !p.weak; applyWeak(); saveApp(); renderApp(); },
    purge: function () { var r = purge(); saveApp(); renderApp(); toastApp('Purge terminée : ' + (r.trash || 0) + ' élément(s) de corbeille retiré(s)'); },
    'pouls-refresh': function () { saveApp(); renderApp(); toastApp('Jauges actualisées'); },
    qflush: function () { qflush(); },
    weekly: function () { var x = X(); x.prefs.lastWeekly = today(); saveApp(); renderApp(); toastApp('Rapport actualisé'); },
    'weekly-print': function () { printSection('#v .card'); },
    onboard: function () { onboardOpen(); },
    'onboard-skip': function () { var x = X(); x.onboard.done = true; x.onboard.skipped = true; saveApp(); renderApp(); },
    'onb-p': function (b) { ONB.profile = b.getAttribute('data-v'); renderOnb(); },
    'onb-s': function (b) { ONB.size = b.getAttribute('data-v'); renderOnb(); },
    'onb-g': function (b) { var v = b.getAttribute('data-v'), i = ONB.goals.indexOf(v); if (i >= 0) ONB.goals.splice(i, 1); else if (ONB.goals.length < 3) ONB.goals.push(v); renderOnb(); },
    'onb-next': function () { if (ONB.step === 0 && !ONB.profile) return toastApp('Choisissez une activité'); if (ONB.step === 1 && !ONB.size) return toastApp('Choisissez une taille'); if (ONB.step === 2) return onboardFinish(); ONB.step++; renderOnb(); },
    'onb-prev': function () { if (ONB.step > 0) { ONB.step--; renderOnb(); } },
    'onb-close': function () { var o = q('#p323-onb'); if (o) o.remove(); },
    'bak-json': async function () { await vaultExport(''); toastApp('Sauvegarde exportée'); renderApp(); },
    'bak-enc': async function () {
      var v = await promptApp('Coffre chiffré', [{ label: 'Mot de passe (8 caractères minimum)', type: 'password' }], 'AES-GCM : sans ce mot de passe, le fichier reste illisible, y compris pour nous.');
      var p = v && v[0]; if (!p) return; if (String(p).length < 8) return toastApp('Mot de passe trop court');
      var ok = await vaultExport(p); if (ok) { toastApp('Coffre chiffré exporté'); renderApp(); }
    },
    'bak-auto': function () { var p = prefs(); p.autoBak = !p.autoBak; saveApp(); renderApp(); toastApp(p.autoBak ? 'Export quotidien activé (au premier clic de la journée)' : 'Export quotidien désactivé'); },
    'bak-restore': function () { restoreVault(); },
    'idea-new': function () { ideaNew(); },
    'idea-task': function (b) { ideaToTask(b.getAttribute('data-id')); },
    'idea-camp': function (b) { ideaToCampaign(b.getAttribute('data-id')); },
    'idea-del': async function (b) { if (!await confirmApp('Supprimer cette idée ?', 'Mettre à la corbeille')) return; var x = X(), id = b.getAttribute('data-id'), it = x.ideas.find(function (i) { return i.id === id; }); if (!it) return; trash('p323.ideas', it, 'Idée : ' + it.text.slice(0, 40)); x.ideas = x.ideas.filter(function (i) { return i.id !== id; }); saveApp(); renderApp(); toastApp('Idée mise à la corbeille'); },
    'hist-view': function (b) { var e = findHist(b.getAttribute('data-id')); if (e) alert(e.label + '\n\n' + JSON.stringify(e.rec, null, 2).slice(0, 1200)); },
    'hist-restore': function (b) { restoreHist(b.getAttribute('data-id')); },
    'trash-restore': function (b) { restoreTrash(b.getAttribute('data-id')); },
    comment: async function () {
      var v = await promptApp('Nouveau commentaire', [{ label: 'Commentaire', type: 'textarea' }, { label: 'À propos de (facultatif)', type: 'text', ph: 'Facture FAC-2026-0001, client…' }]);
      if (!v || !String(v[0]).trim()) return;
      var x = X(), u = user();
      x.comments.unshift({ id: U(), text: String(v[0]).trim().slice(0, 500), target: String(v[1] || '').slice(0, 80), at: Date.now(), by: u ? u.name : '' });
      bus('team.comment', {}); saveApp(); renderApp(); toastApp('Commentaire ajouté');
    }
  };
  function printSection(sel) {
    var el = q(sel); if (!el) return;
    var w = window.open('', '_blank');
    if (!w) { toastApp('Autorisez les fenêtres pour imprimer'); return; }
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Rapport hebdomadaire</title><style>body{font:14px/1.5 Arial;padding:24px;color:#111}h2{font-size:16px}.p323-kpis{display:flex;gap:12px;flex-wrap:wrap}.p323-kpi{border:1px solid #ccc;padding:8px;border-radius:6px}.p323-actions{display:none}</style></head><body>' + el.innerHTML + '</body></html>');
    w.document.close(); setTimeout(function () { w.print(); }, 300);
  }

  /* ------------------------------------------------------------------ */
  /* 19. Mode connexion faible                                           */
  /* ------------------------------------------------------------------ */
  function netQuality() {
    var c = navigator.connection || {};
    if (c.saveData) return 'saveData';
    return c.effectiveType || '';
  }
  function applyWeak() {
    var p = prefs(), weak = !!p.weak;
    document.documentElement.classList.toggle('p323-weak', weak);
    var lost = document.getElementById('p323-netbadge');
    if (weak) {
      if (!lost) {
        lost = document.createElement('button'); lost.id = 'p323-netbadge'; lost.className = 'p323-netbadge';
        lost.setAttribute('data-p323', 'weak');
        lost.title = 'Mode connexion faible : cliquez pour désactiver';
        lost.textContent = 'Réseau faible · texte seulement';
        document.body.appendChild(lost);
      }
    } else if (lost) lost.remove();
  }
  function autoWeak() {
    var ql = netQuality();
    if (prefs().weak) return;
    if (ql === 'slow-2g' || ql === '2g' || ql === '3g' || ql === 'saveData') {
      if (!X().notices.some(function (n) { return n.k === 'weak'; })) {
        X().notices.push({ k: 'weak', at: Date.now() });
        toastApp('Connexion faible détectée : activez le mode économie dans Réglages', true);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 20. Export quotidien au premier clic                                */
  /* ------------------------------------------------------------------ */
  function dailyBackup() {
    var p = prefs();
    if (!p.autoBak) return;
    if (p.lastBak === today()) return;
    var done = false;
    function trigger() {
      if (done) return; done = true;
      document.removeEventListener('pointerdown', trigger, true);
      var x = X();
      var payload = { format: 'marketing-automatique-vault', version: 1, appVersion: VERSION, createdAt: new Date().toISOString(), data: state() };
      try {
        dl(new Blob([JSON.stringify(payload)], { type: 'application/json' }), 'sauvegarde-quotidienne-' + today() + '.json');
        x.prefs.lastBak = today(); saveApp();
        toastApp('Sauvegarde quotidienne exportée');
      } catch (e) { console.warn(e); }
    }
    setTimeout(function () { document.addEventListener('pointerdown', trigger, true); }, 2500);
  }

  /* ------------------------------------------------------------------ */
  /* 21. Câblage global                                                  */
  /* ------------------------------------------------------------------ */
  function stampVersion() {
    var tag = document.getElementById('verTag');
    if (tag && tag.textContent.indexOf('3.2.5') < 0) tag.textContent = 'V3.2.5 · Horizon';
    if (document.title.indexOf('3.2.5') < 0) document.title = 'Marketing Automatique — V3.2.5';
  }
  function hook() {
    // navigation : les liens p323-* sont interceptés avant le routeur historique
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-p323]');
      if (b) {
        e.preventDefault(); e.stopPropagation();
        var a = b.getAttribute('data-p323');
        if (ACT[a]) { try { ACT[a](b); } catch (err) { console.error('Action V3.2.5', a, err); } }
        return;
      }
      var g = e.target.closest && e.target.closest('[data-g]');
      if (g) {
        var v = g.getAttribute('data-g');
        if (v && v.indexOf('p323-') === 0) { e.preventDefault(); e.stopPropagation(); go(v); }
      }
    }, true);

    // menu et barre latérale
    applyNav(); applyMenu();

    var mbq = q('#mb');
    if (mbq) mbq.onclick = function () {
      var m = q('#menu323'); if (!m) return;
      var open = m.classList.toggle('open');
      mbq.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    // recherche universelle : remplace la palette d'écrans
    if (q('#pb')) q('#pb').onclick = function () { searchOpen(); };
    M.rafraichir = function () {
      var b = q('#rb323'); if (b) b.disabled = true;
      window.__p326 = null; window.__p326Chat = null;
      var p = (M.reseau && M.reseau.connecte && M.reseau.connecte() && M.reseau.charger) ? M.reseau.charger(true) : Promise.resolve();
      return Promise.resolve(p).then(function () {
        if (b) b.disabled = false;
        render();
        toast('Données actualisées.');
      }, function () {
        if (b) b.disabled = false;
        render();
        toast('Écran actualisé.');
      });
    };
    if (q('#rb323')) q('#rb323').onclick = function () { M.rafraichir(); };
    (function initPTR() {
      if (q('#p323-ptr')) return;
      var ind = document.createElement('div');
      ind.id = 'p323-ptr';
      ind.className = 'p323-ptr';
      ind.textContent = '↻ Balayer vers le bas pour actualiser';
      document.body.appendChild(ind);
      var y0 = 0, actif = false, pret = false;
      window.addEventListener('touchstart', function (e) {
        if (window.scrollY <= 2 && e.touches && e.touches.length === 1) { y0 = e.touches[0].clientY; actif = true; pret = false; }
      }, { passive: true });
      window.addEventListener('touchmove', function (e) {
        if (!actif || !e.touches || !e.touches.length) return;
        var dy = e.touches[0].clientY - y0;
        if (dy > 18 && window.scrollY <= 2) {
          pret = dy > 68;
          ind.classList.add('on');
          ind.textContent = pret ? '↻ Relâcher pour actualiser' : '↓ Tirer pour actualiser';
        } else { ind.classList.remove('on'); pret = false; }
      }, { passive: true });
      window.addEventListener('touchend', function () {
        if (!actif) return; actif = false; ind.classList.remove('on');
        if (pret) { pret = false; M.rafraichir(); }
      }, { passive: true });
    })();
    window.openPalette = searchOpen;
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchOpen(); }
      if (e.key === 'Escape') { var o = q('#p323-search'); if (o) o.remove(); var n = q('#p323-onb'); if (n) n.remove(); }
    });

    // attribution des tâches
    document.addEventListener('change', function (e) {
      var s2 = e.target.closest && e.target.closest('[data-p323-assign]');
      if (!s2) return;
      var id = s2.getAttribute('data-p323-assign');
      var t2 = arr(state().tasks).find(function (x) { return x.id === id; });
      if (!t2) return;
      t2.assignedTo = s2.value; qpush('tâche attribuée');
      saveApp(); toastApp('Tâche attribuée');
    });

    // après chaque rendu : espace actif, version affichée, mode faible
    window.addEventListener('ma:rendered', function () {
      markSpace(); stampVersion(); applyWeak();
    });
    window.addEventListener('online', function () { if (qcount()) qflush(true); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && qcount() && navigator.onLine) qflush(true); });

    // démarrage : assistant, sauvegarde quotidienne, nettoyage
    setTimeout(function () {
      var x = X();
      if (!x) return;
      purge();
      if (!x.onboard.done && user()) { if (q('#p323-onb') == null) onboardOpen(); }
      dailyBackup();
      autoWeak();
      markSpace(); stampVersion();
      // relance de l'assistant si l'utilisateur se connecte plus tard
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        var xx = X();
        if (xx && !xx.onboard.done && user() && !q('#p323-onb')) { onboardOpen(); }
        stampVersion();
        if (tries > 40) clearInterval(iv);
      }, 3000);
    }, 1200);
  }

  /* ------------------------------------------------------------------ */
  /* 22. Style                                                           */
  /* ------------------------------------------------------------------ */
  function css() {
    if (q('#p323-css')) return;
    var st = document.createElement('style'); st.id = 'p323-css';
    st.textContent = [
      '#nav323{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}',
      '#nav323::-webkit-scrollbar{display:none}',
      '#nav323 .badge{font-size:9px;line-height:1;color:var(--warn);font-weight:700;min-height:9px}',
      '#nav323 button.on{color:var(--ac);font-weight:700;border-bottom:2px solid var(--ac)}',
      '.p323-sec{font-size:.74em;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mut);margin:16px 2px 6px}',
      '.p323-tile:hover{box-shadow:0 6px 18px rgba(4,12,9,.08)}',
      '.p323-kpi{transition:border-color .15s,box-shadow .15s}',
      '.p323-kpi:hover{border-color:var(--ac)}',
      '#menu323{display:none;position:absolute;right:10px;top:calc(100% + 6px);min-width:260px;max-width:min(340px,calc(100vw - 16px));background:var(--sf);border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 40px rgba(4,12,9,.22);overflow-y:auto;max-height:calc(100dvh - 130px);overscroll-behavior:contain;z-index:60}',
      '#menu323.open{display:block}',
      '#menu323 a{display:flex;align-items:center;gap:9px;min-height:42px;padding:11px 14px;color:var(--ink);text-decoration:none;font-size:.9em;cursor:pointer;border-bottom:1px solid var(--line2)}',
      '#menu323 a:hover{background:var(--sf2)}',
      '#menu323 a .ic{width:15px;height:15px;color:var(--mut)}',
      '#menu323 .menu-group{padding:9px 14px 5px;color:var(--mut);font-size:.66em;font-weight:800;letter-spacing:.11em;text-transform:uppercase;background:var(--bg);border-top:1px solid var(--line2)}',
      '.p323-hero{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end;justify-content:space-between;margin:6px 0 4px}',
      '.p323-hero h1{font-size:1.5em;margin:2px 0 4px;letter-spacing:-.02em}',
      '.p323-hero p{margin:0;color:var(--mut)}',
      '.p323-eyebrow{text-transform:uppercase;letter-spacing:.14em;font-size:.68em;color:var(--ac);font-weight:700}',
      '.p323-heroacts{display:flex;gap:8px;flex-wrap:wrap}',
      '.p323-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:12px 0}',
      '.p323-kpi{background:var(--sf);border:1px solid var(--line);border-radius:12px;padding:10px 12px}',
      '.p323-kpi b{display:block;font-size:1.25em;font-variant-numeric:tabular-nums}',
      '.p323-kpi span{font-size:.76em;color:var(--mut)}',
      '.p323-kpi.warn b{color:var(--warn)}',
      '.p323-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin:12px 0}',
      '.p323-tile{text-align:left;background:var(--sf);border:1px solid var(--line);border-radius:14px;padding:13px 14px;cursor:pointer;display:flex;flex-direction:column;gap:4px;color:var(--ink);font:inherit;transition:border-color .15s,transform .15s}',
      '.p323-tile:hover{border-color:var(--ac);transform:translateY(-1px)}',
      '.p323-tile b{font-size:.98em}.p323-tile span{font-size:.78em;color:var(--mut);line-height:1.35}',
      '.p323-tile i{font-style:normal;font-size:.68em;color:var(--warn)}',
      '.p323-alertrow{display:flex;align-items:center;gap:10px;width:100%;background:var(--sf2);border:1px solid var(--line);border-radius:10px;padding:9px 12px;margin:5px 0;cursor:pointer;font:inherit;color:var(--ink);text-align:left}',
      '.p323-alertrow .dot{width:8px;height:8px;border-radius:50%;background:var(--ac)}',
      '.p323-alertrow.warn .dot{background:var(--warn)}.p323-alertrow.bad .dot{background:var(--bad)}',
      '.p323-alertrow b{margin-left:auto;color:var(--mut)}',
      '.p323-empty{padding:14px;border:1px dashed var(--line);border-radius:10px;color:var(--mut);text-align:center;font-size:.86em}',
      '.p323-actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}',
      '.p323-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:8px 0}',
      '.p323-g{padding:8px 10px;border:1px solid var(--line2);border-radius:10px;background:var(--sf2)}',
      '.p323-gh{display:flex;justify-content:space-between;font-size:.8em}',
      '.p323-gh b.ok{color:var(--ac)}.p323-gh b.warn{color:var(--warn)}.p323-gh b.bad{color:var(--bad)}',
      '.p323-bar{height:7px;border-radius:6px;background:var(--line2);margin:6px 0;overflow:hidden}',
      '.p323-bar i{display:block;height:100%;background:var(--ac);border-radius:6px}',
      '.p323-bar i.warn{background:var(--warn)}.p323-bar i.bad{background:var(--bad)}',
      '.p323-g small{color:var(--mut);font-size:.72em}',
      '.p323-alert{border-left:3px solid var(--warn);background:var(--warn-soft);padding:8px 10px;border-radius:8px;font-size:.84em;margin:8px 0}',
      '.p323-ok{color:var(--ac);font-size:.86em}',
      '.p323-list{display:flex;flex-direction:column;gap:8px}',
      '.p323-item{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;border:1px solid var(--line2);border-radius:10px;padding:9px 11px;background:var(--sf2)}',
      '.p323-it{min-width:0}.p323-it b{display:block;font-size:.92em;word-break:break-word}',
      '.p323-it small{color:var(--mut);font-size:.76em}',
      '.p323-ia{display:flex;gap:6px;flex-wrap:wrap;flex:none}',
      '.p323-thumb{max-width:120px;max-height:90px;border-radius:8px;margin-top:6px;display:block}',
      '.p323-reco{margin:6px 0 0 18px;padding:0;font-size:.9em}.p323-reco li{margin:5px 0}',
      '.p323-feed{display:flex;flex-direction:column;gap:6px;font-size:.84em;max-height:280px;overflow:auto}',
      '.p323-feed small{color:var(--mut);margin-right:6px}.p323-feed i{color:var(--mut);font-style:normal}',
      '.p323-modal,.p323-sbox{position:fixed;inset:0;z-index:200;background:rgba(6,12,9,.55);display:flex;align-items:center;justify-content:center;padding:16px}',
      '.p323-sbox{flex-direction:column;align-items:stretch;justify-content:flex-start;padding-top:10vh;background:rgba(6,12,9,.5)}',
      '.p323-sbar{display:flex;gap:8px;align-items:center;background:var(--sf);border:1px solid var(--line);border-radius:14px;padding:10px 12px;max-width:720px;width:100%;margin:0 auto}',
      '.p323-sbar input{flex:1;border:0;background:transparent;font-size:1em;color:var(--ink);outline:none;min-width:0}',
      '.p323-sres{max-width:720px;width:100%;margin:10px auto 0;background:var(--sf);border:1px solid var(--line);border-radius:14px;max-height:60vh;overflow:auto;padding:6px}',
      '.p323-srow{display:block;width:100%;text-align:left;background:transparent;border:0;border-radius:9px;padding:9px 10px;cursor:pointer;color:var(--ink);font:inherit}',
      '.p323-srow:hover{background:var(--sf2)}.p323-srow b{display:block;font-size:.92em}.p323-srow small{color:var(--mut);font-size:.76em}',
      '.p323-shint{text-align:center;color:#dfe8e2;font-size:.78em;margin-top:10px}',
      '.p323-mbox{background:var(--sf);border:1px solid var(--line);border-radius:16px;max-width:560px;width:100%;padding:18px}',
      '.p323-mhead{display:flex;justify-content:space-between;align-items:center;font-size:.76em;text-transform:uppercase;letter-spacing:.1em;color:var(--mut);margin-bottom:10px}',
      '.p323-mbox h2{font-size:1.15em;margin:4px 0 8px}',
      '.p323-choices{display:grid;gap:8px;margin:10px 0}',
      '.p323-choice{text-align:left;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--sf2);color:var(--ink);font:inherit;cursor:pointer}',
      '.p323-choice.on{border-color:var(--ac);background:var(--ac-soft);font-weight:600}',
      '.p323-mfoot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;font-size:.78em;color:var(--mut)}',
      '.p323-ptr{position:fixed;left:50%;top:10px;transform:translate(-50%,-160%);z-index:80;background:var(--ac);color:#fff;padding:7px 14px;border-radius:999px;font-size:.82em;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.22);transition:transform .18s ease;pointer-events:none}',
      '.p323-ptr.on{transform:translate(-50%,0)}',
      '.p323-netbadge{position:fixed;left:12px;bottom:84px;z-index:40;background:var(--warn-soft);color:var(--warn);border:1px solid var(--warn);border-radius:999px;padding:6px 10px;font-size:.72em;cursor:pointer}',
      '.p323-weak .p323-thumb{display:none}.p323-weak img{content-visibility:auto}',
      '.p323-onb{border-color:var(--ac)}',
      '@media (max-width:640px){.p323-hero h1{font-size:1.25em}.p323-kpi b{font-size:1.1em}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------ */
  /* 23. Démarrage                                                       */
  /* ------------------------------------------------------------------ */
  function init() {
    if (typeof VIEWS === 'undefined' || typeof TITLES === 'undefined' || typeof S === 'undefined') { setTimeout(init, 120); return; }
    window.__MA323 = true;
    try { X(); } catch (e) { console.warn('[V' + VERSION + '] état', e); }
    css(); hook(); applyWeak();
    var b = document.getElementById('v323-ver'); if (b) b.textContent = 'V' + VERSION;
    try { if (S.view && S.view.indexOf('p323-') === 0 && !VIEWS[S.view]) renderApp(); } catch (e) { }
    try { if (S.view && S.view.indexOf('p323-') === 0) renderApp(); } catch (e) { }
    console.info('[V' + VERSION + '] noyau unique prêt · ' + SPACES.length + ' espaces · 6 modules · 10 innovations · liaison N°1 ⇄ N°2');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();

  // API exposée aux modules 8.1 à 8.6
  Object.assign(M, {
    version: VERSION, X: X, t: t, lang: lang, E: E, C: C, N: N, U: U, arr: arr, sum: sum, today: today, fmtDate: fmtDate, fmtDT: fmtDT, daysBetween: daysBetween,
    card: card, kpi: kpi, tile: tile, empty: empty, icon: icon, go: go, save: saveApp, render: renderApp, toast: toastApp, confirm: confirmApp, ask: promptApp, log: logApp,
    setLang: setLang, hist: hist, trash: trash, pathGet: pathGet, bus: bus, qpush: qpush, user: user, canManage: canManageRole, roleLabel: roleLabel, prefs: prefs, searchOpen: searchOpen,
    reg: reg, prompt: promptApp
  });
})();