/* ÉCRANS V3.2.4 (DEV-08) — Rapports, Devis, Segments & fusion de clients, Autorisations & appareils, Synchronisation,
   coffre chiffré, partage de facture, palier de prix, réservation de stock, cache hors ligne du catalogue.
   Aucune règle métier ici : tout est décidé par le serveur (serveur.js / serveur-v324.js, puis les fonctions SQL 016). */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS, INPUTS = U.INPUTS, CHANGES = U.CHANGES;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function confirmer(o) { return U.confirmer(o); }
  function dateFr(i) { return i ? O.dateLocale(new Date(i)) : ''; }
  function pct(v) { return v == null ? '—' : (v > 0 ? '+' : '') + String(v).replace('.', ',') + ' %'; }
  function classePct(v) { return v == null ? 'muted' : v >= 0 ? 'ok' : 'ko'; }

  /* ---------- menus : nouvelles entrées + verrou visible des modules coupés ---------- */
  U.GROUPES[0].items.push(['rapports', 'Rapports', '📈']);
  U.GROUPES[2].items.push(['devis', 'Devis', '📝'], ['clientsplus', 'Segments & fusion', '🏷️']);
  U.GROUPES[4].items.push(['securite', 'Autorisations & appareils', '🔐']);
  U.GROUPES[2].items.push(['messages', 'Messages', '💬']); U.GROUPES[1].items.push(['scanner', 'Scanner un produit', '📷']);
  U.GROUPES[4].items.push(['monprofil', 'Mon profil', '👤']);
  Object.assign(U.TITRES, { rapports: 'Rapports', devis: 'Devis', clientsplus: 'Segments & fusion', securite: 'Autorisations & appareils', messages: 'Messages', monprofil: 'Mon profil', scanner: 'Scanner un produit' });
  var MODULE_VUE = { terrain: 'terrain', rapports: 'rapports', devis: 'devis', clientsplus: 'clients_plus' };
  var construire = U.construireMenus;
  U.construireMenus = function () {
    construire(); U.demarrerSynchro();
    appel('get_my_permissions').then(function (p) {
      etat.modules = p.modules.filter(function (m) { return m.actif; }).map(function (m) { return m.id; });
      Object.keys(MODULE_VUE).forEach(function (v) {
        if (etat.modules.indexOf(MODULE_VUE[v]) !== -1) return;
        Array.prototype.forEach.call(document.querySelectorAll('[data-vue="' + v + '"]'), function (b) { if (b.textContent.indexOf('🔒') === -1) b.insertAdjacentHTML('beforeend', ' <span title="Module désactivé par le propriétaire">🔒</span>'); });
      });
    }, function () { /* hors ligne : le serveur refusera de toute façon */ });
  };
  U.ouvrirPlus = function () {
    var items = [['profil', 'Mon profil', '👤'], ['reglages', 'Préférences', '⚙️'], ['donnees', 'Mes données (exports, sauvegarde)', '💾'], ['rapports', 'Rapports', '📈'], ['devis', 'Devis', '📝'],
      ['clientsplus', 'Segments & fusion de clients', '🏷️'], ['securite', 'Autorisations, appareils & synchronisation', '🔐'], ['application', 'Application & aide', 'ℹ️']];
    $('#feuille-contenu').innerHTML = '<h3>Mon espace</h3>' + items.map(function (m) { return '<button class="menu" data-act="aller" data-vue="' + m[0] + '"><span>' + m[2] + '</span>' + m[1] + '</button>'; }).join('') +
      '<button class="menu" data-act="verrouiller"><span>🔒</span>Verrouiller</button><button class="menu" data-act="deconnecter"><span>↩️</span>Se déconnecter</button><button class="fant" style="width:100%;margin-top:10px" data-act="fermer-feuille">Fermer</button>';
    $('#feuille').classList.remove('cache');
  };

  /* ---------- palier de prix : choix parmi les paliers AUTORISÉS (le serveur revérifie) ---------- */
  function selecteurPalier() {
    var ok = etat.paliersAutorises || [1];
    if (ok.length < 2) return '';
    return '<div class="carte hors-impression" style="padding:10px 14px"><label for="pal" class="petit muted">Palier de prix appliqué à la vente</label><select id="pal" data-ch="pal">' +
      ok.map(function (p) { return '<option value="' + p + '"' + (p === etat.palier ? ' selected' : '') + '>P' + p + '</option>'; }).join('') + '</select></div>';
  }
  ['catalogue', 'ventes'].forEach(function (k) {
    var f = VUES[k]; VUES[k] = function () { return Promise.resolve(f.apply(this, arguments)).then(function (html) { return selecteurPalier() + (etat.horsLigne && k === 'catalogue' ? '<div class="alerte orange">Hors ligne : catalogue de la dernière synchronisation.</div>' : '') + html; }); };
  });
  Object.assign(CHANGES, { pal: function (el) { etat.palier = Number(el.value); U.rendre(); } });

  /* ---------- catalogue hors ligne : cache de la dernière lecture réussie (effacé après trop de PIN faux) ---------- */
  var chargerCat = U.chargerCatalogue;
  U.chargerCatalogue = function () {
    return chargerCat().then(function (p) { etat.horsLigne = false; try { R.file.sauverCache(etat.compte.id, { produits: p, palier: etat.palier }); } catch (e) { /* ignoré */ } return p; }, function (e) {
      var c = e && e.code === 'reseau_indisponible' ? R.file.lireCache(etat.compte.id) : null;
      if (!c) throw e;
      etat.cat = c.catalogue.produits; etat.index = {}; etat.horsLigne = true;
      etat.cat.forEach(function (p) { p.variantes.forEach(function (v) { etat.index[v.id] = { p: p, v: v }; }); });
      return etat.cat;
    });
  };
  /* Fiche produit complète (photo, favori, fiche service) insérée par catalogue.js */
  U.ficheExtra = function (p) {
    var s = '<div class="rang" style="margin:6px 0"><button class="sec petit-b" data-act="favori" data-pid="' + p.id + '">' + (p.favori ? '⭐ Retirer des favoris' : '☆ Ajouter aux favoris') + '</button></div>';
    if (p.type === 'service') s += '<div class="petit"><b>Fiche du service</b><br>' + (p.duree_min ? 'Durée : ' + p.duree_min + ' min<br>' : '') + (p.conditions ? 'Conditions : ' + h(p.conditions) : '') + '</div>';
    var pal = p.variantes[0] && p.variantes[0].prix_paliers; if (pal && Object.keys(pal).length > 1) s += '<div class="petit muted">Vos paliers : ' + Object.keys(pal).map(function (k) { return k + ' ' + mga(pal[k]); }).join(' · ') + '</div>';
    return s;
  };
  Object.assign(ACTIONS, { favori: function (el) { appel('toggle_favorite', { produit_id: el.dataset.pid }).then(function () { etat.f.ouverts[el.dataset.pid] = true; U.rendre(); }, function (e) { toast(msg(e), true); }); } });

  /* ---------- réservation de stock pendant la saisie ---------- */
  var ajouter = U.ajouterAuPanier;
  U.ajouterAuPanier = function (vid, q) {
    var ok = ajouter(vid, q);
    if (ok === false || !etat.panier) return ok;
    var l = etat.panier.lignes.filter(function (y) { return y.variante_id === vid; })[0];
    if (!l) return ok;
    /* Réservation de 10 minutes : toute erreur est affichée, jamais ignorée. */
    appel('reserve_stock', { variante_id: vid, quantite: l.quantite }).then(function () { /* réservé */ }, function (e) { toast(msg(e), true); });
    return ok;
  };
  ['retirer', 'vider-panier'].forEach(function (k) {
    var f = ACTIONS[k]; if (!f) return;
    ACTIONS[k] = function (el, ev) { var r = f(el, ev); appel('release_reservations', k === 'retirer' ? { variante_ids: [el.dataset.vid] } : {}).catch(function () { /* au mieux */ }); return r; };
  });

  /* ---------- aides communes ---------- */
  function telecharger(nom, contenu, mime) {
    var b = new Blob([contenu], { type: mime }), u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  U.telecharger = telecharger;
  /* Réduit une photo (retour, produit) à ≤ 150 Ko : côté 1 024 px maximum, qualité adaptée. */
  U.lireImage = function (fichier) {
    return new Promise(function (res, rej) {
      if (!fichier) return res('');
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error('Lecture de la photo impossible.')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { rej(new Error("Ce fichier n'est pas une image lisible.")); };
        img.onload = function () {
          var k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas'), q = 0.8, d;
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          do { d = c.toDataURL('image/jpeg', q); q -= 0.1; } while (d.length > 200000 && q > 0.2);
          d.length > 210000 ? rej(new Error('Photo trop lourde, même réduite.')) : res(d);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(fichier);
    });
  };

  /* =================== RAPPORTS =================== */
  VUES.rapports = function () {
    var f = etat.f, per = f.rapPer || 'mois';
    var ch = { periode: per }; if (per === 'perso') { ch.du = f.rapDu || O.dateLocale(O.ajouterJours(R.horloge.maintenant(), -29)); ch.au = f.rapAu || O.dateLocale(R.horloge.maintenant()); }
    return appel('get_my_report', ch).then(function (r) {
      etat.rapport = r; var c = r.courant, p = r.precedent, v = r.variation || {};
      var kpi = function (lib, val, evo) { return '<div class="kpi"><span class="petit muted">' + lib + '</span><b class="nb">' + val + '</b>' + (evo !== undefined ? (evo == null ? '<span class="petit muted">Rien à comparer sur la période précédente</span>' : '<span class="petit ' + classePct(evo) + '">' + pct(evo) + ' vs période précédente</span>') : '') + '</div>'; };
      var tab = function (titre, lignes, col) { return '<h4 style="margin:14px 0 4px">' + titre + '</h4>' + (lignes.length ? '<div class="scroll-x"><table><tbody>' + lignes.map(col).join('') + '</tbody></table></div>' : vide('Aucune donnée sur cette période.')); };
      return '<section class="carte"><h2>📈 Mon rapport de ventes</h2><p class="muted petit">Du ' + h(r.du) + ' au ' + h(r.au) + (r.precedent_du ? ' · comparé au ' + h(r.precedent_du) + ' – ' + h(r.precedent_au) : '') + '</p>' +
        puces('rapPer', ['jour', 'semaine', 'mois', 'tout', 'perso'], per, function (k) { return { jour: 'Aujourd\'hui', semaine: '7 jours', mois: 'Ce mois', tout: 'Tout', perso: 'Dates libres' }[k]; }) +
        (per === 'perso' ? '<div class="rang"><label>Du <input type="date" data-ch="f" data-k="rapDu" value="' + h(ch.du) + '"></label><label>Au <input type="date" data-ch="f" data-k="rapAu" value="' + h(ch.au) + '"></label></div>' : '') +
        '<div class="kpis">' + kpi('Chiffre d\'affaires', mga(c.ca), p ? v.ca_pct : undefined) + kpi('Ventes', c.nb_ventes, p ? v.nb_ventes_pct : undefined) + kpi('Panier moyen', mga(c.panier_moyen), p ? v.panier_moyen_pct : undefined) +
        kpi('Encaissé', mga(c.encaisse), p ? v.encaisse_pct : undefined) + kpi('Reste à encaisser', mga(c.reste_a_encaisser)) + kpi('Retours', mga(c.retours_mga)) + '</div>' +
        tab('Produits les plus vendus', c.par_produit, function (x) { return '<tr><td>' + h(x.produit) + '</td><td class="num">' + O.nombreFr(x.quantite) + ' ' + h(x.unite) + '</td><td class="num">' + nb(x.ca) + '</td></tr>'; }) +
        tab('Meilleurs clients', c.par_client, function (x) { return '<tr><td>' + h(x.client) + '</td><td class="num">' + x.nb + ' achat(s)</td><td class="num">' + nb(x.ca) + '</td></tr>'; }) +
        tab('Modes de paiement', c.par_mode, function (x) { return '<tr><td>' + h(x.mode) + '</td><td class="num">' + nb(x.total) + '</td></tr>'; }) +
        '<div class="rang hors-impression" style="margin-top:14px"><button data-act="rapport-pdf">📄 PDF</button><button class="sec" data-act="rapport-xls">📊 Excel (5 feuilles)</button><button class="sec" data-act="imprimer">🖨️ Imprimer</button></div></section>';
    });
  };
  Object.assign(ACTIONS, {
    'rapport-pdf': function () { if (!etat.rapport) return; telecharger(R.exports.nomFichier('rapport', etat.compte.seller_no, null, 'pdf'), R.pdf.rapport(etat.rapport), 'application/pdf'); toast('Rapport PDF créé.'); },
    'rapport-xls': function () { if (!etat.rapport) return; telecharger(R.exports.nomFichier('rapport', etat.compte.seller_no, null, 'xls'), '\ufeff' + R.xls.rapport(etat.rapport), 'application/vnd.ms-excel;charset=utf-8'); toast('Classeur Excel créé.'); }
  });

  /* =================== DEVIS =================== */
  VUES.devis = function () {
    return appel('list_my_quotes').then(function (l) {
      var p = etat.panier, nbl = p ? p.lignes.length : 0;
      var st = { ouvert: ['b-attente', 'Ouvert'], converti: ['b-payee', 'Converti'], annule: ['b-annulee', 'Annulé'], expire: ['b-annulee', 'Expiré'] };
      return '<section class="carte"><h2>📝 Mes devis</h2><p class="muted petit">Un devis ne touche ni au stock ni à la numérotation des factures. Il est valable 15 jours ; à la conversion, les prix officiels du jour sont revérifiés.</p>' +
        '<button ' + (nbl ? '' : 'disabled ') + 'data-act="devis-depuis-panier">Créer un devis depuis mon panier' + (nbl ? ' (' + nbl + ' ligne(s))' : '') + '</button>' + (nbl ? '' : '<p class="petit muted">Ajoutez d\'abord des articles au panier depuis le catalogue.</p>') + '</section>' +
        '<section class="carte">' + (l.length ? l.map(function (d) {
          var s = st[d.statut] || ['b-attente', d.statut];
          return '<div class="ligne-devis"><div><b>' + h(d.numero) + '</b> · ' + h(d.client_nom) + ' · P' + d.palier + '<br><span class="petit muted">' + d.lignes.length + ' article(s) · valable jusqu\'au ' + dateFr(d.valide_jusqua) + (d.facture_numero ? ' · ' + h(d.facture_numero) : '') + '</span></div><div class="droite">' + nb(d.total) + '<br>' + badge(s[0].replace('b-', ''), s[1]) +
            (d.statut === 'ouvert' ? '<div class="rang"><button class="petit-b" data-act="devis-convertir" data-id="' + d.id + '">Convertir en facture</button><button class="sec petit-b" data-act="devis-annuler" data-id="' + d.id + '">Annuler</button></div>' : '') + '</div></div>';
        }).join('') : vide('Aucun devis pour le moment.')) + '</section>';
    });
  };
  Object.assign(ACTIONS, {
    'devis-depuis-panier': function () {
      var p = etat.panier; if (!p || !p.lignes.length) return;
      appel('create_quote', { palier: etat.palier, client_id: p.creer ? null : (p.client_id || null), lignes: p.lignes.map(function (l) { return { variante_id: l.variante_id, quantite: l.quantite, remise: l.remise || 0 }; }) })
        .then(function (d) { toast('Devis ' + d.numero + ' enregistré.'); U.rendre(); }, function (e) { toast(msg(e), true); });
    },
    'devis-convertir': function (el) {
      confirmer({ titre: 'Convertir ce devis en facture ?', texte: 'Le stock sera diminué et un numéro de facture attribué. Les prix officiels du jour sont revérifiés.', oui: 'Convertir' }).then(function (ok) {
        if (!ok) return; appel('convert_quote', { devis_id: el.dataset.id }).then(function (r) { toast('Facture ' + r.numero + ' créée' + (r.ecart ? ' (écart de prix : ' + mga(r.ecart) + ')' : '') + '.'); U.aller('facture', r.facture_id); }, function (e) { toast(msg(e), true); });
      });
    },
    'devis-annuler': function (el) { appel('cancel_quote', { devis_id: el.dataset.id }).then(function () { toast('Devis annulé.'); U.rendre(); }, function (e) { toast(msg(e), true); }); }
  });

  /* =================== FACTURE : PDF, WhatsApp/SMS, duplication =================== */
  var factureVue = VUES.facture;
  VUES.facture = function () {
    return Promise.resolve(factureVue.apply(this, arguments)).then(function (html) {
      var f = etat.fact; if (!f) return html;
      return html + '<section class="carte hors-impression"><h4>Partager ou refaire</h4><div class="rang"><button data-act="facture-pdf">📄 PDF</button><button class="sec" data-act="facture-wa">💬 WhatsApp</button><button class="sec" data-act="facture-sms">✉️ SMS</button><button class="sec" data-act="facture-dupliquer">🔁 Dupliquer la vente</button></div>' +
        '<p class="petit muted">Le lien envoyé est valable 7 jours et peut être révoqué. En démonstration, il ne s\'ouvre que sur cet appareil.</p></section>';
    });
  };
  function numeroMg(t) { var d = String(t || '').replace(/[^\d+]/g, ''); if (/^0\d{9}$/.test(d)) return '261' + d.slice(1); return d.replace(/^\+/, ''); }
  function envoyerLien(canal) {
    var f = etat.fact; if (!f) return;
    appel('create_share_link', { facture_id: f.id }).then(function (l) {
      var url = location.origin + location.pathname + l.chemin, tel = numeroMg(f.client && f.client.telephone), txt = 'Facture ' + f.numero + ' — ' + mga(f.total_net != null ? f.total_net : f.total) + (f.solde ? ' (reste à payer : ' + mga(f.solde) + ')' : ' (payée)') + '\n' + url;
      var cible = canal === 'wa' ? 'https://wa.me/' + tel + '?text=' + encodeURIComponent(txt) : 'sms:' + (tel ? '+' + tel : '') + '?body=' + encodeURIComponent(txt);
      window.open(cible, '_blank', 'noopener');
    }, function (e) { toast(msg(e), true); });
  }
  Object.assign(ACTIONS, {
    'facture-pdf': function () {
      var f = etat.fact; if (!f) return;
      appel('get_parametres_vente').then(function (par) { telecharger(R.exports.nomFichier('facture-' + f.numero, etat.compte.seller_no, f.date, 'pdf'), R.pdf.facture(f, par, etat.compte.nom_affichage, { format: formatFacture() }), 'application/pdf'); toast('Facture PDF créée (' + R.pdf.FORMATS[formatFacture()] + ').'); }, function (e) { toast(msg(e), true); });
    },
    'facture-wa': function () { envoyerLien('wa'); }, 'facture-sms': function () { envoyerLien('sms'); },
    'facture-dupliquer': function () {
      var f = etat.fact; if (!f) return;
      appel('duplicate_sale', { sale_id: f.sale_id }).then(function (d) {
        if (!d.lignes.length) return toast('Aucun article de cette vente n\'est encore disponible.', true);
        etat.panier = U.nouveauPanier(); etat.panier.lignes = d.lignes; if (d.client_id && d.client_id !== 'cli-comptoir') etat.panier.client_id = d.client_id; U.sauverPanier();
        if (d.palier && (etat.paliersAutorises || [1]).indexOf(d.palier) !== -1) etat.palier = d.palier;
        toast('Panier recréé' + (d.indisponibles.length ? ' (sans : ' + d.indisponibles.join(', ') + ')' : '') + '. Vérifiez les prix avant de valider.'); U.aller('ventes');
      }, function (e) { toast(msg(e), true); });
    }
  });

  /* Retour : photo jointe (facultative) */
  var retourOrig = ACTIONS['envoyer-retour'];
  ACTIONS['envoyer-retour'] = function () {
    var inp = $('#fr-photo'), fichier = inp && inp.files && inp.files[0];
    if (!fichier) return retourOrig();
    U.lireImage(fichier).then(function (d) { etat.photoRetour = d; retourOrig(); }, function (e) { toast(msg(e), true); });
  };
  var envoyerAppel = U.appel;
  U.appel = function (nom, ch) {
    if (nom === 'request_return' && etat.photoRetour) { ch = Object.assign({}, ch, { photo: etat.photoRetour }); etat.photoRetour = null; }
    if (nom === 'validate_sale' && etat.palier && ch && ch.palier == null) ch = Object.assign({}, ch, { palier: etat.palier });
    return envoyerAppel(nom, ch);
  };

  /* =================== CLIENTS : segments, historique, fusion =================== */
  VUES.clientsplus = function () {
    return Promise.all([appel('list_my_clients'), appel('list_my_segments')]).then(function (r) {
      var clients = r[0].filter(function (c) { return c.propre && c.id !== 'cli-comptoir'; }), seg = r[1], sel = etat.f.cpSel || (clients[0] && clients[0].id), q = etat.f.cpQ || '';
      var liste = clients.filter(function (c) { return (!q || (c.nom + ' ' + (seg.par_client[c.id] || []).join(' ')).toLowerCase().indexOf(q.toLowerCase()) !== -1); });
      var html = '<section class="carte"><h2>🏷️ Segments & fusion de clients</h2><p class="muted petit">Vos étiquettes libres sont personnelles. La fusion rattache les ventes, devis et visites d\'un doublon au client conservé.</p>' +
        '<input type="search" placeholder="Rechercher un client ou un segment…" value="' + h(q) + '" data-in="f" data-k="cpQ">' +
        (seg.segments.length ? '<div class="puces">' + seg.segments.map(function (s) { return '<button class="' + (q === s.segment ? 'actif' : '') + '" data-act="filtre" data-k="cpQ" data-v="' + h(s.segment) + '">' + h(s.segment) + ' (' + s.nb_clients + ')</button>'; }).join('') + '</div>' : '') +
        (liste.length ? liste.map(function (c) { return '<div class="ligne"><span><b>' + h(c.nom) + '</b> <span class="petit muted">' + h(c.telephone || '') + '</span><br>' + ((seg.par_client[c.id] || []).map(function (s) { return '<span class="badge b-attente">' + h(s) + '</span> '; }).join('') || '<span class="petit muted">aucun segment</span>') + '</span><button class="sec petit-b" data-act="cp-choisir" data-id="' + c.id + '">Ouvrir</button></div>'; }).join('') : vide('Aucun client.')) + '</section>';
      if (!sel) return html;
      return appel('get_client_timeline', { client_id: sel }).then(function (t) {
        var autres = clients.filter(function (c) { return c.id !== sel; });
        return html + '<section class="carte"><h3>' + h(t.client.nom) + '</h3>' +
          '<label for="cp-seg">Segments (séparés par des virgules, 10 au plus)</label><input id="cp-seg" value="' + h(t.segments.join(', ')) + '" maxlength="300"><button style="margin-top:8px" data-act="cp-segments" data-id="' + sel + '">Enregistrer les segments</button>' +
          '<h4 style="margin:14px 0 4px">Historique consolidé</h4>' + (t.evenements.length ? t.evenements.slice(0, 40).map(function (e) {
            return '<div class="ligne"><span><b>' + h(e.libelle) + '</b><br><span class="petit muted">' + dateFr(e.date) + (e.note ? ' · ' + h(e.note) : '') + '</span></span>' + (e.montant != null ? nb(e.montant) : '') + '</div>'; }).join('') : vide('Aucun événement.')) +
          (autres.length ? '<h4 style="margin:14px 0 4px">Fusionner un doublon dans ce client</h4><div class="rang"><select id="cp-doublon">' + autres.map(function (c) { return '<option value="' + c.id + '">' + h(c.nom) + '</option>'; }).join('') + '</select><button class="danger" data-act="cp-fusion" data-id="' + sel + '">Fusionner</button></div>' : '') + '</section>';
      });
    });
  };
  Object.assign(ACTIONS, {
    'cp-choisir': function (el) { etat.f.cpSel = el.dataset.id; U.rendre(); window.scrollTo(0, document.body.scrollHeight); },
    'cp-segments': function (el) { var l = $('#cp-seg').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean); appel('set_client_segments', { client_id: el.dataset.id, segments: l }).then(function () { toast('Segments enregistrés.'); U.rendre(); }, function (e) { toast(msg(e), true); }); },
    'cp-fusion': function (el) {
      var perdu = $('#cp-doublon').value, nom = $('#cp-doublon').options[$('#cp-doublon').selectedIndex].text;
      confirmer({ titre: 'Fusionner « ' + nom + ' » ?', texte: 'Ses ventes, devis et visites seront rattachés au client ouvert. Cette opération ne peut pas être défaite.', oui: 'Fusionner', danger: true }).then(function (ok) {
        if (!ok) return; appel('merge_clients', { garder_id: el.dataset.id, fusionner_id: perdu }).then(function (r) { toast('Fusion faite : ' + r.ventes_rattachees + ' vente(s) rattachée(s).'); U.rendre(); }, function (e) { toast(msg(e), true); });
      });
    }
  });

  /* =================== AUTORISATIONS, APPAREILS, SYNCHRONISATION, COFFRE =================== */
  function formatFacture() { try { return localStorage.getItem('rv-format-facture') || 'a4'; } catch (e) { return 'a4'; } }
  function pauseEnvoi() { try { return localStorage.getItem('rv-envoi-suspendu') === '1'; } catch (e) { return false; } }
  function modeDonnees() { try { return localStorage.getItem('rv-mode-donnees') || 'equilibre'; } catch (e) { return 'equilibre'; } }
  VUES.securite = function () {
    var dev = R.auth.infoAppareil().appareil_id;
    return Promise.all([appel('get_my_permissions'), appel('list_my_devices', { appareil_id: dev }), appel('get_parametres_vente').catch(function () { return {}; }), appel('list_my_changes').catch(function () { return []; })]).then(function (r) {
      var p = r[0], devs = r[1], ent = r[2] || {}, chg = r[3] || [], fe = R.file.etat(), jr = R.file.journal().slice(0, 12), md = modeDonnees(), cache = R.file.lireCache(etat.compte.id), pause = pauseEnvoi();
      var etatLib = { a_jour: ['ok', 'À jour'], en_retard: ['ko', 'En retard — des opérations attendent'], a_verifier: ['ko', 'À vérifier'] }[fe.etat];
      return '<section class="carte"><h2>🔐 Mes autorisations</h2><p class="petit muted">Palier(s) de prix autorisé(s) : <b>' + p.paliers_autorises.join(', ') + '</b>. Les droits sont vérifiés par le serveur à chaque opération, pas seulement par cet écran.</p>' +
        '<h4>Modules</h4>' + p.modules.map(function (m) { return '<div class="ligne"><span><b>' + h(m.nom) + '</b><br><span class="petit muted">' + h(m.description) + '</span></span>' + (m.actif ? '<span class="ok">Activé</span>' : '<span class="ko">🔒 Désactivé — demandez au propriétaire</span>') + '</div>'; }).join('') +
        '<h4 style="margin-top:12px">Ce que je peux faire</h4>' + p.permissions.map(function (x) { return '<div class="petit" style="padding:3px 0">' + (x.autorise ? '✅' : '🔒') + ' ' + h(x.libelle) + (x.autorise ? '' : ' <span class="muted">— ' + h(x.raison) + '</span>') + '</div>'; }).join('') +
        '<h4 style="margin-top:12px">Réservé au propriétaire</h4>' + p.reservees_au_proprietaire.map(function (x) { return '<div class="petit" style="padding:3px 0">⛔ ' + h(x.libelle) + ' <span class="muted">— ' + h(x.raison) + '</span></div>'; }).join('') + '</section>' +

        '<section class="carte"><h2>📱 Mes appareils</h2>' + devs.map(function (d) {
          return '<div class="ligne"><span><b>' + h(d.nom) + '</b>' + (d.courant ? ' <span class="badge b-payee">Cet appareil</span>' : '') + (d.appaire ? ' <span class="badge b-attente">Appairé</span>' : '') + (d.statut === 'bloque' ? ' <span class="badge b-annulee">Bloqué</span>' : '') +
            '<br><span class="petit muted">' + h(d.plateforme) + ' · dernière activité ' + dateFr(d.dernier_vu) + ' · ' + d.nb_connexions + ' connexion(s)</span></span>' + (d.courant ? '' : '<button class="sec petit-b" data-act="app-deconnecter" data-id="' + h(d.id) + '" data-dev="' + h(dev) + '">Déconnecter</button>') + '</div>';
        }).join('') + '<p class="petit muted">Téléphone perdu ? Appuyez sur « Déconnecter » : sa session est coupée immédiatement. Le propriétaire peut aussi le bloquer.</p>' +
        '<h4 style="margin-top:12px">Appairer cet appareil</h4><p class="petit muted">Saisissez le code à 8 caractères donné par le propriétaire' + (p.appairage_obligatoire ? ' (obligatoire pour ce réseau)' : '') + '.</p><div class="rang"><input id="code-app" placeholder="ABCD-2345" maxlength="9" autocapitalize="characters" style="text-transform:uppercase"><button data-act="app-appairer">Appairer</button></div></section>' +

        '<section class="carte"><h2>🏢 Entreprise rattachée</h2><div class="ligne"><span>Raison sociale</span><b>' + h(ent.entreprise_nom || '—') + '</b></div><div class="ligne"><span>Contact du siège</span><b>' + h(ent.entreprise_contact || '—') + '</b></div><div class="ligne"><span>Dernière lecture du catalogue</span><b>' + (cache ? dateFr(cache.date) + ' ' + new Date(cache.date).toLocaleTimeString('fr-FR') : '—') + '</b></div><div class="petit muted">🔒 Géré par le siège — Logiciel N°1. Ces informations ne se modifient pas ici ; pour une correction, contactez le propriétaire.</div></section>' +
        '<section class="carte"><h2>✉️ Demander une correction au siège</h2><p class="petit muted">Vous ne modifiez jamais ces informations vous-même : vous demandez, le propriétaire décide et vous répond ici.</p>' +
        '<label for="chg-sujet">Sujet</label><select id="chg-sujet"><option value="profil">Mon profil</option><option value="entreprise">Informations de l\'entreprise</option><option value="catalogue">Un produit du catalogue</option><option value="prix">Un prix</option><option value="autre">Autre</option></select>' +
        '<label for="chg-msg" style="margin-top:8px">Message (5 à 500 caractères)</label><textarea id="chg-msg" rows="3" maxlength="500"></textarea><button style="margin-top:8px" data-act="chg-envoyer">Envoyer la demande</button>' +
        (chg.length ? '<h4 style="margin-top:12px">Mes demandes</h4>' + chg.slice(0, 8).map(function (c) { return '<div class="ligne"><span><b>' + h(c.sujet) + '</b> · ' + dateFr(c.date) + '<br><span class="petit muted">' + h(c.message) + (c.reponse ? '<br>Réponse du siège : ' + h(c.reponse) : '') + '</span></span>' + badge(c.statut === 'en_attente' ? 'attente' : c.statut === 'traitee' ? 'payee' : 'annulee', c.statut === 'en_attente' ? 'En attente' : c.statut === 'traitee' ? 'Traitée' : 'Refusée') + '</div>'; }).join('') : '') + '</section>' +
        '<section class="carte"><h2>🔄 Synchronisation</h2><div class="ligne"><span>État</span><b class="' + etatLib[0] + '">' + etatLib[1] + '</b></div><div class="ligne"><span>En attente d\'envoi</span><b>' + fe.en_attente + '</b></div><div class="ligne"><span>En échec</span><b>' + fe.en_echec + '</b></div>' +
        (R.file.horlogeDecalee() ? '<div class="alerte orange">⏰ L\'heure de cet appareil est décalée de ' + Math.round(Math.abs(R.file.ecartHorloge()) / 60000) + ' min par rapport au serveur. Corrigez-la dans les réglages du téléphone, sinon les périodes des rapports seront fausses.</div>' : '') +
        (fe.alerte ? '<div class="alerte orange">La file dépasse 2 000 opérations : connectez-vous et synchronisez dès que possible.</div>' : '') +
        '<label for="mode-d" style="margin-top:8px">Mode données</label><select id="mode-d" data-ch="modedonnees"><option value="economie"' + (md === 'economie' ? ' selected' : '') + '>Économie — envoi manuel uniquement</option><option value="equilibre"' + (md === 'equilibre' ? ' selected' : '') + '>Équilibré — Wi-Fi souvent, données mobiles toutes les 30 min</option><option value="permanent"' + (md === 'permanent' ? ' selected' : '') + '>Permanent — chaque minute</option></select>' +
        '<div class="rang" style="margin-top:8px"><button data-act="sync-envoyer"' + (fe.en_attente ? '' : ' disabled') + '>Tout envoyer maintenant</button><button class="sec" data-act="sync-pause">' + (pause ? '▶️ Reprendre l\'envoi automatique' : '⏸️ Suspendre l\'envoi automatique') + '</button><button class="sec" data-act="recevoir">Tout recevoir</button><button class="sec" data-act="cache-reset">Réinitialiser le cache du catalogue</button><button class="sec" data-act="sync-diagnostic">Exporter le paquet de support</button><button class="sec" data-act="audit-csv">Exporter mon historique (CSV)</button></div>' +
        '<h4 style="margin-top:12px">Journal des 12 dernières opérations</h4>' + (jr.length ? '<div class="scroll-x"><table><thead><tr><th>Heure</th><th>Sens</th><th>Opération</th><th>Durée</th><th>Résultat</th></tr></thead><tbody>' + jr.map(function (x) { return '<tr><td>' + dateFr(x.date) + ' ' + new Date(x.date).toLocaleTimeString('fr-FR') + '</td><td>' + h(x.sens) + '</td><td>' + h(x.operation) + '</td><td class="num">' + x.duree_ms + ' ms</td><td>' + h(x.resultat) + (x.motif ? ' · ' + h(x.motif) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : vide('Aucune opération enregistrée.')) + '</section>' +

        '<section class="carte"><h2>🔒 Coffre chiffré (.vnd2)</h2><p class="petit muted">Sauvegarde chiffrée par votre PIN et <b>liée à cet appareil</b> : illisible sans le PIN, et refusée sur un autre appareil.</p><div class="rang"><button data-act="coffre-sauver">Créer un coffre</button><label class="bouton sec" style="cursor:pointer">Restaurer un coffre<input type="file" id="coffre-fichier" accept=".vnd2,application/json" style="display:none" data-ch="coffre-restaurer"></label></div></section>' +
        '<section class="carte"><h2>⚙️ Affichage et documents</h2><label for="fmt-f">Format de la facture PDF</label><select id="fmt-f" data-ch="formatfacture">' + Object.keys(R.pdf.FORMATS).map(function (k) { return '<option value="' + k + '"' + (k === formatFacture() ? ' selected' : '') + '>' + R.pdf.FORMATS[k] + '</option>'; }).join('') + '</select>' +
        '<label for="nom-app" style="margin-top:8px">Nom de cet appareil</label><div class="rang"><input id="nom-app" maxlength="40" value="' + h(R.auth.infoAppareil().nom) + '"><button class="sec" data-act="app-renommer">Enregistrer</button></div>' + '<label style="margin-top:10px;display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" style="width:auto;min-height:0" data-ch="grosboutons"' + (document.documentElement.classList.contains('gros-boutons') ? ' checked' : '') + '> Gros boutons (usage debout)</label></section>';
    });
  };
  function pinDemande(titre, texte) {
    return confirmer({ titre: titre, texte: texte, champs: '<input id="pin-saisie" type="password" inputmode="numeric" maxlength="6" placeholder="PIN à 6 chiffres" autocomplete="off">', oui: 'Valider' }).then(function (ok) { var v = $('#pin-saisie') ? $('#pin-saisie').value : ''; return ok ? v : null; });
  }
  function contenuCoffre() {
    if (CFG.mode !== 'supabase') return R.exports.sauvegarde(R.stockage.metier.lire(function (db) { return db; }));
    return JSON.stringify({ type: 'connecte', file: R.file.liste(), journal: R.file.journal(), cache: R.file.lireCache(etat.compte.id) });
  }
  Object.assign(ACTIONS, {
    'app-deconnecter': function (el) { appel('revoke_my_device', { id: el.dataset.id, appareil_courant: el.dataset.dev }).then(function () { toast('Appareil déconnecté.'); U.rendre(); }, function (e) { toast(msg(e), true); }); },
    'app-appairer': function () { api.appairer($('#code-app').value, R.auth.infoAppareil()).then(function () { toast('Appareil appairé.'); U.rendre(); }, function (e) { toast(msg(e), true); }); },
    'sync-envoyer': function () { U.traiterFile(true).then(function (r) { toast(r.envoyees + ' envoyée(s)' + (r.reportees ? ', ' + r.reportees + ' reportée(s)' : '') + (r.echecs ? ', ' + r.echecs + ' en échec' : '') + '.'); U.rendre(); }); },
    'chg-envoyer': function () { appel('request_change', { sujet: $('#chg-sujet').value, message: $('#chg-msg').value }).then(function () { toast('Demande envoyée au siège.'); U.rendre(); }, function (e) { toast(msg(e), true); }); },
    recevoir: function () { U.chargerCatalogue().then(function (p) { toast('Catalogue actualisé : ' + p.length + ' produit(s).'); U.rendre(); }, function (e) { toast(msg(e), true); }); },
    'app-renommer': function () { var v = $('#nom-app').value.trim().slice(0, 40); if (v.length < 2) return toast('Nom trop court.', true); try { localStorage.setItem('rv-appareil-nom', v); } catch (e) { /* ignoré */ } toast('Nom enregistré : il sera visible du propriétaire à la prochaine connexion.'); },
    'sync-pause': function () { try { localStorage.setItem('rv-envoi-suspendu', pauseEnvoi() ? '0' : '1'); } catch (e) { /* ignoré */ } toast(pauseEnvoi() ? 'Envoi automatique suspendu : la file est gardée, rien n\'est perdu.' : 'Envoi automatique repris.'); U.demarrerSynchro(); U.rendre(); },
    'cache-reset': function () { var n = R.file.effacerCacheCommercial(); toast(n + ' cache(s) effacé(s). La file d\'envoi n\'est pas touchée.'); U.rendre(); },
    'sync-diagnostic': function () { telecharger(R.exports.nomFichier('diagnostic', etat.compte.seller_no, null, 'json'), JSON.stringify(R.file.diagnostic(), null, 1), 'application/json'); toast('Paquet de support créé : aucun client, aucun montant.'); },
    'audit-csv': function () {
      appel('get_my_audit', { limite: 2000 }).then(function (l) {
        var cols = [{ titre: 'Date', valeur: function (r) { return r.date; } }, { titre: 'Action', cle: 'action' }, { titre: 'Résultat', cle: 'resultat' }, { titre: 'Objet', cle: 'objet_type' }, { titre: 'Référence', cle: 'objet_id' }, { titre: 'Motif', cle: 'motif' }];
        telecharger(R.exports.nomFichier('historique', etat.compte.seller_no, null, 'csv'), R.exports.csv(cols, l), 'text/csv;charset=utf-8'); toast(l.length + ' ligne(s) exportée(s).');
      }, function (e) { toast(msg(e), true); });
    },
    'coffre-sauver': function () {
      pinDemande('Créer un coffre chiffré', 'Saisissez votre PIN : il protège le fichier.').then(function (pin) {
        if (!pin) return; return api.reverifierPin(etat.token, pin).then(function () { return R.coffre.chiffrer(contenuCoffre(), pin, R.auth.infoAppareil().appareil_id); }).then(function (c) {
          telecharger(R.exports.nomFichier('coffre', etat.compte.seller_no, null, 'vnd2'), c, 'application/json'); toast('Coffre créé.');
        }, function (e) { toast(msg(e), true); });
      });
    }
  });
  Object.assign(CHANGES, {
    formatfacture: function (el) { try { localStorage.setItem('rv-format-facture', el.value); } catch (e) { /* ignoré */ } toast('Format : ' + R.pdf.FORMATS[el.value] + '.'); },
    modedonnees: function (el) { try { localStorage.setItem('rv-mode-donnees', el.value); } catch (e) { /* ignoré */ } toast('Mode données : ' + el.options[el.selectedIndex].text.split(' — ')[0] + '.'); U.demarrerSynchro(); },
    grosboutons: function (el) { document.documentElement.classList.toggle('gros-boutons', el.checked); try { localStorage.setItem('rv-gros-boutons', el.checked ? '1' : '0'); } catch (e) { /* ignoré */ } },
    'coffre-restaurer': function (el) {
      var f = el.files && el.files[0]; if (!f) return;
      var fr = new FileReader(); fr.onload = function () {
        pinDemande('Restaurer le coffre', 'Saisissez le PIN utilisé à la création du coffre.').then(function (pin) {
          if (!pin) return; return R.coffre.dechiffrer(String(fr.result), pin, R.auth.infoAppareil().appareil_id).then(function (clair) {
            if (CFG.mode !== 'supabase') {
              var r = R.exports.lireSauvegarde(clair); if (!r.ok) throw new Error(r.erreur);
              return confirmer({ titre: 'Remplacer les données de cet appareil ?', texte: r.ventes + ' vente(s) dans le coffre. Les données actuelles seront remplacées.', oui: 'Restaurer', danger: true }).then(function (ok) { if (ok) { R.stockage.metier.remplacer(r.db); toast('Coffre restauré.'); U.rendre(); } });
            }
            var o = JSON.parse(clair); if (o.type !== 'connecte') throw new Error('Ce coffre vient du mode autonome.');
            localStorage.setItem('rv-file-envoi-v1', JSON.stringify(o.file || [])); toast('File d\'envoi restaurée : ' + (o.file || []).length + ' opération(s).'); U.rendre();
          });
        }).catch(function (e) { toast(msg(e), true); });
      }; fr.readAsText(f);
    }
  });

  /* =================== SYNCHRONISATION AUTOMATIQUE (mode connecté) =================== */
  var minuteur = null;
  U.traiterFile = function (force) {
    var envoi = api.envoyerDirect || function (j, n, c) { return api.appeler(j, n, c); };
    return R.file.traiter(envoi, etat.token, !!force);
  };
  U.demarrerSynchro = function () {
    if (minuteur) { clearInterval(minuteur); minuteur = null; }
    if (CFG.mode !== 'supabase' || pauseEnvoi()) return;
    var cnx = navigator.connection, ms = R.file.intervalleMs(modeDonnees(), !!(cnx && cnx.type === 'cellular'));
    if (!ms) return;
    minuteur = setInterval(function () { if (etat.token && navigator.onLine !== false && R.file.etat().en_attente) U.traiterFile(false); }, Math.min(ms, 60000));
  };
  var _lastPullN2 = 0;
  function _autoResyncN2(force) {
    if (!etat.token || CFG.mode !== 'supabase' || navigator.onLine === false) return;
    var now = Date.now();
    if (!force && now - _lastPullN2 < 10000) return;
    _lastPullN2 = now;
    try { if (modeDonnees() !== 'economie') U.traiterFile(!!force).then(function (r) { if (r && r.envoyees) toast(r.envoyees + ' opération(s) en attente envoyée(s).', 'info'); }).catch(function () {}); } catch (e) {}
    try { if (typeof U.rendre === 'function') U.rendre(); } catch (e) {}
  }
  window.addEventListener('online', function () { _autoResyncN2(true); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && navigator.onLine !== false) _autoResyncN2(false); });
  window.addEventListener('storage', function (e) { if (e && (e.key === 'socle_dev31_boutique_catalogue' || e.key === 'socle_dev31_sync_events')) _autoResyncN2(false); });
  try { if (localStorage.getItem('rv-gros-boutons') === '1') document.documentElement.classList.add('gros-boutons'); } catch (e) { /* ignoré */ }

  /* =================== LIEN PUBLIC D'UNE FACTURE PARTAGÉE =================== */
  U.afficherPartage = function (token) {
    var z = document.getElementById('connexion'); if (!z) return;
    (api.facturePartagee ? api.facturePartagee(token) : Promise.reject(new Error('indisponible'))).then(function (f) {
      z.innerHTML = '<div class="carte" style="max-width:560px;margin:24px auto"><h2>Facture ' + h(f.numero) + '</h2><p class="muted petit">' + h(f.entreprise) + ' · ' + dateFr(f.date) + ' · ' + h(f.client) + '</p>' +
        '<div class="scroll-x"><table><tbody>' + f.lignes.map(function (l) { return '<tr><td>' + h(l.produit) + ' ' + h(l.variante || '') + '</td><td class="num">' + O.nombreFr(l.quantite) + ' ' + h(l.unite) + '</td><td class="num">' + mga(l.total_ligne) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<div class="ligne grand"><span>Total</span><b>' + mga(f.total) + '</b></div><div class="ligne"><span>Reste à payer</span><b>' + mga(f.solde) + '</b></div>' + (f.annulee ? '<div class="alerte rouge">Facture annulée.</div>' : '') + '<p class="petit muted">Lien valable jusqu\'au ' + dateFr(f.expire) + '.</p></div>';
    }, function (e) { z.innerHTML = '<div class="carte centre" style="max-width:480px;margin:40px auto"><h3>Lien indisponible</h3><p class="muted">' + h(msg(e)) + '</p></div>'; });
  };
  /* Réinitialisation décidée par le propriétaire : appliquée à l'ouverture de Compte, puis accusée réception. */
  function appliquerReinitialisations() {
    return appel('list_my_resets').then(function (liste) {
      return (liste || []).filter(function (r) { return r.statut === 'approuvee' && !r.accuse; }).reduce(function (p, r) {
        return p.then(function () {
          var neuves = R.prefs.reinitialiser(etat.compte.id);
          etat.prefs = neuves; R.prefs.appliquer(neuves);
          return appel('ack_reset', { id: r.id }).then(function () { toast('Vos préférences ont été réinitialisées par le propriétaire.'); });
        });
      }, Promise.resolve());
    }).catch(function () { /* hors ligne : rien n'est perdu, on réessaiera */ });
  }
  function carteDemandeReinit(liste) {
    var r = (liste || [])[0];
    if (!r) return '';
    var lib = { en_attente: ['b-attente', 'En attente du propriétaire'], approuvee: ['b-payee', 'Approuvée'], refusee: ['b-annulee', 'Refusée'] }[r.statut] || ['b-attente', r.statut];
    return '<section class="carte"><h4>Ma demande de réinitialisation</h4><div class="ligne"><span>' + h(r.motif) + '<br><span class="petit muted">' + dateFr(r.date) + (r.reponse ? ' · Réponse : ' + h(r.reponse) : '') + '</span></span>' + badge(lib[0].replace('b-', ''), lib[1]) + '</div></section>';
  }
  /* I7 : l'enveloppe est appliquée à l'écran compte, QUEL QUE SOIT l'ordre de chargement des fichiers. */
  var enveloppeCompte = function (base) {
    return function () {
      var args = arguments, self = this;
      return Promise.all([appliquerReinitialisations(), appel('list_my_resets').catch(function () { return []; })]).then(function (r) {
        return Promise.resolve(base.apply(self, args)).then(function (html) { return carteDemandeReinit(r[1]) + html; });
      });
    };
  };
  if (U.compteMonte) VUES.compte = enveloppeCompte(VUES.compte);
  else { U.enveloppesCompte = U.enveloppesCompte || []; U.enveloppesCompte.push(enveloppeCompte); }

  /* Messagerie : conversation avec le propriétaire. Rafraîchie toutes les 5 s pendant que l'écran est ouvert (6 h–18 h). */
  function photoHtml(src, nom) {
    var ini = String(nom || '?').replace(/^Vendeur N°\d+\s*/, '').trim().charAt(0).toUpperCase() || '?';
    return src ? '<img src="' + src + '" alt="" style="width:28px;height:28px;border-radius:50%;object-fit:cover">'
      : '<span style="width:28px;height:28px;border-radius:50%;background:#0b5d45;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:.8em">' + h(ini) + '</span>';
  }
  /* Photo de profil : réduite à 96 px en JPEG (30 Ko au plus) avant envoi. */
  function photoReduite(fichier) {
    return new Promise(function (ok, ko) {
      if (!fichier || !/^image\//.test(fichier.type)) return ko(new Error('Choisissez une image.'));
      var lecteur = new FileReader();
      lecteur.onerror = function () { ko(new Error('Lecture impossible.')); };
      lecteur.onload = function () {
        var img = new Image();
        img.onerror = function () { ko(new Error('Image illisible.')); };
        img.onload = function () {
          var c = document.createElement('canvas'); c.width = 96; c.height = 96;
          var cote = Math.min(img.width, img.height), x = (img.width - cote) / 2, y = (img.height - cote) / 2;
          c.getContext('2d').drawImage(img, x, y, cote, cote, 0, 0, 96, 96);
          var q = [0.8, 0.6, 0.4], url = '';
          for (var i = 0; i < q.length; i++) { url = c.toDataURL('image/jpeg', q[i]); if (url.length <= 30000) return ok(url); }
          ko(new Error('Photo trop lourde, choisissez une autre image.'));
        };
        img.src = lecteur.result;
      };
      lecteur.readAsDataURL(fichier);
    });
  }
  U.ACTIONS['photo-profil'] = function () {
    var champ = document.getElementById('photo-profil-fichier');
    if (champ) champ.click();
  };
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'photo-profil-fichier') return;
    photoReduite(e.target.files && e.target.files[0]).then(function (url) {
      return appel('set_my_avatar', { image: url });
    }).then(function () { toast('Photo de profil enregistrée.'); U.rendre(); }, function (err) { toast(err.message || 'Photo refusée', true); });
  });
  function carteProfil() {
    return '<section class="carte"><h2>🖼️ Ma photo de profil</h2><p class="muted petit">Visible dans la discussion. Image réduite automatiquement (96 px).</p>' +
      '<input type="file" id="photo-profil-fichier" accept="image/*" style="display:none"><button data-act="photo-profil">Choisir une photo</button></section>';
  }
  function bulles(rows) {
    if (!rows.length) return '<p class="muted petit">Aucun message pour l’instant.</p>';
    return rows.map(function (m) {
      var moi = etat.f.chatGroupe ? ((etat.compte && m.auteur_numero === etat.compte.numero) || m.auteur === (etat.compte && etat.compte.nom_affichage)) : (m.expediteur === 'seller');
      var prop = m.auteur_numero === 1 && m.expediteur === 'owner';
      var badge = prop ? '<span style="background:#0b5d45;color:#fff;border-radius:6px;padding:0 6px;font-size:.75em">PROPRIÉTAIRE</span>' : '';
      var nom = prop ? 'Propriétaire' : (m.auteur || (m.auteur_numero ? 'Vendeur N°' + m.auteur_numero : 'Vendeur'));
      var entete = etat.f.chatGroupe ? '<div class="petit" style="display:flex;align-items:center;gap:6px;margin-bottom:2px">' + photoHtml(m.avatar, nom) + '<b>' + h(nom) + '</b> ' + badge + '</div>' : '';
      return '<div style="display:flex;justify-content:' + (moi ? 'flex-end' : 'flex-start') + ';margin:6px 0"><div style="max-width:80%;padding:8px 10px;border-radius:12px;color:#122019;background:' + (moi ? '#d8f0e4' : '#f1f3f2') + '">' +
        entete + h(m.texte) + '<div class="petit muted" style="text-align:right">' + dateFr(m.date).slice(-8) + '</div></div></div>';
    }).join('');
  }
  function chatHtml(rows) {
    var g = !!etat.f.chatGroupe;
    return carteProfil() + '<section class="carte"><h2>💬 Messages</h2>' +
      '<div><button class="' + (!g ? 'actif' : '') + '" data-act="chat-canal" data-g="0">Propriétaire</button> <button class="' + (g ? 'actif' : '') + '" data-act="chat-canal" data-g="1">👥 Groupe</button></div>' +
      '<p class="muted petit">' + (g ? 'Discussion de groupe : le propriétaire et tous les vendeurs.' : 'Conversation privée avec le propriétaire.') + '</p>' +
      '<div id="chat-fil">' + bulles(rows) + '</div>' +
      '<textarea id="chat-texte" rows="2" maxlength="2000" placeholder="Votre message…" style="width:100%;margin-top:8px"></textarea>' +
      '<button style="margin-top:6px" data-act="chat-envoyer">Envoyer</button> <button style="margin-top:6px" data-act="chat-partager">Partager ce texte</button><div id="chat-partage"></div></section>';
  }
  VUES.messages = function () {
    return appel('list_chat', { groupe: !!etat.f.chatGroupe }).then(function (rows) { return chatHtml(rows || []); });
  };
  /* Partage vers les applications (liens directs ; WeChat passe par le menu de partage du téléphone). */
  function panneauPartage(texte) {
    var t = encodeURIComponent(texte);
    return '<div class="petit" style="margin-top:6px"><b>Partager vers :</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' +
      '<a class="mini" href="https://wa.me/?text=' + t + '" target="_blank" rel="noopener">WhatsApp</a>' +
      '<a class="mini" href="https://t.me/share/url?url=&text=' + t + '" target="_blank" rel="noopener">Telegram</a>' +
      '<a class="mini" href="https://www.facebook.com/sharer/sharer.php?quote=' + t + '" target="_blank" rel="noopener">Facebook</a>' +
      '<button class="mini" data-act="partager-wechat">WeChat / autres</button></div></div>';
  }
  U.ACTIONS['chat-partager'] = function () {
    var champ = $('#chat-texte'), texte = champ ? champ.value.trim() : '';
    if (!texte) return toast('Écrivez le texte à partager.', true);
    var zone = document.getElementById('chat-partage');
    if (zone) zone.innerHTML = panneauPartage(texte);
  };
  U.ACTIONS['partager-wechat'] = function () {
    var champ = $('#chat-texte'), texte = champ ? champ.value.trim() : '';
    if (navigator.share) { navigator.share({ text: texte }).catch(function () { /* annulé */ }); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(texte).then(function () { toast('Texte copié : collez-le dans WeChat.'); }, function () { toast('Copie impossible : sélectionnez le texte.', true); });
  };
  U.ACTIONS['chat-canal'] = function (el) { etat.f.chatGroupe = el.dataset.g === '1'; U.rendre(); };
  U.ACTIONS['chat-envoyer'] = function () {
    var champ = $('#chat-texte'), texte = champ ? champ.value.trim() : '';
    if (!texte) return toast('Écrivez un message avant d’envoyer.', true);
    appel('send_chat', { texte: texte, groupe: !!etat.f.chatGroupe }).then(function () { if (champ) champ.value = ''; if (window.SOCLE_FEDERATEUR) window.SOCLE_FEDERATEUR.diffuserEvenementSync('message', { groupe: !!etat.f.chatGroupe }); U.rendre(); }, function (e) { toast(msg(e), true); });
  };
  setInterval(function () {
    if (!etat || etat.vue !== 'messages' || !etat.compte || CFG.mode !== 'supabase' || document.hidden) return;
    if (!R.cadence || !R.cadence.dansPlage(new Date())) return;
    var champ = document.getElementById('chat-texte');
    if (champ && document.activeElement === champ) return;
    appel('list_chat', { groupe: !!etat.f.chatGroupe }).then(function (rows) {
      var fil = document.getElementById('chat-fil');
      if (fil && (document.activeElement !== champ)) fil.innerHTML = bulles(rows || []);
    }, function () { /* hors ligne */ });
  }, 5000);
  /* Mon profil (024) : fiche complète, modifiable par chacun pour soi seulement. */
  function champProfil(id, libelle, valeur, type) {
    return '<label style="display:block;margin-top:8px">' + libelle + '<input id="' + id + '" type="' + (type || 'text') + '" value="' + h(valeur || '') + '" style="width:100%"></label>';
  }
  VUES.monprofil = function () {
    return appel('get_my_profile', {}).catch(function () { return {}; }).then(function (f) {
      f = f || {};
      return appel('list_team_prenoms', {}).catch(function () { return []; }).then(function (equipe) {
      var autres = (equipe || []).filter(function (m) { return !m.moi; });
      var liste = autres.map(function (m) { return '<div class="sub"><b>' + (m.role === 'owner' ? 'Propriétaire' : 'Vendeur N°' + m.numero) + '</b> : ' + (m.prenom ? h(m.prenom) : '<span class="muted">prénom non renseigné</span>') + '</div>'; }).join('');
      return carteProfil() + '<section class="carte"><h2>👤 Mon profil</h2><p class="muted petit">Votre prénom est visible par toute l’équipe. Les autres informations sont privées : seul le propriétaire les voit.</p>' +
        champProfil('pf-prenom', 'Prénom (visible par l’équipe)', f.prenom) + champProfil('pf-nom', 'Nom complet (privé)', f.nom_complet) + champProfil('pf-adresse', 'Adresse', f.adresse) + champProfil('pf-ville', 'Lieu / ville', f.ville) +
        champProfil('pf-tel', 'Numéro de téléphone', f.telephone, 'tel') + champProfil('pf-naiss', 'Date de naissance', f.date_naissance, 'date') +
        champProfil('pf-lieu', 'Lieu de naissance', f.lieu_naissance) +
        '<button style="margin-top:10px" data-act="profil-enregistrer">Enregistrer mon profil</button></section>' +
        '<section class="carte"><h2>👥 Mon équipe</h2>' + (liste || '<p class="muted petit">Aucun autre membre pour le moment.</p>') + '</section>';
      });
    });
  };
  U.ACTIONS['profil-enregistrer'] = function () {
    var v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
    appel('set_my_profile', { prenom: v('pf-prenom'), nom_complet: v('pf-nom'), adresse: v('pf-adresse'), ville: v('pf-ville'), telephone: v('pf-tel'), date_naissance: v('pf-naiss'), lieu_naissance: v('pf-lieu') })
      .then(function () { toast('Profil enregistré.'); U.rendre(); }, function (e) { toast(msg(e), true); });
  };
  /* Scan : caméra (téléphone, ordinateur, caméra USB) ou saisie. Quantité choisie AVANT ou APRÈS le scan :
     un seul scan par référence, puis ×N. Réglages mémorisés sur l'appareil. */
  var flux = null, detecteur = null, minuteur = null, dernierCode = '', dernierInstant = 0;
  function reglageScan(cle, defaut) {
    var S = window.SOCLE_FEDERATEUR;
    if (S && S.lireReglagesLecture) {
      var cfg = S.lireReglagesLecture();
      if (cle === 'bip') return cfg.bip;
      if (cle === 'garder') return cfg.garderQuantite;
    }
    var v = null; try { v = localStorage.getItem('rv.scan.' + cle); } catch (e) {} return v === null ? defaut : v === '1';
  }
  function enregistrerScan(cle, valeur) {
    var S = window.SOCLE_FEDERATEUR;
    if (S && S.sauverReglagesLecture) {
      var patch = {};
      if (cle === 'bip') patch.bip = !!valeur;
      if (cle === 'garder') patch.garderQuantite = !!valeur;
      S.sauverReglagesLecture(patch);
    }
    try { localStorage.setItem('rv.scan.' + cle, valeur ? '1' : '0'); } catch (e) {}
  }
  function arreterCamera() { if (minuteur) { clearInterval(minuteur); minuteur = null; } if (flux) { flux.getTracks().forEach(function (t) { t.stop(); }); flux = null; } }
  function quantiteScan() { var q = parseInt(etat.f.scanQte || 1, 10); return q >= 1 && q <= 999 ? q : 1; }
  function codeTrouve(code) {
    var maintenant = Date.now();
    if (code === dernierCode && maintenant - dernierInstant < 1500) return; /* même étiquette : pas de double ajout */
    dernierCode = code; dernierInstant = maintenant;
    var q = quantiteScan();
    if (!R.codebarre || !R.codebarre.valide(code)) { if (R.sons) R.sons.erreur(); return toast('Code illisible : recommencez le scan.', true); }
    var local = chercherCodeLocal(code);
    if (local) return ajouterScanne(local, q);
    appel('find_variant_by_code', { code: code }).then(function (r) { ajouterScanne(r, q); }, function (e) {
      if (R.sons && reglageScan('bip', true)) R.sons.erreur();
      toast(e.message && e.message.indexOf('code_inconnu') >= 0 ? 'Code inconnu : vérifiez l’étiquette.' : msg(e), true);
    });
  }
  function ajouterScanne(r, q) {
    var ok = U.ajouterAuPanier(r.variante_id, q);
    if (ok === false) { if (R.sons) R.sons.erreur(); return toast('Produit indisponible pour votre compte.', true); }
    if (reglageScan('bip', true) && R.sons) R.sons.ok();
    toast(r.produit + ' (' + r.variante + ') × ' + q + ' ajouté.');
    if (!reglageScan('garder', false)) etat.f.scanQte = 1;
    U.rendre();
  }
  /* Codes gardés sur l'appareil : la lecture marche sans Internet. */
  function cleCodes() { return 'rv.codes.' + (etat.compte ? etat.compte.id : 'x'); }
  function chercherCodeLocal(code) {
    try { var liste = JSON.parse(localStorage.getItem(cleCodes()) || '[]'); return liste.filter(function (x) { return x.code === code; })[0] || null; } catch (e) { return null; }
  }
  function majCodesLocaux() {
    if (!etat.compte || navigator.onLine === false) return;
    appel('list_seller_codes', {}).then(function (liste) { try { localStorage.setItem(cleCodes(), JSON.stringify(liste || [])); } catch (e) {} }, function () { /* hors ligne */ });
  }
  VUES.scanner = function () {
    setTimeout(majCodesLocaux, 0);
    var q = quantiteScan(), chips = [1, 6, 12, 24, 30, 50].map(function (n) {
      return '<button class="mini' + (q === n ? ' on' : '') + '" data-act="scan-qte" data-n="' + n + '">×' + n + '</button>';
    }).join(' ');
    return '<section class="carte"><h2>📷 Scanner un produit</h2>' +
      '<p class="muted petit">Un seul scan par référence : choisissez la quantité, puis scannez. Exemple : ×12 pour 12 yaourts identiques.</p>' +
      '<div><b>Quantité :</b> <span id="scan-qte-aff">' + q + '</span></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">' + chips + '</div>' +
      '<div style="display:flex;gap:6px;align-items:center"><input id="scan-qte" type="number" min="1" max="999" value="' + q + '" style="width:110px"><button class="mini" data-act="scan-qte-set">Appliquer</button></div>' +
      '<label style="display:block;margin-top:8px"><input type="checkbox" data-act="scan-reglage" data-cle="garder"' + (reglageScan('garder', false) ? ' checked' : '') + '> Garder la quantité après chaque scan</label>' +
      '<label style="display:block"><input type="checkbox" data-act="scan-reglage" data-cle="bip"' + (reglageScan('bip', true) ? ' checked' : '') + '> Son : bip si reconnu, « bib » si erreur</label>' +
      '<video id="scan-video" playsinline muted style="width:100%;max-height:40vh;background:#000;display:none;margin-top:8px"></video>' +
      '<select id="scan-camera" style="width:100%;margin-top:6px"><option value="">Caméra par défaut</option></select>' +
      '<div style="display:flex;gap:6px;margin-top:6px"><button data-act="scan-demarrer">Démarrer la caméra</button><button class="fant" data-act="scan-arreter">Arrêter</button></div>' +
      '<p id="scan-etat" class="petit muted"></p>' +
      '<label style="display:block;margin-top:10px">Ou saisir le code<input id="scan-code" type="text" maxlength="40" style="width:100%" placeholder="ex. RV1A2B3C4D"></label>' +
      '<button style="margin-top:6px" data-act="scan-saisie">Ajouter ce produit</button> <button class="mini" data-act="scan-panier">Voir le panier</button></section>';
  };
  U.ACTIONS['scan-qte'] = function (el) { etat.f.scanQte = Number(el.dataset.n); U.rendre(); };
  U.ACTIONS['scan-qte-set'] = function () { var c = document.getElementById('scan-qte'), n = parseInt(c ? c.value : 1, 10); etat.f.scanQte = n >= 1 && n <= 999 ? n : 1; U.rendre(); };
  U.ACTIONS['scan-reglage'] = function (el) { enregistrerScan(el.dataset.cle, el.checked); };
  U.ACTIONS['scan-panier'] = function () { U.aller('ventes'); };
  U.ACTIONS['scan-demarrer'] = function () {
    var etat = document.getElementById('scan-etat'), video = document.getElementById('scan-video');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { if (etat) etat.textContent = 'Caméra indisponible sur cet appareil : utilisez la saisie du code.'; return; }
    var camera = document.getElementById('scan-camera');
    var contrainte = camera && camera.value ? { video: { deviceId: { exact: camera.value } } } : { video: { facingMode: 'environment' } };
    navigator.mediaDevices.getUserMedia(contrainte).then(function (s) {
      arreterCamera(); flux = s; video.srcObject = s; video.style.display = 'block'; video.play();
      navigator.mediaDevices.enumerateDevices().then(function (liste) {
        if (!camera) return;
        camera.innerHTML = '<option value="">Caméra par défaut</option>' + liste.filter(function (d) { return d.kind === 'videoinput'; }).map(function (d, i) {
          return '<option value="' + d.deviceId + '">' + (d.label || 'Caméra ' + (i + 1)) + '</option>';
        }).join('');
      });
      var S = window.SOCLE_FEDERATEUR;
      var prep = (S && S.creerDetecteurCodes) ? S.creerDetecteurCodes() : Promise.resolve(('BarcodeDetector' in window) ? new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] }) : null);
      prep.then(function (det) {
        if (!det) { if (etat) etat.textContent = 'Lecture automatique non disponible sur ce navigateur : saisissez le code ci-dessous.'; return; }
        detecteur = det;
        var debut = Date.now(), dernierAvis = 0, cfg = (S && S.lireReglagesLecture) ? S.lireReglagesLecture() : { intervalMs: 350 };
        if (etat) etat.textContent = 'Recherche du code (EAN, Code 128/39, UPC, QR)…';
        minuteur = setInterval(function () {
          detecteur.detect(video).then(function (r) {
            if (r && r.length) { debut = Date.now(); codeTrouve(r[0].rawValue); return; }
            var attente = Date.now() - debut;
            if (attente > 4000 && etat) {
              etat.textContent = 'Image floue ou code non visible : rapprochez le téléphone, stabilisez-le et éclairez le code.';
              if (Date.now() - dernierAvis > 8000) { dernierAvis = Date.now(); if (R.sons && reglageScan('bip', true)) R.sons.erreur(); }
            }
          }, function () { /* image non prête */ });
        }, cfg.intervalMs || 350);
      });
    }, function () { if (etat) etat.textContent = 'Accès à la caméra refusé : autorisez-la, ou saisissez le code.'; });
  };
  U.ACTIONS['scan-arreter'] = function () { arreterCamera(); var v = document.getElementById('scan-video'); if (v) v.style.display = 'none'; };
  U.ACTIONS['scan-saisie'] = function () {
    var c = document.getElementById('scan-code'), code = c ? c.value.trim().toUpperCase() : '';
    if (!code) return toast('Saisissez le code.', true);
    codeTrouve(code);
  };
  /* Cadence de synchronisation (voir noyau/cadence.js) : 6 h–18 h, toutes les 30 s, mode connecté seulement. */
  var empreinteCatalogue = '';
  R.cadence.demarrer(function () {
    if (!etat || !etat.token || !etat.compte || CFG.mode !== 'supabase') return;
    U.traiterFile(false).then(function (r) {
      if (r && r.envoyees) { toast(r.envoyees + ' opération(s) envoyée(s).', 'info'); if (R.cadence.peutRedessiner()) U.rendre(); }
    }, function () { /* hors ligne : rien n'est perdu */ });
    U.chargerCatalogue().then(function (p) {
      var empreinte = JSON.stringify(p).length + ':' + (p.length || 0);
      if (empreinte !== empreinteCatalogue) {
        var premiere = empreinteCatalogue === '';
        empreinteCatalogue = empreinte;
        if (!premiere && R.cadence.peutRedessiner() && etat.vue === 'catalogue') U.rendre();
      }
    }, function () { /* hors ligne */ });
  });

  /* Lien public : #/partage/<jeton> affiche la facture partagée à la place de l'écran de connexion. */
  var m = /^#\/partage\/([0-9a-f]{48})$/.exec(location.hash || '');
  if (m) {
    var comptes = U.ecranComptes, jeton = m[1];
    U.ecranComptes = function (message) { if (!etat.token) return U.afficherPartage(jeton); return comptes(message); };
  }
})();
