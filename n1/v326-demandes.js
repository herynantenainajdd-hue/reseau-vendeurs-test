/* Marketing Automatique — V3.2.5 / espace « Demandes & messages » (DEV-32+)
   Boîte de réception unifiée du propriétaire :
   - Demandes de correction/prix/catalogue/profil (owner_list_changes / owner_resolve_change)
   - Aperçu et réponse directe dans le canal groupe (list_chat / send_chat)
   - Accès en 1 clic à la console réseau pour les fils privés par vendeur.
   Chargé après v323-reseau.js (qui expose M.reseau.rpcNamed). */
(function () {
  'use strict';
  var M = window.MA323;
  if (!M) { console.warn('[Demandes] noyau absent'); return; }
  if (window.__MA326) return;
  window.__MA326 = true;

  var E = M.E, card = M.card, kpi = M.kpi, go = M.go, icon = M.icon;

  (function () {
    if (document.getElementById('p326-css')) return;
    var st = document.createElement('style'); st.id = 'p326-css';
    st.textContent = [
      '.p326-row{display:flex;gap:10px;justify-content:space-between;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line2);flex-wrap:wrap}',
      '.p326-row:last-child{border-bottom:0}',
      '.p326-row b{font-size:.94em}',
      '.p326-row .sub{display:block;margin-top:3px;font-size:.82em;color:var(--mut);white-space:pre-wrap}',
      '.p326-tag{font-size:.72em;border:1px solid currentColor;border-radius:999px;padding:2px 8px;white-space:nowrap}',
      '.p326-tag.att{color:#8a5a00}.p326-tag.ok{color:#1d6b45}.p326-tag.no{color:#a33}',
      '.p326-rep{margin-top:6px;padding:8px 10px;border-left:3px solid var(--ac);background:var(--sf2);border-radius:0 8px 8px 0;font-size:.86em}',
      '.p326-filtres{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 8px}',
      '.p326-filtres button{border:1px solid var(--line);background:var(--sf);border-radius:999px;padding:5px 11px;font:inherit;font-size:.82em;cursor:pointer}',
      '.p326-filtres button.on{background:var(--ac);color:#fff;border-color:transparent}',
      '.p326-repform{margin-top:8px;display:grid;gap:6px}',
      '.p326-repform textarea,.p326-msgform textarea{width:100%;font:inherit;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--sf);color:var(--ink)}',
      '.p326-msgform{display:grid;gap:8px;margin-top:10px}',
      '.p326-msg{padding:8px 10px;border-bottom:1px solid var(--line2);font-size:.86em}',
      '.p326-msg:last-child{border-bottom:0}',
      '.p326-msg .meta{font-size:.76em;color:var(--mut);margin-bottom:2px}',
      '.p326-bulle{position:fixed;right:14px;bottom:84px;z-index:40;width:52px;height:52px;border-radius:50%;border:0;background:var(--ac);',
      'color:#fff;font-size:1.3em;box-shadow:0 6px 18px rgba(0,0,0,.22);cursor:pointer;display:none;align-items:center;justify-content:center}',
      '.p326-bulle span{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;border-radius:999px;background:#c0392b;color:#fff;',
      'font-size:.62em;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 5px;border:2px solid var(--bg)}'
    ].join('');
    document.head.appendChild(st);
  })();

  function dateFr(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }
  var LIB = { prix: 'Prix', catalogue: 'Catalogue / produit', profil: 'Profil du vendeur', entreprise: 'Entreprise', autre: 'Autre demande' };

  function statut(x) {
    if (x.statut === 'en_attente') return '<span class="p326-tag att">À décider</span>';
    if (x.statut === 'traitee') return '<span class="p326-tag ok">Traitée</span>';
    return '<span class="p326-tag no">Refusée</span>';
  }

  function ligne(x, ouvert) {
    var id = x.id;
    return '<div class="p326-row"><div style="flex:1 1 260px">' +
      '<b>' + E(LIB[x.sujet] || x.sujet || 'Demande') + '</b> ' + statut(x) +
      '<span class="sub">' + E(x.message || '') + '</span>' +
      '<span class="sub">' + (x.vendeur ? E(x.vendeur) + ' · ' : '') + 'Vendeur N°' + E(x.seller_no || '?') + ' · envoyée le ' + E(dateFr(x.date)) + '</span>' +
      (x.reponse ? '<div class="p326-rep"><b>Votre réponse</b><br>' + E(x.reponse) + (x.date_traitement ? '<br><small>' + E(dateFr(x.date_traitement)) + '</small>' : '') + '</div>' : '') +
      (ouvert ? '<div class="p326-repform"><textarea id="p326-rep-' + E(id) + '" rows="2" maxlength="300" placeholder="Réponse au vendeur (facultative)"></textarea>' +
        '<div><button class="mini" data-p326="repondre" data-id="' + E(id) + '" data-dec="traitee">Marquer traitée</button> ' +
        '<button class="mini" data-p326="repondre" data-id="' + E(id) + '" data-dec="refusee">Refuser</button></div></div>' : '') +
      '</div></div>';
  }

  function messagesHtml(msgs) {
    var arr = Array.isArray(msgs) ? msgs.slice(-8) : [];
    if (!arr.length) return '<p class="sub">Aucun message de groupe récent.</p>';
    return arr.map(function (m) {
      var auteur = m.auteur || m.sender_name || ((m.expediteur === 'owner' || m.sender_role === 'owner') ? 'Propriétaire' : ('Vendeur N°' + (m.seller_no || '?')));
      return '<div class="p326-msg"><div class="meta"><b>' + E(auteur) + '</b> · ' + E(dateFr(m.created_at || m.date)) + '</div>' +
        '<div>' + E(m.body || m.message || m.texte || '') + '</div></div>';
    }).join('');
  }

  function vue() {
    var Rn = M.reseau;
    if (!Rn || !Rn.connecte()) {
      return '<div class="p323-hero"><div><p class="p323-eyebrow">Demandes & messages</p><h1>Ce que les vendeurs vous demandent</h1>' +
        '<p>Les demandes de correction et les messages des vendeurs arrivent ici, sur un seul écran, avec la réponse à écrire sur place.</p></div></div>' +
        card('Le réseau n’est pas encore relié depuis cet appareil',
          '<p class="sub">Sans connexion à la base commune, il n’y a aucune demande à afficher. Reliez le réseau une seule fois : cet écran se remplit ensuite tout seul.</p>' +
          '<button class="btn" data-view="p323-reseau" data-p323="go">Relier le réseau</button>');
    }
    var S = M.X();
    var filtre = (S && S.demFiltre) || 'tout';
    var etat = Rn.etat();
    if (!etat.loaded && !etat.busy) setTimeout(function () { Rn.charger(false); }, 0);

    var liste = window.__p326 || [];
    var msgs = window.__p326Chat || [];
    if (Rn.rpc) {
      Rn.rpc('owner_list_changes', {}).then(function (rows) {
        window.__p326 = rows || [];
        var zone = document.getElementById('p326-liste');
        if (zone && S && S.view === 'p323-demandes') zone.innerHTML = listeHtml(window.__p326, filtre);
      }, function () { /* hors ligne */ });
      Rn.rpc('list_chat', { groupe: true }).then(function (rows) {
        window.__p326Chat = Array.isArray(rows) ? rows : (rows && Array.isArray(rows.messages) ? rows.messages : []);
        var zoneChat = document.getElementById('p326-chat');
        if (zoneChat && S && S.view === 'p323-demandes') zoneChat.innerHTML = messagesHtml(window.__p326Chat);
      }, function () { /* hors ligne */ });
    }

    return '<div class="p323-hero"><div><p class="p323-eyebrow">Demandes & messages · N°1 ← N°2</p><h1>Boîte de réception unifiée</h1>' +
      '<p>Une seule liste pour arbitrer les demandes du terrain et échanger directement avec l’équipe.</p></div>' +
      '<button class="mini" data-p326="reload">Actualiser</button></div>' +
      '<div class="p323-kpis">' + kpi('À décider', liste.filter(function (x) { return x.statut === 'en_attente'; }).length, liste.filter(function (x) { return x.statut === 'en_attente'; }).length ? 'warn' : '') +
      kpi('Traitées', liste.filter(function (x) { return x.statut === 'traitee'; }).length) +
      kpi('Refusées', liste.filter(function (x) { return x.statut === 'refusee'; }).length) +
      kpi('Total reçu', liste.length) + '</div>' +
      card('Les demandes, une par une',
        '<div class="p326-filtres">' +
        [['tout', 'Tout'], ['attente', 'À décider'], ['traitee', 'Traitées'], ['refusee', 'Refusées']].map(function (f) {
          return '<button class="' + (filtre === f[0] ? 'on' : '') + '" data-p326="filtre" data-k="' + f[0] + '">' + f[1] + '</button>';
        }).join('') + '</div><div id="p326-liste">' + listeHtml(liste, filtre) + '</div>',
        'Le vendeur garde la trace de votre décision et de votre réponse.') +
      card('Discussion de groupe avec l’équipe',
        '<div id="p326-chat">' + messagesHtml(msgs) + '</div>' +
        '<div class="p326-msgform">' +
        '<textarea id="p326-chat-txt" rows="2" maxlength="500" placeholder="Écrire un message à toute l’équipe…"></textarea>' +
        '<div><button class="mini" data-p326="envoyer-chat">Envoyer au groupe</button> ' +
        '<button class="mini" data-p323="go" data-view="p323-reseau">Messages privés (Console)</button></div></div>',
        'Messages en direct avec les vendeurs connectés (canal groupe).');
  }

  function listeHtml(liste, filtre) {
    var vues = (liste || []).filter(function (x) {
      if (filtre === 'attente') return x.statut === 'en_attente';
      if (filtre === 'traitee' || filtre === 'refusee') return x.statut === filtre;
      return true;
    });
    if (!vues.length) return '<p class="sub">' + (liste && liste.length ? 'Aucune demande dans ce filtre.' : 'Aucune demande pour l’instant : vos vendeurs n’ont rien signalé.') + '</p>';
    return vues.map(function (x) { return ligne(x, x.statut === 'en_attente'); }).join('');
  }

  M.reg('p323-demandes', vue, 'Demandes & messages');

  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p326]') : null;
    if (!b) return;
    var Rn = M.reseau; if (!Rn || !Rn.rpc) return;
    var a = b.getAttribute('data-p326');
    ev.preventDefault();
    if (a === 'reload') { window.__p326 = null; window.__p326Chat = null; M.render(); return; }
    if (a === 'filtre') { var S = M.X(); if (S) { S.demFiltre = b.getAttribute('data-k'); M.save(); M.render(); } return; }
    if (a === 'repondre') {
      var id = b.getAttribute('data-id'), dec = b.getAttribute('data-dec');
      var zone = document.getElementById('p326-rep-' + id);
      var rep = zone ? zone.value.trim() : '';
      Rn.rpc('owner_resolve_change', { id: id, decision: dec, reponse: rep }).then(function () {
        M.toast(dec === 'refusee' ? 'Demande refusée — le vendeur est prévenu.' : 'Demande traitée — le vendeur reçoit votre réponse.');
        window.__p326 = null; M.render();
      }, function (e) { M.toast('Réponse non enregistrée : ' + (e && e.message ? e.message : 'réseau indisponible'), true); });
      return;
    }
    if (a === 'envoyer-chat') {
      var champ = document.getElementById('p326-chat-txt');
      var txt = champ ? champ.value.trim() : '';
      if (!txt) { M.toast('Écrivez un message avant d’envoyer.', true); return; }
      Rn.rpc('send_chat', { texte: txt, groupe: true }).then(function () {
        if (champ) champ.value = '';
        if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.diffuserEvenementSync) window.SOCLE_FEDERATEUR.diffuserEvenementSync('message_envoye');
      M.toast('Message envoyé au groupe.');
        window.__p326Chat = null; M.render();
      }, function (e) { M.toast('Message non envoyé : ' + (e && e.message ? e.message : 'réseau indisponible'), true); });
    }
  }, true);

  function installerMenu() {
    var m = document.getElementById('menu323');
    if (!m) { setTimeout(installerMenu, 400); return; }
    if (m.querySelector('[data-g="p323-demandes"]')) return;
    var grp = m.querySelector('.menu-group');
    var lien = document.createElement('a');
    lien.setAttribute('data-g', 'p323-demandes');
    lien.setAttribute('role', 'menuitem');
    lien.innerHTML = icon('bulb') + 'Demandes & messages des vendeurs';
    if (grp) {
      grp.textContent = '00 · Liaison réseau & demandes (N°1 ⇄ N°2)';
      grp.parentNode.insertBefore(lien, grp.nextSibling);
    } else {
      m.insertBefore(lien, m.firstChild);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installerMenu, { once: true });
  else installerMenu();

  function installerBulle() {
    if (document.getElementById('p326-bulle')) return;
    var b = document.createElement('button');
    b.id = 'p326-bulle'; b.className = 'p326-bulle'; b.type = 'button';
    b.setAttribute('aria-label', 'Demandes des vendeurs');
    b.innerHTML = icon('bulb') + '<span>0</span>';
    document.body.appendChild(b);
    b.addEventListener('click', function () { go('p323-demandes'); });
  }
  installerBulle();

  function majBulle(force) {
    var b = document.getElementById('p326-bulle'); if (!b) return;
    var Rn = M.reseau;
    var S = M.X ? M.X() : null;
    var connecte = Rn && Rn.connecte && Rn.connecte();
    b.style.display = (connecte && S && S.view !== 'p323-demandes' && S.view !== 'p323-connexion') ? 'flex' : 'none';
    if (!connecte || !Rn.rpc || !force) return;
    Rn.rpc('owner_list_changes', {}).then(function (rows) {
      var n = (rows || []).filter(function (x) { return x.statut === 'en_attente'; }).length;
      var s = b.querySelector('span'); if (s) { s.textContent = n > 99 ? '99+' : String(n); s.style.display = n ? 'flex' : 'none'; }
      b.title = n ? n + ' demande(s) à décider' : 'Demandes des vendeurs';
    }, function () { /* hors ligne */ });
  }
  setInterval(function () { if (!document.hidden) majBulle(true); }, 90000);
  setTimeout(function () { majBulle(true); }, 4000);
})();
