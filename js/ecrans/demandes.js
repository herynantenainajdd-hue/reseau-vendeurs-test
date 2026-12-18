/* ÉCRAN « Demandes & messages » — V3.2.5 / DEV-32
   Un seul endroit pour tout ce qui circule entre le vendeur et le centre :
   - les demandes de correction envoyées au propriétaire (change_requests) et leurs réponses ;
   - les messages de la conversation privée avec le propriétaire (chat).
   Aucune table nouvelle : uniquement les fonctions déjà présentes (016 et 021/022).
   Règle : si une lecture échoue, l'écran s'affiche quand même et le dit. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, CFG = R.config;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;

  if (!etat.f) etat.f = {};
  if (!etat.f.dem) etat.f.dem = 'tout';
  var dernierNbAttente = 0;

  /* ---------- feuille de style de l'écran ---------- */
  (function () {
    if (document.getElementById('dem-css')) return;
    var s = document.createElement('style'); s.id = 'dem-css';
    s.textContent = [
      '.dem-tete{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between}',
      '.dem-puce{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--bord,#dcdcd6);border-radius:999px;padding:5px 11px;font-size:.82em;background:var(--sf,#fff);cursor:pointer}',
      '.dem-puce.on{background:var(--ac,#0d6b4f);color:#fff;border-color:transparent}',
      '.dem-item{display:flex;gap:10px;justify-content:space-between;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--bord,#eee);flex-wrap:wrap}',
      '.dem-item:last-child{border-bottom:0}',
      '.dem-item b{font-size:.95em}',
      '.dem-item .sub{display:block;margin-top:3px;font-size:.8em;opacity:.75;white-space:pre-wrap}',
      '.dem-rep{margin-top:6px;padding:8px 10px;border-left:3px solid var(--ac,#0d6b4f);background:var(--sf2,#f6f7f6);border-radius:0 8px 8px 0;font-size:.86em}',
      '.dem-etat{font-size:.72em;padding:2px 8px;border-radius:999px;border:1px solid currentColor;white-space:nowrap}',
      '.dem-etat.att{color:#8a5a00}.dem-etat.ok{color:#1d6b45}.dem-etat.no{color:#a33}',
      '.dem-fil{max-height:340px;overflow:auto;padding:4px 2px}',
      '.dem-b{max-width:82%;padding:8px 10px;border-radius:12px;margin:5px 0;font-size:.9em;white-space:pre-wrap}',
      '.dem-b.moi{margin-left:auto;background:#d8f0e4}.dem-b.centre{margin-right:auto;background:#eef1f0}',
      '.dem-b small{display:block;font-size:.72em;opacity:.6;margin-top:3px}',
      '.dem-note{font-size:.78em;opacity:.65;margin-top:8px}'
    ].join('');
    document.head.appendChild(s);
  })();

  function dh(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  var SUJETS = [['prix', 'Un prix à corriger'], ['catalogue', 'Un produit, une photo, un code-barre'], ['profil', 'Mes informations personnelles'],
    ['entreprise', 'Les informations de l’entreprise'], ['autre', 'Autre demande']];
  var LIBELLE = { prix: 'Prix', catalogue: 'Catalogue', profil: 'Profil', entreprise: 'Entreprise', autre: 'Autre' };

  function etatDe(x) {
    if (x.statut === 'en_attente') return '<span class="dem-etat att">En attente du centre</span>';
    if (x.statut === 'traitee') return '<span class="dem-etat ok">Traitée</span>';
    return '<span class="dem-etat no">Refusée</span>';
  }

  function verifierQuota() {
    var S = window.SOCLE_FEDERATEUR;
    if (S && S.peutEnvoyerDemande) return S.peutEnvoyerDemande(dernierNbAttente);
    return { ok: dernierNbAttente < 5, raison: dernierNbAttente >= 5 ? 'Quota atteint (5 demandes en attente max).' : '' };
  }

  function carteDemandes(liste) {
    var filtre = etat.f.dem;
    var vues = liste.filter(function (x) {
      if (filtre === 'attente') return x.statut === 'en_attente';
      if (filtre === 'traitee') return x.statut !== 'en_attente';
      return true;
    });
    var attente = liste.filter(function (x) { return x.statut === 'en_attente'; }).length;
    dernierNbAttente = attente;
    var repondues = liste.length - attente;
    var q = verifierQuota();

    var puces = '<div class="dem-tete" style="margin:6px 0 4px">' +
      [['tout', 'Tout (' + liste.length + ')'], ['attente', 'En attente (' + attente + ')'], ['traitee', 'Répondues (' + repondues + ')']]
        .map(function (p) { return '<button class="dem-puce' + (filtre === p[0] ? ' on' : '') + '" data-act="dem-filtre" data-k="' + p[0] + '">' + h(p[1]) + '</button>'; }).join('') +
      '<button class="dem-puce" data-act="dem-nouvelle"' + (q.ok ? '' : ' disabled title="' + h(q.raison) + '"') + '>＋ Nouvelle demande</button></div>';

    var corps = vues.length ? vues.map(function (x) {
      return '<div class="dem-item"><div style="flex:1 1 240px"><b>' + h(LIBELLE[x.sujet] || x.sujet || 'Demande') + '</b> ' + etatDe(x) +
        '<span class="sub">' + h(x.message || '') + '</span>' +
        (x.reponse ? '<div class="dem-rep"><b>Réponse du centre</b><br>' + h(x.reponse) + (x.date_traitement ? '<br><small>' + h(dh(x.date_traitement)) + '</small>' : '') + '</div>' : '') +
        '<span class="sub">Envoyée le ' + h(dh(x.date) || '—') + '</span></div></div>';
    }).join('') : '<p class="muted petit">Aucune demande dans ce filtre. Une demande sert à faire corriger un prix, un produit, une photo ou vos informations.</p>';

    return '<section class="carte"><h2>✉️ Demandes au centre</h2>' +
      '<p class="petit muted">Vous ne modifiez pas les prix ni le catalogue : vous demandez, le propriétaire décide, la réponse arrive ici. Cinq demandes en attente au maximum.</p>' +
      (!q.ok ? '<div class="alerte">🔒 ' + h(q.raison) + '</div>' : '') +
      puces + corps +
      '<div class="dem-note">Le centre voit vos demandes dans le Logiciel N°1, onglet « Demandes ». Il peut aussi vous répondre par message.</div>' +
      '</section>';
  }

  function carteNouvelle() {
    return '<section class="carte" id="dem-form"><h2>＋ Nouvelle demande</h2>' +
      '<label style="display:block;margin-top:6px">Sujet<select id="dem-sujet" style="width:100%">' +
      SUJETS.map(function (s) { return '<option value="' + s[0] + '">' + h(s[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label style="display:block;margin-top:8px">Message (5 à 500 caractères)<textarea id="dem-msg" rows="3" maxlength="500" style="width:100%" placeholder="Expliquez ce qui doit être corrigé, avec la référence du produit."></textarea></label>' +
      '<button style="margin-top:8px" data-act="dem-envoyer">Envoyer au centre</button>' +
      '<button class="fant" style="margin-top:8px" data-act="dem-annuler">Fermer</button>' +
      '<p class="petit muted" style="margin-top:6px">Une demande partie sans réseau attend sur ce téléphone et part au retour de la connexion.</p></section>';
  }

  function carteMessages(rows) {
    var fil = (rows || []).slice(-40).map(function (m) {
      var moi = m.expediteur !== 'owner' && m.expediteur !== 'proprietaire';
      return '<div class="dem-b ' + (moi ? 'moi' : 'centre') + '">' + h(String(m.texte || '')) + '<small>' + (moi ? 'Vous' : 'Centre') + ' · ' + h(dh(m.date)) + '</small></div>';
    }).join('');
    return '<section class="carte"><h2>💬 Messages avec le propriétaire</h2>' +
      '<p class="petit muted">Conversation privée. Pour parler à toute l’équipe, utilisez le canal « Groupe » de la messagerie complète.</p>' +
      '<div class="dem-fil" id="dem-fil">' + (fil || '<p class="muted petit">Aucun message pour l\'instant. Écrivez le premier.</p>') + '</div>' +
      '<textarea id="dem-chat" rows="2" maxlength="2000" placeholder="Votre message…" style="width:100%;margin-top:8px"></textarea>' +
      '<div class="rang" style="margin-top:6px"><button data-act="dem-chat-envoyer">Envoyer</button>' +
      '<button class="sec" data-act="dem-groupe">Canal groupe</button>' +
      '<button class="sec" data-act="aller" data-vue="messages">Messagerie complète</button></div></section>';
  }

  VUES.demandes = function () {
    if (!CFG || CFG.mode !== 'supabase') {
      return '<section class="carte"><h2>✉️ Demandes & messages</h2>' +
        '<p class="petit">En mode démonstration, il n’y a personne en face : les demandes et les messages ont besoin du réseau du propriétaire.</p>' +
        '<button data-act="aller" data-vue="lien">Voir mon lien avec le centre</button></section>';
    }
    return Promise.all([
      U.appel('list_my_changes', {}).catch(function (e) { return { _erreur: e }; }),
      U.appel('list_chat', { groupe: false }).catch(function (e) { return { _erreur: e }; })
    ]).then(function (r) {
      var dem = r[0], chat = r[1];
      var liste = Array.isArray(dem) ? dem : [];
      var messages = Array.isArray(chat) ? chat : [];
      var tete = '<section class="carte"><div class="dem-tete"><div><h2 style="margin:0">✉️ Demandes & messages</h2>' +
        '<p class="petit muted" style="margin:4px 0 0">Tout ce qui vous relie au centre, sur un seul écran : vos demandes, leurs réponses, vos messages.</p></div>' +
        '<button class="sec petit-b" data-act="dem-actualiser">Actualiser</button></div>' +
        (!Array.isArray(dem) || !Array.isArray(chat) ? '<div class="alerte">⚠️ Une partie n’a pas pu être lue : ' + h(U.msg(dem._erreur || chat._erreur)) + '</div>' : '') +
        '</section>';
      marquerVu(liste, messages);
      return tete + carteDemandes(liste) + (etat.f.demForm ? carteNouvelle() : '') + carteMessages(messages);
    });
  };

  /* Le badge de la bulle se base sur ce repère, gardé sur ce téléphone. */
  function marquerVu(liste, messages) {
    try {
      var t = 0;
      (liste || []).forEach(function (x) { var d = new Date(x.date_traitement || x.date || 0).getTime(); if (d > t) t = d; });
      (messages || []).forEach(function (m) { var d = new Date(m.date || 0).getTime(); if (d > t) t = d; });
      if (t) localStorage.setItem('rv.dem.vu', String(t));
    } catch (e) { /* stockage indisponible : le badge reste à zéro */ }
  }

  ACTIONS['dem-filtre'] = function (el) { etat.f.dem = el.dataset.k; U.rendre(); };
  ACTIONS['dem-nouvelle'] = function () {
    var q = verifierQuota();
    if (!q.ok) return U.toast(q.raison, true);
    etat.f.demForm = true; U.rendre();
  };
  ACTIONS['dem-annuler'] = function () { etat.f.demForm = false; U.rendre(); };
  ACTIONS['dem-actualiser'] = function () { U.toast('Lecture du centre…', 'info'); U.rendre(); };
  ACTIONS['dem-groupe'] = function () { etat.f.chatGroupe = true; U.aller('messages'); };
  ACTIONS['dem-envoyer'] = function () {
    var q = verifierQuota();
    if (!q.ok) return U.toast(q.raison, true);
    var sujet = $('#dem-sujet') ? $('#dem-sujet').value : 'autre';
    var msg = $('#dem-msg') ? $('#dem-msg').value.trim() : '';
    if (msg.length < 5) return U.toast('Écrivez au moins quelques mots (5 caractères).', true);
    U.appel('request_change', { sujet: sujet, message: msg }).then(function () {
      etat.f.demForm = false;
      if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.diffuserEvenementSync) window.SOCLE_FEDERATEUR.diffuserEvenementSync('demande_envoyee');
      U.toast('Demande envoyée au centre.');
      U.rendre();
    }, function (e) { U.toast(U.msg(e), true); });
  };
  ACTIONS['dem-chat-envoyer'] = function () {
    var champ = $('#dem-chat'), texte = champ ? champ.value.trim() : '';
    if (!texte) return U.toast('Écrivez un message avant d’envoyer.', true);
    U.appel('send_chat', { texte: texte, groupe: false }).then(function () {
      if (champ) champ.value = '';
      if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.diffuserEvenementSync) window.SOCLE_FEDERATEUR.diffuserEvenementSync('message_envoye');
      U.rendre();
    }, function (e) { U.toast(U.msg(e), true); });
  };
})();
