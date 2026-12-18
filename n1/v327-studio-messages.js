/* Marketing Automatique — V3.2.5 / Studio QR Code & Codes-barres + Messagerie Messenger Pro (DEV-32+)
   1. Studio QR Code & Codes-barres (p323-codes) : recherche, filtres, génération en lot, aperçu haute netteté, planche d'étiquettes imprimable.
   2. Messagerie d'équipe inspirée de Facebook & Messenger (p323-messages) :
      - Bandeau d'avatars actifs (Groupe + Vendeurs N°2–N°5) avec Prénom, photo et point vert en ligne
      - Filtres de fils (Tous, Non lus, Groupe, En ligne), épinglage 📌, recherche instantanée
      - Réactions sur chaque message (👍 ❤️ 😂 😮 🙏 ✅), réponse citée (↩️), copie (📋), barre d'emojis, envoi touche Entrée, statut ✓ Envoyé
      - Réponses rapides, partage externe (WhatsApp / Telegram / Facebook), traduction FR / MG / EN.
   Chargé après v326-demandes.js. */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Studio/Msg] noyau absent'); return; }
  if (window.__MA327) return;
  window.__MA327 = true;

  var E = M.E, C = M.C, N = M.N, card = M.card, kpi = M.kpi, empty = M.empty, toast = M.toast, icon = M.icon;
  function T(k, def) { var v = M.t ? M.t(k) : ''; return (v && v !== k) ? v : (def || k); }

  /* ---------------------------------------------------------------- */
  /* Styles modernes (Jour / Nuit + Android / Tablette / Ordinateur)  */
  /* ---------------------------------------------------------------- */
  (function () {
    if (document.getElementById('p327-css')) return;
    var st = document.createElement('style');
    st.id = 'p327-css';
    st.textContent = [
      '.p327-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 12px}',
      '.p327-bar input[type=search]{flex:1 1 220px;min-width:180px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--sf);color:var(--ink);font:inherit}',
      '.p327-pills{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}',
      '.p327-pills button{border:1px solid var(--line);background:var(--sf);color:var(--ink);border-radius:999px;padding:5px 12px;font:inherit;font-size:.82em;font-weight:600;cursor:pointer}',
      '.p327-pills button.on{background:var(--ac);color:#fff;border-color:transparent}',
      '.p327-cb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:12px;margin-top:8px}',
      '.p327-cb-card{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--sf);display:flex;flex-direction:column;justify-content:space-between;gap:10px;box-shadow:0 2px 8px rgba(0,0,0,.04)}',
      '.p327-cb-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}',
      '.p327-cb-tag{font-size:.72em;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--sf2);border:1px solid var(--line);color:var(--mut)}',
      '.p327-cb-tag.svc{color:#0b5d45;border-color:#0b5d45}',
      '.p327-cb-prev{background:#fff;color:#111;border:1px solid #d9e2de;border-radius:10px;padding:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:82px}',
      '.p327-cb-prev .cb-bars{flex:1;min-width:0;overflow:hidden}',
      '.p327-cb-prev .cb-qr{width:68px;flex:0 0 68px}',
      '.p327-cb-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.84em;font-weight:700;letter-spacing:.06em;color:var(--ink)}',
      '.p327-cb-acts{display:flex;gap:6px;flex-wrap:wrap}',

      /* Messagerie style Facebook & Messenger */
      '.p327-msg-shell{border:1px solid var(--line);border-radius:16px;background:var(--sf);overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.08)}',
      '.p327-msg-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line2);background:var(--sf)}',
      '.p327-msg-head h2{margin:0;font-size:1.15em;display:flex;align-items:center;gap:8px}',
      '.p327-stories{display:flex;gap:12px;overflow-x:auto;padding:12px 14px;border-bottom:1px solid var(--line2);background:var(--sf2);scrollbar-width:thin}',
      '.p327-story{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:5px;width:66px;cursor:pointer;background:none;border:0;color:var(--ink);font:inherit;padding:0}',
      '.p327-av-wrap{position:relative;width:50px;height:50px}',
      '.p327-av{width:44px;height:44px;min-width:44px;min-height:44px;flex-shrink:0;aspect-ratio:1/1;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.05em;color:#fff;background:linear-gradient(135deg,#0d6b4f,#179b73);border:2px solid var(--sf)}',
      '.p327-story.on .p327-av{box-shadow:0 0 0 2.5px var(--ac)}',
      '.p327-dot{position:absolute;right:1px;bottom:1px;width:12px;height:12px;border-radius:50%;border:2px solid var(--sf);background:#8e9995}',
      '.p327-dot.on{background:#22c55e}',
      '.p327-story span{font-size:.75em;font-weight:600;max-width:66px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.p327-invit{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 14px;padding:9px 12px;border-radius:12px;background:var(--sf2);border:1px solid var(--line);font-size:.86em}',
      '.p327-invit b{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#d93025;color:#fff;font-size:.78em;margin-right:6px}',
      '.p327-msg-grid{display:grid;grid-template-columns:310px 1fr;min-height:480px}',
      '.p327-threads{border-right:1px solid var(--line2);display:flex;flex-direction:column;background:var(--sf)}',
      '.p327-threads-q{padding:8px 10px;border-bottom:1px solid var(--line2);display:grid;gap:6px}',
      '.p327-threads-q input{width:100%;box-sizing:border-box;padding:8px 11px;border-radius:999px;border:1px solid var(--line);background:var(--sf2);color:var(--ink);font:inherit;font-size:.86em}',
      '.p327-tabs{display:flex;gap:4px;flex-wrap:wrap}',
      '.p327-tabs button{border:1px solid var(--line);background:var(--sf2);color:var(--ink);border-radius:999px;padding:3px 9px;font-size:.74em;font-weight:600;cursor:pointer}',
      '.p327-tabs button.on{background:var(--ac);color:#fff;border-color:transparent}',
      '.p327-thread{display:flex;align-items:center;gap:10px;padding:10px 12px;border:0;border-bottom:1px solid var(--line2);background:transparent;color:var(--ink);text-align:left;width:100%;cursor:pointer;font:inherit}',
      '.p327-thread:hover{background:var(--sf2)}',
      '.p327-thread.on{background:rgba(13,107,79,.12)}',
      '.p327-thread .t-meta{flex:1;min-width:0}',
      '.p327-thread .t-nom{font-weight:700;font-size:.9em;display:flex;justify-content:space-between;gap:6px;align-items:center}',
      '.p327-thread .t-ext{font-size:.78em;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}',
      '.p327-unread{display:inline-block;width:9px;height:9px;border-radius:50%;background:#1877f2;flex:0 0 9px}',
      '.p327-pane{display:flex;flex-direction:column;background:var(--bg);min-height:480px}',
      '.p327-pane-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:nowrap;padding:10px 12px;background:var(--sf);border-bottom:1px solid var(--line2)}',
      '.p327-pane-back{display:none}',
      '.p327-fil{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;max-height:54vh;min-height:260px}',
      '.p327-bwrap{display:flex;flex-direction:column;max-width:82%}',
      '.p327-bwrap.moi{align-self:flex-end;align-items:flex-end}',
      '.p327-bwrap.autre{align-self:flex-start;align-items:flex-start}',
      '.p327-baut{font-size:.73em;color:var(--mut);margin:0 4px 3px;display:flex;align-items:center;gap:5px}',
      '.p327-b{padding:9px 13px;border-radius:18px;font-size:.9em;line-height:1.38;word-break:break-word;white-space:pre-wrap}',
      '.p327-bwrap.moi .p327-b{background:linear-gradient(135deg,#0d6b4f,#138a66);color:#fff;border-bottom-right-radius:4px}',
      '.p327-bwrap.autre .p327-b{background:var(--sf);color:var(--ink);border:1px solid var(--line2);border-bottom-left-radius:4px}',
      '.p327-bmeta{display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin:3px 2px 0;font-size:.7em;color:var(--mut);max-width:100%}.p327-row.me .p327-bmeta{justify-content:flex-end}',
      '.p327-reacts{display:inline-flex;gap:3px;flex-wrap:wrap}',
      '.p327-reacts button{border:1px solid var(--line);background:var(--sf);border-radius:999px;padding:2px 5px;font-size:.82em;cursor:pointer;line-height:1.1;min-width:26px;height:24px;display:inline-flex;align-items:center;justify-content:center}',
      '.p327-reacts button.on{border-color:var(--ac);background:rgba(13,107,79,.15)}',
      '.p327-bact{border:0;background:none;color:var(--mut);cursor:pointer;font-size:.95em;padding:0 3px}',
      '.p327-reply-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;background:var(--sf2);border-top:1px solid var(--line2);border-left:3px solid var(--ac);font-size:.8em}',
      '.p327-quick{display:flex;gap:6px;flex-wrap:wrap;padding:6px 12px;border-top:1px solid var(--line2);background:var(--sf)}',
      '.p327-quick button{border:1px solid var(--line);background:var(--sf2);color:var(--ink);border-radius:999px;padding:4px 9px;font-size:.76em;cursor:pointer;font-family:inherit}',
      '.p327-comp{display:flex;align-items:flex-end;gap:8px;padding:10px 12px;background:var(--sf);border-top:1px solid var(--line2)}',
      '.p327-comp textarea{flex:1;resize:none;border:1px solid var(--line);border-radius:20px;padding:9px 14px;background:var(--sf2);color:var(--ink);font:inherit;min-height:38px;max-height:110px}',
      '.p327-send{width:40px;height:40px;border-radius:50%;border:0;background:var(--ac);color:#fff;font-size:1.05em;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:0 0 40px}',
      '@media(max-width:760px){',
      '  .p327-msg-grid{grid-template-columns:1fr}',
      '  .p327-msg-grid.mobile-chat .p327-threads{display:none}',
      '  .p327-msg-grid:not(.mobile-chat) .p327-pane{display:none}',
      '  .p327-pane-back{display:inline-flex}',
      '}'
    ].join('');
    document.head.appendChild(st);
  })();

  /* ================================================================ */
  /* 1. STUDIO QR CODE & CODES-BARRES (p323-codes)                    */
  /* ================================================================ */
  var ST_CB = { q: '', filtre: 'tout', lotEnCours: false, lotProg: '' };

  function variantesEnrichies() {
    var Rn = M.reseau;
    if (!Rn || !Rn.donnees) return [];
    var d = Rn.donnees() || {};
    var prods = d.produits || [];
    var vars = d.variantes || [];
    var stocks = d.stocks || {};
    var prixT = d.prixT || {};
    var prodParId = {};
    prods.forEach(function (p) { prodParId[p.id] = p; });
    return vars.map(function (v) {
      var p = prodParId[v.product_id] || {};
      var t1 = (prixT[v.id] && prixT[v.id][1]) ? N(prixT[v.id][1].price) : null;
      return {
        id: v.id,
        produit: p.name || v.produit || v.product_name || 'Produit',
        variante: v.label || 'Standard',
        is_service: !!p.is_service,
        unite: p.unit || '',
        stock: N(stocks[v.id] || 0),
        prix1: t1,
        code: v.code_barre || ''
      };
    });
  }

  function etiquetteHtml(r) {
    var cb = window.RESEAU && window.RESEAU.codebarre;
    var qr = window.RESEAU && window.RESEAU.qrcode;
    var prev = r.code && cb
      ? '<div class="p327-cb-prev"><div class="cb-bars">' + cb.svg(r.code, { hauteur: 44 }) + '</div>' +
        (qr ? '<div class="cb-qr">' + qr.svg(r.code, 2) + '</div>' : '') + '</div>'
      : '<div class="p327-cb-prev" style="justify-content:center;color:#6b7b75;font-size:.82em">Aucun code généré pour cette référence</div>';
    return '<div class="p327-cb-card">' +
      '<div>' +
      '<div class="p327-cb-top"><div><b>' + E(r.produit) + '</b><div class="sub">' + E(r.variante) +
      (r.prix1 != null ? ' · ' + E(C(r.prix1)) : '') + (r.is_service ? '' : ' · ' + T('stock', 'Stock') + ' : ' + E(r.stock) + ' ' + E(r.unite)) +
      '</div></div><span class="p327-cb-tag' + (r.is_service ? ' svc' : '') + '">' + (r.is_service ? T('services', 'Service') : T('produits', 'Produit')) + '</span></div>' +
      '<div style="margin:8px 0">' + prev + '</div>' +
      (r.code ? '<div class="p327-cb-code">Code : ' + E(r.code) + '</div>' : '') +
      '</div>' +
      '<div class="p327-cb-acts">' +
      (r.code
        ? '<button class="mini" data-p327="cb-copier" data-code="' + E(r.code) + '">📋 ' + T('copier', 'Copier') + '</button>' +
          '<button class="mini" data-p327="cb-imprimer" data-id="' + E(r.id) + '">🖨️ ' + T('imprimer', 'Étiquette') + '</button>'
        : '<button class="btn" data-p327="cb-creer" data-id="' + E(r.id) + '">⚡ Générer QR + Code-barre</button>') +
      '</div></div>';
  }

  function vueCodes() {
    var Rn = M.reseau;
    if (!Rn || !Rn.connecte || !Rn.connecte()) {
      return '<div class="p323-hero"><div><p class="p323-eyebrow">Studio d’identification · N°1 ⇄ N°2</p><h1>' + T('studio_cb', 'QR Codes & Codes-barres') + '</h1>' +
        '<p>Créez, visualisez et imprimez vos étiquettes produits et services en 1 clic.</p></div></div>' +
        card('Réseau non connecté', '<p class="sub">Connectez d’abord le réseau vendeurs pour accéder à vos produits et générer leurs codes.</p>' +
          '<button class="btn" data-p323="go" data-view="p323-reseau">Ouvrir la connexion réseau</button>');
    }
    var etat = Rn.etat();
    if (!etat.loaded && !etat.busy) setTimeout(function () { Rn.charger(true); }, 0);
    var tous = variantesEnrichies();
    var avec = tous.filter(function (x) { return !!x.code; });
    var sans = tous.filter(function (x) { return !x.code; });
    var pct = tous.length ? Math.round((avec.length / tous.length) * 100) : 0;

    var q = (ST_CB.q || '').trim().toLowerCase();
    var filtres = tous.filter(function (r) {
      if (ST_CB.filtre === 'sans' && r.code) return false;
      if (ST_CB.filtre === 'avec' && !r.code) return false;
      if (ST_CB.filtre === 'produit' && r.is_service) return false;
      if (ST_CB.filtre === 'service' && !r.is_service) return false;
      if (q && (r.produit + ' ' + r.variante + ' ' + r.code).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    return '<div class="p323-hero"><div><p class="p323-eyebrow">Studio d’identification · ' + T('produits', 'Produits') + ' &amp; ' + T('services', 'Services') + '</p><h1>' + T('studio_cb', 'QR Codes & Codes-barres') + '</h1>' +
      '<p>Une référence = un code unique (Code 128 + QR Code), lisible instantanément hors ligne par vos vendeurs.</p></div>' +
      '<div class="p323-actions"><button class="mini" data-p327="cb-reload">🔄 ' + T('actualiser', 'Actualiser') + '</button><button class="mini" data-p323="go" data-view="p323-pont">' + T('liaison', 'Liaison') + '</button></div></div>' +
      '<div class="p323-kpis">' +
      kpi('Références', tous.length) +
      kpi('Codes prêts', avec.length) +
      kpi('Sans code', sans.length, sans.length ? 'warn' : '') +
      kpi('Couverture', pct + ' %') +
      '</div>' +
      card('Commandes rapides &amp; filtres',
        '<div class="p327-bar">' +
        '<input type="search" id="p327-cb-q" value="' + E(ST_CB.q) + '" placeholder="' + T('rechercher', 'Rechercher') + '…">' +
        (sans.length ? '<button class="btn" data-p327="cb-lot"' + (ST_CB.lotEnCours ? ' disabled' : '') + '>' + (ST_CB.lotEnCours ? 'Génération ' + E(ST_CB.lotProg) : '⚡ ' + T('generer_lot', 'Générer les manquants') + ' (' + sans.length + ')') + '</button>' : '') +
        (avec.length ? '<button class="mini" data-p327="cb-planche">🖨️ ' + T('planche_etiquettes', 'Imprimer planche') + ' (' + avec.length + ')</button>' : '') +
        '</div>' +
        '<div class="p327-pills">' +
        [['tout', T('tous', 'Tout') + ' (' + tous.length + ')'], ['sans', 'Sans code (' + sans.length + ')'], ['avec', 'Avec code (' + avec.length + ')'], ['produit', T('produits', 'Produits')], ['service', T('services', 'Services')]].map(function (f) {
          return '<button class="' + (ST_CB.filtre === f[0] ? 'on' : '') + '" data-p327="cb-filtre" data-v="' + f[0] + '">' + E(f[1]) + '</button>';
        }).join('') +
        '</div>' +
        (filtres.length ? '<div class="p327-cb-grid">' + filtres.map(etiquetteHtml).join('') + '</div>' : empty('Aucune référence ne correspond à ce filtre.')));
  }

  function imprimerEtiquettes(liste) {
    if (!liste.length) return toast('Aucune étiquette avec code à imprimer.');
    var cb = window.RESEAU && window.RESEAU.codebarre, qr = window.RESEAU && window.RESEAU.qrcode;
    if (!cb) return toast('Module code-barre indisponible.');
    var w = window.open('', '_blank');
    if (!w) return toast('Autorisez l’ouverture de fenêtre pour imprimer.');
    var items = liste.map(function (r) {
      return '<div style="border:1px dashed #999;padding:8px;border-radius:6px;break-inside:avoid;display:flex;flex-direction:column;gap:4px">' +
        '<div style="font-weight:700;font-size:12px">' + E(r.produit) + ' <span style="font-weight:400">· ' + E(r.variante) + '</span></div>' +
        (r.prix1 != null ? '<div style="font-size:11px;color:#0b5d45;font-weight:700">' + E(C(r.prix1)) + '</div>' : '') +
        '<div style="display:flex;align-items:center;gap:8px"><div style="flex:1">' + cb.svg(r.code, { hauteur: 42 }) + '</div>' +
        (qr ? '<div style="width:58px">' + qr.svg(r.code, 2) + '</div>' : '') + '</div>' +
        '<div style="font-family:monospace;font-size:10px;text-align:center">' + E(r.code) + '</div></div>';
    }).join('');
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Planche d’étiquettes QR &amp; Codes-barres</title></head>' +
      '<body style="font-family:system-ui,sans-serif;margin:14px"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
      items + '</div><script>window.onload=function(){window.print();};<\/script></body></html>');
    w.document.close();
  }

  /* ================================================================ */
  /* 2. MESSAGERIE D'ÉQUIPE INSPIRÉE DE FACEBOOK & MESSENGER          */
  /* ================================================================ */
  var ST_MSG = { sel: 0, q: '', filtre: 'tous', mobileOpen: false, cache: {}, reply: null };
  var REACT_KEY = 'p327_reactions_v1', PIN_KEY = 'p327_pins_v1', READ_KEY = 'p327_reads_v1';

  function lireJson(k, def) { try { return JSON.parse(localStorage.getItem(k) || 'null') || def; } catch (e) { return def; } }
  function sauverJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function msgKey(m, seller) { return String(m.id || (seller + ':' + (m.date || '') + ':' + String(m.texte || m.body || '').slice(0, 24))); }

  function profilDe(sellerNo) {
    var d = (M.reseau && M.reseau.donnees && M.reseau.donnees()) || {};
    var p = (d.profils || []).filter(function (x) { return x.role === 'seller' && Number(x.numero) === Number(sellerNo); })[0] || {};
    var c = (d.comptes || []).filter(function (x) { return Number(x.seller_no) === Number(sellerNo); })[0] || {};
    var apps = (d.appareils || []).filter(function (a) { return Number(a.seller_no) === Number(sellerNo); });
    var dern = apps.reduce(function (m, a) { return !m || new Date(a.dernier_vu) > new Date(m) ? a.dernier_vu : m; }, null);
    var enLigne = dern ? (Date.now() - new Date(dern).getTime() < 15 * 60000) : false;
    var prenom = p.prenom || c.display_name || ('Vendeur N°' + sellerNo);
    return {
      seller_no: Number(sellerNo),
      nom: prenom,
      complet: c.display_name || ('Vendeur N°' + sellerNo),
      avatar: p.avatar || '',
      enLigne: enLigne,
      dernierVu: dern
    };
  }

  function avatarHtml(src, lib, sizePx) {
    var sz = sizePx || 50;
    var ini = String(lib || '?').replace(/^Vendeur N°\d+\s*/, '').trim().charAt(0).toUpperCase() || '?';
    if (src) return '<img class="p327-av" src="' + src + '" alt="" style="width:' + sz + 'px;height:' + sz + 'px">';
    return '<div class="p327-av" style="width:' + sz + 'px;height:' + sz + 'px">' + E(ini) + '</div>';
  }

  function estNonLu(seller) {
    var arr = ST_MSG.cache[seller] || [];
    if (!arr.length) return false;
    var dernier = arr[arr.length - 1];
    if (dernier.expediteur === 'owner' || dernier.sender_role === 'owner') return false;
    var reads = lireJson(READ_KEY, {});
    return reads[seller] !== msgKey(dernier, seller);
  }
  function marquerLu(seller) {
    var arr = ST_MSG.cache[seller] || [];
    if (!arr.length) return;
    var reads = lireJson(READ_KEY, {});
    reads[seller] = msgKey(arr[arr.length - 1], seller);
    sauverJson(READ_KEY, reads);
  }

  function chargerFilMessenger(seller) {
    var Rn = M.reseau;
    if (!Rn || !Rn.connecte || !Rn.connecte() || seller == null) return Promise.resolve();
    var args = Number(seller) === 0 ? { groupe: true } : { vendeur: Number(seller) };
    return Rn.rpc('list_chat', args).then(function (rows) {
      ST_MSG.cache[seller] = Array.isArray(rows) ? rows : [];
      if (Number(ST_MSG.sel) === Number(seller)) marquerLu(seller);
      var fil = document.getElementById('p327-fil');
      var champ = document.getElementById('p327-txt');
      if (fil && (!champ || document.activeElement !== champ)) {
        fil.innerHTML = bullesMessengerHtml(ST_MSG.cache[seller], seller);
        fil.scrollTop = fil.scrollHeight;
      }
    }, function () { /* hors ligne */ });
  }

  function bullesMessengerHtml(rows, seller) {
    if (!rows || !rows.length) return '<div class="sub" style="text-align:center;margin:auto;padding:24px">Aucun message dans cette conversation. Écrivez le premier message ci-dessous !</div>';
    var reactsAll = lireJson(REACT_KEY, {});
    return rows.map(function (m) {
      var moi = m.expediteur === 'owner' || m.sender_role === 'owner';
      var nom = moi ? 'Propriétaire' : (m.auteur || ('Vendeur N°' + (m.vendeur || seller)));
      var heure = String(m.date || m.created_at || '').slice(11, 16);
      var txt = String(m.texte || m.body || m.message || '');
      var mk = msgKey(m, seller);
      var rMap = reactsAll[mk] || {};
      var ems = ['👍', '❤️', '✅', '🙏'];
      return '<div class="p327-bwrap ' + (moi ? 'moi' : 'autre') + '">' +
        ((!moi && Number(seller) === 0) ? '<div class="p327-baut"><b>' + E(nom) + '</b></div>' : '') +
        '<div class="p327-b">' + E(txt) + '</div>' +
        '<div class="p327-bmeta">' +
        (heure ? '<span>' + E(heure) + (moi ? ' · ✓ Envoyé' : '') + '</span>' : '') +
        '<span class="p327-reacts">' + ems.map(function (em) {
          var on = !!rMap[em];
          return '<button type="button" class="' + (on ? 'on' : '') + '" data-p327="msg-react" data-mk="' + E(mk) + '" data-em="' + em + '">' + em + (on ? ' 1' : '') + '</button>';
        }).join('') + '</span>' +
        '<button type="button" class="p327-bact" data-p327="msg-reply" data-nom="' + E(nom) + '" data-ext="' + E(txt.slice(0, 60)) + '" title="' + T('repondre', 'Répondre') + '">↩️</button>' +
        '<button type="button" class="p327-bact" data-p327="msg-copy" data-txt="' + E(txt) + '" title="' + T('copier', 'Copier') + '">📋</button>' +
        '</div></div>';
    }).join('');
  }

  function vueMessages() {
    var Rn = M.reseau;
    if (!Rn || !Rn.connecte || !Rn.connecte()) {
      return '<div class="p323-hero"><div><p class="p323-eyebrow">Messagerie d’équipe · N°1 ⇄ N°2</p><h1>' + T('messagerie', 'Messages Messenger') + '</h1>' +
        '<p>Communiquez en direct avec toute l’équipe ou en privé avec chaque vendeur.</p></div></div>' +
        card('Réseau non connecté', '<p class="sub">Connectez le réseau vendeurs pour ouvrir vos conversations.</p>' +
          '<button class="btn" data-p323="go" data-view="p323-reseau">Se connecter au réseau</button>');
    }
    var etat = Rn.etat();
    if (!etat.loaded && !etat.busy) setTimeout(function () { Rn.charger(true); }, 0);
    var d = Rn.donnees() || {};
    var comptes = d.comptes || [];
    var nbDemandes = (d.demandes || []).length + (d.corrections || []).filter(function (c) { return c.statut === 'en_attente'; }).length +
      (d.reinits || []).filter(function (r) { return r.statut === 'en_attente'; }).length;

    if (ST_MSG.sel == null) ST_MSG.sel = 0;
    if (!ST_MSG.cache[ST_MSG.sel]) setTimeout(function () { chargerFilMessenger(ST_MSG.sel); }, 0);

    var pins = lireJson(PIN_KEY, {});
    var fils = [{ seller_no: 0, nom: T('groupe', 'Groupe équipe'), complet: 'Discussion de groupe (tous)', avatar: '', enLigne: comptes.some(function (c) { return profilDe(c.seller_no).enLigne; }) }]
      .concat(comptes.map(function (c) { return profilDe(c.seller_no); }));

    fils.sort(function (a, b) {
      var pa = pins[a.seller_no] ? 0 : 1, pb = pins[b.seller_no] ? 0 : 1;
      return pa - pb;
    });

    var q = (ST_MSG.q || '').trim().toLowerCase();
    var nbNonLus = fils.filter(function (f) { return estNonLu(f.seller_no); }).length;
    var filsFiltres = fils.filter(function (f) {
      if (ST_MSG.filtre === 'nonlus' && !estNonLu(f.seller_no)) return false;
      if (ST_MSG.filtre === 'groupe' && f.seller_no !== 0) return false;
      if (ST_MSG.filtre === 'ligne' && !f.enLigne) return false;
      return !q || (f.nom + ' ' + f.complet).toLowerCase().indexOf(q) !== -1;
    });

    var actif = fils.filter(function (f) { return f.seller_no === Number(ST_MSG.sel); })[0] || fils[0];
    var msgs = ST_MSG.cache[actif.seller_no] || [];

    var storiesHtml = '<div class="p327-stories">' + fils.map(function (f) {
      var on = f.seller_no === actif.seller_no;
      var av = f.seller_no === 0
        ? '<div class="p327-av" style="background:linear-gradient(135deg,#1d4ed8,#0d6b4f)">👥</div>'
        : avatarHtml(f.avatar, f.nom, 50);
      return '<button class="p327-story' + (on ? ' on' : '') + '" data-p327="msg-sel" data-id="' + f.seller_no + '">' +
        '<div class="p327-av-wrap">' + av + '<span class="p327-dot' + (f.enLigne ? ' on' : '') + '"></span></div>' +
        '<span>' + E(f.nom) + '</span></button>';
    }).join('') + '</div>';

    var invitHtml = nbDemandes
      ? '<div class="p327-invit"><div><b>' + nbDemandes + '</b>Nouvelle(s) demande(s) des vendeurs à décider</div>' +
        '<button class="mini" data-p323="go" data-view="p323-demandes">Ouvrir</button></div>'
      : '';

    var threadsHtml = '<div class="p327-threads">' +
      '<div class="p327-threads-q">' +
      '<input type="search" id="p327-msg-q" value="' + E(ST_MSG.q) + '" placeholder="🔍 ' + T('rechercher', 'Rechercher') + '…">' +
      '<div class="p327-tabs">' +
      [['tous', T('tous', 'Tous')], ['nonlus', T('non_lus', 'Non lus') + (nbNonLus ? ' (' + nbNonLus + ')' : '')], ['groupe', T('groupe', 'Groupe')], ['ligne', T('en_ligne', 'En ligne')]].map(function (tb) {
        return '<button type="button" class="' + (ST_MSG.filtre === tb[0] ? 'on' : '') + '" data-p327="msg-filtre" data-v="' + tb[0] + '">' + E(tb[1]) + '</button>';
      }).join('') +
      '</div></div>' +
      (filsFiltres.length ? filsFiltres.map(function (f) {
        var cCache = ST_MSG.cache[f.seller_no] || [];
        var dernier = cCache.length ? cCache[cCache.length - 1] : null;
        var ext = dernier ? (dernier.texte || dernier.body || '') : (f.seller_no === 0 ? 'Canal collectif avec tous les vendeurs' : (f.enLigne ? T('en_ligne', 'En ligne') : 'Appuyer pour ouvrir'));
        var nonLu = estNonLu(f.seller_no);
        var av = f.seller_no === 0
          ? '<div class="p327-av" style="width:42px;height:42px;background:linear-gradient(135deg,#1d4ed8,#0d6b4f)">👥</div>'
          : avatarHtml(f.avatar, f.nom, 42);
        return '<button class="p327-thread' + (f.seller_no === actif.seller_no ? ' on' : '') + '" data-p327="msg-sel" data-id="' + f.seller_no + '">' +
          '<div class="p327-av-wrap" style="width:42px;height:42px">' + av + '<span class="p327-dot' + (f.enLigne ? ' on' : '') + '"></span></div>' +
          '<div class="t-meta"><div class="t-nom"><span>' + (pins[f.seller_no] ? '📌 ' : '') + E(f.nom) + '</span>' +
          '<span style="display:inline-flex;align-items:center;gap:5px"><span class="sub" style="font-weight:400">' + (dernier ? E(String(dernier.date || '').slice(11, 16)) : '') + '</span>' + (nonLu ? '<span class="p327-unread"></span>' : '') + '</span></div>' +
          '<div class="t-ext">' + E(ext) + '</div></div></button>';
      }).join('') : '<p class="sub" style="padding:14px">Aucune conversation dans ce filtre.</p>') +
      '</div>';

    var paneAv = actif.seller_no === 0
      ? '<div class="p327-av" style="width:36px;height:36px;background:linear-gradient(135deg,#1d4ed8,#0d6b4f)">👥</div>'
      : avatarHtml(actif.avatar, actif.nom, 36);

    var replyBar = ST_MSG.reply
      ? '<div class="p327-reply-bar"><div><b>' + T('repondre', 'Répondre') + ' à ' + E(ST_MSG.reply.nom) + ' :</b> ' + E(ST_MSG.reply.ext) + '</div>' +
        '<button type="button" class="mini" data-p327="msg-reply-clear">×</button></div>'
      : '';

    var paneHtml = '<div class="p327-pane">' +
      '<div class="p327-pane-head">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
      '<button class="mini p327-pane-back" style="flex-shrink:0" data-p327="msg-back">←</button>' +
      '<div style="flex-shrink:0">' + paneAv + '</div>' +
      '<div><b>' + E(actif.nom) + '</b><div class="sub">' + (actif.seller_no === 0 ? 'Canal groupe · toute l’équipe' : ('Vendeur N°' + actif.seller_no + (actif.enLigne ? ' · ' + T('en_ligne', 'En ligne') : ''))) + '</div></div>' +
      '</div>' +
      '<div class="p323-actions">' +
      '<button class="mini" data-p327="msg-pin" data-id="' + actif.seller_no + '" title="' + T('epingle', 'Épingler') + '">' + (pins[actif.seller_no] ? '📌 Épinglé' : '📌') + '</button>' +
      '<button class="mini" data-p327="msg-reload" title="' + T('actualiser', 'Actualiser') + '">🔄</button>' +
      '<button class="mini" data-p327="msg-photo">📷</button></div>' +
      '</div>' +
      '<div class="p327-fil" id="p327-fil">' + bullesMessengerHtml(msgs, actif.seller_no) + '</div>' +
      replyBar +
      '<div class="p327-quick">' +
      ['👍', '❤️', '🔥', '📦', '✅', 'Bien reçu 👍', 'Approuvé ✅', 'Stock mis à jour 📦'].map(function (qr) {
        return '<button type="button" data-p327="msg-quick" data-txt="' + E(qr) + '">' + E(qr) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="p327-comp">' +
      '<textarea id="p327-txt" rows="1" maxlength="2000" placeholder="Aa · Écrire un message… (Entrée pour envoyer)"></textarea>' +
      '<button type="button" class="mini" data-p327="msg-share" title="Partager vers WhatsApp / Telegram">📤</button>' +
      '<button type="button" class="p327-send" data-p327="msg-send" aria-label="' + T('envoyer', 'Envoyer') + '">➤</button>' +
      '</div>' +
      '<div id="p327-share-zone"></div>' +
      '</div>';

    return '<div class="p327-msg-shell">' +
      '<div class="p327-msg-head"><h2>💬 ' + T('messages', 'Messages') + '</h2>' +
      '<div class="p323-actions"><button class="mini" data-p327="msg-reload">🔄 ' + T('actualiser', 'Actualiser') + '</button><button class="mini" data-p323="go" data-view="p323-demandes">' + T('demandes', 'Demandes') + ' (' + nbDemandes + ')</button></div></div>' +
      storiesHtml + invitHtml +
      '<div class="p327-msg-grid' + (ST_MSG.mobileOpen ? ' mobile-chat' : '') + '">' +
      threadsHtml + paneHtml +
      '</div></div>';
  }

  M.reg('p323-codes', vueCodes, 'QR Codes & Codes-barres');
  M.reg('p323-messages', vueMessages, 'Messagerie équipe');

  /* Rafraîchissement automatique toutes les 5 s sur la messagerie (y compris Groupe = 0) */
  setInterval(function () {
    var S = M.X ? M.X() : null;
    if (S && S.view === 'p323-messages' && M.reseau && M.reseau.connecte && M.reseau.connecte() && ST_MSG.sel != null && !document.hidden) {
      if (!window.RESEAU || !window.RESEAU.cadence || window.RESEAU.cadence.dansPlage(new Date())) chargerFilMessenger(ST_MSG.sel);
    }
  }, 5000);

  /* Insertion dans le menu 00 · Liaison réseau */
  function installerMenu327() {
    var m = document.getElementById('menu323');
    if (!m) { setTimeout(installerMenu327, 400); return; }
    var ref = m.querySelector('[data-g="p323-demandes"]') || m.querySelector('[data-g="p323-reseau"]');
    if (!ref || !ref.parentNode) return;
    if (!m.querySelector('[data-g="p323-messages"]')) {
      var aMsg = document.createElement('a');
      aMsg.setAttribute('data-g', 'p323-messages');
      aMsg.setAttribute('role', 'menuitem');
      aMsg.innerHTML = icon('chat') + 'Messagerie Messenger';
      ref.parentNode.insertBefore(aMsg, ref.nextSibling);
    }
    if (!m.querySelector('[data-g="p323-codes"]')) {
      var aCb = document.createElement('a');
      aCb.setAttribute('data-g', 'p323-codes');
      aCb.setAttribute('role', 'menuitem');
      aCb.innerHTML = icon('box') + 'QR Codes & Codes-barres';
      ref.parentNode.insertBefore(aCb, ref.nextSibling);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installerMenu327, { once: true });
  else installerMenu327();

  /* Recherche & envoi par touche Entrée */
  document.addEventListener('input', function (ev) {
    if (!ev.target) return;
    if (ev.target.id === 'p327-cb-q') { ST_CB.q = ev.target.value; M.render(); }
    if (ev.target.id === 'p327-msg-q') { ST_MSG.q = ev.target.value; M.render(); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.target && ev.target.id === 'p327-txt' && ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      var btn = document.querySelector('[data-p327="msg-send"]');
      if (btn) btn.click();
    }
  });

  /* Actions */
  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p327]') : null;
    if (!b) return;
    ev.preventDefault();
    var a = b.getAttribute('data-p327');
    var Rn = M.reseau;

    if (a === 'cb-filtre') { ST_CB.filtre = b.getAttribute('data-v'); M.render(); return; }
    if (a === 'cb-reload') { if (Rn && Rn.charger) Rn.charger(true); return; }
    if (a === 'cb-copier') {
      var code = b.getAttribute('data-code') || '';
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { toast('Code copié : ' + code); });
      return;
    }
    if (a === 'cb-imprimer') {
      var id = b.getAttribute('data-id');
      var item = variantesEnrichies().filter(function (x) { return x.id === id; })[0];
      if (item) imprimerEtiquettes([item]);
      return;
    }
    if (a === 'cb-planche') { imprimerEtiquettes(variantesEnrichies().filter(function (x) { return !!x.code; })); return; }
    if (a === 'cb-creer' && Rn && Rn.rpc) {
      var vid = b.getAttribute('data-id');
      Rn.rpc('owner_set_barcode', { variante_id: vid }).then(function (res) {
        if (res && res.code && Rn.donnees) {
          var _vs = (Rn.donnees() || {}).variantes || [];
          _vs.forEach(function (v) { if (v.id === vid) v.code_barre = res.code; });
        }
        toast('QR Code et Code-barre créés' + (res && res.code ? ' : ' + res.code : '.'));
        M.render();
        return Rn.charger(true);
      }, function (e) { toast(e && e.message ? e.message : 'Erreur création code', true); });
      return;
    }
    if (a === 'cb-lot' && Rn && Rn.rpc) {
      var manquants = variantesEnrichies().filter(function (x) { return !x.code; });
      if (!manquants.length) return;
      ST_CB.lotEnCours = true; ST_CB.lotProg = '0/' + manquants.length; M.render();
      var idx = 0;
      manquants.reduce(function (p, x) {
        return p.then(function () {
          return Rn.rpc('owner_set_barcode', { variante_id: x.id }).then(function (res) {
            if (res && res.code && Rn.donnees) {
              var _vs = (Rn.donnees() || {}).variantes || [];
              _vs.forEach(function (v) { if (v.id === x.id) v.code_barre = res.code; });
            }
            idx++; ST_CB.lotProg = idx + '/' + manquants.length; M.render();
          });
        });
      }, Promise.resolve()).then(function () {
        ST_CB.lotEnCours = false; ST_CB.lotProg = '';
        toast(idx + ' code(s) généré(s) avec succès.');
        return Rn.charger(true);
      }, function (e) {
        ST_CB.lotEnCours = false; ST_CB.lotProg = '';
        toast(e && e.message ? e.message : 'Erreur génération en lot', true);
        M.render();
      });
      return;
    }

    if (a === 'msg-filtre') { ST_MSG.filtre = b.getAttribute('data-v'); M.render(); return; }
    if (a === 'msg-pin') {
      var _ps = b.getAttribute('data-id') || '';
      if (M.reseau && M.reseau.rpcNamed && /^[0-9a-f-]{32,36}$/i.test(_ps)) {
        M.reseau.rpcNamed('chat_toggle_pin', { p_message_id: _ps, p_pinned: true }).catch(function () {});
      }
      var pid = Number(b.getAttribute('data-id'));
      var pins = lireJson(PIN_KEY, {});
      if (pins[pid]) delete pins[pid]; else pins[pid] = true;
      sauverJson(PIN_KEY, pins);
      M.render();
      return;
    }
    if (a === 'msg-sel') {
      ST_MSG.sel = Number(b.getAttribute('data-id'));
      ST_MSG.mobileOpen = true;
      marquerLu(ST_MSG.sel);
      M.render();
      chargerFilMessenger(ST_MSG.sel);
      return;
    }
    if (a === 'msg-back') { ST_MSG.mobileOpen = false; M.render(); return; }
    if (a === 'msg-reload') { chargerFilMessenger(ST_MSG.sel); toast(T('donnees_actualisees', 'Messages actualisés.')); return; }
    if (a === 'msg-photo') { var inp = document.getElementById('p323-photo'); if (inp) inp.click(); else toast('Ouvrez la console réseau pour choisir la photo.'); return; }
    if (a === 'msg-react') {
      var _mk = b.getAttribute('data-mk') || '', _em = b.getAttribute('data-em') || '';
      if (M.reseau && M.reseau.rpcNamed && /^[0-9a-f-]{32,36}$/i.test(_mk) && _em) {
        M.reseau.rpcNamed('chat_toggle_reaction', { p_message_id: _mk, p_emoji: _em }).catch(function () {});
      }
      var mk = b.getAttribute('data-mk'), em = b.getAttribute('data-em');
      var rAll = lireJson(REACT_KEY, {});
      rAll[mk] = rAll[mk] || {};
      if (rAll[mk][em]) delete rAll[mk][em]; else rAll[mk][em] = true;
      sauverJson(REACT_KEY, rAll);
      M.render();
      return;
    }
    if (a === 'msg-reply') {
      ST_MSG.reply = { nom: b.getAttribute('data-nom') || '', ext: b.getAttribute('data-ext') || '' };
      M.render();
      setTimeout(function () { var el = document.getElementById('p327-txt'); if (el) el.focus(); }, 30);
      return;
    }
    if (a === 'msg-reply-clear') { ST_MSG.reply = null; M.render(); return; }
    if (a === 'msg-copy') {
      var txtC = b.getAttribute('data-txt') || '';
      if (navigator.clipboard) navigator.clipboard.writeText(txtC).then(function () { toast('Message copié.'); });
      return;
    }
    if (a === 'msg-quick') {
      var ch = document.getElementById('p327-txt'), valQ = b.getAttribute('data-txt') || '';
      if (ch) { ch.value = ch.value ? (ch.value + ' ' + valQ) : valQ; ch.focus(); }
      return;
    }
    if (a === 'msg-send' && Rn && Rn.rpc) {
      var champ = document.getElementById('p327-txt');
      var txt = champ ? champ.value.trim() : '';
      if (!txt) return toast('Écrivez un message avant d’envoyer.');
      if (ST_MSG.reply) txt = '[En réponse à ' + ST_MSG.reply.nom + ' : "' + ST_MSG.reply.ext + '"]\n' + txt;
      var args = Number(ST_MSG.sel) === 0 ? { texte: txt, groupe: true } : { texte: txt, vendeur: Number(ST_MSG.sel) };
      Rn.rpc('send_chat', args).then(function () {
        if (champ) champ.value = '';
        ST_MSG.reply = null;
        if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.diffuserEvenementSync) window.SOCLE_FEDERATEUR.diffuserEvenementSync('message_envoye');
        return chargerFilMessenger(ST_MSG.sel);
      }, function (e) { toast(e && e.message ? e.message : 'Message non envoyé', true); });
      return;
    }
    if (a === 'msg-share') {
      var c2 = document.getElementById('p327-txt'), t2 = c2 ? c2.value.trim() : '';
      if (!t2) return toast('Écrivez un texte à partager.');
      var enc = encodeURIComponent(t2), z = document.getElementById('p327-share-zone');
      if (z) z.innerHTML = '<div style="padding:8px 12px;display:flex;gap:6px;flex-wrap:wrap;background:var(--sf);border-top:1px solid var(--line2)">' +
        '<a class="mini" href="https://wa.me/?text=' + enc + '" target="_blank" rel="noopener">WhatsApp</a>' +
        '<a class="mini" href="https://t.me/share/url?url=&text=' + enc + '" target="_blank" rel="noopener">Telegram</a>' +
        '<a class="mini" href="https://www.facebook.com/sharer/sharer.php?quote=' + enc + '" target="_blank" rel="noopener">Facebook</a></div>';
    }
  }, true);
})();
