/* Marketing Automatique — V3.2.5 / espace « Demandes & messages » (DEV-32)
   Le propriétaire voyait les demandes des vendeurs dispersées dans la console réseau,
   onglet par onglet. Ici : une seule liste, triée, avec la réponse à écrire sur place.
   - Source : owner_list_changes / owner_resolve_change (migration 016) et list_chat (021/022).
   - Aucune table nouvelle, aucune écriture en dehors de la réponse à une demande.
   - Si le réseau n'est pas relié, l'écran explique quoi faire au lieu de rester vide.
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
      '.p326-repform textarea{width:100%;font:inherit;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--sf);color:var(--ink)}',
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

  /* Une ligne par demande, avec la zone de réponse quand elle attend encore. */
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

    var liste = [];
    if (Rn.rpcNamed) {
      /* Lecture unique : les demandes, puis les messages de groupe pour l'aperçu. */
      Rn.rpcNamed('owner_list_changes', {}).then(function (rows) {
        window.__p326 = rows || [];
        var zone = document.getElementById('p326-liste');
        if (zone && S && S.view === 'p323-demandes') zone.innerHTML = listeHtml(window.__p326, filtre);
      }, function () { /* hors ligne : on garde l'affichage */ });
      liste = window.__p326 || [];
    }

    return '<div class="p323-hero"><div><p class="p323-eyebrow">Demandes & messages · N°1 ← N°2</p><h1>Ce que les vendeurs vous demandent</h1>' +
      '<p>Une seule liste, du plus urgent au plus ancien. Répondez ici : le vendeur voit la réponse dans son écran « Demandes & messages ».</p></div>' +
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
      card('Où sont les messages ?',
        '<p class="sub">Les conversations avec chaque vendeur vivent dans la console réseau, onglet « Messages » (canal privé + canal groupe).</p>' +
        '<button class="mini" data-p323="go" data-view="p323-reseau">Ouvrir la console réseau</button>');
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

  /* ---------- actions de l'écran ---------- */
  window.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p326]') : null;
    if (!b) return;
    var Rn = M.reseau; if (!Rn || !Rn.rpcNamed) return;
    var a = b.getAttribute('data-p326');
    ev.preventDefault();
    if (a === 'reload') { window.__p326 = null; M.render(); return; }
    if (a === 'filtre') { var S = M.X(); if (S) { S.demFiltre = b.getAttribute('data-k'); M.save(); M.render(); } return; }
    if (a === 'repondre') {
      var id = b.getAttribute('data-id'), dec = b.getAttribute('data-dec');
      var zone = document.getElementById('p326-rep-' + id);
      var rep = zone ? zone.value.trim() : '';
      Rn.rpcNamed('owner_resolve_change', { id: id, decision: dec, reponse: rep }).then(function () {
        M.toast(dec === 'refusee' ? 'Demande refusée — le vendeur est prévenu.' : 'Demande traitée — le vendeur reçoit votre réponse.');
        window.__p326 = null; M.render();
      }, function (e) { M.toast('Réponse non enregistrée : ' + (e && e.message ? e.message : 'réseau indisponible'), true); });
    }
  }, true);

  /* ---------- entrée de menu « 00 · Demandes » et bulle flottante ---------- */
  function installerMenu() {
    var m = document.getElementById('menu323');
    if (!m) { setTimeout(installerMenu, 400); return; }
    if (m.querySelector('[data-g="p323-demandes"]')) return;
    /* On se range dans le groupe 00 (Liaison), en tête : aucune numérotation à refaire. */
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

  /* Compteur : nombre de demandes à décider, rafraîchi sans gêner la lecture. */
  function majBulle(force) {
    var b = document.getElementById('p326-bulle'); if (!b) return;
    var Rn = M.reseau;
    var S = M.X ? M.X() : null;
    var connecte = Rn && Rn.connecte && Rn.connecte();
    b.style.display = (connecte && S && S.view !== 'p323-demandes' && S.view !== 'p323-connexion') ? 'flex' : 'none';
    if (!connecte || !Rn.rpcNamed || !force) return;
    Rn.rpcNamed('owner_list_changes', {}).then(function (rows) {
      var n = (rows || []).filter(function (x) { return x.statut === 'en_attente'; }).length;
      var s = b.querySelector('span'); if (s) { s.textContent = n > 99 ? '99+' : String(n); s.style.display = n ? 'flex' : 'none'; }
      b.title = n ? n + ' demande(s) à décider' : 'Demandes des vendeurs';
    }, function () { /* hors ligne */ });
  }
  setInterval(function () { if (!document.hidden) majBulle(true); }, 90000);
  setTimeout(function () { majBulle(true); }, 4000);
})();
