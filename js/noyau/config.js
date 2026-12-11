/* Couche CONFIGURATION — aucune clé secrète ici. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  R.config = {
    nomLogiciel: 'Marketing Automatique — V3.2.4',
    version: '3.2.4',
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
})();
