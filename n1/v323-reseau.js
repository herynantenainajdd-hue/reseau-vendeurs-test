/* Marketing Automatique — V3.2.5 / extension « Réseau vendeurs » (DEV-31)
   Console du propriétaire pour le logiciel N°2 (Cerveau & Réseau Vendeurs).
   - Connexion Supabase Auth (e-mail + mot de passe), clé publique seulement.
   - Appels RPC owner_* : catalogue, prix, stock, ventes, demandes, comptes, réglages.
   - Aucune donnée de vendeur n'est dupliquée ici : tout est lu/écrit dans la base commune.
   - Hors ligne : la console refuse proprement et n'invente aucun résultat.
   Chargé après v323-noyau.js et v323-modules.js. */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Réseau] noyau absent'); return; }
  if (window.__MA323RESEAU) return;
  window.__MA323RESEAU = true;


  var st = document.createElement('style');
  st.id = 'p323-reseau-css';
  st.textContent = [
    '.p323-form{display:grid;gap:12px;max-width:560px}',
    '.p323-form label{display:grid;gap:5px;font-weight:600;font-size:13px;color:var(--ink)}',
    '.p323-form input,.p323-form select{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid var(--line);border-radius:9px;background:var(--sf);color:var(--ink);font:inherit}',
    '.p323-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 16px}',
    '.p323-tabs .mini.on{background:var(--ac);border-color:var(--ac);color:#fff}',
    '.p323-table{overflow-x:auto;margin:6px 0}',
    '.p323-table table{width:100%;border-collapse:collapse;font-size:13px}',
    '.p323-table th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:var(--mut);padding:8px;border-bottom:1px solid var(--line)}',
    '.p323-table td{padding:9px 8px;border-bottom:1px solid var(--line2);vertical-align:middle}',
    '.p323-table input[type=number],.p323-table input[type=text],.p323-table input:not([type]){padding:7px 8px;border:1px solid var(--line);border-radius:8px;background:var(--sf);color:var(--ink);font:inherit}',
    '.p323-row{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:11px 0;border-bottom:1px solid var(--line2);flex-wrap:wrap}',
    '.p323-row .sub{display:block;margin-top:3px}'
  ].join('');
  document.head.appendChild(st);

  var E = M.E, C = M.C, N = M.N, card = M.card, kpi = M.kpi, empty = M.empty, toast = M.toast, confirmApp = M.confirm, go = M.go;

  var CFG_KEY = 'ma323_reseau_cfg_v1';
  var SES_KEY = 'ma323_reseau_sess_v1';
  var R = { tab: 'etat', data: {}, err: '', busy: false, loaded: false, last: 0 };

  /* Réseau officiel : adresse du projet + clé PUBLIQUE. Pré-remplis pour que la console
     s'ouvre déjà sur le bon projet ; un autre réseau enregistré reste prioritaire. */
  var _sf = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel) || {};
  var DEFAUT = { url: _sf.url || 'https://dyjnkmpqxmcdelhgtllx.supabase.co', anon: _sf.clePublique || 'sb_publishable_g5oBiucWle7hdUB3_SJUlw_fVgpricu' };
  function cfg() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { c = {}; }
    if (!c.url) c.url = DEFAUT.url;
    if (!c.anon || (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.estCleSecrete(c.anon))) c.anon = DEFAUT.anon;
    return c;
  }
  function setCfg(o) { localStorage.setItem(CFG_KEY, JSON.stringify(o)); }
  function sess() { try { return JSON.parse(localStorage.getItem(SES_KEY) || 'null'); } catch (e) { return null; } }
  function setSess(o) { if (o) localStorage.setItem(SES_KEY, JSON.stringify(o)); else localStorage.removeItem(SES_KEY); }
  function connected() { var s = sess(); return !!(s && s.access && cfg().workspace); }

  function base() { var c = cfg(); return (c.url || '').replace(/\/+$/, ''); }

  function tr(code) {
    var m = {
      authentication_required: 'Session expirée : reconnectez-vous.',
      permission_refusee: 'Action réservée au propriétaire.',
      compte_desactive: 'Ce compte vendeur est désactivé.',
      introuvable: 'Élément introuvable ou déjà traité.',
      donnee_invalide: 'Valeur invalide.',
      prix_absent: 'Aucun prix en vigueur pour cette variante.',
      stock_insuffisant: 'Stock insuffisant.',
      remise_non_autorisee: 'Remise au-delà du plafond autorisé.',
      prix_modifie: 'Le prix a changé : rechargez le catalogue.',
      demande_deja_traitee: 'Demande déjà traitée.',
      demande_deja_en_cours: 'Une demande est déjà en attente.',
      parametres_absents: 'Paramètres réseau absents.',
      cle_idempotence_conflit: 'Conflit de clé d’idempotence.'
    };
    return m[code] || code;
  }

  function api(path, opt) {
    opt = opt || {};
    var c = cfg(), s = sess();
    var headers = { apikey: c.anon || '', 'Content-Type': 'application/json' };
    if (s && s.access) headers.Authorization = 'Bearer ' + s.access;
    return fetch(base() + path, { method: opt.method || 'GET', headers: headers, body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = t; }
          if (!r.ok) {
            var msg = (j && (j.message || j.error_description || j.msg || j.hint)) || ('HTTP ' + r.status);
            var err = new Error(msg); err.status = r.status; err.body = j; throw err;
          }
          return j;
        });
      });
  }

  function refresh() {
    var c = cfg(), s = sess();
    if (!s || !s.refresh) return Promise.reject(new Error('no_session'));
    return fetch(base() + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: c.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh })
    }).then(function (r) { if (!r.ok) throw new Error('session_expiree'); return r.json(); })
      .then(function (j) { setSess({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: s.email, uid: (j.user && j.user.id) || s.uid }); });
  }

  /* DEV-80 : deux conventions coexistent dans la base.
       - migrations 016 à 040 : fonction(p_workspace, p_payload jsonb)
       - migrations 049 à 061 : fonction(p_workspace, p_<nom> …) à paramètres NOMMÉS, sans p_payload.
     PostgREST répond « fonction introuvable » (404 / PGRST202) quand les noms de paramètres ne correspondent pas :
     on réessaie alors automatiquement avec les paramètres nommés (clé « code » -> « p_code »). */
  function introuvable(e) {
    return !!e && (e.status === 404 || (e.body && e.body.code === 'PGRST202') || /could not find the function|schema cache/i.test(e.message || ''));
  }
  function versNomme(payload) {
    var o = {}; Object.keys(payload || {}).forEach(function (k) { o[/^p_/.test(k) ? k : 'p_' + k] = payload[k]; }); return o;
  }
  function rpc(name, payload) {
    var c = cfg();
    return api('/rest/v1/rpc/' + name, { method: 'POST', body: { p_workspace: c.workspace, p_payload: payload || {} } })
      .catch(function (e) {
        if (e.status === 401) return refresh().then(function () { return rpc(name, payload); });
        if (introuvable(e)) return rpcNamed(name, versNomme(payload));
        throw e;
      });
  }

  function rpcNamed(name, body) {
    var c = cfg();
    body = body || {}; body.p_workspace = c.workspace;
    return api('/rest/v1/rpc/' + name, { method: 'POST', body: body })
      .catch(function (e) {
        if (e.status === 401) return refresh().then(function () { return rpcNamed(name, body); });
        throw e;
      });
  }

  function table(name, qs) {
    return api('/rest/v1/' + name + (qs ? '?' + qs : '')).catch(function (e) {
      if (e.status === 401) return refresh().then(function () { return table(name, qs); });
      throw e;
    });
  }

  /* ---------------------------------------------------------------- */
  /* Connexion                                                         */
  /* ---------------------------------------------------------------- */
  function login(ev) {
    ev.preventDefault();
    var url = val('rs-url').trim(), anon = val('rs-anon').trim(), email = val('rs-email').trim(), pass = val('rs-pass');
    if (!/^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/i.test(url)) { R.err = 'Adresse du projet invalide : elle doit ressembler à https://xxxx.supabase.co'; render(); return; }
    if (!anon) { R.err = 'Clé publique (anon) requise.'; render(); return; }
    if (!email || !pass) { R.err = 'E-mail et mot de passe requis.'; render(); return; }
    if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.validerConfigReseau) {
      var v = window.SOCLE_FEDERATEUR.validerConfigReseau(url, anon);
      if (!v.ok) { R.err = v.erreur; render(); return; }
    }
    R.busy = true; R.err = ''; render();
    fetch(url.replace(/\/+$/, '') + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: pass })
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = JSON.parse(t); } catch (e) { }
        if (!r.ok) throw new Error((j && (j.error_description || j.msg || j.message)) || 'Connexion refusée');
        return j;
      });
    }).then(function (j) {
      setCfg({ url: url.replace(/\/+$/, ''), anon: anon });
      try { if (typeof v31SbSaveCfg === 'function') v31SbSaveCfg({ url: url, key: anon }); } catch (e) { /* ignoré */ }
      setSess({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: email, uid: j.user && j.user.id });
      return table('workspaces', 'select=id,name&order=created_at.asc');
    }).then(function (ws) {
      if (!ws || !ws.length) throw new Error('Ce compte n’est membre d’aucun espace de travail.');
      var c = cfg(); c.workspace = ws[0].id; c.workspace_name = ws[0].name; setCfg(c);
      R.busy = false; R.loaded = false; return load(true);
    }).catch(function (e) {
      R.busy = false; R.err = e.message || String(e); render();
    });
  }

  /* Cadence (cadence.js) : lecture silencieuse toutes les 30 s entre 6 h et 18 h, si connecté. */
  if (window.RESEAU && window.RESEAU.cadence) window.RESEAU.cadence.demarrer(function () { if (connected()) load(false, true); });
  function logout() { setSess(null); R.loaded = false; R.data = {}; render(); }

  /* ---------------------------------------------------------------- */
  /* Chargement                                                        */
  /* ---------------------------------------------------------------- */
  function load(force, silencieux) {
    if (!connected()) return Promise.resolve();
    if (R.busy) return Promise.resolve();
    if (!force && R.loaded && Date.now() - R.last < 20000) return Promise.resolve();
    R.busy = true; R.err = '';
    var c = cfg();
    var since = new Date(); since.setHours(0, 0, 0, 0);
    var p = Promise.all([
      table('products', 'select=*&order=name.asc'),
      table('product_variants', 'select=id,product_id,label,sku,cost_price,max_discount_pct,active,code_barre&order=label.asc'),
      table('variant_prices', 'select=*&order=effective_at.desc'),
      table('variant_stock_on_hand', 'select=variant_id,quantity_on_hand'),
      table('sales', 'select=id,sale_number,sold_at,seller_no,status,total,returned_amount,customer_label,due_at,created_by&order=sold_at.desc&limit=100'),
      table('seller_network_accounts', 'select=*&order=seller_no.asc'),
      table('sale_change_requests', 'select=*&status=eq.pending&order=requested_at.desc&limit=50'),
      table('network_settings', 'select=*&limit=1'),
      table('seller_objectives', 'select=id,seller_no,period_start,period_end,target_amount,commission_pct,note&order=period_start.desc'),
      table('expenses', 'select=id,seller_no,category,description,amount,spent_at,status,review_note&order=spent_at.desc&limit=100'),
      /* V3.2.4 : absent tant que la migration 016 n'est pas appliquée → null, jamais une erreur bloquante */
      rpc('owner_list_devices', {}).catch(function () { return null; }),
      rpc('owner_list_changes', {}).catch(function () { return null; }),
      rpc('owner_list_resets', {}).catch(function () { return null; }),
      rpc('list_profiles', {}).catch(function () { return null; }),
      rpc('owner_list_delivery_zones', {}).catch(function () { return null; }),
      /* Contrat annoncé par le serveur : schéma + version. Sert au diagnostic « serveur à jour ». */
      rpc('get_sync_contract', {}).catch(function (e) { return { _erreur: e }; }),
      rpc('get_my_profile', {}).catch(function () { return null; }),
      rpc('list_team_prenoms', {}).catch(function () { return null; })
    ]).then(function (a) {
      var prices = {};
      var tiers = {};
      (a[2] || []).forEach(function (p) {
        var k = p.tier || 1; tiers[p.variant_id] = tiers[p.variant_id] || {};
        if (!tiers[p.variant_id][k]) tiers[p.variant_id][k] = p;
        if (k === 1 && !prices[p.variant_id]) prices[p.variant_id] = p;
      });
      var stocks = {};
      (a[3] || []).forEach(function (s) { stocks[s.variant_id] = N(s.quantity_on_hand); });
      var byVar = {};
      (a[1] || []).forEach(function (v) { byVar[v.id] = v; });
      var profilsMerged = (Array.isArray(a[13]) ? a[13] : []).map(function (f) { return Object.assign({}, f); });
      var myProf = a[15] && typeof a[15] === 'object' ? a[15] : null;
      var teamPrenoms = Array.isArray(a[16]) ? a[16] : [];
      profilsMerged.forEach(function (f) {
        if (f.role === 'owner' && myProf && myProf.prenom && !f.prenom) f.prenom = myProf.prenom;
        var mp = teamPrenoms.filter(function (m) { return m.role === f.role && Number(m.numero) === Number(f.numero); })[0];
        if (mp && mp.prenom && !f.prenom) f.prenom = mp.prenom;
      });
      R.data = {
        produits: a[0] || [], variantes: a[1] || [], prix: prices, prixT: tiers, stocks: stocks, variantesParId: byVar,
        appareils: a[10] || [], v324: a[10] !== null, corrections: a[11] || [], reinits: a[12] || [], profils: profilsMerged, zones: Array.isArray(a[14]) ? a[14] : [],
        ventes: a[4] || [], comptes: a[5] || [], demandes: (a[6] || []).filter(function (d) { return d.status === 'pending'; }),
        reglages: (a[7] || [])[0] || null, objectifs: a[8] || [], frais: a[9] || [], since: since.toISOString(),
        contrat: a[14] || null, monProfil: myProf
      };
      R.loaded = true; R.last = Date.now(); R.busy = false; if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.synchroniserParametresDepuisSupabase && c && c.workspace) { window.SOCLE_FEDERATEUR.synchroniserParametresDepuisSupabase(rpcNamed, c.workspace).catch(function () {}); }
      if (!silencieux || (window.RESEAU && window.RESEAU.cadence && window.RESEAU.cadence.peutRedessiner())) render();
    }).catch(function (e) {
      R.busy = false; R.err = e.status === 401 ? 'Session expirée : reconnectez-vous.' : (e.message || String(e));
      render();
    });
    return p;
  }

  /* ---------------------------------------------------------------- */
  /* Rendu                                                             */
  /* ---------------------------------------------------------------- */
  function viewReseau() {
    if (!connected()) return viewLogin();
    var tabs = [['etat', 'État'], ['ventes', 'Ventes'], ['stock', 'Stock'], ['catalogue', 'Prix P1–P4'], ['demandes', 'Demandes'], ['vendeurs', 'Vendeurs'], ['appareils', 'Appareils'], ['equipe', 'Équipe'], ['messages', 'Messages'], ['profils', 'Profils'], ['reglages', 'Réglages']];
    var head = '<div class="p323-hero"><div><p class="p323-eyebrow">Logiciel N°2 · console propriétaire</p><h1>Réseau vendeurs</h1>' +
      '<p>' + E(cfg().workspace_name || 'Espace de travail') + ' · connecté comme ' + E((sess() || {}).email || '') + '</p></div>' +
      '<button class="mini" data-r323="logout">Se déconnecter</button></div>' +
      '<div class="p323-tabs">' + tabs.map(function (t) {
        return '<button class="mini' + (R.tab === t[0] ? ' on' : '') + '" data-r323="tab" data-v="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>';
    if (!R.loaded && !R.busy) setTimeout(function () { load(true); }, 0);
    var body = R.err ? '<div class="p323-alert">⚠️ ' + E(R.err) + '</div>' : '';
    var ct = (R.data || {}).contrat || null;
    if (ct && ct._erreur) body += '<div class="p323-alert">⚠️ Le serveur n\'annonce pas son contrat : ' + E(ct._erreur.message || '') + '<br>Exécutez la migration 030 (caisse, frais, tournée, objectif du N°2 en dépendent).</div>';
    else if (ct && ct.schema && String(ct.schema) < '030') body += '<div class="p323-alert">⚠️ Serveur en schéma ' + E(ct.schema) + ' : la migration 030 est à exécuter.</div>';
    if (R.busy) body += '<p class="sub">Lecture de la base…</p>';
    else body += ({ etat: vEtat, ventes: vVentes, stock: vStock, catalogue: vCatalogue, demandes: vDemandes, vendeurs: vVendeurs, appareils: vAppareils, equipe: vEquipe, messages: vMessages, profils: vProfils, reglages: vReglages }[R.tab] || vEtat)();
    return head + body;
  }

  function viewLogin() {
    var c = cfg();
    return '<div class="p323-hero"><div><p class="p323-eyebrow">Logiciel N°2 · console propriétaire</p><h1>Relier le réseau vendeurs</h1>' +
      '<p>La console lit et écrit dans la base commune. Elle ne contient aucune clé secrète : seule la clé publique du projet est utilisée, et les droits sont vérifiés côté serveur.</p></div></div>' +
      (R.err ? '<div class="p323-alert">⚠️ ' + E(R.err) + '</div>' : '') +
      card('Connexion au projet Supabase',
        '<div class="p323-form">' +
        '<label>Adresse du projet<input id="rs-url" type="text" placeholder="https://xxxx.supabase.co" value="' + E(c.url || '') + '"></label>' +
        '<label>Clé publique (anon)<input id="rs-anon" type="password" placeholder="eyJhbGciOi…" value="' + E(c.anon || '') + '"></label>' +
        '<label>E-mail du propriétaire<input id="rs-email" type="email" placeholder="patron@exemple.mg" autocomplete="username"></label>' +
        '<label>Mot de passe<input id="rs-pass" type="password" autocomplete="current-password"></label>' +
        '<button class="btn" data-r323="login">' + (R.busy ? 'Connexion…' : 'Se connecter') + '</button>' +
        '</div>',
        'Les migrations 001→015 doivent être appliquées sur ce projet, et votre compte doit être membre propriétaire de l’espace de travail.')
      + card('Ce que cette console fait', '<ul><li>Publier variantes, prix et promotions autorisées.</li><li>Approvisionner et ajuster le stock, avec motif.</li><li>Lire toutes les ventes des vendeurs N°2 à N°5.</li><li>Approuver ou refuser annulations et retours.</li><li>Activer/désactiver un compte vendeur, régler préfixe, TVA, frais, échéance.</li><li>Fixer les objectifs et commissions, valider les frais de tournée.</li></ul>');
  }

  function vEtat() {
    var d = R.data, today = new Date(); today.setHours(0, 0, 0, 0);
    var jour = (d.ventes || []).filter(function (s) { return s.status !== 'cancelled' && s.sold_at && new Date(s.sold_at) >= today; });
    var ca = jour.reduce(function (a, s) { return a + N(s.total) - N(s.returned_amount); }, 0);
    var solde = (d.ventes || []).reduce(function (a, s) { return a + (s.status === 'cancelled' ? 0 : Math.max(0, N(s.total) - N(s.returned_amount))); }, 0);
    var bas = 0;
    Object.keys(d.stocks || {}).forEach(function (vid) {
      var v = d.variantesParId[vid]; if (!v || !v.active) return;
      var p = (d.produits || []).filter(function (x) { return x.id === v.product_id; })[0];
      if (p && !p.is_service && d.stocks[vid] <= N(p.minimum_stock)) bas++;
    });
    return '<div class="p323-kpis">' + kpi('Ventes aujourd’hui', jour.length) + kpi('Chiffre du jour', C(ca)) +
      kpi('Demandes en attente', (d.demandes || []).length, (d.demandes || []).length ? 'warn' : '') + kpi('Variantes en stock bas', bas, bas ? 'warn' : '') + '</div>' +
      card('Dernières ventes', tableVentes((d.ventes || []).slice(0, 5))) +
      ((d.demandes || []).length ? card('À traiter', (d.demandes || []).map(function (q) { return '<p>• ' + E(libelleDemande(q)) + '</p>'; }).join('') + '<button class="mini" data-r323="tab" data-v="demandes">Ouvrir les demandes</button>') : '') +
      '<p class="sub">Instant de lecture : ' + E(new Date(R.last).toLocaleString('fr-FR')) + '. <button class="mini" data-r323="reload">Actualiser</button></p>';
  }

  function nomVendeur(no) {
    var c = (R.data.comptes || []).filter(function (x) { return Number(x.seller_no) === Number(no); })[0];
    return c ? c.display_name : ('Vendeur N°' + no);
  }

  function tableVentes(list) {
    if (!list || !list.length) return empty('Aucune vente.');
    return '<div class="p323-table"><table><thead><tr><th>Date</th><th>Numéro</th><th>Vendeur</th><th>Client</th><th>Total</th><th>Statut</th></tr></thead><tbody>' +
      list.map(function (s) {
        var st = s.status === 'cancelled' ? 'Annulée' : 'Validée';
        return '<tr><td>' + E((s.sold_at || '').slice(0, 16).replace('T', ' ')) + '</td><td>' + E(s.sale_number) + '</td><td>' + E(nomVendeur(s.seller_no)) +
          '</td><td>' + E(s.customer_label || 'Comptoir') + '</td><td>' + E(C(s.total)) + '</td><td>' + st + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function vVentes() {
    var d = R.data, list = d.ventes || [];
    var ca = list.filter(function (s) { return s.status !== 'cancelled'; }).reduce(function (a, s) { return a + N(s.total) - N(s.returned_amount); }, 0);
    return '<div class="p323-kpis">' + kpi('Ventes (100 dernières)', list.length) + kpi('Total net', C(ca)) + '</div>' +
      card('Toutes les ventes du réseau', tableVentes(list), 'Une vente validée = une facture. Les annulations restent visibles avec leur numéro d’origine.');
  }

  function vStock() {
    var d = R.data, rows = [];
    (d.variantes || []).forEach(function (v) {
      var p = (d.produits || []).filter(function (x) { return x.id === v.product_id; })[0];
      if (!p) return;
      rows.push({ v: v, p: p, stock: N(d.stocks[v.id]), prix: d.prix[v.id] ? N(d.prix[v.id].price) : null });
    });
    if (!rows.length) return card('Stock', empty('Aucune variante. Créez d’abord un produit et ses variantes.'));
    return card('Stock par variante',
      '<p class="sub">Le stock n’est jamais saisi comme une valeur : chaque opération ajoute un mouvement au journal. Un ajustement exige un motif.</p>' +
      '<div class="p323-table"><table><thead><tr><th>Produit</th><th>Variante</th><th>Stock</th><th>Ajustement</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + E(r.p.name) + '</td><td>' + E(r.v.label) + '</td><td><b>' + E(r.stock) + '</b> ' + E(r.p.unit) + '</td>' +
          '<td><input id="st-d-' + r.v.id + '" type="number" step="0.001" placeholder="+10 / -2" style="width:80px"> ' +
          '<input id="st-m-' + r.v.id + '" placeholder="Motif (5 caractères min.)" style="width:150px"> ' +
          '<button class="mini" data-r323="stock" data-id="' + r.v.id + '">Ajuster</button></td></tr>';
      }).join('') + '</tbody></table></div>');
  }

  function vCatalogue() {
    var d = R.data, rows = [], v324 = !!d.v324;
    (d.variantes || []).forEach(function (v) {
      var p = (d.produits || []).filter(function (x) { return x.id === v.product_id; })[0];
      if (!p) return;
      rows.push({ v: v, p: p, t: d.prixT[v.id] || {} });
    });
    var pal = [1, 2, 3, 4];
    return card('Catalogue et prix par palier (P1 à P4)',
      '<p class="sub">P1 est le prix de référence. P2 à P4 sont des tarifs réservés : un vendeur ne peut vendre qu\u2019aux paliers que vous lui accordez (onglet Vendeurs). Un palier sans prix retombe sur P1. Un prix saisi par un vendeur est ignoré ; le total est recalculé côté serveur.</p>' +
      (v324 ? '' : '<div class="p323-alert">La migration 016 (V3.2.4) n\u2019est pas encore appliquée : seul le palier P1 est modifiable.</div>') +
      (rows.length ? '<div class="p323-actions" style="margin-bottom:8px">' + pal.map(function (k) { return '<label style="display:inline-flex;align-items:center;gap:4px;font-size:.86em;margin-right:8px"><input type="checkbox" class="chk-pal-all" data-r323="cocher-palier" data-pal="' + k + '"' + (k > 1 && !v324 ? ' disabled' : '') + '> Cocher P' + k + '</label>'; }).join('') + '<button class="mini" data-r323="publier-prix-coches">Publier les prix cochés</button></div><div class="p323-table"><table><thead><tr><th>Produit</th><th>Variante</th>' + pal.map(function (k) { return '<th>☑ P' + k + '</th>'; }).join('') + '<th>Remise max %</th><th></th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + E(r.p.name) + '</td><td>' + E(r.v.label) + '</td>' + pal.map(function (k) {
            var cur = r.t[k] ? N(r.t[k].price) : '';
            return '<td><div style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="chk-pr' + k + '-' + r.v.id + '" class="chk-prix-cell" data-pal="' + k + '" data-id="' + r.v.id + '"' + (k > 1 && !v324 ? ' disabled' : '') + ' title="Cocher pour publier P' + k + '"><input id="pr' + k + '-' + r.v.id + '" type="number" min="0" step="1" value="' + cur + '" oninput="var c=document.getElementById(\'chk-pr' + k + '-' + r.v.id + '\');if(c&&!c.disabled)c.checked=this.value!==\'\';" style="width:84px"' + (k > 1 && !v324 ? ' disabled' : '') + (k > 1 ? ' placeholder="= P1"' : '') + '></div></td>';
          }).join('') +
            '<td><input id="rm-' + r.v.id + '" type="number" min="0" max="100" step="0.5" value="' + E(r.v.max_discount_pct) + '" style="width:70px"></td>' +
            '<td><button class="mini" data-r323="prix" data-id="' + r.v.id + '">Publier</button></td></tr>';
        }).join('') + '</tbody></table></div>' : empty('Aucune variante.')) +
      '<p class="sub">Publier crée une ligne d\u2019historique par palier modifié et applique immédiatement les prix P1–P4 sur le réseau dès le Vendeur N°1 jusqu’au Vendeur N°5 (les ventes déjà validées conservent leur prix).</p>') +
      zonesCard() +
      codesBarresCard() +
      card('Publier le catalogue vers le réseau',
        '<p class="sub">Envoie vos produits de la console vers l\u2019application des vendeurs : nom, unité, prix de vente le plus récent et stock réel. Un produit sans prix est publié mais reste invisible pour les vendeurs.</p>' +
        '<button class="btn" data-r323="publier-catalogue">Publier mes produits</button>') + vFiches();
  }

  /* Fiches produits et services : photo, description, durée, conditions, vendeurs autorisés (V3.2.4, nécessite la migration 016). */
  function vFiches() {
    var d = R.data;
    if (!d.v324) return '';
    return card('Fiches produits et services',
      '<p class="sub">La photo (150 Ko au plus, réduite automatiquement) apparaît dans le catalogue du vendeur et reste lisible hors ligne. Pour un service : durée, conditions et liste des vendeurs autorisés (aucun coché = tous).</p>' +
      (d.produits || []).map(function (p) {
        var svc = !!p.is_service, sel = p.service_sellers || [];
        return '<div class="p323-row" style="align-items:flex-start;flex-wrap:wrap;gap:10px"><div style="min-width:230px">' +
          (p.photo ? '<img src="' + E(p.photo) + '" alt="" width="56" height="56" style="border-radius:10px;object-fit:cover;float:left;margin-right:10px">' : '<div style="width:56px;height:56px;border-radius:10px;background:#e8efec;float:left;margin-right:10px"></div>') +
          '<b>' + E(p.name) + '</b><span class="sub">' + (svc ? 'Service' : 'Produit') + '</span></div>' +
          '<div style="flex:1;min-width:240px"><label class="sub">Photo <input type="file" accept="image/*" data-r323-photo="' + p.id + '"></label>' +
          '<input id="fd-' + p.id + '" placeholder="Description (500 caractères au plus)" maxlength="500" value="' + E(p.description || '') + '" style="width:100%;margin-top:4px">' +
          (svc ? '<div style="margin-top:4px"><input id="fs-' + p.id + '" type="number" min="1" max="1440" placeholder="Durée (min)" value="' + E(p.service_duration_min || '') + '" style="width:120px"> ' +
            '<input id="fc-' + p.id + '" placeholder="Conditions" maxlength="400" value="' + E(p.service_conditions || '') + '" style="width:60%"></div>' +
            '<div class="sub" style="margin-top:4px">Vendeurs autorisés : ' + (d.comptes || []).map(function (c) { return '<label style="margin-right:8px"><input type="checkbox" id="fv-' + p.id + '-' + c.user_id + '"' + (sel.indexOf(c.user_id) !== -1 ? ' checked' : '') + '> N°' + E(c.seller_no) + '</label>'; }).join('') + '</div>' : '') +
          '</div><div><button class="mini" data-r323="fiche" data-id="' + p.id + '" data-svc="' + (svc ? '1' : '0') + '">Enregistrer</button></div></div>';
      }).join(''));
  }

  /* Réduit une photo à ≤ 150 Ko (côté 1 024 px au plus) avant envoi. */
  function lireImage(fichier) {
    return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onerror = function () { rej(new Error('Lecture de la photo impossible.')); };
      fr.onload = function () {
        var img = new Image(); img.onerror = function () { rej(new Error('Ce fichier n\u2019est pas une image lisible.')); };
        img.onload = function () {
          var k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas'), q = 0.8, u;
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          do { u = c.toDataURL('image/jpeg', q); q -= 0.1; } while (u.length > 200000 && q > 0.2);
          u.length > 210000 ? rej(new Error('Photo trop lourde, même réduite.')) : res(u);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(fichier);
    });
  }

  function libelleDemande(q) {
    var v = q.request_type === 'cancellation' ? 'Annulation' : 'Retour';
    var s = (R.data.ventes || []).filter(function (x) { return x.id === q.sale_id; })[0];
    return v + ' — ' + (s ? s.sale_number : 'vente') + ' — ' + q.reason;
  }

  function vDemandes() {
    var list = R.data.demandes || [];
    return (list.length ? vDemandesRetours(list) : card('Annulations et retours', empty('Aucune annulation ni retour en attente.'))) + vCorrections() + vReinits();
  }

  /* Corrections demandées par les vendeurs (V3.2.4) : le vendeur demande, vous décidez et répondez. */
  /* Réinitialisations demandées par les vendeurs : le vendeur demande avec un motif ; seul le propriétaire confirme. */
  function vReinits() {
    var l = (R.data.reinits || []).filter(function (r) { return r.statut === 'en_attente'; });
    if (!R.data.v324) return '';
    return card('Réinitialisations demandées (motif du vendeur)', l.length ? l.map(function (r) {
      return '<div class="p323-row"><div><b>N°' + E(r.seller_no) + ' ' + E(r.vendeur || '') + '</b><span class="sub">Motif : ' + E(r.motif) + '</span><span class="sub">' + E(String(r.date || '').slice(0, 16).replace('T', ' ')) + '</span></div>' +
        '<div><button class="mini" data-r323="reinit" data-id="' + E(r.id) + '" data-do="approuvee">Confirmer</button> <button class="mini" data-r323="reinit" data-id="' + E(r.id) + '" data-do="refusee">Refuser</button></div></div>';
    }).join('') : empty('Aucune demande de réinitialisation en attente.'),
    'Seul le propriétaire confirme : la réinitialisation n’est appliquée sur le téléphone du vendeur qu’après votre accord.');
  }

  /* Messagerie : une conversation par vendeur (021). Relue toutes les 5 s pendant que l'onglet est ouvert, 6 h–18 h. */
  /* Profils (024) : propriétaire d'abord, puis Vendeur N°2, 3, 4, 5. Chaque fiche affiche ses informations. */
  function champsFiche(f) {
    var lignes = [['Prénom', f.prenom], ['Adresse', f.adresse], ['Ville', f.ville], ['Téléphone', f.telephone], ['Date de naissance', f.date_naissance], ['Lieu de naissance', f.lieu_naissance]];
    return lignes.map(function (l) { return '<div class="sub"><b>' + E(l[0]) + ' :</b> ' + (l[1] ? E(String(l[1])) : '<span class="muted">non renseigné</span>') + '</div>'; }).join('');
  }
  function champP(id, libelle, valeur, type) {
    return '<label style="display:block;margin-top:8px">' + libelle + '<input id="' + id + '" type="' + (type || 'text') + '" value="' + E(valeur || '') + '" style="width:100%"></label>';
  }
  function formulaireProprietaire(moi) {
    moi = moi || {};
    return card('Mon profil (propriétaire)',
      champP('pp-prenom', 'Prénom (visible par l’équipe)', moi.prenom) + champP('pp-nom', 'Nom complet (privé)', moi.nom_complet) + champP('pp-adresse', 'Adresse', moi.adresse) + champP('pp-ville', 'Lieu / ville', moi.ville) +
      champP('pp-tel', 'Numéro de téléphone', moi.telephone, 'tel') + champP('pp-naiss', 'Date de naissance', moi.date_naissance, 'date') + champP('pp-lieu', 'Lieu de naissance', moi.lieu_naissance) +
      '<button class="btn" data-r323="profil-proprio" style="margin-top:10px">Enregistrer mon profil</button>');
  }
  function vProfils() {
    if (!R.data.v324) return card('Profils', empty('Disponible après la mise à jour de la base (024).'));
    var moiFiche = (R.data.profils || []).filter(function (f) { return f.role === 'owner'; })[0] || R.data.monProfil;
    return formulaireProprietaire(moiFiche) + vProfilsListe();
  }
  function vProfilsListe() {
    var liste = (R.data.profils || []).slice().sort(function (a, b) { return (a.role === 'owner' ? 0 : 1) - (b.role === 'owner' ? 0 : 1) || (a.numero || 0) - (b.numero || 0); });
    if (!liste.length) return card('Profils', empty('Aucun profil pour le moment.'));
    return liste.map(function (f) {
      var titre = f.role === 'owner' ? 'Profil du propriétaire' : ('Vendeur N°' + f.numero);
      var photo = f.avatar ? '<img src="' + f.avatar + '" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover">' :
        '<span style="display:inline-block;width:56px;height:56px;border-radius:50%;background:#0b5d45;color:#fff;text-align:center;line-height:56px">' + E(String(f.nom_complet || f.nom_affichage || '?').charAt(0).toUpperCase()) + '</span>';
      return card(titre, '<div style="display:flex;gap:12px;align-items:center">' + photo + '<div><b>' + E(f.nom_complet || f.nom_affichage || 'Sans nom') + '</b>' +
        (f.role === 'owner' ? ' <span style="background:#0b5d45;color:#fff;border-radius:6px;padding:0 6px;font-size:.75em">PROPRIÉTAIRE</span>' : '') + '</div></div>' + champsFiche(f));
    }).join('');
  }
  var CHAT = {};
  function carteProfilP() {
    return card('Ma photo de profil', '<p class="sub">Visible dans la discussion. Image réduite automatiquement (96 px).</p><input type="file" id="p323-photo" accept="image/*" style="display:none"><button class="btn" data-r323="photo">Choisir une photo</button>');
  }
  function photoReduiteP(fichier) {
    return new Promise(function (ok, ko) {
      if (!fichier || !/^image\//.test(fichier.type)) return ko(new Error('Choisissez une image.'));
      var lecteur = new FileReader();
      lecteur.onload = function () {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas'); c.width = 96; c.height = 96;
          var cote = Math.min(img.width, img.height), x = (img.width - cote) / 2, y = (img.height - cote) / 2;
          c.getContext('2d').drawImage(img, x, y, cote, cote, 0, 0, 96, 96);
          var q = [0.8, 0.6, 0.4];
          for (var i = 0; i < q.length; i++) { var url = c.toDataURL('image/jpeg', q[i]); if (url.length <= 30000) return ok(url); }
          ko(new Error('Photo trop lourde, choisissez une autre image.'));
        };
        img.onerror = function () { ko(new Error('Image illisible.')); };
        img.src = lecteur.result;
      };
      lecteur.onerror = function () { ko(new Error('Lecture impossible.')); };
      lecteur.readAsDataURL(fichier);
    });
  }
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'p323-photo') return;
    photoReduiteP(e.target.files && e.target.files[0]).then(function (url) {
      return rpc('set_my_avatar', { image: url });
    }).then(function () { toast('Photo de profil enregistrée.'); }, function (err) { toast(err.message || 'Photo refusée'); });
  });
  function photoP(src, nom) {
    var ini = String(nom || '?').replace(/^Vendeur N°\d+\s*/, '').trim().charAt(0).toUpperCase() || '?';
    return src ? '<img src="' + src + '" alt="" style="width:28px;height:28px;border-radius:50%;object-fit:cover;vertical-align:middle">'
      : '<span style="display:inline-block;width:28px;height:28px;border-radius:50%;background:#0b5d45;color:#fff;text-align:center;line-height:28px;font-size:.8em;vertical-align:middle">' + E(ini) + '</span>';
  }
  function bullesP(rows) {
    if (!rows.length) return '<p class="sub">Aucun message pour l’instant.</p>';
    return rows.map(function (m) {
      var moi = m.expediteur === 'owner';
      var nom = moi ? 'Propriétaire' : (m.auteur || 'Vendeur');
      var badge = moi ? ' <span style="background:#0b5d45;color:#fff;border-radius:6px;padding:0 6px;font-size:.75em">PROPRIÉTAIRE</span>' : '';
      var auteur = (R.chatSel === 0) ? '<div class="sub">' + photoP(m.avatar, m.auteur) + ' <b>' + E(nom) + '</b>' + badge + '</div>' : '';
      return '<div style="text-align:' + (moi ? 'right' : 'left') + ';margin:6px 0">' + auteur + '<span style="display:inline-block;max-width:80%;padding:8px 10px;border-radius:12px;background:' + (moi ? '#d8f0e4' : '#f1f3f2') + ';color:' + (moi ? '#0d2818' : '#14221b') + ';font-weight:500;word-break:break-word;box-shadow:0 1px 2px rgba(0,0,0,.08)">' + E(m.texte) + '</span><div class="sub">' + E(String(m.date || '').slice(11, 16)) + '</div></div>';
    }).join('');
  }
  function chargerChat(seller) {
    if (!connected() || seller == null) return Promise.resolve();
    var args = seller === 0 ? { groupe: true } : { vendeur: seller };
    return rpc('list_chat', args).then(function (rows) {
      CHAT[seller] = rows || [];
      var fil = document.getElementById('p323-fil'), champ = document.getElementById('p323-chat');
      if (fil && R.tab === 'messages' && (!champ || document.activeElement !== champ)) fil.innerHTML = bullesP(CHAT[seller]);
    }, function () { /* hors ligne : on garde l'affichage actuel */ });
  }
  function vMessages() {
    if (!R.data.v324) return card('Messages', empty('Disponible après la mise à jour de la base (021).'));
    var vend = R.data.comptes || [];
    if (!vend.length) return card('Messages', empty('Aucun vendeur pour le moment.'));
    if (R.chatSel == null) R.chatSel = vend[0].seller_no;   /* 0 = groupe : valeur valide */
    if (!CHAT[R.chatSel]) setTimeout(function () { chargerChat(R.chatSel); }, 0);
    return carteProfilP() + card('Messagerie d’équipe (style Messenger)', '<p class="sub">Bandeau d’avatars en ligne, fils privés et groupe en temps réel, réponses rapides.</p><button class="btn" data-p323="go" data-view="p323-messages">💬 Ouvrir la Messagerie Messenger</button>') + card('Messages (vue rapide)',
      '<div>' + ('<button class="mini' + (R.chatSel === 0 ? ' on' : '') + '" data-r323="chat-choisir" data-id="0">👥 Groupe</button> ') + vend.map(function (c) { return '<button class="mini' + (c.seller_no === R.chatSel ? ' on' : '') + '" data-r323="chat-choisir" data-id="' + c.seller_no + '">N°' + c.seller_no + ' ' + E(c.display_name) + '</button>'; }).join(' ') + '</div>' +
      '<div id="p323-fil" style="max-height:50vh;overflow:auto;margin:8px 0">' + bullesP(CHAT[R.chatSel] || []) + '</div>' +
      '<textarea id="p323-chat" rows="2" maxlength="2000" placeholder="Votre message au vendeur…" style="width:100%"></textarea>' +
      '<button class="btn" data-r323="chat-envoyer" style="margin-top:6px">Envoyer</button> <button class="mini" data-r323="chat-partager" style="margin-top:6px">Partager ce texte</button><div id="p323-partage"></div>');
  }
  setInterval(function () {
    if (connected() && R.tab === 'messages' && R.chatSel != null && window.RESEAU && window.RESEAU.cadence && window.RESEAU.cadence.dansPlage(new Date()) && !document.hidden) chargerChat(R.chatSel);
  }, 5000);
  /* Zones de livraison (038/039) : créer, modifier, supprimer. Utilisées par la boutique et le calcul des frais. */
  function zonesCard() {
    if (!R.data.v324) return card('Zones de livraison', empty('Disponible après la mise à jour de la base (038-039).'));
    var liste = R.data.zones || [];
    var lignes = liste.length ? liste.map(function (z) {
      var frais = (Number(z.frais) || 0).toLocaleString('fr-FR') + ' Ar';
      var gratuit = z.gratuit_a != null ? ' · gratuit dès ' + Number(z.gratuit_a).toLocaleString('fr-FR') + ' Ar' : '';
      var article = Number(z.frais_par_article) ? ' · +' + Number(z.frais_par_article).toLocaleString('fr-FR') + ' Ar par article' : '';
      return '<div class="p323-row"><div><b>' + E(z.nom) + '</b><span class="sub">' + E(z.type) + ' · ' + frais + gratuit + article + (z.delai ? ' · ' + E(z.delai) : '') + (z.actif ? '' : ' · inactive') + '</span></div>' +
        '<div><button class="mini" data-r323="zone-supprimer" data-id="' + E(z.id) + '">Supprimer</button></div></div>';
    }).join('') : empty('Aucune zone. Ajoutez la première ci-dessous.');
    var form = '<div style="margin-top:12px">' +
      '<label>Nom de la zone<input id="z-nom" type="text" maxlength="80" style="width:100%"></label>' +
      '<label>Type<select id="z-type" style="width:100%"><option value="quartier">Quartier</option><option value="ville">Ville</option><option value="region">Région</option><option value="pays">Pays</option><option value="reste_du_monde">Reste du monde</option></select></label>' +
      '<label>Frais de base (Ar)<input id="z-frais" type="number" min="0" style="width:100%"></label>' +
      '<label>Livraison gratuite à partir de (Ar, facultatif)<input id="z-gratuit" type="number" min="0" style="width:100%"></label>' +
      '<label>Frais par article (Ar)<input id="z-article" type="number" min="0" value="0" style="width:100%"></label>' +
      '<label>Délai<input id="z-delai" type="text" maxlength="60" placeholder="ex. 24 h" style="width:100%"></label>' +
      '<label><input id="z-retrait" type="checkbox"> Retrait gratuit sur place</label>' +
      '<button class="btn" data-r323="zone-enregistrer" style="margin-top:10px">Enregistrer la zone</button></div>';
    return card('Zones de livraison (boutique en ligne)', lignes + form,
      'Ces frais s’affichent au client avant qu’il paie. Une zone inactive n’apparaît pas dans la boutique.');
  }
  /* Codes-barres par référence (027) : un code unique par référence, lisible hors ligne par les vendeurs. */
  function codesBarresCard() {
    var refs = (R.data.variantes || []).slice(0, 60);
    if (!R.data.v324) return card('Codes-barres', empty('Disponible après la mise à jour de la base (027).'));
    if (!refs.length) return card('Codes-barres', empty('Publiez d’abord vos produits : chaque référence reçoit son code.'));
    var lignes = refs.map(function (v) {
      var nom = (v.produit || v.product_name || '') + (v.label ? ' · ' + v.label : '');
      var bouton = v.code_barre ? '' : '<button class="mini" data-r323="barre-creer" data-id="' + E(v.id) + '">Créer le code</button>';
      var etiquette = v.code_barre && window.RESEAU && window.RESEAU.codebarre ? '<div style="background:#fff;padding:4px;border-radius:6px;margin-top:4px;display:flex;gap:8px;align-items:center">' + window.RESEAU.codebarre.svg(v.code_barre, { hauteur: 40 }) + (window.RESEAU.qrcode ? '<div style="width:90px">' + window.RESEAU.qrcode.svg(v.code_barre, 2) + '</div>' : '') + '</div><button class="mini" data-r323="barre-imprimer" data-id="' + E(v.code_barre) + '">Imprimer l’étiquette</button>' : '';
      return '<div class="p323-row"><div><b>' + E(nom || 'Référence') + '</b><span class="sub">' + (v.code_barre ? 'Code : ' + E(v.code_barre) : 'Pas encore de code') + '</span>' + etiquette + '</div><div>' + bouton + '</div></div>';
    }).join('');
    return card('Codes-barres &amp; QR Codes (une référence = un code)', '<div style="margin-bottom:10px"><button class="btn" data-p323="go" data-view="p323-codes">✨ Ouvrir le Studio QR &amp; Codes-barres</button></div>' + lignes,
      'Le code identifie la référence (fabricant, nom, poids). Les lots d’achat n’en changent pas le code.');
  }
  function vCorrections() {
    var l = (R.data.corrections || []).filter(function (c) { return c.statut === 'en_attente'; });
    if (!R.data.v324) return '';
    return card('Corrections demandées par les vendeurs', l.length ? l.map(function (c) {
      return '<div class="p323-row"><div><b>N°' + E(c.seller_no) + ' ' + E(c.vendeur || '') + ' — ' + E(c.sujet) + '</b><span class="sub">' + E(c.message) + '</span></div>' +
        '<div><button class="mini" data-r323="corr" data-id="' + E(c.id) + '" data-do="traitee">Traitée</button> <button class="mini" data-r323="corr" data-id="' + E(c.id) + '" data-do="refusee">Refuser</button></div></div>';
    }).join('') : empty('Aucune correction en attente.'), 'Une réponse courte (facultative) est transmise au vendeur dans son application.');
  }

  function vDemandesRetours(list) {
    return card('Annulations et retours à traiter',
      list.map(function (q) {
        return '<div class="p323-row"><div><b>' + E(libelleDemande(q)) + '</b><span class="sub">Demandé le ' + E((q.requested_at || '').slice(0, 16).replace('T', ' ')) + '</span></div>' +
          '<div>' + (q.photo ? '<img src="' + E(q.photo) + '" alt="Photo du retour" width="64" height="64" style="border-radius:8px;object-fit:cover;vertical-align:middle;margin-right:8px">' : '') + '<button class="mini" data-r323="approuver" data-id="' + q.id + '" data-type="' + q.request_type + '">Approuver</button> ' +
          '<button class="mini" data-r323="refuser" data-id="' + q.id + '">Refuser</button></div></div>';
      }).join(''),
      'Approuver une annulation restitue le stock et rembourse ce qui a été encaissé. Le numéro de facture est conservé.');
  }

  function vVendeurs() {
    var d = R.data;
    if (!d.comptes || !d.comptes.length) return card('Vendeurs', empty('Aucun compte vendeur. Créez-en dans Supabase (table seller_network_accounts) après avoir invité les utilisateurs.'));
    var v324 = !!d.v324, MODS = [['terrain', 'Terrain'], ['rapports', 'Rapports'], ['devis', 'Devis'], ['retours', 'Retours'], ['clients_plus', 'Clients+']];
    var superv = card('Supervision des vendeurs', (d.comptes || []).map(function (c) {
      var apps = (d.appareils || []).filter(function (a) { return a.compte_id === c.user_id; });
      var derniere = apps.reduce(function (m, a) { return !m || new Date(a.dernier_vu) > new Date(m) ? a.dernier_vu : m; }, null);
      var enAttente = (d.reinits || []).filter(function (r) { return r.statut === 'en_attente' && r.seller_no === c.seller_no; }).length;
      return '<div class="p323-row"><div><b>N°' + E(c.seller_no) + ' ' + E(c.display_name) + '</b><span class="sub">' + apps.length + ' appareil(s)' + (derniere ? ' · dernière activité ' + E(String(derniere).slice(0, 16).replace('T', ' ')) : ' · jamais connecté') + '</span></div>' +
        '<div>' + (enAttente ? '<span class="p323-alert" style="padding:2px 8px">Réinitialisation en attente</span>' : '<span class="sub">Rien à signaler</span>') + '</div></div>';
    }).join(''), 'Vue d’ensemble : appareils, activité et demandes en attente. Les actions se font dans les cartes Appareils et Demandes.');
    return superv + card('Comptes du réseau',
      '<div class="p323-table"><table><thead><tr><th>N°</th><th>Nom</th><th>Ventes</th><th>Actif</th>' + (v324 ? '<th>Paliers de prix</th><th>Modules</th>' : '') + '<th></th></tr></thead><tbody>' +
      d.comptes.map(function (c) {
        var n = (d.ventes || []).filter(function (s) { return s.seller_no === c.seller_no && s.status !== 'cancelled'; }).length;
        return '<tr><td>' + E(c.seller_no) + '</td><td><input id="nm-' + c.user_id + '" value="' + E(c.display_name) + '" style="width:140px"></td><td>' + n + '</td>' +
          '<td><input type="checkbox" id="ac-' + c.user_id + '"' + (c.active ? ' checked' : '') + '></td>' +
          (v324 ? '<td>' + [1, 2, 3, 4].map(function (k) { return '<label style="display:inline-block;margin-right:6px"><input type="checkbox" id="pt' + k + '-' + c.user_id + '"' + ((c.price_tiers || [1]).indexOf(k) !== -1 ? ' checked' : '') + '> P' + k + '</label>'; }).join('') + '</td>' +
            '<td>' + MODS.map(function (m) { return '<label style="display:inline-block;margin-right:6px"><input type="checkbox" id="md-' + m[0] + '-' + c.user_id + '"' + ((c.modules || []).indexOf(m[0]) !== -1 ? ' checked' : '') + '> ' + m[1] + '</label>'; }).join('') + '</td>' : '') +
          '<td><button class="mini" data-r323="compte" data-id="' + c.user_id + '">Enregistrer</button></td></tr>';
      }).join('') + '</tbody></table></div>',
      'Désactiver un compte coupe immédiatement ses écritures (le serveur vérifie à chaque appel). Un module décoché est refusé par le serveur : masquer un bouton ne suffit pas.');
  }

  function vAppareils() {
    var d = R.data;
    if (!d.v324) return card('Appareils et sessions', '<div class="p323-alert">La migration 016 (V3.2.4) n\u2019est pas encore appliquée : la gestion des appareils n\u2019est pas disponible.</div>');
    var liste = d.appareils || [], comptes = d.comptes || [];
    var banniere = R.code ? '<div class="p323-alert" style="background:#e8f5ee;border-color:#2f7d5b;color:#15402d">Code d\u2019appairage pour le vendeur N°' + E(R.code.no) + ' : <b style="font-size:1.4em;letter-spacing:.12em">' + E(R.code.code) + '</b><br>Valable 24 h, utilisable une seule fois. Communiquez-le de vive voix ou par message privé.</div>' : '';
    var oblig = !!(d.reglages && d.reglages.pairing_required);
    return banniere + card('Appareils et sessions des vendeurs',
      (liste.length ? '<div class="p323-table"><table><thead><tr><th>Vendeur</th><th>Appareil</th><th>État</th><th>Dernière activité</th><th></th></tr></thead><tbody>' + liste.map(function (a) {
        var etat = a.statut === 'bloque' ? 'Bloqué' : (a.deconnexion_a ? 'Déconnecté à distance' : 'Actif');
        return '<tr><td>N°' + E(a.seller_no) + ' ' + E(a.vendeur) + '</td><td>' + E(a.nom) + '<span class="sub">' + E(a.plateforme) + (a.appaire ? ' · appairé' : '') + ' · ' + E(a.nb_connexions) + ' connexion(s)</span></td><td>' + etat + '</td><td>' + E(String(a.dernier_vu || '').slice(0, 16).replace('T', ' ')) + '</td><td>' +
          '<button class="mini" data-r323="appareil" data-id="' + E(a.id) + '" data-do="deconnecter">Déconnecter</button> ' +
          (a.statut === 'bloque' ? '<button class="mini" data-r323="appareil" data-id="' + E(a.id) + '" data-do="debloquer">Débloquer</button>' : '<button class="mini" data-r323="appareil" data-id="' + E(a.id) + '" data-do="bloquer">Bloquer</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : empty('Aucun appareil enregistré : ils apparaissent à la première connexion de chaque vendeur.')),
      '« Déconnecter » coupe la session en cours (le vendeur se reconnecte avec son mot de passe). « Bloquer » refuse aussi toute nouvelle connexion depuis cet appareil.') +
      card('Appairage des appareils',
        '<div class="p323-form"><label>Vendeur<select id="ap-compte">' + comptes.map(function (c) { return '<option value="' + c.user_id + '" data-no="' + E(c.seller_no) + '">N°' + E(c.seller_no) + ' — ' + E(c.display_name) + '</option>'; }).join('') + '</select></label>' +
        '<button class="btn" data-r323="code">Générer un code d\u2019appairage</button>' +
        '<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="ap-oblig"' + (oblig ? ' checked' : '') + ' data-r323="politique"> Appairage obligatoire : un appareil non appairé ne peut plus se connecter</label></div>',
        'Activez l\u2019obligation seulement après avoir appairé les téléphones déjà utilisés, sinon leurs vendeurs seront bloqués.');
  }

  function fMGA(n) { return (Math.round(N(n) || 0)).toLocaleString('fr-FR') + ' Ar'; }
  function moisDebut() {
    var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
  }
  function vEquipe() {
    var d = R.data, debut = moisDebut();
    var objectifs = (d.objectifs || []).filter(function (o) { return String(o.period_start).slice(0, 10) === debut; });
    var frais = (d.frais || []).filter(function (e) { return e.status === 'pending'; });
    var lignes = (d.comptes || []).map(function (c) {
      var ventes = (d.ventes || []).filter(function (s) { return Number(s.seller_no) === Number(c.seller_no) && s.status !== 'cancelled' && String(s.sold_at || '') >= debut; });
      var ca = ventes.reduce(function (a, s) { return a + N(s.total) - N(s.returned_amount); }, 0);
      var o = objectifs.filter(function (x) { return Number(x.seller_no) === Number(c.seller_no); })[0] || {};
      var cible = N(o.target_amount), pct = cible > 0 ? Math.min(100, Math.round(ca / cible * 100)) : 0;
      return '<tr><td><b>N°' + E(c.seller_no) + '</b><span class="sub">' + E(c.display_name) + (c.active ? '' : ' · inactif') + '</span></td>' +
        '<td>' + fMGA(ca) + '<span class="sub">' + ventes.length + ' vente(s)</span></td>' +
        '<td><input id="ob-' + c.seller_no + '" type="number" min="0" step="1000" value="' + E(cible || '') + '" style="width:110px" placeholder="0"></td>' +
        '<td><input id="oc-' + c.seller_no + '" type="number" min="0" max="100" step="0.5" value="' + E(o.commission_pct == null ? '' : o.commission_pct) + '" style="width:70px" placeholder="0"></td>' +
        '<td>' + (cible > 0 ? '<b>' + pct + ' %</b><span class="sub">reste ' + fMGA(Math.max(0, cible - ca)) + '</span>' : '<span class="sub">non défini</span>') + '</td>' +
        '<td><button class="mini" data-r323="objectif" data-no="' + c.seller_no + '">Définir</button></td></tr>';
    }).join('');
    var fraisHtml = frais.length ? frais.map(function (e) {
      return '<div class="p323-row"><div><b>' + E(e.category) + ' — ' + fMGA(e.amount) + '</b><span class="sub">Vendeur N°' + E(e.seller_no) + ' · ' + E(e.description) + ' · ' + E(String(e.spent_at || '').slice(0, 10)) + '</span></div>' +
        '<div><button class="mini" data-r323="frais" data-id="' + e.id + '" data-ok="1">Approuver</button> <button class="mini" data-r323="frais" data-id="' + e.id + '" data-ok="0">Refuser</button></div></div>';
    }).join('') : empty('Aucun frais de tournée en attente.');
    return card('Objectifs du mois — ' + debut,
      '<div class="p323-table"><table><thead><tr><th>Vendeur</th><th>CA du mois</th><th>Objectif (Ar)</th><th>Commission (%)</th><th>Avancement</th><th></th></tr></thead><tbody>' +
      lignes + '</tbody></table></div>',
      'Les objectifs et commissions sont fixés par le propriétaire. Le vendeur les consulte dans son espace « Objectifs » ; il ne peut jamais les modifier.') +
      card('Frais de tournée à valider', fraisHtml, 'Les frais approuvés sont conservés dans la comptabilité ; un refus doit rester motivé dans l’audit.');
  }

  function vReglages() {
    var s = R.data.reglages || {};
    return card('Paramètres du réseau',
      '<div class="p323-form">' +
      '<label>Préfixe des factures<input id="rg-prefix" value="' + E(s.invoice_prefix || 'RV') + '" maxlength="8"></label>' +
      '<label>TVA (%)<input id="rg-tax" type="number" step="0.01" value="' + E(s.tax_rate == null ? 0 : s.tax_rate) + '"></label>' +
      '<label>Frais par défaut (Ar)<input id="rg-fees" type="number" step="1" value="' + E(s.default_fees == null ? 0 : s.default_fees) + '"></label>' +
      '<label>Échéance (jours)<input id="rg-due" type="number" step="1" value="' + E(s.payment_due_days == null ? 30 : s.payment_due_days) + '"></label>' +
      '<label>Nom de l’entreprise<input id="rg-name" value="' + E(s.company_name || '') + '"></label>' +
      '<label>Contact<input id="rg-contact" value="' + E(s.company_contact || '') + '"></label>' +
      '<label>Taux de change (JSON, ariary pour 1 unité)<input id="rg-rates" value="' + E(JSON.stringify(s.exchange_rates || {})) + '"></label>' +
      '<button class="btn" data-r323="settings">Enregistrer</button></div>',
      'Le préfixe s’applique aux nouvelles factures seulement ; les numéros déjà émis ne changent jamais.');
  }

  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function render() { try { M.render(); } catch (e) { console.warn('[Réseau] rendu', e); } }

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */
  function apres(p, msg) {
    R.busy = true; render();
    return p.then(function () { R.busy = false; R.loaded = false; return load(true); })
      .then(function () { if (msg) toast(msg); })
      .catch(function (e) { R.busy = false; R.err = tr(e.message || String(e)); render(); toast(R.err); });
  }

  var ACT = {
    login: function () { },
    logout: logout,
    reload: function () { R.err = ''; load(true); },
    tab: function (b) { R.tab = b.getAttribute('data-v'); R.err = ''; render(); if (!R.loaded) load(true); },
    stock: function (b) {
      var id = b.getAttribute('data-id'), d = N(val('st-d-' + id)), m = val('st-m-' + id).trim();
      if (!d) return toast('Indiquez une quantité non nulle');
      if (m.length < 5) return toast('Motif de 5 caractères minimum');
      apres(rpc('owner_adjust_stock', { variante_id: id, delta: d, motif: m, type: d > 0 ? 'achat' : 'ajustement' }), 'Stock ajusté');
    },
    reinit: function (b) {
      var id = b.getAttribute('data-id'), d = b.getAttribute('data-do');
      confirmApp(d === 'approuvee' ? 'Confirmer la réinitialisation des préférences de ce vendeur ? Elle sera appliquée à sa prochaine ouverture de Compte.' : 'Refuser cette demande de réinitialisation ?', d === 'approuvee' ? 'Confirmer' : 'Refuser').then(function (ok) {
        if (!ok) return;
        apres(rpc('owner_decide_reset', { id: id, decision: d, note: '' }), d === 'approuvee' ? 'Réinitialisation confirmée' : 'Demande refusée');
      });
    },
    'profil-proprio': function () {
      var v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
      apres(rpc('set_my_profile', { prenom: v('pp-prenom'), nom_complet: v('pp-nom'), adresse: v('pp-adresse'), ville: v('pp-ville'), telephone: v('pp-tel'), date_naissance: v('pp-naiss'), lieu_naissance: v('pp-lieu') }), 'Profil enregistré');
    },
    'zone-enregistrer': function () {
      var v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
      var nom = v('z-nom').trim();
      if (nom.length < 2) return toast('Nom de zone trop court.');
      var frais = v('z-frais');
      if (frais === '' || Number(frais) < 0) return toast('Frais de base invalides.');
      var payload = { nom: nom, type: v('z-type'), frais: Number(frais),
        gratuit_a: v('z-gratuit') === '' ? null : Number(v('z-gratuit')),
        frais_par_article: Number(v('z-article') || 0), delai: v('z-delai').trim(),
        retrait_gratuit: !!(document.getElementById('z-retrait') || {}).checked, actif: true };
      apres(rpc('owner_upsert_delivery_zone', payload).then(function () { return load(true); }), 'Zone enregistrée');
    },
    'zone-supprimer': function (b) {
      var id = b.getAttribute('data-id');
      confirmApp('Supprimer cette zone de livraison ?', 'Supprimer').then(function (ok) {
        if (!ok) return;
        apres(rpc('owner_delete_delivery_zone', { id: id }).then(function () { return load(true); }), 'Zone supprimée');
      });
    },
    'barre-creer': function (b) {
      var id = b.getAttribute('data-id');
      apres(rpc('owner_set_barcode', { variante_id: id }).then(function () { return load(true); }), 'Code créé');
    },
    'barre-imprimer': function (b) {
      var code = b.getAttribute('data-id');
      var w = window.open('', '_blank');
      if (!w || !window.RESEAU || !window.RESEAU.codebarre) return toast('Impression indisponible : autorisez les fenêtres.');
      w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Étiquette ' + E(code) + '</title></head><body style="margin:12px">' + window.RESEAU.codebarre.svg(code, { hauteur: 70 }) + '<div style="width:160px;margin-top:10px">' + window.RESEAU.qrcode.svg(code, 4) + '</div><script>window.onload=function(){window.print();};<\/script></body></html>');
      w.document.close();
    },
    'photo': function () { var c = document.getElementById('p323-photo'); if (c) c.click(); },
    'chat-partager': function () {
      var champ = document.getElementById('p323-chat'), texte = champ ? champ.value.trim() : '';
      if (!texte) return toast('Écrivez le texte à partager.');
      var t = encodeURIComponent(texte), zone = document.getElementById('p323-partage');
      if (zone) zone.innerHTML = '<div class="sub"><b>Partager vers :</b></div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' +
        '<a class="mini" href="https://wa.me/?text=' + t + '" target="_blank" rel="noopener">WhatsApp</a>' +
        '<a class="mini" href="https://t.me/share/url?url=&text=' + t + '" target="_blank" rel="noopener">Telegram</a>' +
        '<a class="mini" href="https://www.facebook.com/sharer/sharer.php?quote=' + t + '" target="_blank" rel="noopener">Facebook</a>' +
        '<button class="mini" data-r323="partager-wechat">WeChat / autres</button></div>';
    },
    'partager-wechat': function () {
      var champ = document.getElementById('p323-chat'), texte = champ ? champ.value.trim() : '';
      if (navigator.share) { navigator.share({ text: texte }).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(texte).then(function () { toast('Texte copié : collez-le dans WeChat.'); });
    },
    'chat-choisir': function (b) { R.chatSel = Number(b.getAttribute('data-id')); render(); chargerChat(R.chatSel); },
    'chat-envoyer': function () {
      var champ = document.getElementById('p323-chat'), txt = champ ? champ.value.trim() : '';
      if (!txt) return toast('Écrivez un message avant d’envoyer.');
      var args = R.chatSel === 0 ? { texte: txt, groupe: true } : { texte: txt, vendeur: R.chatSel };
      apres(rpc('send_chat', args).then(function () { if (champ) champ.value = ''; return chargerChat(R.chatSel); }), 'Message envoyé');
    },
    'publier-catalogue': function () {
      var tous = (typeof S !== 'undefined' && S.products) ? S.products : [];
      if (!tous.length) return toast('Aucun produit à publier');
      /* Un nom ne se publie qu'une fois : un doublon écraserait le premier dans la base. */
      var vus = {}, produits = [], doublons = [];
      tous.forEach(function (p) { var k = String(p.name || '').trim().toLowerCase(); if (vus[k]) { doublons.push(p.name); return; } vus[k] = true; produits.push(p); });
      var publies = 0, sansPrix = 0, erreurs = [];
      var prixDe = function (p) { var pr = p.prices || []; for (var c = pr.length - 1; c >= 0; c--) { var x = +(pr[c] && pr[c][0]); if (x > 0) return Math.round(x); } return 0; };
      var stockDe = function (p) { var a = (typeof prodAgg === 'function') ? prodAgg(p) : { buyQty: 0, soldQty: 0 }; return Math.round(((+p.stock || 0) + (a.buyQty || 0) - (a.soldQty || 0)) * 1000) / 1000; };
      var chaine = produits.reduce(function (acc, p) {
        return acc.then(function () {
          var prix = prixDe(p); if (!prix) sansPrix++;
          return rpc('owner_upsert_product', { nom: p.name, unite: p.unit, prix: prix, variante: 'Standard' }).then(function (r) {
            var delta = Math.round((stockDe(p) - (+r.stock_actuel || 0)) * 1000) / 1000;
            if (delta === 0) return null;
            return rpc('owner_adjust_stock', { variante_id: r.variante_id, delta: delta, motif: 'Publication du catalogue', type: delta > 0 ? 'achat' : 'ajustement' });
          }).then(function () { publies++; }, function (e) { erreurs.push(p.name + ' : ' + (e.message || e)); });
        });
      }, Promise.resolve());
      apres(chaine.then(function () {
        if (erreurs.length) throw new Error(publies + ' publié(s). Erreurs : ' + erreurs.join(' ; '));
        return { publies: publies, sansPrix: sansPrix };
      }), 'Catalogue publié : ' + produits.length + ' produit(s)' + (sansPrix ? ' (' + sansPrix + ' sans prix)' : '') + (doublons.length ? ' ; doublons ignorés : ' + doublons.join(', ') : ''));
    },
    prix: function (b) {
      var id = b.getAttribute('data-id'), rm = N(val('rm-' + id)), jobs = [], bad = false;
      [1, 2, 3, 4].forEach(function (k) {
        var el = document.getElementById('pr' + k + '-' + id);
        var chk = document.getElementById('chk-pr' + k + '-' + id);
        if (!el || el.disabled || el.value === '') return;
        var p = N(el.value), cur = (R.data.prixT[id] || {})[k];
        if (!isFinite(p) || p < 0 || (k === 1 && !p)) { bad = true; return; }
        if (cur && N(cur.price) === p && !(chk && chk.checked)) return;
        jobs.push({ k: k, p: p });
      });
      if (bad) return toast('Prix invalide');
      if (!jobs.length && !(R.data.prixT[id] || {})[1]) return toast('Saisissez d\u2019abord le prix P1');
      var chaine = jobs.reduce(function (pr, j) {
        return pr.then(function () { var ch = { variante_id: id, prix: j.p }; if (R.data.v324) ch.palier = j.k; return rpc('owner_set_price', ch); });
      }, Promise.resolve());
      apres(chaine.then(function () {
        return rpc('owner_upsert_variant', { variante_id: id, produit_id: (R.data.variantesParId[id] || {}).product_id, libelle: (R.data.variantesParId[id] || {}).label, remise_max_pct: rm });
      }), jobs.length ? 'Prix publié (' + jobs.map(function (j) { return 'P' + j.k; }).join(', ') + ')' : 'Remise enregistrée');
    },
    'publier-prix-coches': function (b) {
      var chks = Array.prototype.slice.call(document.querySelectorAll('.chk-prix-cell:checked'));
      if (!chks.length) { toast('Cochez au moins un prix (P1–P4) avant de publier.', true); return; }
      var jobs = [];
      chks.forEach(function (c) {
        var id = c.getAttribute('data-id');
        var k = Number(c.getAttribute('data-pal') || 1);
        var inp = document.getElementById('pr' + k + '-' + id);
        var val = inp ? Number(String(inp.value || '').replace(',', '.')) : NaN;
        if (id && isFinite(val) && val > 0) jobs.push({ id: id, k: k, p: val });
      });
      if (!jobs.length) { toast('Aucun prix valide (> 0) parmi les cases cochées.', true); return; }
      if (b) b.disabled = true;
      var chaine = jobs.reduce(function (pr, j) {
        return pr.then(function () {
          var ch = { variante_id: j.id, prix: j.p };
          if (R.data && R.data.v324) ch.palier = j.k;
          return rpc('owner_set_price', ch);
        });
      }, Promise.resolve());
      apres(chaine.then(function () {
        if (b) b.disabled = false;
      }, function (err) {
        if (b) b.disabled = false;
        throw err;
      }), jobs.length + ' prix publié(s) sur le réseau.');
    },
    corr: function (b) {
      var id = b.getAttribute('data-id'), d = b.getAttribute('data-do'), rep = window.prompt(d === 'refusee' ? 'Motif du refus (visible du vendeur) :' : 'Réponse au vendeur (facultative) :', '');
      if (rep === null) return;
      apres(rpc('owner_resolve_change', { id: id, decision: d, reponse: rep }), d === 'refusee' ? 'Demande refusée' : 'Demande traitée');
    },
    fiche: function (b) {
      var id = b.getAttribute('data-id'), svc = b.getAttribute('data-svc') === '1', ch = { produit_id: id, description: val('fd-' + id) };
      if (R.photoTmp && R.photoTmp[id]) ch.photo = R.photoTmp[id];
      if (svc) {
        ch.duree_min = val('fs-' + id); ch.conditions = val('fc-' + id);
        ch.vendeurs_autorises = (R.data.comptes || []).filter(function (c) { var e = document.getElementById('fv-' + id + '-' + c.user_id); return e && e.checked; }).map(function (c) { return c.user_id; });
      }
      apres(rpc('owner_set_product', ch).then(function (r) { if (R.photoTmp) delete R.photoTmp[id]; return r; }), 'Fiche enregistrée');
    },
    appareil: function (b) {
      var id = b.getAttribute('data-id'), a = b.getAttribute('data-do');
      confirmApp(a === 'bloquer' ? 'Bloquer cet appareil ? Son vendeur ne pourra plus s\u2019y connecter.' : a === 'debloquer' ? 'Débloquer cet appareil ?' : 'Déconnecter cette session à distance ?', a === 'bloquer' ? 'Bloquer' : a === 'debloquer' ? 'Débloquer' : 'Déconnecter').then(function (ok) {
        if (!ok) return;
        apres(rpc('owner_set_device_status', { id: id, action: a, motif: '' }), a === 'bloquer' ? 'Appareil bloqué' : a === 'debloquer' ? 'Appareil débloqué' : 'Session coupée');
      });
    },
    code: function () {
      var s = document.getElementById('ap-compte'); if (!s || !s.value) return toast('Choisissez un vendeur');
      var no = s.options[s.selectedIndex].getAttribute('data-no');
      rpc('owner_create_pairing_code', { compte_id: s.value }).then(function (r) { R.code = { code: r.code, no: no }; render(); }).catch(function (e) { toast(tr(e.message || String(e))); });
    },
    politique: function (b) {
      var on = !!document.getElementById('ap-oblig').checked;
      apres(rpc('owner_set_pairing_policy', { obligatoire: on }), on ? 'Appairage obligatoire activé' : 'Appairage facultatif');
    },
    approuver: function (b) {
      var id = b.getAttribute('data-id'), t = b.getAttribute('data-type');
      confirmApp(t === 'cancellation' ? 'Approuver l’annulation ? Le stock sera restitué.' : 'Approuver le retour ? Le stock sera restitué.', 'Approuver').then(function (ok) {
        if (!ok) return;
        apres(rpc(t === 'cancellation' ? 'owner_approve_cancellation' : 'owner_approve_return', { demande_id: id }), 'Demande approuvée');
      });
    },
    refuser: function (b) {
      var id = b.getAttribute('data-id');
      M.prompt('Refuser la demande', [{ label: 'Commentaire (facultatif)' }], 'Le motif est conservé dans l’audit.').then(function (v) {
        if (!v) return;
        apres(rpc('owner_refuse_request', { demande_id: id, commentaire: v[0] || '' }), 'Demande refusée');
      });
    },
    objectif: function (b) {
      var no = Number(b.getAttribute('data-no')), t = N(val('ob-' + no)), c = N(val('oc-' + no) || 0);
      if (!isFinite(t) || t < 0) return toast('Objectif invalide');
      if (!isFinite(c) || c < 0 || c > 100) return toast('Commission entre 0 et 100 %');
      apres(rpcNamed('owner_set_objective', { p_seller_no: no, p_period_start: moisDebut(), p_target: t, p_commission: c, p_note: null }), 'Objectif enregistré');
    },
    frais: function (b) {
      var id = b.getAttribute('data-id'), ok = b.getAttribute('data-ok') === '1';
      confirmApp(ok ? 'Approuver ce frais de tournée ?' : 'Refuser ce frais de tournée ?', ok ? 'Approuver' : 'Refuser').then(function (v) {
        if (!v) return;
        apres(rpcNamed('owner_decide_expense', { p_expense: id, p_approve: ok, p_note: '' }), ok ? 'Frais approuvé' : 'Frais refusé');
      });
    },
    compte: function (b) {
      var id = b.getAttribute('data-id');
      var actif = document.getElementById('ac-' + id).checked;
      var nom = val('nm-' + id).trim(), ch = { compte_id: id, actif: actif, nom_affichage: nom };
      if (R.data.v324) {
        ch.paliers_autorises = [1, 2, 3, 4].filter(function (k) { return document.getElementById('pt' + k + '-' + id).checked; });
        ch.modules = ['terrain', 'rapports', 'devis', 'retours', 'clients_plus'].filter(function (m) { return document.getElementById('md-' + m + '-' + id).checked; });
        if (!ch.paliers_autorises.length) return toast('Cochez au moins un palier de prix');
      }
      apres(rpc('owner_set_account', ch), 'Compte mis à jour');
    },
    settings: function () {
      var rates = {}; try { rates = JSON.parse(val('rg-rates') || '{}'); } catch (e) { return toast('Taux de change : JSON invalide'); }
      apres(rpc('owner_set_settings', {
        prefixe_facture: val('rg-prefix').trim().toUpperCase(), taxe_pct: N(val('rg-tax')), frais_defaut: N(val('rg-fees')),
        echeance_jours: Math.round(N(val('rg-due'))), entreprise_nom: val('rg-name').trim(), entreprise_contact: val('rg-contact').trim(), taux: rates
      }), 'Paramètres enregistrés');
    }
  };

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-r323]') : null;
    if (!b) return;
    var a = b.getAttribute('data-r323');
    if (a === 'login') { ev.preventDefault(); return login(ev); }
    if (ACT[a]) { ev.preventDefault(); ACT[a](b); }
  });
  function majCompteurPrixCoches() {
    var nb = document.querySelectorAll('.chk-prix-cell:checked').length;
    var btn = document.querySelector('[data-r323="publier-prix-coches"]');
    if (btn) btn.textContent = nb > 0 ? ('Publier les prix cochés (' + nb + ')') : 'Publier les prix cochés';
  }
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute('data-r323') === 'cocher-palier') {
      var k = el.getAttribute('data-pal');
      var checked = !!el.checked;
      document.querySelectorAll('.chk-prix-cell[data-pal="' + k + '"]:not(:disabled)').forEach(function (c) {
        c.checked = checked;
      });
      majCompteurPrixCoches();
      return;
    }
    if (el && el.classList && el.classList.contains('chk-prix-cell')) {
      var kp = el.getAttribute('data-pal');
      var allP = Array.prototype.slice.call(document.querySelectorAll('.chk-prix-cell[data-pal="' + kp + '"]:not(:disabled)'));
      var hdrP = document.querySelector('.chk-pal-all[data-pal="' + kp + '"]');
      if (hdrP && allP.length) hdrP.checked = allP.every(function (x) { return x.checked; });
      majCompteurPrixCoches();
      return;
    }
    var f = el && el.getAttribute ? el.getAttribute('data-r323-photo') : null;
    if (!f || !ev.target.files || !ev.target.files[0]) return;
    lireImage(ev.target.files[0]).then(function (u) { R.photoTmp = R.photoTmp || {}; R.photoTmp[f] = u; toast('Photo prête : cliquez sur Enregistrer.'); }, function (e) { toast(e.message); });
  });
  document.addEventListener('submit', function (ev) {
    if (ev.target && ev.target.id === 'rs-form') { ev.preventDefault(); login(ev); }
  });

  /* ---------------------------------------------------------------- */
  /* Enregistrement de la vue + accès depuis Réglages                  */
  /* ---------------------------------------------------------------- */
  /* Passerelle de LECTURE pour l'espace « Liaison » (V3.2.5) :
     le pont lit l'état déjà chargé par la console, il ne duplique rien et n'écrit jamais. */
  M.reseau = {
    etat: function () { return R; },
    donnees: function () { return R.data || null; },
    connecte: connected,
    nom: function () { return cfg().workspace_name || ''; },
    charger: function (force) { return load(!!force, false); },
    onglet: function (t) { R.tab = t || 'etat'; go('p323-reseau'); },
    /* Passerelle de lecture/écriture ouverte au module « Demandes & messages » (DEV-32) :
       mêmes appels que la console (p_workspace ajouté, jeton renouvelé si besoin). */
    rpc: function (nom, charge) { return rpc(nom, charge); },
    rpcNamed: function (nom, corps) { return rpcNamed(nom, corps); },
    publierParametres: function (payload) {
      if (!window.SOCLE_FEDERATEUR || !window.SOCLE_FEDERATEUR.publierParametresVersSupabase) return Promise.resolve(null);
      return window.SOCLE_FEDERATEUR.publierParametresVersSupabase(rpcNamed, cfg().workspace, payload);
    }
  };

  M.reg('p323-reseau', viewReseau, 'Réseau vendeurs');
  if (typeof VIEWS !== 'undefined' && VIEWS['p323-reglages']) {
    var oldReg = VIEWS['p323-reglages'];
    VIEWS['p323-reglages'] = function () {
      var html = oldReg.apply(this, arguments);
      return html + card('Réseau vendeurs (logiciel N°2)',
        '<p>Publier le catalogue et les prix, approvisionner le stock, suivre les ventes des vendeurs N°2 à N°5 et traiter les demandes d’annulation ou de retour.</p>' +
        '<button class="btn" data-view="p323-reseau" data-p323="go">Ouvrir la console réseau</button>',
        connected() ? 'Connecté à ' + E(cfg().workspace_name || '') : 'Non connecté : la console demandera l’adresse du projet et la clé publique.');
    };
  }
})();