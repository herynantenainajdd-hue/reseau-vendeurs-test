/* Exports CSV (compatibles Excel français), sauvegarde locale et contrôle d'intégrité. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var X = (R.exports = {});

  /* Une cellule texte qui commence par = + - @ est neutralisée (injection de formule dans Excel). Les nombres restent des nombres. */
  X.cellule = function (v) {
    if (typeof v === 'number') return isFinite(v) ? String(v) : '';
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  X.csv = function (colonnes, lignes) {
    var tete = colonnes.map(function (c) { return X.cellule(c.titre); }).join(';');
    var corps = lignes.map(function (l) { return colonnes.map(function (c) { return X.cellule(typeof c.valeur === 'function' ? c.valeur(l) : l[c.cle]); }).join(';'); });
    return '\ufeff' + [tete].concat(corps).join('\r\n') + '\r\n';
  };
  X.dateCourte = function (iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d.getTime())) return ''; var p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  X.nomFichier = function (base, vendeurNo, date, ext) {
    var d = date ? new Date(date) : new Date(), p = function (n) { return ('0' + n).slice(-2); };
    return base + (vendeurNo ? '-vendeur' + vendeurNo : '') + '-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.' + (ext || 'csv');
  };
  X.colonnes = {
    ventes: [{ titre: 'Numéro', cle: 'numero' }, { titre: 'Date', valeur: function (r) { return X.dateCourte(r.date); } }, { titre: 'Client', cle: 'client_nom' }, { titre: 'Articles', cle: 'articles' },
      { titre: 'Total (Ar)', cle: 'total_net' }, { titre: 'Encaissé (Ar)', cle: 'encaisse' }, { titre: 'Reste dû (Ar)', cle: 'solde' }, { titre: 'Statut', cle: 'statut_libelle' }],
    paiements: [{ titre: 'Date', valeur: function (r) { return X.dateCourte(r.date); } }, { titre: 'Facture', cle: 'facture_numero' }, { titre: 'Client', cle: 'client_nom' }, { titre: 'Type', cle: 'type' }, { titre: 'Mode', cle: 'mode' },
      { titre: 'Montant d\'origine', cle: 'montant' }, { titre: 'Devise', cle: 'devise' }, { titre: 'Montant (Ar)', cle: 'montant_mga' }, { titre: 'Référence', cle: 'reference' }],
    creances: [{ titre: 'Numéro', cle: 'numero' }, { titre: 'Client', cle: 'client_nom' }, { titre: 'Date', valeur: function (r) { return X.dateCourte(r.date); } }, { titre: 'Échéance', valeur: function (r) { return r.echeance ? String(r.echeance).slice(0, 10) : ''; } },
      { titre: 'Reste dû (Ar)', cle: 'solde' }, { titre: 'En retard', valeur: function (r) { return r.en_retard ? 'oui' : 'non'; } }],
    registre: [{ titre: 'Date', valeur: function (r) { return X.dateCourte(r.date); } }, { titre: 'Facture', cle: 'numero' }, { titre: 'Produit', cle: 'produit_nom' }, { titre: 'Variante', cle: 'variante_libelle' }, { titre: 'Client', cle: 'client_nom' },
      { titre: 'Quantité', cle: 'quantite' }, { titre: 'Unité', cle: 'unite' }, { titre: 'Prix net (Ar)', cle: 'prix_net' }, { titre: 'Total (Ar)', cle: 'total_ligne' }, { titre: 'Statut', cle: 'statut_libelle' }],
    clients: [{ titre: 'Nom', cle: 'nom' }, { titre: 'Téléphone', cle: 'telephone' }, { titre: 'Adresse', cle: 'adresse' }, { titre: 'Achats', cle: 'nb_achats' }, { titre: 'Total facturé (Ar)', cle: 'total_facture' }, { titre: 'Reste dû (Ar)', cle: 'du' }]
  };
  X.telecharger = function (nom, texte, mime) {
    var b = new Blob([texte], { type: mime || 'text/csv;charset=utf-8' }), u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  };

  /* ----- sauvegarde locale (mode autonome seulement) ----- */
  X.FORMAT = 'reseau-vendeurs-sauvegarde';
  X.sauvegarde = function (db, quand) { return JSON.stringify({ format: X.FORMAT, version: 1, date: (quand || new Date()).toISOString(), schema_version: db.schema_version, db: db }); };
  X.lireSauvegarde = function (texte) {
    var o; try { o = JSON.parse(texte); } catch (e) { return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde valide (lecture impossible)." }; }
    if (!o || o.format !== X.FORMAT || o.version !== 1) return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde de Réseau Vendeurs." };
    var db = o.db, listes = ['comptes', 'produits', 'variantes', 'prix', 'mouvements', 'clients', 'ventes', 'factures', 'paiements', 'demandes', 'audit'];
    if (!db || typeof db !== 'object' || listes.some(function (k) { return !Array.isArray(db[k]); }) || !db.compteurs || !db.idempotence || !db.parametres) return { ok: false, erreur: 'La sauvegarde est incomplète ou abîmée.' };
    var an = R.serveur.verifierInvariants(db);
    if (an.length) return { ok: false, erreur: 'La sauvegarde est incohérente (' + an.length + ' anomalie(s)) : ' + an[0] };
    return { ok: true, db: db, date: o.date, ventes: db.ventes.length };
  };
  X.verifierIntegrite = function () { return R.stockage.metier.lire(function (db) { return R.serveur.verifierInvariants(db); }); };

  /* ----- journal technique (erreurs inattendues) ----- */
  var J = (R.journal = { liste: [] });
  J.noter = function (type, message) {
    J.liste.unshift({ date: new Date().toISOString(), type: String(type).slice(0, 30), message: String(message || '').slice(0, 300) }); J.liste = J.liste.slice(0, 30);
    try { window.localStorage.setItem('reseau-vendeurs-journal', JSON.stringify(J.liste)); } catch (e) { /* mémoire seulement */ }
  };
  J.charger = function () { try { J.liste = JSON.parse(window.localStorage.getItem('reseau-vendeurs-journal') || '[]'); } catch (e) { J.liste = []; } };
  J.vider = function () { J.liste = []; try { window.localStorage.removeItem('reseau-vendeurs-journal'); } catch (e) { /* ignoré */ } };
})();
