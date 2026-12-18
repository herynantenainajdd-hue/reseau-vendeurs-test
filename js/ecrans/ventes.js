/* ÉCRAN « Ventes & factures » — nouvelle vente, factures & tickets, paiements reçus, registre des lignes vendues, facture imprimable. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, $ = U.$, h = U.h, mga = U.mga, O = R.outils, C = R.calculs, CFG = R.config, X = R.exports;
  var VUES = U.VUES, ACTIONS = U.ACTIONS, INPUTS = U.INPUTS, CHANGES = U.CHANGES;
  function toast(a, b) { return U.toast(a, b); } function msg(e) { return U.msg(e); } function appel(n, c) { return U.appel(n, c); } function num(s) { return U.num(s); }
  function badge(a, b, c) { return U.badge(a, b, c); } function vide(t) { return U.vide(t); } function nb(n) { return U.nb(n); } function puces(a, b, c, d) { return U.puces(a, b, c, d); }
  function periodeLib(k) { return U.periodeLib(k); } function confirmer(o) { return U.confirmer(o); } function chargerCatalogue() { return U.chargerCatalogue(); }
  function rendre() { return U.rendre(); } function aller(a, b, c, d) { return U.aller(a, b, c, d); } function majBarreBas() { return U.majBarreBas(); }

  /* ---------- panier (brouillon conservé sur l'appareil) ---------- */
  function cleBrouillon() { return 'reseau-vendeurs-brouillon:' + etat.compte.id; }
  function nouveauPanier() { return { cle: O.uuid(), lignes: [], client_id: 'cli-comptoir', creer: false, nom: '', tel: '', mode: (etat.prefs && etat.prefs.modePaiement) || 'Espèces', devise: 'MGA', recu: null, reference: '', echeance: '', note: '' }; }
  function chargerPanier() { try { var s = localStorage.getItem(cleBrouillon()); etat.panier = s ? Object.assign(nouveauPanier(), JSON.parse(s)) : nouveauPanier(); } catch (e) { etat.panier = nouveauPanier(); } }
  function sauverPanier() { try { if (etat.panier.lignes.length) localStorage.setItem(cleBrouillon(), JSON.stringify(etat.panier)); else localStorage.removeItem(cleBrouillon()); } catch (e) { /* ignoré */ } }
  function nbPanier() { return etat.panier ? etat.panier.lignes.length : 0; }
  U.chargerPanier = chargerPanier; U.sauverPanier = sauverPanier; U.nbPanier = nbPanier; U.nouveauPanier = nouveauPanier;

  function reconcilier() {
    var p = etat.panier, avant = p.lignes.length;
    p.lignes = p.lignes.filter(function (l) { return etat.index[l.variante_id]; });
    if (p.lignes.length !== avant) { toast("Un article du panier n'est plus en vente : il a été retiré.", true); sauverPanier(); }
  }
  function ajouterAuPanier(vid, q) {
    var x = etat.index[vid];
    if (!x || !C.quantiteValide(q, x.p.quantite_entiere, CFG.maxQuantite)) { toast(x && x.p.quantite_entiere ? 'Quantité invalide : entrez un nombre entier.' : 'Quantité invalide.', true); return false; }
    var l = etat.panier.lignes.filter(function (y) { return y.variante_id === vid; })[0];
    etat.conf = null;
    if (l) l.quantite = Math.round((l.quantite + q) * 1000) / 1000; else etat.panier.lignes.push({ variante_id: vid, quantite: q, remise: 0 });
    sauverPanier(); majBarreBas(); toast('Ajouté : ' + x.p.nom + ' (' + x.v.libelle + ')'); return true;
  }
  U.ajouterAuPanier = ajouterAuPanier;
  function changerQte(vid, delta, saisie) {
    var l = etat.panier.lignes.filter(function (y) { return y.variante_id === vid; })[0], x = etat.index[vid]; if (!l || !x) return;
    var q = saisie != null ? num(saisie) : Math.round((l.quantite + delta) * 1000) / 1000;
    if (saisie == null && q <= 0) etat.panier.lignes = etat.panier.lignes.filter(function (y) { return y !== l; });
    else if (!C.quantiteValide(q, x.p.quantite_entiere, CFG.maxQuantite)) toast('Quantité invalide.', true);
    else l.quantite = q;
    sauverPanier(); rendre();
  }
  /* recherche par code (lecteur USB/Bluetooth ou saisie) : référence de la variante ou code-barres du produit */
  function trouverParCode(code) {
    var c = String(code || '').trim().toLowerCase(), r = null; if (!c) return null;
    Object.keys(etat.index).forEach(function (id) { var x = etat.index[id]; if (!r && (String(x.v.sku || '').toLowerCase() === c || (x.p.code_barres && String(x.p.code_barres).toLowerCase() === c))) r = x; });
    return r;
  }

  /* ---------- calculs d'aperçu (le serveur recalcule tout) ---------- */
  function totauxPanier() {
    var par = etat.params;
    return C.totauxFacture(etat.panier.lignes.map(function (l) { return { quantite: l.quantite, prix_unitaire: etat.index[l.variante_id].v.prix, remise: l.remise || 0 }; }), par.frais_defaut, par.taxe_pct);
  }
  /* Montant reçu → paiement enregistré, monnaie à rendre (espèces en ariary) et statut de la facture */
  function paiementPanier(t) {
    var p = etat.panier, par = etat.params, taux = p.devise === 'MGA' ? 1 : par.taux[p.devise], auto = p.recu === null || p.recu === undefined, s = String(auto ? t.total : p.recu).trim(), recu = s === '' ? 0 : num(s);
    if (!(recu >= 0)) return { invalide: true, mga: 0, payload: null, rendu: 0, recuMga: 0, code: 'non_payee' };
    var recuMga = C.convertirEnMga(recu, p.devise, taux), paye = Math.min(recuMga, t.total), rendu = Math.max(0, recuMga - t.total), payload = null;
    if (paye > 0) payload = p.devise === 'MGA' ? { montant: paye, devise: 'MGA', mode: p.mode, reference: p.reference } : { montant: recu, devise: p.devise, mode: p.mode, reference: p.reference };
    return { mga: paye, recuMga: recuMga, rendu: rendu, payload: payload, code: t.total > 0 && paye >= t.total ? 'payee' : (paye > 0 ? 'partielle' : 'non_payee') };
  }
  function problemes(t, pay) {
    var p = etat.panier, pb = [];
    if (!p.lignes.length) pb.push('Le panier est vide.');
    p.lignes.forEach(function (l) {
      var x = etat.index[l.variante_id]; if (!x) return;
      if (x.p.type === 'produit' && l.quantite > x.v.stock_disponible) pb.push('Stock insuffisant pour ' + x.p.nom + ' (' + x.v.libelle + ').');
      if ((l.remise || 0) > C.plafondRemise(l.quantite, x.v.prix, x.v.remise_max_pct)) pb.push('Remise trop élevée pour ' + x.p.nom + '.');
    });
    if (p.creer && p.nom.trim().length < 2) pb.push('Saisissez le nom du nouveau client.');
    if (pay.invalide) pb.push('Le montant reçu est invalide.');
    else if (pay.rendu > 0 && (p.devise !== 'MGA' || p.mode !== 'Espèces')) pb.push(p.devise !== 'MGA' ? 'En devise étrangère, le montant ne peut pas dépasser le total.' : 'Par Mobile Money, le montant reçu ne peut pas dépasser le total.');
    return pb;
  }
  function majRecap() {
    var z = $('#recap'); if (!z || !etat.params || !etat.panier) return;
    var t = totauxPanier(), pay = paiementPanier(t), pb = problemes(t, pay), reste = Math.max(0, t.total - pay.mga), lib = { payee: 'Payée', partielle: 'Partiellement payée', non_payee: 'À crédit' }[pay.code];
    z.innerHTML = '<div class="tab-total"><div class="ligne"><span>Sous-total (' + etat.panier.lignes.length + ' ligne(s))</span>' + nb(t.sous_total_brut) + '</div>' +
      '<div class="ligne"><span>Remise</span>' + nb(t.remises) + '</div><div class="ligne"><span>Frais</span>' + nb(t.frais) + '</div>' + (t.taxes ? '<div class="ligne"><span>Taxes</span>' + nb(t.taxes) + '</div>' : '') +
      '<div class="ligne grand"><span>MONTANT TOTAL</span>' + nb(t.total) + '</div><div class="ligne"><span>Montant reçu</span><span class="ok">' + nb(pay.recuMga || 0) + '</span></div>' +
      '<div class="ligne"><span class="muted">Reste à payer plus tard</span><span class="' + (reste > 0 ? 'ko' : 'ok') + '">' + nb(reste) + '</span></div></div>' +
      '<div class="rendu"><span>RENDU (monnaie à rendre)</span><b>' + mga(pay.rendu || 0) + '</b></div><div class="ligne"><span class="muted">Statut de la facture</span>' + badge(pay.code, lib) + '</div>' +
      pb.map(function (x) { return '<div class="alerte rouge">' + h(x) + '</div>'; }).join('') +
      '<button id="btn-valider" style="width:100%;margin-top:8px" data-act="valider">✔ Valider la vente et créer la facture</button><button id="btn-valider-imp" class="fant" style="width:100%;margin-top:8px" data-act="valider-imprimer">🖨️ Valider et imprimer la facture</button>' +
      '<p class="petit muted" style="margin:10px 0 0">Aperçu : le serveur recalcule les prix officiels, la remise, le stock et le total avant d\'enregistrer.</p>';
    ['#btn-valider', '#btn-valider-imp'].forEach(function (s) { var b = $(s); if (b) { b.disabled = !!pb.length || etat.enCours; if (etat.enCours && s === '#btn-valider') b.innerHTML = '<span class="spin"></span>Validation en cours…'; } });
  }

  function valider(imprimer) {
    if (etat.enCours) return;
    var p = etat.panier, t = totauxPanier(), pay = paiementPanier(t), pb = problemes(t, pay);
    if (pb.length) { toast(pb[0], true); return; }
    var go = function () { envoyerVente(p, t, pay, imprimer); };
    if (etat.prefs && etat.prefs.confirmer) {
      var cli = p.creer ? (p.nom.trim() || 'Nouveau client') : ((etat.clients || []).filter(function (c) { return c.id === p.client_id; })[0] || { nom: 'Client comptoir' }).nom, reste = t.total - pay.mga;
      confirmer({ titre: 'Valider cette vente ?', html: '<b>' + mga(t.total) + '</b> · ' + p.lignes.length + ' article(s)<br>Client : ' + h(cli) + '<br>' + (reste <= 0 ? 'Payée en totalité (' + h(p.mode) + ')' : (pay.mga > 0 ? mga(pay.mga) + ' reçus · reste dû ' + mga(reste) : 'À crédit : ' + mga(reste) + ' à encaisser')) + (pay.rendu > 0 ? '<br>Monnaie à rendre : <b>' + mga(pay.rendu) + '</b>' : '') + '<br><span class="muted">Le stock sera diminué et la facture créée.</span>', oui: 'Valider la vente' }).then(function (ok) { if (ok) go(); });
    } else go();
  }
  function envoyerVente(p, t, pay, imprimer) {
    etat.enCours = true; majRecap();
    var ch = { idempotency_key: p.cle, total_attendu: t.total, paiement: pay.payload, lignes: p.lignes.map(function (l) { return { variante_id: l.variante_id, quantite: l.quantite, remise: l.remise || 0 }; }) };
    if (p.creer) ch.nouveau_client = { nom: p.nom, telephone: p.tel }; else ch.client_id = p.client_id;
    if (t.total - pay.mga > 0 && p.echeance) ch.echeance = p.echeance;
    if (p.note && p.note.trim()) ch.note = p.note.trim();
    appel('validate_sale', ch).then(function (r) {
      etat.conf = r; etat.panier = nouveauPanier(); sauverPanier(); etat.enCours = false; toast(r.rejoue ? 'Cette vente était déjà enregistrée.' : 'Vente validée.');
      if (imprimer) { etat.imprimerApres = true; aller('facture', r.facture_id); } else rendre();
    }, function (e) {
      etat.enCours = false;
      if (e.code === 'en_attente') { etat.panier = nouveauPanier(); sauverPanier(); toast(msg(e), 'info'); rendre(); return; }
      toast(e.code === 'cle_idempotence_conflit' ? 'Une vente avec ce panier a peut-être déjà été enregistrée : consultez « Factures & tickets » avant de recommencer.' : msg(e), true);
      if (['prix_modifie', 'stock_insuffisant', 'variante_invalide', 'remise_non_autorisee', 'quantite_invalide'].indexOf(e.code) !== -1) rendre(); else majRecap();
    });
  }

  /* ---------- blocs de l'écran ---------- */
  function kpis(d) {
    return '<div class="kpis"><div class="kpi"><span>Ventes du jour</span><b>' + nb(d.ca_personnel) + '</b></div><div class="kpi"><span>Factures du jour</span><b class="nb">' + d.nb_ventes + '</b></div>' +
      '<div class="kpi"><span>Encaissé aujourd\'hui</span><b class="ok">' + nb(d.paiements_recus) + '</b></div><div class="kpi"><span>Reste à encaisser</span><b class="ko">' + nb(d.creances) + '</b></div>' +
      '<div class="kpi"><span>Factures en retard</span><b class="nb' + (d.nb_creances_en_retard ? ' ko' : '') + '">' + d.nb_creances_en_retard + '</b></div></div>';
  }
  function carteConfirmation(c) {
    return '<div class="carte centre"><div style="font-size:2.4rem">✅</div><h2>' + (c.rejoue ? 'Vente déjà enregistrée' : 'Vente validée') + '</h2><p><b class="nb">' + h(c.numero) + '</b><br>Total : ' + nb(c.total) + ' · Payé : ' + nb(c.encaisse) + (c.solde > 0 ? ' · <span class="ko">Reste dû : ' + nb(c.solde) + '</span>' : '') + '</p>' +
      '<div class="grille g3 m1" style="margin-top:12px"><button data-act="aller" data-vue="facture" data-id="' + c.facture_id + '">Ouvrir la facture</button><button class="sec" data-act="imprimer-facture" data-id="' + c.facture_id + '">🖨️ Imprimer</button><button class="sec" data-act="nouvelle-vente">Nouvelle vente</button></div></div>';
  }
  function sectionVente(cat, par, clients) {
    var p = etat.panier, today = O.dateLocale(R.horloge.maintenant());
    var echDefDate = O.dateLocale(new Date(R.horloge.maintenant().getTime() + (Number(par.echeance_defaut_jours) || 15) * 86400000));
    var opts = clients.map(function (c) { return '<option value="' + c.id + '"' + (!p.creer && p.client_id === c.id ? ' selected' : '') + '>' + h(c.nom) + (c.partage ? ' (commun)' : '') + '</option>'; }).join('');
    if (!p.creer && !clients.some(function (c) { return c.id === p.client_id; })) p.client_id = 'cli-comptoir';
    var vars = cat.map(function (pr) { return '<optgroup label="' + h(pr.nom) + '">' + pr.variantes.map(function (v) { return '<option value="' + v.id + '"' + (v.statut === 'epuise' ? ' disabled' : '') + '>' + h(v.libelle) + ' — ' + mga(v.prix) + (v.stock_disponible != null ? ' — stock ' + O.nombreFr(v.stock_disponible) + ' ' + h(pr.unite) : '') + '</option>'; }).join('') + '</optgroup>'; }).join('');
    var rapides = cat.slice(0, 4).map(function (pr) { var v = pr.variantes.filter(function (x) { return x.statut !== 'epuise'; })[0]; return v ? '<button class="fant petit-b" data-act="ajout-rapide" data-vid="' + v.id + '">+ ' + h(pr.nom) + '</button>' : ''; }).join('');
    var palier = (etat.compte && etat.compte.palier_prix) || 'P1';
    var lignes = p.lignes.length ? p.lignes.map(function (l) {
      var x = etat.index[l.variante_id], v = x.v, pr = x.p, tot = C.totalLigne(l.quantite, v.prix, l.remise || 0), plaf = C.plafondRemise(l.quantite, v.prix, v.remise_max_pct), sur = pr.type === 'produit' && l.quantite > v.stock_disponible;
      return '<div class="ln-n2">' +
        '<div class="ln-n2-grid">' +
          '<div class="ln-n2-prod"><label>Produit / service</label><div class="ln-n2-val"><b>' + h(pr.nom) + '</b> <span class="muted">· ' + h(v.libelle) + '</span></div></div>' +
          '<div><label for="ql-' + v.id + '">Quantité (' + h(pr.unite || 'u') + ')</label><div class="qte"><button class="sec" data-act="qte-moins" data-vid="' + v.id + '">−</button><input id="ql-' + v.id + '" inputmode="decimal" value="' + l.quantite + '" data-ch="qte" data-vid="' + v.id + '" aria-label="Quantité"><button class="sec" data-act="qte-plus" data-vid="' + v.id + '">+</button></div></div>' +
          '<div><label>Prix unitaire (' + h(palier) + ')</label><input value="' + h(mga(v.prix)) + '" disabled title="Tarif officiel fixé par le centre"></div>' +
          '<div><label for="rm-' + v.id + '">Remise Ar' + (v.remise_max_pct > 0 ? ' (max ' + O.nombreFr(plaf) + ')' : '') + '</label>' +
            (v.remise_max_pct > 0 ? '<input id="rm-' + v.id + '" inputmode="numeric" placeholder="0" value="' + (l.remise || '') + '" data-ch="rem" data-vid="' + v.id + '">' : '<input value="0" disabled>') + '</div>' +
          '<div class="ln-n2-tot"><label>Montant</label><div class="ln-n2-amt">' + nb(tot) + '</div></div>' +
          '<div class="ln-n2-del"><label>&nbsp;</label><button class="danger petit-b" data-act="retirer" data-vid="' + v.id + '" aria-label="Retirer la ligne">🗑</button></div>' +
        '</div>' +
        '<div class="ln-n2-info"><span>' + (pr.type === 'service' ? 'Service' : 'Stock : <b>' + O.nombreFr(v.stock_disponible) + ' ' + h(pr.unite) + '</b>') + '</span><span>Tarif appliqué : <b>' + h(palier) + ' · ' + mga(v.prix) + '</b></span></div>' +
        (sur ? '<div class="alerte rouge" style="margin-top:6px">Stock insuffisant : ' + O.nombreFr(v.stock_disponible) + ' ' + h(pr.unite) + ' disponible(s).</div>' : '') +
      '</div>';
    }).join('') : '<div class="centre muted petit" style="padding:14px">Le panier est vide : ajoutez un article ci-dessus, depuis le catalogue ou en scannant un code.</div>';
    return '<section class="carte pos-n2" id="sec-vente"><div class="entete-sec"><div><h2 style="margin:0">🛒 Nouvelle vente · facture client</h2><p class="muted petit" style="margin:4px 0 0">Entrez tout ici : le stock, les clients, le tableau de bord et les créances se mettent à jour automatiquement.</p></div><div class="rang"><span class="pastille-n">N° attribué à la validation</span>' + (p.lignes.length ? '<button class="fant petit-b" data-act="vider-panier">Vider</button>' : '') + '</div></div>' +
      '<div class="grille g4 m1" style="margin-top:10px">' +
        '<div><label for="sel-client">Client</label><select id="sel-client" data-ch="pv" data-k="client_id">' + opts + '<option value="__nouveau"' + (p.creer ? ' selected' : '') + '>➕ Nouveau client…</option></select></div>' +
        '<div><label for="nc-nom">Nom (si nouveau)</label><input id="nc-nom" data-in="pv" data-k="nom" value="' + h(p.nom) + '" placeholder="ex : Mme Rasoa" ' + (p.creer ? '' : 'disabled') + '></div>' +
        '<div><label for="nc-tel">Téléphone / adresse</label><input id="nc-tel" inputmode="tel" data-in="pv" data-k="tel" value="' + h(p.tel) + '" placeholder="034 …" ' + (p.creer ? '' : 'disabled') + '></div>' +
        '<div><label>Date</label><input value="' + O.dateFr(R.horloge.maintenant()) + '" disabled></div>' +
      '</div>' +
      '<div id="cartLinesN2" style="margin-top:10px">' + lignes + '</div>' +
      '<div class="ajout-ligne" style="margin-top:10px"><div style="flex:1"><label for="al-var">Produit / service</label><select id="al-var">' + vars + '</select></div><div><label for="al-qte">Quantité</label><input id="al-qte" inputmode="decimal" value="1"></div><button data-act="ajouter-ligne">+ Ajouter une ligne</button></div>' +
      '<div class="petit muted" style="margin:8px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span>Ajout rapide :</span>' + rapides + '</div>' +
      '<div class="code-barres"><input id="code" placeholder="Scanner ou saisir le code…" data-kp="code" aria-label="Code-barres"><button class="sec" data-act="valider-code">OK</button>' + (('BarcodeDetector' in window && navigator.mediaDevices) ? '<button class="sec" data-act="camera">📷 Caméra</button>' : '') + '</div>' +
      '<div class="vente-grille"><div class="encart">' +
        '<div class="grille g2 m1"><div><label for="pv-mode">Mode de paiement</label><select id="pv-mode" data-ch="pv" data-k="mode">' + par.modes.map(function (m) { return '<option' + (m === p.mode ? ' selected' : '') + '>' + h(m) + '</option>'; }).join('') + '</select></div>' +
        '<div><label for="pv-recu">Montant Reçu</label><input id="pv-recu" inputmode="decimal" data-in="pv" data-k="recu" value="' + h(p.recu === null || p.recu === undefined ? (p.devise === 'MGA' && p.lignes.length ? totauxPanier().total : '') : p.recu) + '" placeholder="0"></div></div>' +
        '<div class="grille g2 m1" style="margin-top:8px"><div><label for="pv-dev">Devise reçue</label><select id="pv-dev" data-ch="pv" data-k="devise">' + par.devises.map(function (d) { return '<option' + (d === p.devise ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></div>' +
        '<div><label for="pv-ref">Référence (facultatif)</label><input id="pv-ref" data-in="pv" data-k="reference" value="' + h(p.reference) + '" placeholder="N° de transaction"></div></div>' +
        '<div class="grille g2 m1" style="margin-top:8px"><div><label>Monnaie de la facture</label><input value="Ariary (MGA)" disabled></div>' +
        '<div><label>Frais de livraison / service</label><input value="' + h(mga(par.frais_defaut || 0)) + '" disabled title="Fixé par le centre"></div></div>' +
        '<div class="rang" style="margin:10px 0 0"><button class="sec petit-b" data-act="recu-exact">Montant exact</button><button class="sec petit-b" data-act="recu-credit">À crédit</button></div>' +
        (p.devise !== 'MGA' ? '<div class="petit muted" style="margin-top:6px">Taux enregistré : 1 ' + p.devise + ' = ' + mga(par.taux[p.devise]) + (par.est_fictif ? " (valeur d'exemple)" : '') + '</div>' : '') +
        '<div style="margin-top:8px"><label for="pv-ech">Échéance du reste à payer</label><input id="pv-ech" type="date" min="' + today + '" data-ch="pv" data-k="echeance" value="' + h(p.echeance || echDefDate) + '"></div>' +
        '<div style="margin-top:8px"><label for="pv-note">Note sur la facture (facultatif)</label><input id="pv-note" data-in="pv" data-k="note" value="' + h(p.note || '') + '" placeholder="ex : livraison prévue samedi"></div>' +
      '</div><div class="encart" id="recap"></div></div></section>';
  }

  /* ---------- factures & tickets ---------- */
  var FILTRES = [['toutes', 'Toutes'], ['regler', 'À régler'], ['partielles', 'Partielles'], ['retard', 'En retard'], ['payees', 'Payées'], ['annulees', 'Annulées']];
  function filtrer(rows) {
    var k = etat.f.statut;
    return rows.filter(function (r) { return k === 'toutes' || k === 'tous' || (k === 'regler' && (r.statut === 'non_payee' || r.statut === 'partielle')) || (k === 'partielles' && r.statut === 'partielle') || (k === 'retard' && r.en_retard) || (k === 'payees' && r.statut === 'payee') || (k === 'annulees' && r.statut === 'annulee'); });
  }
  function ligneFacture(r) {
    var a = r.articles.length > 70 ? r.articles.slice(0, 68) + '…' : r.articles;
    return '<div class="fac-row cliquable" data-act="aller" data-vue="facture" data-id="' + r.id + '"><b class="nb c-num">' + h(r.numero) + '</b><span class="c-date muted">' + O.dateFr(r.date) + '</span><span class="c-client">' + h(r.client_nom) + '</span><span class="c-art petit">' + h(a) + '</span>' +
      '<span class="c-tot">' + nb(r.total_net) + '</span><span class="c-pay ok">' + nb(r.encaisse) + '</span><span class="c-reste ' + (r.solde > 0 ? 'ko' : 'muted') + '">' + nb(r.solde) + '</span><span class="c-st">' + badge(r.statut, r.statut_libelle, r.en_retard) + (r.echeance && r.solde > 0 ? '<div class="petit muted">éch. ' + O.dateFr(r.echeance) + '</div>' : '') + '</span>' +
      '<span class="c-act">' + (r.solde > 0 ? '<button class="sec petit-b" data-act="encaisser" data-id="' + r.id + '">Encaisser</button>' : '') + '<button class="fant petit-b" data-act="imprimer-facture" data-id="' + r.id + '" aria-label="Imprimer">🖨️</button></span></div>';
  }
  function sectionFactures(rows) {
    var vus = filtrer(rows), lim = etat.limite.factures || 30, aff = vus.slice(0, lim), reste = vus.length - aff.length;
    return '<section class="carte" id="sec-factures"><div class="entete-sec"><h2>📄 Factures &amp; tickets</h2><input id="rech-v" type="search" placeholder="Rechercher n°, client, produit…" value="' + h(etat.f.qV) + '" data-in="f" data-k="qV" style="max-width:320px"></div>' +
      '<div class="puces">' + FILTRES.map(function (f) { return '<button class="' + (f[0] === etat.f.statut || (f[0] === 'toutes' && etat.f.statut === 'tous') ? 'actif' : '') + '" data-act="filtre" data-k="statut" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      puces('per', ['jour', 'semaine', 'mois', 'tout'], etat.f.per, periodeLib) +
      '<div class="petit muted" style="margin-bottom:6px">' + vus.length + ' facture(s) · <button class="fant petit-b" data-act="export-csv" data-t="ventes">⬇️ Exporter en CSV</button></div>' +
      (aff.length ? '<div class="fac-head"><span>N°</span><span>Date</span><span>Client</span><span>Articles</span><span>Total</span><span>Payé</span><span>Reste</span><span>Statut</span><span></span></div>' + aff.map(ligneFacture).join('') : vide('Aucune facture pour ce filtre.')) +
      (reste > 0 ? '<button class="fant" style="width:100%;margin-top:10px" data-act="plus-liste" data-k="factures">Afficher plus (' + reste + ' restante(s))</button>' : '') + '</section>';
  }
  function sectionPaiements(r) {
    var lim = etat.limite.paiements || 20, aff = r.paiements.slice(0, lim), reste = r.paiements.length - aff.length, ouvert = etat.f.ouverts.paiements;
    return '<details class="carte" id="sec-paiements" data-pid="paiements"' + (ouvert ? ' open' : '') + '><summary class="entete-sec"><h2>💰 Paiements reçus (' + r.paiements.length + ')</h2><span class="muted petit">solde net ' + mga(r.total_mga) + '</span></summary>' +
      '<p class="muted petit">Paiements enregistrés sur vos factures ; les remboursements décidés par le propriétaire apparaissent en négatif.</p>' + puces('pPer', ['jour', 'semaine', 'mois', 'tout'], etat.f.pPer, periodeLib) + puces('pMode', ['tous'].concat(CFG.modesPaiement), etat.f.pMode, function (m) { return m === 'tous' ? 'Tous les modes' : m; }) +
      (aff.length ? aff.map(function (p) {
        return '<div class="ligne cliquable" data-act="aller" data-vue="facture" data-id="' + p.facture_id + '"><div><b class="nb">' + h(p.facture_numero) + '</b> <span class="petit muted">· ' + h(p.client_nom) + '</span><div class="petit muted">' + O.dateHeureFr(p.date) + ' · ' + h(p.mode) + (p.devise !== 'MGA' ? ' · ' + O.nombreFr(p.montant) + ' ' + p.devise : '') + (p.reference ? ' · ' + h(p.reference) : '') + '</div></div><span class="' + (p.montant_mga < 0 ? 'ko' : 'ok') + '">' + nb(p.montant_mga) + '</span></div>';
      }).join('') : vide('Aucun paiement pour cette période.')) + (reste > 0 ? '<button class="fant" style="width:100%;margin-top:10px" data-act="plus-liste" data-k="paiements">Afficher plus (' + reste + ')</button>' : '') +
      '<button class="fant petit-b" style="margin-top:10px" data-act="export-csv" data-t="paiements" data-tout="1">⬇️ Exporter en CSV</button></details>';
  }
  function sectionRegistre(rows) {
    var lim = etat.limite.registre || 30, aff = rows.slice(0, lim), reste = rows.length - aff.length, ouvert = etat.f.ouverts.registre;
    return '<details class="carte" id="sec-registre" data-pid="registre"' + (ouvert ? ' open' : '') + '><summary class="entete-sec"><h2>📋 Registre détaillé des lignes vendues (' + rows.length + ')</h2></summary>' +
      '<p class="muted petit">Une ligne par produit vendu, reliée à sa facture.</p>' +
      (aff.length ? '<div class="reg-head"><span>Date</span><span>Facture</span><span>Produit</span><span>Client</span><span>Qté</span><span>Pu net</span><span>Total</span><span>Paiement</span></div>' + aff.map(function (l) {
        return '<div class="reg-row cliquable" data-act="aller" data-vue="facture" data-id="' + l.facture_id + '"><span class="muted">' + O.dateFr(l.date) + '</span><b class="nb">' + h(l.numero) + '</b><span><b>' + h(l.produit_nom) + '</b>' + (l.variante_libelle ? ' <span class="muted">' + h(l.variante_libelle) + '</span>' : '') + '</span><span>' + h(l.client_nom) + '</span><span class="nb">' + O.nombreFr(l.quantite) + ' ' + h(l.unite) + '</span><span>' + nb(l.prix_net) + '</span><span>' + nb(l.total_ligne) + '</span><span>' + badge(l.statut, l.statut_libelle) + '</span></div>';
      }).join('') : vide('Aucune ligne vendue.')) + (reste > 0 ? '<button class="fant" style="width:100%;margin-top:10px" data-act="plus-liste" data-k="registre">Afficher plus (' + reste + ')</button>' : '') +
      '<button class="fant petit-b" style="margin-top:10px" data-act="export-csv" data-t="registre" data-tout="1">⬇️ Exporter le registre en CSV</button></details>';
  }

  VUES.ventes = function () {
    return Promise.all([chargerCatalogue(), appel('get_parametres_vente'), appel('list_my_clients'), appel('get_my_dashboard', { periode: 'jour' }),
      appel('list_my_sales', { periode: etat.f.per, recherche: etat.f.qV }), appel('list_my_payments', { periode: etat.f.pPer, mode: etat.f.pMode }), appel('list_my_sale_lines', { periode: 'tout' })]).then(function (r) {
      etat.params = r[1]; etat.clients = r[2]; reconcilier();
      return '<div class="carte"><h2>Ventes &amp; factures</h2><p class="muted petit">Saisissez vos ventes, suivez vos factures et vos encaissements.</p></div>' + kpis(r[3]) + (etat.conf ? carteConfirmation(etat.conf) : '') +
        sectionVente(r[0], r[1], r[2]) + sectionFactures(r[4]) + sectionPaiements(r[5]) + sectionRegistre(r[6]);
    });
  };
  VUES.ventes_apres = majRecap;

  /* ---------- facture imprimable ---------- */
  function textePartage(f) {
    var t = 'FACTURE ' + f.numero + ' — ' + O.dateFr(f.date) + '\nClient : ' + f.client.nom + '\n';
    f.lignes.forEach(function (l) { t += '- ' + l.produit_nom + (l.variante_libelle ? ' (' + l.variante_libelle + ')' : '') + ' ×' + O.nombreFr(l.quantite) + ' = ' + mga(l.total_ligne) + '\n'; });
    return t + 'Total : ' + mga(f.total_net) + '\nPayé : ' + mga(f.encaisse) + '\nReste dû : ' + mga(f.solde) + '\nStatut : ' + f.statut_libelle + '\n(Document de démonstration)';
  }
  function htmlFacture(f, par) {
    var S = window.SOCLE_FEDERATEUR;
    var cfg = S && S.lireModeleFacture ? S.lireModeleFacture(par) : {
      name: (par && par.entreprise_nom) || 'Entreprise',
      addr: (par && par.entreprise_contact) || '',
      color: '#0D6B4F', format: 'A4', title: 'FACTURE',
      showTva: true, showRemise: true, showStamp: true, showPayments: true, showWords: true, showSign: true,
      payInfo: '', conditions: '', footer: ''
    };
    var fmtPref = (etat.prefs && etat.prefs.impression) ? String(etat.prefs.impression).toLowerCase() : '';
    var fmt = fmtPref === 'ticket' ? 'ticket' : String(cfg.format || 'A4').toLowerCase();
    var initNom = String(cfg.logo || cfg.name || 'ME').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'ME';
    var logo = cfg.logoImg ? '<img src="' + h(cfg.logoImg) + '" alt="Logo">' : h(initNom);
    var ids = [cfg.nif && ('NIF : ' + cfg.nif), cfg.stat && ('STAT : ' + cfg.stat), cfg.rcs && ('RCS : ' + cfg.rcs)].filter(Boolean).join(' · ');
    var coord = [cfg.addr || (par && par.entreprise_contact), [cfg.phone && ('Tél. ' + cfg.phone), cfg.email].filter(Boolean).join(' · '), ids].filter(Boolean).join('\n');
    var showR = cfg.showRemise !== false && f.lignes.some(function (l) { return +l.remise > 0; });
    var rows = f.lignes.map(function (l, i) {
      return '<tr><td class="l">' + (i + 1) + '</td><td class="l"><b>' + h(l.produit_nom) + '</b>' + (l.variante_libelle ? '<br><small style="color:#5b6762">' + h(l.variante_libelle) + '</small>' : '') + (l.retourne_qte ? '<br><small style="color:#A93A2E">dont ' + O.nombreFr(l.retourne_qte) + ' retourné(s)</small>' : '') + '</td>' +
        '<td>' + O.nombreFr(l.quantite) + '</td><td class="l col-u">' + h(l.unite || '') + '</td><td>' + mga(l.prix_unitaire) + '</td>' +
        (showR ? '<td class="col-r">' + (l.remise ? '−' + mga(l.remise) : '—') + '</td>' : '') + '<td><b>' + mga(l.total_ligne) + '</b></td></tr>';
    }).join('');
    function L(a, b, c) { return '<div' + (c ? ' class="' + c + '"' : '') + '><span>' + a + '</span><b>' + b + '</b></div>'; }
    var tot = L('Sous-total', mga(f.sous_total_brut)) +
      (f.remises ? L('Remises', '−' + mga(f.remises)) : '') +
      (f.frais ? L('Frais de livraison / service', mga(f.frais)) : '') +
      ((f.taxes || cfg.showTva) ? L(h(cfg.tvaLabel || 'TVA') + ' (' + (f.taxe_pct || 0) + ' %)', mga(f.taxes || 0)) : '') +
      (f.retourne_mga ? L('Avoir (retours)', '−' + mga(f.retourne_mga)) : '') +
      L('MONTANT TOTAL', mga(f.total_net), 'gt') +
      L('Montant Reçu', mga(f.encaisse)) +
      L(f.solde > 0 ? 'Reste à payer' : 'Solde restant', mga(f.solde), 'rest' + (f.solde <= 0 ? ' z' : ''));
    var pays = (cfg.showPayments !== false && f.paiements.length) ? '<div class="ipay"><b style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ia)">Paiements</b><table><tbody>' +
      f.paiements.map(function (p) {
        return '<tr><td class="l">' + O.dateHeureFr(p.date) + ' · ' + h(p.mode) + (p.devise !== 'MGA' ? ' (' + O.nombreFr(p.montant) + ' ' + p.devise + ')' : '') + (p.reference ? ' · ' + h(p.reference) : '') + '</td><td><b>' + mga(p.montant_mga) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' : '';
    var stKey = f.annulee ? 'impayee' : f.solde <= 0 ? 'payee' : f.encaisse > 0 ? 'partielle' : 'impayee';
    var stLbl = f.annulee ? 'ANNULÉE' : (f.statut_libelle || (stKey === 'payee' ? 'PAYÉE' : stKey === 'partielle' ? 'PARTIELLE' : 'IMPAYÉE')).toUpperCase();
    var mots = (cfg.showWords !== false && S && S.montantEnLettres) ? '<div class="iwords">Arrêtée la présente facture à la somme de : <b>' + h(S.montantEnLettres(f.total_net, 'MGA')) + '</b>.</div>' : '';
    var vendeurNom = U.nomDe(etat.compte.id, f.vendeur_nom) || ('Vendeur N°' + (f.seller_no || etat.compte.seller_no || 2));
    var piedCustom = (etat.prefs && etat.prefs.piedFacture) ? etat.prefs.piedFacture : cfg.footer;
    return '<article class="facture inv ' + (fmt === 'a4' ? '' : fmt) + '" id="zone-facture" style="--ia:' + h(cfg.color || '#0D6B4F') + '"><div class="ibar"></div>' +
      (cfg.showStamp !== false ? '<div class="istamp ' + stKey + '">' + h(stLbl) + '</div>' : '') +
      '<div class="itop"><div class="ico"><div class="ilogo">' + logo + '</div><div><p class="iname">' + h(cfg.name || par.entreprise_nom) + '</p>' +
      (cfg.slogan ? '<div class="islog">' + h(cfg.slogan) + '</div>' : '') +
      (coord ? '<div class="iadr">' + h(coord) + '</div>' : '') + '</div></div>' +
      '<div class="ititle"><h2>' + h(fmt === 'ticket' ? 'TICKET DE CAISSE' : (cfg.title || 'FACTURE')) + '</h2><div class="imeta"><span>N°</span><b>' + h(f.numero) + '</b><span>Date</span><b>' + O.dateFr(f.date) + '</b>' +
      (f.echeance && f.solde > 0 ? '<span>Échéance</span><b>' + O.dateFr(f.echeance) + '</b>' : '') + '</div></div></div>' +
      '<div class="iparties"><div class="ibox"><h4>Facturé à</h4><p><b>' + h(f.client.nom) + '</b>' + (f.client.telephone ? '\n' + h(f.client.telephone) : '') + '</p></div>' +
      '<div class="ibox"><h4>Émis par</h4><p><b>' + h(vendeurNom) + '</b>\nStatut : ' + h(f.statut_libelle || stLbl) + (f.annulee && f.motif_annulation ? '\nMotif : ' + h(f.motif_annulation) : '') + '</p></div></div>' +
      '<div class="scroll-x"><table><thead><tr><th class="l" style="width:34px">N°</th><th class="l">Désignation</th><th>Qté</th><th class="l col-u">Unité</th><th>Prix unitaire</th>' +
      (showR ? '<th class="col-r">Remise</th>' : '') + '<th>Montant</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="ibot"><div>' + mots + pays +
      (cfg.payInfo ? '<div class="icond"><b>Moyens de paiement :</b> ' + h(cfg.payInfo) + '</div>' : '') +
      (cfg.conditions ? '<div class="icond"><b>Conditions :</b> ' + h(cfg.conditions) + '</div>' : '') +
      '</div><div class="itot">' + tot + '</div></div>' +
      (cfg.showSign !== false ? '<div class="isign"><div>Signature du client</div><div>Cachet et signature du vendeur</div></div>' : '') +
      '<div class="ifoot">' + h(piedCustom || '') + (piedCustom ? ' · ' : '') + h(cfg.name || par.entreprise_nom || '') + '</div>' +
      (par.est_fictif ? '<div class="filigrane">Document de DÉMONSTRATION — données fictives, sans valeur légale ni comptable.</div>' : '') + '</article>';
  }
  VUES.facture = function () {
    return Promise.all([appel('get_invoice', { facture_id: etat.param }), appel('get_parametres_vente')]).then(function (r) {
      var f = r[0], par = r[1]; etat.params = par; etat.fact = f; var fm = etat.form, a = '';
      var dem = f.demandes.length ? '<div class="carte"><h3>Demandes</h3>' + f.demandes.map(function (d) {
        return '<div class="ligne"><div><b>' + (d.type === 'annulation' ? "Demande d'annulation" : 'Demande de retour') + '</b><div class="petit muted">' + O.dateHeureFr(d.date) + ' · ' + h(d.motif) + '</div></div>' + badge(d.statut === 'en_attente' ? 'partielle' : d.statut === 'approuvee' ? 'payee' : 'annulee', d.statut === 'en_attente' ? 'En attente' : d.statut === 'approuvee' ? 'Approuvée' : 'Refusée') + '</div>';
      }).join('') + '</div>' : '';
      if (!f.annulee) {
        a = '<div class="carte"><h3>Actions</h3><div class="grille m1" style="grid-template-columns:1fr">' + (f.solde > 0 ? '<button data-act="ouvrir-form" data-t="paiement">Enregistrer un paiement</button>' : '') +
          '<button class="sec" data-act="ouvrir-form" data-t="retour">Demander un retour</button><button class="danger" data-act="ouvrir-form" data-t="annulation">Demander l\'annulation</button></div>';
        if (fm && fm.type === 'paiement') a += '<div style="margin-top:12px"><h4>Nouveau paiement — reste dû ' + mga(f.solde) + '</h4><div class="grille g2 m1"><div><label for="fp-m">Montant</label><input id="fp-m" inputmode="decimal" value="' + f.solde + '"></div><div><label for="fp-d">Devise</label><select id="fp-d">' + par.devises.map(function (d) { return '<option>' + d + '</option>'; }).join('') + '</select></div>' +
          '<div><label for="fp-mode">Mode</label><select id="fp-mode">' + par.modes.map(function (m) { return '<option>' + h(m) + '</option>'; }).join('') + '</select></div><div><label for="fp-r">Référence (facultatif)</label><input id="fp-r"></div></div><div class="petit muted">Devise étrangère : convertie en ariary au taux enregistré (taux : EUR ' + par.taux.EUR + ', USD ' + par.taux.USD + ', CNY ' + par.taux.CNY + ').</div><button style="margin-top:10px" id="btn-fp" data-act="envoyer-paiement">Enregistrer le paiement</button></div>';
        if (fm && fm.type === 'annulation') a += '<div style="margin-top:12px"><h4>Demande d\'annulation</h4><p class="petit muted">La vente reste valide tant que le propriétaire n\'a pas donné son accord. Il restituera le stock et enregistrera tout remboursement.</p><label for="fa-m">Motif (obligatoire)</label><textarea id="fa-m" rows="3" maxlength="300"></textarea><button class="danger" style="margin-top:10px" id="btn-fa" data-act="envoyer-annulation">Envoyer la demande</button></div>';
        if (fm && fm.type === 'retour') a += '<div style="margin-top:12px"><h4>Demande de retour</h4>' + f.lignes.filter(function (l) { return l.quantite - l.retourne_qte > 0 && l.stock_suivi !== undefined; }).map(function (l) {
          return '<div class="ligne"><span>' + h(l.produit_nom) + ' ' + h(l.variante_libelle || '') + '<br><span class="petit muted">Maximum ' + O.nombreFr(l.quantite - l.retourne_qte) + ' ' + h(l.unite) + '</span></span><input style="width:90px" id="rt-' + l.variante_id + '" inputmode="decimal" placeholder="0"></div>';
        }).join('') + '<label for="fr-m">Motif (obligatoire)</label><textarea id="fr-m" rows="3" maxlength="300"></textarea><label for="fr-photo">Photo de l\'article (facultative)</label><input type="file" id="fr-photo" accept="image/*" capture="environment"><button style="margin-top:10px" id="btn-fr" data-act="envoyer-retour">Envoyer la demande</button></div>';
        a += '</div>';
      }
      return '<div class="rang"><button class="fant" data-act="retour">← Retour</button><button class="sec" data-act="imprimer">🖨️ Imprimer</button><button class="sec" data-act="partager">📤 Partager</button></div>' + htmlFacture(f, par) + '<div style="height:14px"></div>' + a + dem;
    });
  }
  function envoyerForm(nom, ch, bouton, ok) {
    var b = $(bouton); if (b) b.disabled = true;
    appel(nom, ch).then(function () { toast(ok); etat.form = null; rendre(); }, function (e) { if (b) b.disabled = false; toast(msg(e), true); });
  }

  VUES.facture_apres = function () { if (etat.imprimerApres) { etat.imprimerApres = false; setTimeout(function () { window.print(); }, 300); } };

  /* ---------- actions de l'écran ---------- */
  function valideCode() {
    var champ = $('#code'), x = trouverParCode(champ && champ.value);
    if (!x) { toast(champ && champ.value ? 'Code inconnu : ' + champ.value : 'Saisissez ou scannez un code.', true); return; }
    if (ajouterAuPanier(x.v.id, 1)) rendre();
  }
  function lireFacturesPourExport(t, tout) {
    var appels = { ventes: ['list_my_sales', tout ? { periode: 'tout' } : { periode: etat.f.per, recherche: etat.f.qV }], paiements: ['list_my_payments', { periode: 'tout' }], registre: ['list_my_sale_lines', { periode: 'tout' }], creances: ['list_my_receivables', {}], clients: ['list_my_clients', {}] }[t];
    return appel(appels[0], appels[1]).then(function (r) { var rows = t === 'paiements' ? r.paiements : t === 'creances' ? r.creances : r; return t === 'ventes' && !tout ? filtrer(rows) : rows; });
  }
  U.exporterCsv = function (el) {
    var t = el.dataset.t, tout = el.dataset.tout === '1'; el.disabled = true;
    lireFacturesPourExport(t, tout).then(function (rows) {
      if (!rows.length) { toast('Rien à exporter pour le moment.', 'info'); return; }
      X.telecharger(X.nomFichier(t === 'ventes' ? 'factures' : t, etat.compte.seller_no), X.csv(X.colonnes[t], rows)); toast('Export prêt : ' + rows.length + ' ligne(s).');
    }, function (e) { toast(msg(e), true); }).then(function () { el.disabled = false; });
  };
  Object.assign(ACTIONS, {
    'ajouter-ligne': function () { var vid = $('#al-var').value, q = num($('#al-qte').value); if (ajouterAuPanier(vid, q)) rendre(); },
    'ajout-rapide': function (el) { if (ajouterAuPanier(el.dataset.vid, 1)) rendre(); },
    'valider-code': valideCode,
    camera: function () {
      var det; try { det = new window.BarcodeDetector(); } catch (e) { toast('Lecture par caméra indisponible sur cet appareil.', true); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (flux) {
        $('#modale-contenu').innerHTML = '<h3>Scanner un code</h3><video id="cam" playsinline autoplay muted style="width:100%;border-radius:12px"></video><div class="rang"><button class="fant" data-act="modale-non">Fermer</button></div>'; $('#modale').classList.remove('cache');
        var v = $('#cam'), actif = true; v.srcObject = flux;
        etat.modale = function () { actif = false; flux.getTracks().forEach(function (t) { t.stop(); }); $('#modale').classList.add('cache'); etat.modale = null; };
        (function boucle() {
          if (!actif) return;
          det.detect(v).then(function (codes) {
            if (codes && codes.length) { var x = trouverParCode(codes[0].rawValue); if (x) { etat.modale(); ajouterAuPanier(x.v.id, 1); rendre(); return; } toast('Code inconnu : ' + codes[0].rawValue, true); }
            setTimeout(boucle, 600);
          }, function () { setTimeout(boucle, 900); });
        })();
      }, function () { toast("Accès à la caméra refusé : autorisez-le dans les réglages du navigateur.", true); });
    },
    'qte-plus': function (el) { changerQte(el.dataset.vid, 1); }, 'qte-moins': function (el) { changerQte(el.dataset.vid, -1); },
    retirer: function (el) { etat.panier.lignes = etat.panier.lignes.filter(function (l) { return l.variante_id !== el.dataset.vid; }); sauverPanier(); rendre(); },
    'recu-exact': function () { etat.panier.devise = 'MGA'; etat.panier.recu = null; sauverPanier(); rendre(); },
    'recu-credit': function () { etat.panier.recu = ''; sauverPanier(); rendre(); },
    valider: function () { valider(false); }, 'valider-imprimer': function () { valider(true); },
    'nouvelle-vente': function () { etat.conf = null; etat.defiler = 'vente'; rendre(); },
    'vider-panier': function () { confirmer({ titre: 'Vider le panier ?', texte: 'Tous les articles du panier seront retirés.', oui: 'Vider le panier', danger: true }).then(function (ok) { if (!ok) return; etat.panier = nouveauPanier(); sauverPanier(); toast('Panier vidé.', 'info'); rendre(); }); },
    'ouvrir-form': function (el) { etat.form = { type: el.dataset.t, cle: O.uuid() }; rendre(); },
    encaisser: function (el) { aller('facture', el.dataset.id, { type: 'paiement', cle: O.uuid() }); },
    'imprimer-facture': function (el) { etat.imprimerApres = true; aller('facture', el.dataset.id); },
    imprimer: function () { window.print(); },
    partager: function () {
      var t = textePartage(etat.fact);
      if (navigator.share) navigator.share({ title: 'Facture ' + etat.fact.numero, text: t }).catch(function () { /* annulé */ });
      else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast('Résumé copié dans le presse-papiers.'); }, function () { toast('Partage indisponible sur cet appareil.', true); });
      else toast('Partage indisponible sur cet appareil.', true);
    },
    'envoyer-paiement': function () {
      var m = num($('#fp-m').value); if (!(m > 0)) return toast('Montant invalide.', true);
      envoyerForm('record_payment', { facture_id: etat.fact.id, montant: m, devise: $('#fp-d').value, mode: $('#fp-mode').value, reference: $('#fp-r').value, idempotency_key: etat.form.cle }, '#btn-fp', 'Paiement enregistré.');
    },
    'envoyer-annulation': function () { envoyerForm('request_cancellation', { sale_id: etat.fact.sale_id, motif: $('#fa-m').value }, '#btn-fa', "Demande d'annulation envoyée au propriétaire."); },
    'envoyer-retour': function () {
      var lignes = []; etat.fact.lignes.forEach(function (l) { var el = $('#rt-' + l.variante_id), q = el ? num(el.value) : NaN; if (q > 0) lignes.push({ variante_id: l.variante_id, quantite: q }); });
      if (!lignes.length) return toast('Indiquez la quantité à retourner.', true);
      envoyerForm('request_return', { sale_id: etat.fact.sale_id, lignes: lignes, motif: $('#fr-m').value }, '#btn-fr', 'Demande de retour envoyée au propriétaire.');
    },
    'export-csv': U.exporterCsv
  });
  Object.assign(INPUTS, { pv: function (el) { etat.panier[el.dataset.k] = el.value; sauverPanier(); majRecap(); } });
  Object.assign(CHANGES, {
    pv: function (el) {
      var k = el.dataset.k, p = etat.panier;
      if (k === 'client_id') { if (el.value === '__nouveau') p.creer = true; else { p.creer = false; p.client_id = el.value; } sauverPanier(); rendre(); return; }
      p[k] = el.value; if (k === 'devise' && el.value !== 'MGA') p.recu = ''; sauverPanier(); if (k === 'devise') rendre(); else majRecap();
    },
    qte: function (el) { changerQte(el.dataset.vid, 0, el.value); },
    rem: function (el) {
      var l = etat.panier.lignes.filter(function (y) { return y.variante_id === el.dataset.vid; })[0], v = num(el.value || 0);
      if (!l) return; if (!(v >= 0)) { toast('Remise invalide.', true); el.value = l.remise || ''; return; }
      l.remise = Math.round(v); sauverPanier(); rendre();
    }
  });
})();
