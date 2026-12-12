/* ÉCRAN « Clients & créances » — comptes clients (factures, encaissements), relances par WhatsApp / SMS. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function nbPanier() { return U.nbPanier ? U.nbPanier() : 0; } function sortir(m) { return U.sortir(m); }

  function telIntl(t) { var d = String(t || '').replace(/[^\d+]/g, ''); if (!d) return ''; if (d.charAt(0) === '+') return d.slice(1); d = d.replace(/^00/, ''); return /^0\d{8,9}$/.test(d) ? '261' + d.slice(1) : d; }
  function messageRelance(nom, total, numeros) {
    return 'Bonjour ' + nom + ', il vous reste ' + mga(total) + ' à régler' + (numeros.length ? ' (facture' + (numeros.length > 1 ? 's' : '') + ' ' + numeros.slice(0, 4).join(', ') + (numeros.length > 4 ? '…' : '') + ')' : '') + '. Merci de votre confiance !';
  }
  function formulaire(c) {
    c = c || {};
    return '<label for="mc-nom">Nom</label><input id="mc-nom" maxlength="80" value="' + h(c.nom || '') + '" placeholder="ex : Mme Rasoa"><label for="mc-tel">Téléphone (pour les relances)</label><input id="mc-tel" inputmode="tel" maxlength="30" value="' + h(c.telephone || '') + '" placeholder="034 00 000 00">' +
      '<label for="mc-adr">Adresse</label><input id="mc-adr" maxlength="120" value="' + h(c.adresse || '') + '"><label for="mc-not">Notes</label><textarea id="mc-not" rows="2" maxlength="300">' + h(c.notes || '') + '</textarea>';
  }
  function lireFormulaire(id) { var o = { nom: $('#mc-nom').value, telephone: $('#mc-tel').value, adresse: $('#mc-adr').value, notes: $('#mc-not').value }; if (id) o.client_id = id; return o; }
  function ficheClient(c, factures) {
    var mes = factures.filter(function (r) { return r.client_id === c.id && !r.annulee; }), du = 0, tot = 0; mes.forEach(function (r) { du += r.solde; tot += r.total_net; });
    var vus = mes.slice(0, 5);
    return '<section class="carte compte-client" id="sec-' + h(c.id) + '"><div class="entete-sec"><div><h3 style="margin:0">' + h(c.nom) + (c.partage ? ' <span class="badge b-service">Commun</span>' : '') + '</h3><div class="petit muted">' + h(c.telephone || 'Pas de contact') + (c.adresse ? ' · ' + h(c.adresse) : '') + '</div></div>' +
      '<div class="droite"><div class="grand-ko ' + (du > 0 ? 'ko' : 'ok') + '">' + nb(du) + '</div><div class="petit muted" style="text-align:left;max-width:14em;margin-left:auto;font-weight:400">Reste dû sur un total de ' + mga(tot) + '</div></div></div>' +
      '<div class="petit muted">' + mes.length + ' facture(s)</div>' + (vus.length ? '<div class="cl-head"><span>Date</span><span>Facture</span><span>Montant</span><span>Payé</span><span>Reste</span><span>Statut</span><span></span></div>' + vus.map(function (r) {
        return '<div class="cl-row cliquable" data-act="aller" data-vue="facture" data-id="' + r.id + '"><span class="muted">' + O.dateFr(r.date) + '</span><b class="nb">' + h(r.numero) + '</b><span>' + nb(r.total_net) + '</span><span class="ok">' + nb(r.encaisse) + '</span><span class="' + (r.solde > 0 ? 'ko' : 'muted') + '">' + nb(r.solde) + '</span><span>' + badge(r.statut, r.statut_libelle, r.en_retard) + '</span><span class="droite">' + (r.solde > 0 ? '<button class="sec petit-b" data-act="encaisser" data-id="' + r.id + '">Encaisser</button>' : '') + '</span></div>';
      }).join('') + (mes.length > vus.length ? '<button class="fant petit-b" style="margin-top:8px" data-act="client-factures" data-nom="' + h(c.nom) + '">Voir les ' + mes.length + ' factures</button>' : '') : '') +
      '<div class="actions-client"><button class="fant petit-b" data-act="client-vendre" data-id="' + h(c.id) + '">🛒 Nouvelle facture</button>' +
      (c.propre ? '<button class="fant petit-b" data-act="client-encaisser" data-id="' + h(c.id) + '" data-du="' + du + '"' + (du > 0 ? '' : ' disabled') + '>💰 Encaisser un montant</button><button class="fant petit-b" data-act="client-tout" data-id="' + h(c.id) + '" data-du="' + du + '"' + (du > 0 ? '' : ' disabled') + '>✔ Encaisser tout</button><button class="fant petit-b" data-act="client-modifier" data-id="' + h(c.id) + '">✏️ Modifier</button>' : '') + '</div></section>';
  }
  function relances(clients, factures) {
    var dettes = {}, ordre = [];
    factures.forEach(function (r) { if (r.annulee || r.solde <= 0) return; var d = dettes[r.client_id]; if (!d) { d = dettes[r.client_id] = { id: r.client_id, nom: r.client_nom, total: 0, numeros: [], retard: false }; ordre.push(d); } d.total += r.solde; d.numeros.push(r.numero); if (r.en_retard) d.retard = true; });
    ordre.sort(function (a, b) { return b.total - a.total; });
    return '<section class="carte" id="sec-relances"><div class="entete-sec"><h2>💬 Relances clients · ' + ordre.length + '</h2></div><p class="muted petit">Un message de rappel est préparé pour chaque client qui doit encore de l\'argent. Vous le vérifiez puis vous l\'envoyez depuis WhatsApp ou SMS.</p>' +
      (ordre.length ? '<div class="rel-head"><span>Client</span><span>Reste à payer</span><span class="droite">Relancer</span></div>' + ordre.map(function (d) {
        var c = clients.filter(function (x) { return x.id === d.id; })[0] || {}, tel = telIntl(c.telephone), txt = encodeURIComponent(messageRelance(d.nom, d.total, d.numeros));
        return '<div class="rel-row"><span><b>' + h(d.nom) + '</b>' + (d.retard ? ' <span class="badge b-retard">En retard</span>' : '') + '<div class="petit muted">' + h(c.telephone || 'Pas de contact') + '</div></span><span class="nb ko">' + mga(d.total) + '</span><span class="droite">' +
          (tel ? '<a class="lien-btn" href="https://wa.me/' + tel + '?text=' + txt + '" target="_blank" rel="noopener noreferrer">WhatsApp</a><a class="lien-btn" href="sms:+' + tel + '?body=' + txt + '">SMS</a>' : (c.propre ? '<button class="sec petit-b" data-act="client-modifier" data-id="' + h(c.id) + '">Ajoutez un numéro</button>' : '<span class="petit muted">Client commun : pas de relance</span>')) + '</span></div>';
      }).join('') : '<div class="alerte verte">Aucune créance : tous vos clients sont à jour. 🎉</div>') + '</section>';
  }
  VUES.clients = function () {
    return Promise.all([appel('list_my_clients'), appel('list_my_sales', { periode: 'tout' })]).then(function (r) {
      var clients = r[0], factures = r[1], q = etat.f.qC.toLowerCase(), f = etat.f.cfilt || 'tous', du = 0, nbRetard = 0;
      factures.forEach(function (x) { if (!x.annulee) { du += x.solde; if (x.en_retard) nbRetard++; } });
      var dus = {}; factures.forEach(function (x) { if (!x.annulee) dus[x.client_id] = (dus[x.client_id] || 0) + x.solde; });
      var liste = clients.filter(function (c) { return (!q || (c.nom + ' ' + c.telephone).toLowerCase().indexOf(q) !== -1) && (f === 'tous' || (f === 'du' && dus[c.id] > 0) || (f === 'aj' && !(dus[c.id] > 0))); });
      return '<div class="carte"><div class="entete-sec"><div><h2>👥 Clients (' + clients.length + ')</h2><p class="muted petit" style="margin:4px 0 0">Comptes clients reliés aux factures de Ventes : chaque paiement est déduit automatiquement. Total restant à encaisser : <b class="ko">' + mga(du) + '</b>' + (nbRetard ? ' · <span class="ko">' + nbRetard + ' facture(s) en retard</span>' : '') + '.</p></div><button data-act="client-nouveau">＋ Nouveau client</button></div>' +
        '<input id="rech-cl" type="search" placeholder="Rechercher un client…" value="' + h(etat.f.qC) + '" data-in="f" data-k="qC" style="margin-top:10px"></div>' +
        puces('cfilt', ['tous', 'du', 'aj'], f, function (v) { return { tous: 'Tous', du: 'Avec reste dû', aj: 'À jour' }[v]; }) +
        (liste.length ? liste.map(function (c) { return ficheClient(c, factures); }).join('') : '<div class="carte">' + vide('Aucun client ne correspond.') + '</div>') + relances(clients, factures);
    });
  };

  Object.assign(ACTIONS, {
    'client-nouveau': function () {
      confirmer({ titre: 'Nouveau client', champs: formulaire(), oui: 'Enregistrer' }).then(function (ok) {
        if (!ok) return; appel('create_client', lireFormulaire()).then(function (r) {
          var t = lireFormulaire().telephone; if (t) return appel('update_client', { client_id: r.id, nom: r.nom, telephone: t, adresse: $('#mc-adr').value, notes: $('#mc-not').value }); }).then(function () { toast('Client enregistré.'); rendre(); }, function (e) { toast(msg(e), true); });
      });
    },
    'client-modifier': function (el) {
      appel('list_my_clients').then(function (cs) {
        var c = cs.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!c) return;
        return confirmer({ titre: 'Modifier ' + c.nom, champs: formulaire(c), oui: 'Enregistrer' }).then(function (ok) {
          if (!ok) return; return appel('update_client', lireFormulaire(c.id)).then(function () { toast('Client modifié.'); rendre(); });
        });
      }).catch(function (e) { toast(msg(e), true); });
    },
    'client-vendre': function (el) { etat.panier.client_id = el.dataset.id; etat.panier.creer = false; U.sauverPanier(); aller('ventes', 'vente'); },
    'client-factures': function (el) { etat.f.qV = el.dataset.nom; etat.f.statut = 'toutes'; etat.f.per = 'tout'; aller('ventes', 'factures'); },
    'client-encaisser': function (el) {
      var du = Number(el.dataset.du), id = el.dataset.id;
      confirmer({ titre: 'Encaisser un montant', html: 'Reste dû par ce client : <b>' + mga(du) + '</b>. Le montant est réparti sur ses factures, de la plus ancienne à la plus récente.',
        champs: '<label for="ce-m">Montant reçu (Ar)</label><input id="ce-m" inputmode="decimal" value="' + du + '"><label for="ce-mode">Mode de paiement</label><select id="ce-mode">' + CFG.modesPaiement.map(function (m) { return '<option>' + h(m) + '</option>'; }).join('') + '</select>', oui: 'Encaisser' }).then(function (ok) {
        if (!ok) return; var m = num($('#ce-m').value); if (!(m > 0)) return toast('Montant invalide.', true);
        appel('record_client_payment', { idempotency_key: O.uuid(), client_id: id, montant: m, mode: $('#ce-mode').value }).then(function (r) { toast('Encaissé : ' + mga(r.encaisse) + ' (' + r.affectations.length + ' facture(s)).'); rendre(); }, function (e) { toast(msg(e), true); });
      });
    },
    'client-tout': function (el) {
      var du = Number(el.dataset.du), id = el.dataset.id;
      confirmer({ titre: 'Encaisser tout ?', html: 'Le client règle l\'intégralité de ses factures : <b>' + mga(du) + '</b>.', champs: '<label for="ce-mode">Mode de paiement</label><select id="ce-mode">' + CFG.modesPaiement.map(function (m) { return '<option>' + h(m) + '</option>'; }).join('') + '</select>', oui: 'Encaisser ' + mga(du) }).then(function (ok) {
        if (!ok) return; appel('record_client_payment', { idempotency_key: O.uuid(), client_id: id, montant: du, mode: $('#ce-mode').value }).then(function (r) { toast('Encaissé : ' + mga(r.encaisse) + '. Le client est à jour.'); rendre(); }, function (e) { toast(msg(e), true); });
      });
    }
  });
})();
