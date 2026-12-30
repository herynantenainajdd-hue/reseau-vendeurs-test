function __nettoyerNomReseauTest(s){return String(s||'').replace(/r[eé]seau\s+vendeurs?\s*[–—-]?\s*test\s*[·•–—-]?\s*/gi,'').replace(/\s*[–—-]\s*test\b/gi,'').replace(/^[\s·•–—-]+|[\s·•–—-]+$/g,'').trim();}
/* ÉCRAN « Mon lien avec le centre » — V3.2.5 (DEV-31)
   But : rendre visible, sur un seul écran, ce qui circule entre le Logiciel N°1
   (le centre) et ce téléphone. Aucune donnée nouvelle : uniquement de la lecture.
   - Ce que le centre m'envoie : catalogue, mon palier de prix, mon compte, mon entreprise.
   - Ce que j'envoie au centre : ventes en attente, demandes, messages.
   - Ce que le centre m'a répondu : dernières réponses et derniers messages.
   - Restrictions & verrous actifs + Règles d'or du terrain.
   Règle : si une lecture échoue, l'écran continue et le dit ; jamais d'écran blanc. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, h = U.h, $ = U.$, CFG = R.config;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;

  /* Petite feuille de style propre à l'écran : deux colonnes qui redeviennent une sur téléphone. */
  (function style() {
    if (document.getElementById('lien-css')) return;
    var s = document.createElement('style'); s.id = 'lien-css';
    s.textContent = [
      '.lien-tete{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}',
      '.lien-flux{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:stretch;margin:10px 0}',
      '.lien-boite{border:1px solid var(--bord,#dcdcd6);border-radius:12px;padding:10px 12px;background:var(--sf,#fff)}',
      '.lien-boite b{display:block;font-size:.95em}',
      '.lien-boite span{display:block;font-size:.78em;opacity:.75;margin-top:3px}',
      '.lien-fleche{display:flex;align-items:center;justify-content:center;font-size:1.4em;opacity:.6}',
      '.lien-duo{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '@media(max-width:680px){.lien-flux{grid-template-columns:1fr}.lien-fleche{transform:rotate(90deg);padding:2px 0}.lien-duo{grid-template-columns:1fr}}',
      '.lien-etape{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--bord,#eee)}',
      '.lien-etape i{flex:0 0 22px;height:22px;border-radius:50%;background:var(--ac,#0d6b4f);color:#fff;font-style:normal;font-size:.75em;display:flex;align-items:center;justify-content:center}',
      '.lien-etape:last-child{border-bottom:0}',
      '.lien-taches-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:8px}',
      '.lien-tache-btn{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:10px;border:1px solid var(--bord,#dcdcd6);border-radius:10px;background:var(--sf,#fff);cursor:pointer;text-align:left}',
      '.lien-tache-btn small{opacity:.72;font-size:.78em}'
    ].join('');
    document.head.appendChild(s);
  })();

  function dh(iso) {
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function ligne(lib, val, cls) {
    return '<div class="ligne"><span>' + h(lib) + '</span><b class="' + (cls || '') + '">' + (val == null || val === '' ? '—' : val) + '</b></div>';
  }
  function carte(titre, corps, sous) {
    return '<section class="carte"><h2>' + titre + '</h2>' + (sous ? '<p class="petit muted">' + sous + '</p>' : '') + corps + '</section>';
  }
  function pastille(ok, txt) {
    return '<span class="badge ' + (ok ? 'b-payee' : 'b-attente') + '">' + h(txt) + '</span>';
  }

  /* Ce que le centre a publié, vu d'ici : nombre de produits, variantes, ruptures. */
  function resumeCatalogue(cat) {
    if (!cat) return { produits: null, variantes: 0, dispo: 0, rupture: 0 };
    var v = 0, dispo = 0, rupture = 0;
    (cat || []).forEach(function (p) {
      (p.variantes || []).forEach(function (x) {
        v++;
        if (!x.is_service) {
          if (Number(x.stock_disponible || 0) > 0) dispo++;
          else rupture++;
        }
      });
    });
    return { produits: (cat || []).length, variantes: v, dispo: dispo, rupture: rupture };
  }

  VUES.lien = function () {
    var c = etat.compte || {};
    var S = window.SOCLE_FEDERATEUR;
    var cloud = CFG.mode === 'supabase';
    var file = R.file && R.file.etat ? R.file.etat() : { en_attente: 0, en_echec: 0, etat: 'a_jour' };
    var cache = R.file && R.file.lireCache ? R.file.lireCache(c.id) : null;

    return Promise.all([
      U.appel('get_my_permissions').catch(function () { return null; }),
      U.chargerCatalogue().catch(function () { return null; }),
      U.appel('list_my_changes').catch(function () { return []; }),
      U.appel('list_chat', { groupe: false }).catch(function () { return []; }),
      /* Le serveur annonce lui-même son schéma : c'est ce qui permet de dire
         « à jour » ou « migration 030 à exécuter » sans deviner. */
      U.appel('get_sync_contract').catch(function (e) { return { _erreur: e }; })
    ]).then(function (r) {
      var perm = r[0] || {}, cat = r[1], chg = r[2] || [], chat = r[3] || [];
      var contrat = r[4] || {};
      var schema = contrat && contrat.schema ? String(contrat.schema) : '';
      var serveurAJour = schema && schema >= '030';
      var alerteServeur = (contrat && contrat._erreur)
        ? '<div class="alerte">⚠️ ' + h(U.msg(contrat._erreur)) + '<br><span class="petit">Tant que la migration 030 n\'est pas exécutée, la caisse, les frais, la tournée et l\'objectif resteront fermés.</span></div>'
        : (!serveurAJour ? '<div class="alerte">⚠️ Serveur en schéma ' + h(schema || 'inconnu') + ' : la migration 030 est à exécuter côté propriétaire.</div>' : '');
      var res = resumeCatalogue(cat);
      var enAttente = chg.filter(function (x) { return x.statut === 'en_attente'; });
      var repondues = chg.filter(function (x) { return x.statut !== 'en_attente'; });
      var derniers = (chat || []).slice(-3).reverse();
      var fen = (S && S.etatFenetreSync) ? S.etatFenetreSync() : { active: true, libelle: 'Fenêtre active (06h–18h)' };
      var fr = (S && S.verifierFraicheurSync) ? S.verifierFraicheurSync(cache ? cache.date : null) : { ok: true, libelle: '—' };
      var horlogeKo = R.file && R.file.horlogeDecalee ? R.file.horlogeDecalee() : false;
      var profApp = (S && S.detecterProfilAppareil) ? S.detecterProfilAppareil() : { libelle: 'Standard' };
      var jn = (S && S.verifierModeJourNuit) ? S.verifierModeJourNuit() : { coherent: true, libelle: '☀️ Mode Jour' };

      /* --- En-tête : où suis-je, dans quel mode, à quand remonte la dernière lecture --- */
      var tete = '<section class="carte"><div class="lien-tete"><div><h2 style="margin:0">🔗 Mon lien avec le centre</h2>' +
        '<p class="petit muted" style="margin:4px 0 0">Un seul écran pour voir ce que le centre vous envoie et ce que vous lui renvoyez.</p></div>' +
        '<div class="rang"><button class="sec petit-b" data-act="lien-actualiser">Actualiser</button><button class="sec petit-b" data-act="lien-maj-pwa">Forcer mise à jour</button></div></div>' +
        '<div class="lien-flux">' +
        '<div class="lien-boite"><b>🏢 Le centre</b><span>Logiciel N°1 — fixe les prix, publie le catalogue, décide</span></div>' +
        '<div class="lien-fleche">⇄</div>' +
        '<div class="lien-boite"><b>📱 Vous — Vendeur N°' + h(c.seller_no || '?') + '</b><span>Logiciel N°2 — vend, encaisse, demande</span></div>' +
        '</div>' +
        ligne('Mode', cloud ? pastille(navigator.onLine !== false, navigator.onLine !== false ? 'Connecté au centre' : 'Hors ligne — les opérations attendent') : pastille(false, 'Démonstration (aucun échange réel)')) +
        ligne('Plage de synchronisation', pastille(fen.active, fen.libelle)) +
        ligne('Fraîcheur du cache', pastille(fr.ok, fr.libelle)) +
        ligne('Horloge appareil', horlogeKo ? pastille(false, 'Décalage détecté (> 5 min)') : pastille(true, 'Synchronisée ✓')) +
        ligne('Appareil détecté', h(profApp.libelle)) +
        ligne('Affichage Jour / Nuit', pastille(jn.coherent, jn.libelle)) +
        ligne('Empreinte socle', h((S && S.empreinte) || '—')) +
        ligne('Compte', h(c.nom_affichage || '—') + (c.seller_no ? ' · N°' + h(c.seller_no) : '')) +
        ligne('Paliers de prix autorisés', perm.paliers_autorises && perm.paliers_autorises.length ? 'P' + perm.paliers_autorises.join(' · P') : '—') +
        ligne('Dernière lecture du catalogue', cache ? dh(cache.date) : '—') +
        ligne('Serveur', schema ? (serveurAJour ? pastille(true, 'schéma ' + schema + ' · version ' + (contrat.version || '—') + ' ✓') : pastille(false, 'schéma ' + schema + ' — mise à jour 030 requise')) : pastille(false, 'contrat illisible')) +
        '</section>' + alerteServeur;

      /* --- Sens 1 : ce que le centre envoie --- */
      var modules = (perm.modules || []);
      var actifs = modules.filter(function (m) { return m.actif; });
      var sens1 = carte('⬅️ Ce que le centre m’envoie',
        ligne('Produits publiés', res.produits == null ? '—' : res.produits + ' produit(s) · ' + res.variantes + ' variante(s)') +
        ligne('Disponibles à la vente', res.produits == null ? '—' : res.dispo + ' en stock' + (res.rupture ? ' · ' + res.rupture + ' en rupture' : '')) +
        ligne('Mon palier', perm.paliers_autorises && perm.paliers_autorises.length ? 'P' + perm.paliers_autorises.join(' / P') : '—') +
        ligne('Modules ouverts', modules.length ? actifs.length + ' / ' + modules.length + ' activé(s)' : '—') +
        ligne('Entreprise', h(__nettoyerNomReseauTest(perm.entreprise && perm.entreprise.nom) || '—')) +
        '<p class="petit muted">Ces informations viennent du centre. Vous ne les modifiez pas ici : vous pouvez seulement demander une correction.</p>' +
        '<div class="rang"><button class="sec petit-b" data-act="aller" data-vue="catalogue">Voir le catalogue</button>' +
        '<button class="sec petit-b" data-act="lien-purger-cache">Rafraîchir stock navigateur</button><button class="sec petit-b" data-act="aller" data-vue="securite">Mes droits et appareils</button></div>',
        'Publié par le propriétaire, reçu sur ce téléphone.');

      /* --- Sens 2 : ce que vous renvoyez --- */
      var etatFile = { a_jour: ['ok', 'À jour'], en_retard: ['ko', 'En attente d’envoi'], a_verifier: ['ko', 'À vérifier'] }[file.etat] || ['', file.etat];
      var maxDem = (S && S.limites && S.limites.maxDemandesEnAttente) ? S.limites.maxDemandesEnAttente : 5;
      var sens2 = carte('➡️ Ce que j’envoie au centre',
        ligne('Ventes et paiements en attente', file.en_attente + (file.en_attente ? ' opération(s)' : ' — rien en attente'), file.en_attente ? 'ko' : 'ok') +
        ligne('Opérations en échec', file.en_echec, file.en_echec ? 'ko' : '') +
        ligne('Conflits de stock à arbitrer', file.en_conflit || 0, (file.en_conflit || 0) ? 'ko' : 'ok') +
        ligne('Demandes en attente de décision', enAttente.length + ' / ' + maxDem + ' max') +
        ligne('État de la synchronisation', '<span class="' + etatFile[0] + '">' + h(etatFile[1]) + '</span>') +
        '<p class="petit muted">Une vente saisie sans réseau reste ici, en attente. Elle part une seule fois au retour du réseau, et n’est jamais comptée deux fois.</p>' +
        '<div class="rang"><button class="sec petit-b" data-act="lien-envoyer"' + (file.en_attente ? '' : ' disabled') + '>Envoyer maintenant</button>' +
        ((file.en_conflit || 0) ? '<button class="mini" data-act="aller" data-vue="demandes">Signaler au centre</button>' : '') +
        '<button class="sec petit-b" data-act="aller" data-vue="securite">Voir la synchronisation</button></div>',
        'Ce que ce téléphone a produit et qui doit remonter.');

      /* --- Retour : réponses du centre --- */
      var corpsRep = (enAttente.concat(repondues)).slice(0, 5).map(function (x) {
        return '<div class="ligne"><span><b>' + h(x.sujet || 'Demande') + '</b><br><span class="petit muted">' + h(x.message || '') +
          (x.reponse ? '<br>Réponse du centre : ' + h(x.reponse) : '') + '</span></span>' +
          pastille(x.statut !== 'en_attente', x.statut === 'traitee' ? 'Traitée' : x.statut === 'en_attente' ? 'En attente' : 'Refusée') + '</div>';
      }).join('');
      var corpsMsg = derniers.length ? derniers.map(function (m) {
        return '<div class="ligne"><span><b>' + (m.expediteur === 'owner' || m.expediteur === 'proprietaire' ? 'Propriétaire' : 'Vous') + '</b> <span class="petit muted">' + dh(m.date) + '</span><br><span class="petit">' + h(String(m.texte || '').slice(0, 160)) + '</span></span></div>';
      }).join('') : '<p class="petit muted">Aucun message pour l’instant.</p>';

      var sens3 = carte('↩️ Ce que le centre m’a répondu',
        (corpsRep || '<p class="petit muted">Aucune demande envoyée pour l’instant.</p>') +
        '<h4 style="margin:12px 0 4px">Derniers messages</h4>' + corpsMsg +
        '<div class="rang"><button class="sec petit-b" data-act="aller" data-vue="messages">Ouvrir la messagerie</button>' +
        '<button class="sec petit-b" data-act="aller" data-vue="securite">Demander une correction</button></div>',
        'Les décisions et les réponses arrivent ici.');

      /* --- Mode d'emploi en 4 étapes : la réponse à « je suis perdu(e) » --- */
      var explication = carte('🧭 Comment le travail circule, en 4 étapes',
        '<div class="lien-etape"><i>1</i><div><b>Le centre publie.</b><br><span class="petit muted">Prix, catalogue, stock et droits. Vous les recevez sur ce téléphone.</span></div></div>' +
        '<div class="lien-etape"><i>2</i><div><b>Vous vendez.</b><br><span class="petit muted">Le prix affiché est celui du centre. Vous ne pouvez pas le changer, et c’est voulu.</span></div></div>' +
        '<div class="lien-etape"><i>3</i><div><b>La vente remonte.</b><br><span class="petit muted">Elle part au centre, qui l’enregistre une seule fois et confirme le numéro de facture.</span></div></div>' +
        '<div class="lien-etape"><i>4</i><div><b>Le centre décide.</b><br><span class="petit muted">Annulation, retour, correction : vous demandez, le propriétaire répond, la réponse apparaît ici.</span></div></div>',
        'Le même schéma est affiché dans le Logiciel N°1, onglet « Liaison ».');

      var verrous = (S && S.restrictions)
        ? carte('🔒 Restrictions & verrous actifs',
            S.restrictions.map(function (vr) {
              return '<p class="petit" style="margin:6px 0"><b>' + h(vr.id) + ' · ' + h(vr.titre) + ' :</b> ' + h(vr.regle) + '</p>';
            }).join(''),
            'Protections automatiques du terrain.')
        : '';

      var regles = (S && S.reglesOr)
        ? carte('🛡️ Règles d’or du terrain',
            S.reglesOr.map(function (r) {
              return '<p class="petit" style="margin:6px 0"><b>' + h(r.id) + ' · ' + h(r.titre) + ' :</b> ' + h(r.regle) + '</p>';
            }).join(''),
            'Socle fédérateur V' + h(S.version))
        : '';
            var tachesN2 = carte('⚡ Accès rapide — une carte par tâche',
        '<div class="lien-taches-grid">' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="ventes"><b>🛒 Vendre</b><small>Factures & encaissements</small></button>' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="catalogue"><b>📦 Stock & Prix</b><small>Catalogue publié</small></button>' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="clients"><b>👥 Clients</b><small>Fiches & créances</small></button>' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="demandes"><b>✉️ Demandes</b><small>Corrections & messages</small></button>' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="terrain"><b>🎯 Terrain</b><small>Caisse, frais & tournée</small></button>' +
        '<button class="lien-tache-btn" data-act="aller" data-vue="securite"><b>🔐 Sécurité</b><small>Droits, appareils & sync</small></button>' +
        '<a class="lien-tache-btn" href="./boutique/index.html" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><b>🛍️ Boutique N°3</b><small>Stock &amp; vente en ligne Google</small></a>' +
        '<a class="lien-tache-btn" href="./livreur/index.html" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><b>🚚 Livreur N°4</b><small>Vérification 50/50 &amp; livraisons</small></a>' +
        '</div>',
        'Ordre clair et adapté à votre appareil.');

      return tete + tachesN2 + sens1 + sens2 + sens3 + explication + verrous + regles;
    });
  };

  ACTIONS['lien-maj-pwa'] = function () {
    U.toast('Vérification de mise à jour…', 'info');
    if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.forcerMiseAJourPWA) window.SOCLE_FEDERATEUR.forcerMiseAJourPWA();
    else window.location.reload();
  };
  ACTIONS['lien-purger-cache'] = function () {
    var n = (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.purgerCacheCatalogueNavigateur) ? window.SOCLE_FEDERATEUR.purgerCacheCatalogueNavigateur() : 0;
    U.toast('Cache catalogue navigateur vidé (' + n + ') — rechargement depuis le centre…');
    U.rendre();
  };
  if (window.SOCLE_FEDERATEUR && window.SOCLE_FEDERATEUR.surEvenementSync && !window.__lienSyncEcoute) {
    window.__lienSyncEcoute = true;
    window.SOCLE_FEDERATEUR.surEvenementSync(function () {
      if (etat && etat.vue === 'lien') U.rendre();
    });
  }
  ACTIONS['lien-actualiser'] = function () {
    U.toast('Lecture du centre…', 'info');
    U.rendre();
  };
  ACTIONS['lien-envoyer'] = function () {
    if (!U.traiterFile) return U.toast('Envoi indisponible sur cet appareil.', true);
    U.traiterFile(true).then(function (x) {
      U.toast(x.envoyees + ' envoyée(s)' + (x.reportees ? ', ' + x.reportees + ' reportée(s)' : '') + (x.echecs ? ', ' + x.echecs + ' en échec' : '') + '.');
      U.rendre();
    }, function (e) { U.toast(U.msg(e), true); });
  };
})();
