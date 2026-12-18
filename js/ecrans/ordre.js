/* ORDRE — hiérarchie claire du Logiciel N°2 (V3.2.5 / DEV-32)
   Le vendeur se perdait : les écrans étaient rangés par version d'ajout, pas par travail.
   Ici, une seule liste, numérotée, du plus quotidien au plus rare :
     01 Pilotage · 02 Vendre · 03 Produits · 04 Clients · 05 Terrain · 06 Mon espace
   Aucune donnée, aucune règle métier : uniquement l'ordre et les libellés.
   Chargé après v324.js (qui ajoute ses écrans) pour que la liste soit complète. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui;
  if (!U || U.__ordreV2) return;
  U.__ordreV2 = true;

  var PLANTE = {
    accueil: ['Tableau de bord', '🏠'],
    demandes: ['Demandes & messages', '✉️'],
    lien: ['Mon lien avec le centre', '🔗'],
    ventes: ['Vendre · factures', '🛒'],
    devis: ['Devis', '📝'],
    rapports: ['Rapports', '📈'],
    catalogue: ['Catalogue & stock', '📦'],
    scanner: ['Scanner un produit', '📷'],
    clients: ['Clients & créances', '👥'],
    clientsplus: ['Segments & fusion', '🏷️'],
    terrain: ['Objectifs, caisse & tournée', '🎯'],
    compte: ['Compte & réglages', '👤'],
    messages: ['Messages', '💬'],
    monprofil: ['Mon profil', '🧑'],
    securite: ['Autorisations & appareils', '🔐'],
    reglages: ['Paramètres & préférences', '⚙️'],
    donnees: ['Mes données (exports, sauvegarde)', '💾'],
    application: ['Application & aide', 'ℹ️']
  };
  var CLE_TR = {
    accueil: 'tableauBord', demandes: 'demandes', lien: 'monLien',
    ventes: 'vendre', devis: 'devis', rapports: 'rapports',
    catalogue: 'stock', scanner: 'scanner', clients: 'clients',
    clientsplus: 'segments', terrain: 'terrain', compte: 'compte',
    messages: 'messages', monprofil: 'monProfil', securite: 'autorisations',
    reglages: 'reglages', donnees: 'donnees', application: 'application'
  };
  var GRP_TR = {
    '01 · Pilotage': 'grpPilotage', '02 · Vendre': 'grpVendre',
    '03 · Produits': 'grpProduits', '04 · Clients': 'grpClients',
    '05 · Terrain': 'grpTerrain', '06 · Mon espace': 'grpEspace'
  };
  function langueActive() {
    try {
      if (typeof document !== 'undefined' && document.documentElement) {
        var dl = document.documentElement.getAttribute('data-langue');
        if (dl) return dl;
      }
      if (R.prefs && R.prefs.appareil) return R.prefs.appareil().langue || 'fr';
    } catch (e) {}
    return 'fr';
  }
  function trN2(cle, def, lang) {
    var l = lang || langueActive();
    var S = window.SOCLE_FEDERATEUR;
    return (S && typeof S.tr === 'function') ? (S.tr(cle, l) || def) : def;
  }

  var ORDRE = [
    ['01 · Pilotage', ['accueil', 'demandes', 'lien']],
    ['02 · Vendre', ['ventes', 'devis', 'rapports']],
    ['03 · Produits', ['catalogue', 'scanner']],
    ['04 · Clients', ['clients', 'clientsplus']],
    ['05 · Terrain', ['terrain']],
    ['06 · Mon espace', ['messages', 'monprofil', 'securite', 'reglages', 'donnees', 'application']]
  ];

  /* La liste finale : une seule source de vérité, sans doublon. */
  U.GROUPES = ORDRE.map(function (g) {
    return {
      titre: g[0],
      items: g[1].filter(function (k) { return PLANTE[k]; }).map(function (k) { return [k, PLANTE[k][0], PLANTE[k][1]]; })
    };
  });
  Object.keys(PLANTE).forEach(function (k) { U.TITRES[k] = PLANTE[k][0]; });

  U.appliquerLangue = function (lang) {
    var l = lang || langueActive();
    U.GROUPES = ORDRE.map(function (g) {
      var gt = GRP_TR[g[0]] ? trN2(GRP_TR[g[0]], g[0], l) : g[0];
      return {
        titre: gt,
        items: g[1].filter(function (k) { return PLANTE[k]; }).map(function (k) {
          var lib = CLE_TR[k] ? trN2(CLE_TR[k], PLANTE[k][0], l) : PLANTE[k][0];
          return [k, lib, PLANTE[k][1]];
        })
      };
    });
    Object.keys(PLANTE).forEach(function (k) {
      U.TITRES[k] = CLE_TR[k] ? trN2(CLE_TR[k], PLANTE[k][0], l) : PLANTE[k][0];
    });
    if (typeof document !== 'undefined') {
      var navBas = document.getElementById('nav-bas');
      if (navBas) {
        var basCles = { accueil: 'accueil', ventes: 'vendre', demandes: 'demandes', catalogue: 'stock', plus: 'plus' };
        navBas.querySelectorAll('button[data-nav]').forEach(function (btn) {
          var k = btn.getAttribute('data-nav');
          var lbl = btn.querySelector('.lbl, span:last-child');
          if (lbl && basCles[k]) lbl.textContent = trN2(basCles[k], lbl.textContent, l);
        });
      }
      var bRaf = document.getElementById('b-rafraichir');
      if (bRaf) bRaf.title = trN2('actualiser', 'Actualiser', l);
      if (typeof U.rendreMenu === 'function') U.rendreMenu();
    }
  };
  if (langueActive() !== 'fr') U.appliquerLangue(langueActive());

  /* « Mon espace » : mêmes entrées, mais numérotées et dans l'ordre du menu. */
  U.ouvrirPlus = function () {
    var blocs = [
      ['Pilotage', [['demandes', '✉️'], ['lien', '🔗']]],
      ['Mon compte', [['monprofil', '🧑'], ['reglages', '⚙️'], ['securite', '🔐']]],
      ['Outils', [['rapports', '📈'], ['devis', '📝'], ['donnees', '💾'], ['application', 'ℹ️']]]
    ];
    var U2 = R.ui;
    var lAct = langueActive();
    document.getElementById('feuille-contenu').innerHTML = '<h3>' + U2.h(trN2('grpEspace', 'Mon espace', lAct).replace(/^\d+\s*·\s*/, '')) + '</h3>' + blocs.map(function (b) {
      return '<div class="grp">' + b[0] + '</div>' + b[1].map(function (m) {
        return '<button class="menu" data-act="aller" data-vue="' + m[0] + '"><span>' + m[1] + '</span>' + U2.h(U2.TITRES[m[0]] || PLANTE[m[0]][0]) + '</button>';
      }).join('');
    }).join('') +
      '<button class="menu" data-act="verrouiller"><span>🔒</span>' + U2.h(trN2('verrouiller', 'Verrouiller', lAct)) + '</button>' +
      '<button class="menu" data-act="deconnecter"><span>↩️</span>' + U2.h(trN2('deconnecter', 'Se déconnecter', lAct)) + '</button>' +
      '<button class="fant" style="width:100%;margin-top:10px" data-act="fermer-feuille">' + U2.h(trN2('fermer', 'Fermer', lAct)) + '</button>';
    document.getElementById('feuille').classList.remove('cache');
  };

  /* ---------- touche personnelle : un conseil utile par jour, sans réseau ---------- */
  var CONSEILS = [
    'Vendez toujours avec le prix affiché : s’il vous paraît faux, envoyez une demande de prix, ne le changez pas.',
    'Une vente saisie sans réseau reste sur le téléphone et part toute seule au retour de la connexion : ne la saisissez pas deux fois.',
    'Le code-barre d’une variante se scanne : plus vite qu’une recherche, et sans erreur de saisie.',
    'Chaque soir, ouvrez « Ma caisse » et fermez la journée : le centre voit alors exactement ce que vous avez encaissé.',
    'Un client qui paie plus tard se note dans « Clients & créances » : vous n’aurez plus à vous en souvenir.',
    'Avant de promettre un produit, regardez le stock disponible : il vient du centre, pas du hasard.',
    'Une demande de correction bien écrite (produit + ce qui cloche) reçoit une réponse bien plus vite.',
    'Recharger deux fois la page après une mise à jour : la première installe, la seconde affiche la bonne version.'
  ];
  if (U.VUES && U.VUES.accueil && !U.VUES.accueil.__conseil) {
    var base = U.VUES.accueil;
    var enveloppe = function () {
      var r = base.apply(this, arguments);
      var carte = function (html) {
        var j = new Date(); var i = (j.getFullYear() * 372 + j.getMonth() * 31 + j.getDate()) % CONSEILS.length;
        return html + '<section class="carte"><h2>🌿 Le conseil du jour</h2><p style="margin:2px 0 0">' + U.h(CONSEILS[i]) + '</p>' +
          '<p class="petit muted" style="margin:6px 0 0">Un conseil par jour, tiré de l’usage réel du réseau. Rien à installer.</p></section>';
      };
      return (r && typeof r.then === 'function') ? r.then(carte) : carte(r);
    };
    enveloppe.__conseil = true;
    U.VUES.accueil = enveloppe;
  }
})();
