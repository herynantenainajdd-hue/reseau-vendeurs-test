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
    reglages: ['Préférences', '⚙️'],
    donnees: ['Mes données (exports, sauvegarde)', '💾'],
    application: ['Application & aide', 'ℹ️']
  };
  var ORDRE = [
    ['01 · Pilotage', ['accueil', 'demandes', 'lien']],
    ['02 · Vendre', ['ventes', 'devis', 'rapports']],
    ['03 · Produits', ['catalogue', 'scanner']],
    ['04 · Clients', ['clients', 'clientsplus']],
    ['05 · Terrain', ['terrain']],
    ['06 · Mon espace', ['compte', 'messages', 'monprofil', 'securite', 'reglages', 'donnees', 'application']]
  ];

  /* La liste finale : une seule source de vérité, sans doublon. */
  U.GROUPES = ORDRE.map(function (g) {
    return {
      titre: g[0],
      items: g[1].filter(function (k) { return PLANTE[k]; }).map(function (k) { return [k, PLANTE[k][0], PLANTE[k][1]]; })
    };
  });
  Object.keys(PLANTE).forEach(function (k) { U.TITRES[k] = PLANTE[k][0]; });

  /* « Mon espace » : mêmes entrées, mais numérotées et dans l'ordre du menu. */
  U.ouvrirPlus = function () {
    var blocs = [
      ['Pilotage', [['demandes', '✉️'], ['lien', '🔗']]],
      ['Mon compte', [['monprofil', '🧑'], ['compte', '👤'], ['reglages', '⚙️'], ['securite', '🔐']]],
      ['Outils', [['rapports', '📈'], ['devis', '📝'], ['donnees', '💾'], ['application', 'ℹ️']]]
    ];
    var U2 = R.ui;
    document.getElementById('feuille-contenu').innerHTML = '<h3>Mon espace</h3>' + blocs.map(function (b) {
      return '<div class="grp">' + b[0] + '</div>' + b[1].map(function (m) {
        return '<button class="menu" data-act="aller" data-vue="' + m[0] + '"><span>' + m[1] + '</span>' + U2.h(PLANTE[m[0]][0]) + '</button>';
      }).join('');
    }).join('') +
      '<button class="menu" data-act="verrouiller"><span>🔒</span>Verrouiller</button>' +
      '<button class="menu" data-act="deconnecter"><span>↩️</span>Se déconnecter</button>' +
      '<button class="fant" style="width:100%;margin-top:10px" data-act="fermer-feuille">Fermer</button>';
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
