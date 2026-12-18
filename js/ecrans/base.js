/* ÉCRANS — socle commun : état, aides, boîtes de dialogue, navigation par groupes de menu, historique.
   Chaque groupe de menu a son fichier : accueil.js, catalogue.js, ventes.js, clients.js, compte.js.
   L'interface n'accède aux données QUE par R.api.appeler(...) ; les montants affichés sont un aperçu, le serveur fait foi. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {}), O = R.outils, CFG = R.config, api = R.api, h = O.echap, mga = O.mga;
  var U = (R.ui = R.ui || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };

  U.DEV = /[?&]dev=1/.test(location.search);
  U.VUES = {}; U.ACTIONS = {}; U.INPUTS = {}; U.CHANGES = {}; U.SUR_ALLER = {};
  U.$ = $; U.h = h; U.mga = mga;
  var etat = (U.etat = { token: null, compte: null, vue: 'accueil', param: null, cat: null, index: {}, clients: null, params: null, panier: null, conf: null, enCours: false, verrou: false,
    activite: Date.now(), n: 0, form: null, pin: null, prefs: null, hist: 0, limite: {}, modale: null, retour: null, defiler: null, imprimerApres: false,
    f: { cat: 'Tout', q: '', vueCat: 'fiches', dispo: false, per: 'mois', statut: 'tous', pPer: 'tout', pMode: 'tous', qC: '', qV: '', onglet: 'profil', ouverts: {} } });

  /* ---------- aides ---------- */
  U.num = function (s) { var x = Number(String(s == null ? '' : s).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : NaN; };
  U.vibrer = function () { try { if (etat.prefs && etat.prefs.vibration && navigator.vibrate) navigator.vibrate(18); } catch (x) { /* non pris en charge */ } };
  U.toast = function (msg, type) {
    var t = $('#toast'), e = type === true || type === 'err'; t.textContent = msg; t.className = e ? 'err' : (type === 'info' ? 'info' : '');
    clearTimeout(U.toast.t); U.toast.t = setTimeout(function () { t.className = 'cache'; }, e ? 5200 : 2800); if (!e && type !== 'info') U.vibrer();
  };
  U.squelette = function () { return '<span class="squelette"></span><span class="squelette"></span><span class="squelette court"></span>'; };
  /* Boîte de confirmation (remplace confirm()) : retourne une promesse vraie/faux. */
  U.confirmer = function (o) {
    return new Promise(function (res) {
      $('#modale-contenu').innerHTML = '<h3>' + h(o.titre) + '</h3><div class="petit">' + (o.html || h(o.texte || '')) + '</div>' + (o.champs || '') + '<div class="rang"><button class="fant" data-act="modale-non">' + h(o.non || 'Annuler') + '</button><button class="' + (o.danger ? 'danger' : '') + '" data-act="modale-oui">' + h(o.oui || 'Confirmer') + '</button></div>';
      $('#modale').classList.remove('cache');
      etat.modale = function (v) { $('#modale').classList.add('cache'); etat.modale = null; res(v); };
      var b = $('#modale input, #modale select') || $('#modale [data-act=modale-oui]'); if (b) b.focus();
    });
  };
  U.msg = function (e) { return e && e.message ? e.message : 'Une erreur est survenue.'; };
  U.badge = function (code, lib, retard) { return '<span class="badge b-' + code + '">' + h(lib) + '</span>' + (retard ? ' <span class="badge b-retard">En retard</span>' : ''); };
  U.vide = function (t) { return '<div class="centre muted" style="padding:26px 10px">' + h(t) + '</div>'; };
  U.nb = function (n) { return '<span class="nb">' + mga(n) + '</span>'; };           /* montant en chiffres à largeur fixe */
  U.appel = function (nom, ch) {
    return api.appeler(etat.token, nom, ch).catch(function (e) {
      if (e && ['session_invalide', 'session_expiree', 'compte_desactive', 'session_revoquee', 'appareil_bloque'].indexOf(e.code) !== -1) U.sortir(U.msg(e));
      throw e;
    });
  };
  U.activite = function () { etat.activite = Date.now(); };
  U.periodeLib = function (k) { return { jour: "Aujourd'hui", semaine: '7 jours', mois: 'Ce mois', tout: 'Tout' }[k]; };
  U.puces = function (cle, valeurs, actif, lib) {
    return '<div class="puces">' + valeurs.map(function (v) { return '<button class="' + (v === actif ? 'actif' : '') + '" data-act="filtre" data-k="' + cle + '" data-v="' + h(v) + '">' + h(lib ? lib(v) : v) + '</button>'; }).join('') + '</div>';
  };
  U.chargerCatalogue = function () {
    return U.appel('get_seller_available_catalogue', { palier: etat.palier }).then(function (c) {
      etat.cat = c.produits; etat.index = {}; etat.paliersAutorises = c.paliers_autorises || [1]; if (etat.palier == null || etat.paliersAutorises.indexOf(etat.palier) === -1) etat.palier = etat.paliersAutorises[0];
      c.produits.forEach(function (p) { p.variantes.forEach(function (v) { etat.index[v.id] = { p: p, v: v }; }); });
      return c.produits;
    });
  };

  /* ---------- structure du menu : groupes (comme le logiciel du propriétaire) ---------- */
  U.GROUPES = [
    { titre: 'Pilotage', items: [['accueil', 'Tableau de bord', '🏠'], ['lien', 'Mon lien avec le centre', '🔗']] },
    { titre: 'Produits', items: [['catalogue', 'Catalogue & stock', '📦']] },
    { titre: 'Clients & ventes', items: [['ventes', 'Ventes & factures', '🛒'], ['clients', 'Clients & créances', '👥']] },
    { titre: 'Terrain', items: [['terrain', 'Objectifs, caisse & tournée', '🎯']] },
    { titre: 'Mon espace', items: [['compte', 'Paramètres & préférences', '👤']] }
  ];
  var BAS = [['accueil', 'Accueil', '🏠'], ['ventes', 'Vendre', '🛒'], ['demandes', 'Demandes', '✉️'], ['catalogue', 'Catalogue', '📦'], ['plus', 'Plus', '☰']];
  /* Les anciennes adresses (#/vente, #/creances, #/stock…) restent valables : elles ouvrent la bonne section. */
  U.ALIAS = { vente: ['ventes', 'vente'], factures: ['ventes', 'factures'], paiements: ['ventes', 'paiements'], registre: ['ventes', 'registre'], stock: ['catalogue', 'stock'],
    creances: ['clients', 'relances'], relances: ['clients', 'relances'], reglages: ['compte', 'reglages'], profil: ['compte', 'profil'], donnees: ['compte', 'donnees'], application: ['compte', 'application'], client: ['clients', null] };
  U.resoudre = function (vue, param) { var a = U.ALIAS[vue]; return a ? { vue: a[0], param: a[1] === null ? (param || null) : a[1] } : { vue: vue, param: param || null }; };
  var TITRES = { accueil: 'Tableau de bord', lien: 'Mon lien avec le centre', catalogue: 'Catalogue & stock', ventes: 'Ventes & factures', facture: 'Facture', clients: 'Clients & créances', terrain: 'Objectifs, caisse & tournée', compte: 'Paramètres & préférences' };

  U.TITRES = TITRES;

  U.majChip = function () {
    var c = $('#chip'); if (!c) return; var cloud = CFG.mode === 'supabase', hors = cloud && navigator.onLine === false;
    c.className = 'chip' + (hors ? ' hors' : ''); $('#chip-txt').textContent = cloud ? (hors ? 'Hors ligne' : 'Connecté') : 'Mode autonome';
  };
  /* Nom choisi par la personne, gardé sur ce téléphone. */
  U.nomDe = function (id, nom) {
    var s = ''; try { s = localStorage.getItem('rv.nom.' + id) || ''; } catch (err) { /* stockage indisponible */ }
    return s || (/^vendeur\s*(n°)?\s*\d+$/i.test(nom || '') ? '' : nom || '');
  };
  U.demanderNom = function () {
    var c = etat.compte;
    $('#modale-contenu').innerHTML = '<h3>Votre nom</h3><label for="mon-nom">Comment souhaitez-vous être appelé(e) ?</label><input id="mon-nom" maxlength="40" autocomplete="name" value="' + h(U.nomDe(c.id, c.nom_affichage)) + '"><button type="button" id="nom-ok">Enregistrer</button> <button type="button" class="fant" id="nom-non">Plus tard</button>';
    $('#modale').classList.remove('cache');
    $('#nom-non').onclick = function () { $('#modale').classList.add('cache'); };
    $('#nom-ok').onclick = function () {
      var v = $('#mon-nom').value.trim(); if (v.length < 2) return $('#mon-nom').focus();
      try { localStorage.setItem('rv.nom.' + c.id, v); } catch (err) { return U.toast('Impossible d’enregistrer le nom sur ce téléphone.'); }
      $('#modale').classList.add('cache'); U.construireMenus(); U.rendre();
      /* Mode connecté : le nom est aussi enregistré dans la base (console du propriétaire, autres appareils). */
      if (window.RESEAU.config.mode === 'supabase') {
        U.appel('set_my_display_name', { nom: v }).then(function () { U.toast('Nom enregistré pour le réseau.'); }, function (e) { U.toast('Nom gardé sur ce téléphone, mais pas encore envoyé au réseau : ' + U.msg(e)); });
      }
    };
  };
  U.construireMenus = function () {
    var c = etat.compte, nom = U.nomDe(c.id, c.nom_affichage);
    $('#qui').innerHTML = '<button type="button" class="moi" id="b-nom"><i>' + h((nom || '+').split(/\s+/).slice(0, 2).map(function (m) { return m.charAt(0).toUpperCase(); }).join('')) + '</i>' + h(nom || 'Ajouter mon nom') + ' ✏️</button><div class="version">V3.2.5<br><span class="chip" id="chip"><i></i><span id="chip-txt"></span></span></div>'; U.majChip();
    $('#b-nom').onclick = U.demanderNom; $('#b-menu').onclick = function () { U.ouvrirPlus(); };
    $('#b-theme').onclick = function () { var d = document.documentElement, s = d.getAttribute('data-theme'), sombre = s === 'dark' || (s === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); d.setAttribute('data-theme', sombre ? 'light' : 'dark'); };
    if (!nom && etat.nomDemande !== c.id) { etat.nomDemande = c.id; U.demanderNom(); }
    $('#laterale').innerHTML = U.GROUPES.map(function (g) {
      return '<div class="grp">' + h(g.titre) + '</div>' + g.items.map(function (m) { return '<button data-act="aller" data-vue="' + m[0] + '" data-m="' + m[0] + '"><span>' + m[2] + '</span>' + h(m[1]) + '</button>'; }).join('');
    }).join('') + '<div class="grp">Session</div><button data-act="verrouiller"><span>🔒</span>Verrouiller</button><button data-act="deconnecter"><span>↩️</span>Se déconnecter</button>';
    U.majBarreBas();
  };
  U.majBarreBas = function () {
    var actif = etat.vue === 'facture' ? 'ventes' : etat.vue, n = U.nbPanier ? U.nbPanier() : 0;
    $('#nav-bas').innerHTML = BAS.map(function (b) {
      var a = b[0] === 'plus' ? etat.vue === 'compte' : b[0] === actif;
      return '<button class="' + (b[0] === 'ventes' ? 'vendre ' : '') + (a ? 'actif' : '') + '" data-act="' + (b[0] === 'plus' ? 'plus' : 'aller') + '" data-vue="' + b[0] + '"><span class="ic">' + b[2] + '</span>' + b[1] + (b[0] === 'ventes' && n ? ' (' + n + ')' : '') + '</button>';
    }).join('');
    var lat = document.querySelectorAll('#laterale button[data-m]'); for (var i = 0; i < lat.length; i++) lat[i].classList.toggle('actif', lat[i].dataset.m === actif);
  };
  U.ouvrirPlus = function () {
    $('#feuille-contenu').innerHTML = '<h3>Mon espace</h3>' + [['lien', 'Mon lien avec le centre', '🔗'], ['profil', 'Mon profil', '👤'], ['reglages', 'Préférences', '⚙️'], ['donnees', 'Mes données (exports, sauvegarde)', '💾'], ['application', 'Application & aide', 'ℹ️']].map(function (m) {
      return '<button class="menu" data-act="aller" data-vue="' + m[0] + '"><span>' + m[2] + '</span>' + m[1] + '</button>';
    }).join('') + '<button class="menu" data-act="verrouiller"><span>🔒</span>Verrouiller</button><button class="menu" data-act="deconnecter"><span>↩️</span>Se déconnecter</button><button class="fant" style="width:100%;margin-top:10px" data-act="fermer-feuille">Fermer</button>';
    $('#feuille').classList.remove('cache');
  };

  /* ---------- navigation avec historique (le bouton Retour du téléphone fonctionne) ---------- */
  U.lireHash = function () { var m = /^#\/([a-z]+)(?:\/(.+))?$/.exec(location.hash || ''); return m ? { vue: m[1], param: m[2] ? decodeURIComponent(m[2]) : null } : null; };
  U.aller = function (vue, param, form, opt) {
    var r = U.resoudre(vue, param); vue = r.vue; param = r.param;
    if (!U.VUES[vue]) { vue = 'accueil'; param = null; }
    if (U.SUR_ALLER[vue]) U.SUR_ALLER[vue](param);
    if (etat.vue === 'ventes' && vue !== 'ventes') etat.conf = null;   /* l'écran « Vente validée » ne doit pas réapparaître plus tard */
    if (vue === 'facture' && etat.vue !== 'facture') etat.retour = { vue: etat.vue, param: etat.param };
    etat.vue = vue; etat.param = param || null; etat.form = form || null; $('#feuille').classList.add('cache');
    etat.defiler = param && vue !== 'facture' ? param : null; if (!etat.defiler) window.scrollTo(0, 0);
    if (!(opt && opt.histo === false)) {
      var hh = '#/' + vue + (param ? '/' + encodeURIComponent(param) : '');
      if (location.hash !== hh) { etat.hist += 1; try { history.pushState({ n: etat.hist }, '', hh); } catch (e) { /* ignoré */ } }
    }
    document.title = (TITRES[vue] || 'Réseau Vendeurs') + ' · Réseau Vendeurs';
    U.rendre();
  };
  U.rendre = function () {
    var n = ++etat.n, actif = document.activeElement, idf = actif && actif.id, pos = actif && actif.selectionStart;
    U.majBarreBas();
    var f = U.VUES[etat.vue]; if (!f) return;
    var tsq = setTimeout(function () { if (n === etat.n && etat.token) $('#contenu').innerHTML = U.squelette(); }, 180);
    Promise.resolve().then(f).then(function (html) {
      clearTimeout(tsq);
      if (n !== etat.n || !etat.token) return;
      $('#contenu').innerHTML = html;
      if (U.VUES[etat.vue + '_apres']) U.VUES[etat.vue + '_apres']();
      if (etat.defiler) { var el = document.getElementById('sec-' + etat.defiler); if (el) el.scrollIntoView({ block: 'start' }); etat.defiler = null; }
      if (idf) { var e2 = document.getElementById(idf); if (e2) { e2.focus(); try { if (pos != null) e2.setSelectionRange(pos, pos); } catch (e) { /* non texte */ } } }
    }).catch(function (e) {
      clearTimeout(tsq); if (n !== etat.n || !etat.token) return; R.journal.noter('vue:' + etat.vue, U.msg(e));
      $('#contenu').innerHTML = '<div class="carte"><div class="alerte rouge">' + h(U.msg(e)) + '</div><div class="rang"><button data-act="reessayer">Réessayer</button><button class="sec" data-act="aller" data-vue="accueil">Tableau de bord</button></div></div>';
    });
  };
})();
