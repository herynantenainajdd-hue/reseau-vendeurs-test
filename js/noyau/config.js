/* Couche CONFIGURATION — aucune clé secrète ici. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  R.config = {
    nomLogiciel: 'Marketing Automatique — V3.2.5',
    version: '3.2.5',
    /* 'demo-local' = stockage FICTIF dans ce navigateur. Un futur mode 'supabase'
       remplacera uniquement la couche stockage/api, pas l'interface ni les calculs. */
    mode: 'demo-local',
    /* Mode connecté : renseigné dans js/config-locale.js (jamais de clé secrète : seulement l'URL et la clé PUBLIQUE « publishable »). */
    supabase: { url: '', clePublique: '', espaceId: '' },
    /* Contrat d'échange avec le Logiciel N°1 : une différence bloque la synchronisation avec un message clair (voir synchro.js). */
    syncContract: '3.2',
    deviseTravail: 'MGA',
    devises: ['MGA', 'EUR', 'USD', 'CNY'],
    modesPaiement: ['Espèces', 'Mobile Money'],
    pbkdf2Iterations: 210000,
    pinLongueur: 6,
    pinEssaisMax: 5,
    pinVerrouBaseSec: 30,
    pinVerrouMaxSec: 900,
    sessionDureeMin: 480,
    verrouillageInactiviteSec: 180,
    maxLignesParVente: 50,
    maxQuantite: 100000
  };

  /* ------------------------------------------------------------------
     RÉSEAU OFFICIEL — adresse du projet et clé PUBLIQUE (publishable).
     Cette clé est faite pour vivre dans une page web : elle ne donne accès
     qu'à ce que les règles de la base autorisent (RLS). Aucune clé secrète
     n'est jamais présente ici. Conséquence : l'application déployée est
     connectée dès l'ouverture, elle ne reste plus en démonstration.
     Un autre réseau peut être enregistré sur l'appareil (voir plus bas),
     et il est prioritaire sur ces valeurs.
     ------------------------------------------------------------------ */
  var _sf = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.reseauOfficiel) || {};
  var RESEAU_PAR_DEFAUT = {
    url: _sf.url || 'https://dyjnkmpqxmcdelhgtllx.supabase.co',
    cle: _sf.clePublique || 'sb_publishable_g5oBiucWle7hdUB3_SJUlw_fVgpricu'
  };

  /* Mode démonstration explicite : rv.demo = '1' (bouton « Essayer sans réseau »).
     Sans ce drapeau, l'application démarre connectée au réseau officiel. */
  var DEMO = false;
  try { DEMO = window.localStorage.getItem('rv.demo') === '1'; } catch (e) { }

  /* ------------------------------------------------------------------
     Connexion enregistrée depuis l'écran de connexion (bouton
     « Connecter cet appareil au réseau »). Aucune clé secrète ici :
     seulement l'adresse du projet et la clé PUBLIQUE.
     Ce réglage est prioritaire sur js/config-locale.js, pour qu'un
     téléphone puisse rejoindre le réseau sans modifier de fichier.
     ------------------------------------------------------------------ */
  if (DEMO) {
    R.config.mode = 'demo-local';
  } else {
    var reseau = null;
    try {
      var brut = window.localStorage.getItem('rv.reseau');
      if (brut) {
        var c = JSON.parse(brut);
        if (c && typeof c.url === 'string' && /^https:\/\//i.test(c.url)) reseau = c;
      }
    } catch (e) { /* stockage indisponible : on utilise le réseau officiel */ }
    if (!reseau) reseau = RESEAU_PAR_DEFAUT;
    R.config.mode = 'supabase';
    R.config.supabase = {
      url: String(reseau.url).replace(/\/+$/, ''),
      clePublique: String(reseau.cle || reseau.clePublique || ''),
      espaceId: String(reseau.espaceId || '')
    };
  }
  /* Renseigné pour les écrans : d'où vient la configuration ? */
  R.config.reseauOfficiel = { url: RESEAU_PAR_DEFAUT.url, cle: RESEAU_PAR_DEFAUT.cle };
})();
