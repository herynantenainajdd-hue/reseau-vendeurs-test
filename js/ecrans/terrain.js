/* ÉCRAN « Terrain » — objectifs, caisse personnelle, frais de tournée, visites.
   DEV-07. Toutes les données passent par R.api.appeler ; le serveur vérifie les droits.
   Aucun prix, stock ou objectif n'est modifiable ici : le vendeur consulte et saisit
   uniquement ce qui lui appartient. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, api = R.api;
  var VUES = U.VUES, ACTIONS = U.ACTIONS;

  function toast(a, b) { return U.toast(a, b); }
  function msg(e) { return U.msg(e); }
  function appel(n, c) { return U.appel(n, c); }
  function confirmer(o) { return U.confirmer(o); }
  function rendre() { return U.rendre(); }
  function num(s) { return U.num(s); }

  function onglets(actif) {
    var l = [['objectifs', 'Objectifs', '🎯'], ['caisse', 'Ma caisse', '💵'], ['frais', 'Mes frais', '🧾'], ['tournee', 'Ma tournée', '🗺️']];
    return '<div class="puces" style="margin-bottom:14px">' + l.map(function (x) {
      return '<button class="' + (x[0] === actif ? 'actif' : '') + '" data-act="terrain" data-v="' + x[0] + '">' + x[2] + ' ' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  function vueObjectifs(o) {
    var pct = Number(o.progress_pct || 0);
    if (!o.defined) {
      return '<div class="carte"><h3>🎯 Objectif du mois</h3><p class="muted">Aucun objectif n’a encore été défini par le centre pour ce mois. Votre chiffre d’affaires reste suivi normalement.</p>' +
        '<div class="grille g3"><div class="kpi"><span>CA du mois</span><b>' + mga(o.ca_mois) + '</b></div><div class="kpi"><span>Ventes</span><b>' + (o.nb_ventes || 0) + '</b></div><div class="kpi"><span>Commission</span><b>—</b></div></div>' +
        '<p class="petit muted">Le propriétaire fixe l’objectif et le taux de commission depuis le Logiciel N°1. Vous ne pouvez pas les modifier.</p></div>';
    }
    return '<div class="carte"><div class="entete-sec"><div><h3>🎯 Objectif de ' + h(String(o.period_start).slice(0, 10)) + '</h3><p class="muted petit" style="margin:4px 0 0">Du ' + h(String(o.period_start).slice(0, 10)) + ' au ' + h(String(o.period_end).slice(0, 10)) + ' · ' + o.days_left + ' jour(s) restant(s)</p></div><span class="pill">' + pct + ' %</span></div>' +
      '<div style="height:10px;background:var(--line2);border-radius:6px;overflow:hidden;margin:14px 0"><i style="display:block;height:100%;width:' + pct + '%;background:var(--ac)"></i></div>' +
      '<div class="grille g4"><div class="kpi"><span>CA réalisé</span><b>' + mga(o.ca_mois) + '</b></div><div class="kpi"><span>Objectif</span><b>' + mga(o.target_amount) + '</b></div>' +
      '<div class="kpi"><span>Reste à faire</span><b>' + mga(o.remaining) + '</b></div><div class="kpi"><span>Commission acquise</span><b>' + mga(o.commission_due) + '</b></div></div>' +
      '<p class="petit muted">Commission : ' + o.commission_pct + ' % du chiffre d’affaires validé. Calcul serveur, mis à jour à chaque vente.</p></div>';
  }

  function vueCaisse(c) {
    var s = c.session;
    var html = '<div class="carte"><h3>💵 Ma caisse personnelle</h3>';
    if (!s) {
      html += '<p class="muted">Aucune caisse ouverte aujourd’hui. Comptez votre fond de caisse pour commencer.</p>' +
        '<div class="grille g3"><div class="kpi"><span>Encaissements espèces du jour</span><b>' + mga(c.cash_today) + '</b></div></div>' +
        '<button data-act="caisse-ouvrir">Ouvrir ma caisse</button>';
    } else if (s.status === 'open') {
      var attendu = Number(s.expected_amount || 0);
      html += '<div class="grille g4"><div class="kpi"><span>Fond d’ouverture</span><b>' + mga(s.opening_amount) + '</b></div>' +
        '<div class="kpi"><span>Espèces encaissées</span><b>' + mga(c.cash_today) + '</b></div>' +
        '<div class="kpi"><span>Attendu en caisse</span><b>' + mga(attendu) + '</b></div>' +
        '<div class="kpi"><span>Ouverte à</span><b>' + h(String(s.opened_at || '').slice(11, 16)) + '</b></div></div>' +
        '<p class="petit muted">La clôture calcule l’écart entre le montant compté et l’attendu. L’écart est transmis au centre, jamais masqué.</p>' +
        '<button data-act="caisse-cloturer">Clôturer et remettre au centre</button>';
    } else {
      html += '<div class="grille g4"><div class="kpi"><span>Fond d’ouverture</span><b>' + mga(s.opening_amount) + '</b></div>' +
        '<div class="kpi"><span>Attendu</span><b>' + mga(s.expected_amount) + '</b></div>' +
        '<div class="kpi"><span>Compté</span><b>' + mga(s.counted_amount) + '</b></div>' +
        '<div class="kpi"><span>Écart</span><b class="' + (Number(s.difference_amount) === 0 ? 'ok' : 'ko') + '">' + mga(s.difference_amount) + '</b></div></div>' +
        '<p class="muted">Caisse clôturée. La remise a été transmise au centre.</p>';
    }
    return html + '</div>';
  }

  function badgeFrais(s) {
    var m = { pending: ['b-attente', 'En attente'], approved: ['b-payee', 'Approuvé'], rejected: ['b-annulee', 'Refusé'] }[s] || ['b-attente', s];
    return '<span class="badge ' + m[0] + '">' + h(m[1]) + '</span>';
  }

  function vueFrais(l) {
    var total = l.filter(function (x) { return x.statut !== 'rejected'; }).reduce(function (a, x) { return a + Number(x.montant || 0); }, 0);
    return '<div class="carte"><div class="entete-sec"><div><h3>🧾 Mes frais de tournée</h3><p class="muted petit" style="margin:4px 0 0">Total soumis : <b>' + mga(total) + '</b> · validation par le propriétaire</p></div><button data-act="frais-nouveau">＋ Nouveau frais</button></div>' +
      (l.length ? l.map(function (x) {
        return '<div class="ligne" style="padding:10px 0;border-bottom:1px solid var(--line2)"><div><b>' + h(x.categorie) + '</b> — ' + mga(x.montant) + badgeFrais(x.statut) +
          '<div class="petit muted">' + h(x.description) + ' · ' + h(String(x.date || '').slice(0, 10)) + (x.motif ? ' · ' + h(x.motif) : '') + '</div></div></div>';
      }).join('') : U.vide('Aucun frais saisi.')) + '</div>';
  }

  function vueTournee(l) {
    return '<div class="carte"><div class="entete-sec"><div><h3>🗺️ Ma tournée</h3><p class="muted petit" style="margin:4px 0 0">Visites, comptes rendus et prochaine étape.</p></div><button data-act="visite-nouvelle">＋ Nouvelle visite</button></div>' +
      (l.length ? l.map(function (v) {
        var st = { planifiee: 'Planifiée', faite: 'Faite', annulee: 'Annulée' }[v.statut] || v.statut;
        return '<div class="ligne" style="padding:10px 0;border-bottom:1px solid var(--line2)"><div><b>' + h(v.client) + '</b> · ' + h(String(v.date || '').slice(0, 10)) + ' <span class="badge b-' + (v.statut === 'faite' ? 'payee' : v.statut === 'annulee' ? 'annulee' : 'attente') + '">' + h(st) + '</span>' +
          '<div class="petit muted">' + (v.objet ? h(v.objet) : 'Visite') + (v.notes ? ' · ' + h(v.notes) : '') + (v.suite ? ' · suite : ' + h(v.suite) : '') + '</div></div></div>';
      }).join('') : U.vide('Aucune visite enregistrée.')) + '</div>';
  }

  VUES.terrain = function () {
    var t = etat.f.terrain || 'objectifs';
    return Promise.all([
      appel('get_my_objective'), appel('get_my_cash'), appel('list_my_expenses'), appel('list_my_visits')
    ]).then(function (r) {
      var body = { objectifs: function () { return vueObjectifs(r[0]); }, caisse: function () { return vueCaisse(r[1]); },
        frais: function () { return vueFrais(r[2]); }, tournee: function () { return vueTournee(r[3]); } }[t] || function () { return vueObjectifs(r[0]); };
      return onglets(t) + body();
    });
  };

  ACTIONS.terrain = function (b) { etat.f.terrain = b.getAttribute('data-v') || 'objectifs'; rendre(); };

  ACTIONS['caisse-ouvrir'] = function () {
    confirmer({ titre: 'Ouvrir ma caisse', html: 'Indiquez le fond de caisse remis ce matin. Il doit être compté, pas estimé.', champs: '<label for="co-m">Fond de caisse (Ar)</label><input id="co-m" inputmode="decimal" value="0">', oui: 'Ouvrir' }).then(function (ok) {
      if (!ok) return;
      var m = num($('#co-m').value);
      if (!isFinite(m) || m < 0) return toast('Montant invalide', true);
      appel('open_cash_session', { opening: m, note: '' }).then(function () { toast('Caisse ouverte.'); rendre(); }, function (e) { toast(msg(e), true); });
    });
  };

  ACTIONS['caisse-cloturer'] = function () {
    confirmer({ titre: 'Clôturer ma caisse', html: 'Comptez les espèces réellement présentes. L’écart sera transmis au centre avec la clôture.', champs: '<label for="cc-m">Montant compté (Ar)</label><input id="cc-m" inputmode="decimal" value=""><label for="cc-n">Note (facultatif)</label><input id="cc-n" maxlength="200">', oui: 'Clôturer' }).then(function (ok) {
      if (!ok) return;
      var m = num($('#cc-m').value);
      if (!isFinite(m) || m < 0) return toast('Montant invalide', true);
      appel('close_cash_session', { counted: m, note: $('#cc-n').value }).then(function () { toast('Caisse clôturée et remise transmise.'); rendre(); }, function (e) { toast(msg(e), true); });
    });
  };

  ACTIONS['frais-nouveau'] = function () {
    confirmer({ titre: 'Nouveau frais de tournée', html: 'Le frais est soumis au propriétaire ; il n’est pas déduit automatiquement de la caisse.', champs: '<label for="fn-c">Catégorie</label><input id="fn-c" maxlength="60" placeholder="Transport, repas…"><label for="fn-d">Description</label><input id="fn-d" maxlength="300"><label for="fn-m">Montant (Ar)</label><input id="fn-m" inputmode="decimal">', oui: 'Soumettre' }).then(function (ok) {
      if (!ok) return;
      var c = $('#fn-c').value.trim(), d = $('#fn-d').value.trim(), m = num($('#fn-m').value);
      if (!c) return toast('Catégorie requise', true);
      if (d.length < 3) return toast('Description trop courte', true);
      if (!isFinite(m) || m <= 0) return toast('Montant invalide', true);
      appel('submit_expense', { category: c, description: d, amount: m }).then(function () { toast('Frais soumis.'); rendre(); }, function (e) { toast(msg(e), true); });
    });
  };

  ACTIONS['visite-nouvelle'] = function () {
    confirmer({ titre: 'Nouvelle visite', html: 'Planifiez ou enregistrez une visite. Le compte rendu reste dans votre historique personnel.', champs: '<label for="vn-c">Client</label><input id="vn-c" maxlength="160"><label for="vn-o">Objet</label><input id="vn-o" maxlength="200" placeholder="Réassort, relance…"><label for="vn-n">Notes</label><input id="vn-n" maxlength="1000"><label for="vn-s">Statut</label><select id="vn-s"><option value="planifiee">Planifiée</option><option value="faite">Faite</option></select><label for="vn-d">Prochaine visite</label><input id="vn-d" type="date">', oui: 'Enregistrer' }).then(function (ok) {
      if (!ok) return;
      var c = $('#vn-c').value.trim();
      if (!c) return toast('Client requis', true);
      appel('save_visit', { client: c, objet: $('#vn-o').value, notes: $('#vn-n').value, statut: $('#vn-s').value, suite: $('#vn-d').value || null })
        .then(function () { toast('Visite enregistrée.'); rendre(); }, function (e) { toast(msg(e), true); });
    });
  };
})();