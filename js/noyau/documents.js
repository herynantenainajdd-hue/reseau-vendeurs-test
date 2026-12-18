/* DOCUMENTS HORS LIGNE (V3.2.4) — aucune bibliothèque externe, aucun appel réseau.
   - R.pdf  : génère un vrai fichier PDF 1.4 (police Helvetica, accents français) pour la facture et le rapport personnel.
   - R.xls  : génère un classeur Excel multi-feuilles (format « Feuille de calcul XML 2003 », ouvert par Excel et LibreOffice).
   Le PDF est produit sur l'appareil : il fonctionne sans réseau, y compris sur un téléphone d'entrée de gamme. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var O = R.outils;

  /* ---------- PDF ---------- */
  var WIN = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
    0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F,
    0x202F: 0x20, 0x00A0: 0x20, 0x2212: 0x2D, 0x2192: 0x2D };
  function echap(s) {
    var o = '', c, i, b;
    s = String(s == null ? '' : s);
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i); b = c < 256 ? c : (WIN[c] || 0x3F);
      if (b === 0x28 || b === 0x29 || b === 0x5C) o += '\\' + String.fromCharCode(b);
      else if (b < 32) o += ' ';
      else if (b > 126) o += '\\' + ('00' + b.toString(8)).slice(-3);
      else o += String.fromCharCode(b);
    }
    return o;
  }
  /* Largeur approximative (Helvetica) pour aligner à droite : 0,52 em en moyenne. Sert uniquement à la mise en page. */
  function largeur(s, taille) { return String(s).length * taille * 0.52; }

  function Doc(titre, larg, haut, marge) { this.titre = titre || 'Document'; this.pages = []; this.larg = larg || 595; this.haut = haut || 842; this.marge = marge == null ? 40 : marge; this.nouvellePage(); }
  Doc.prototype.nouvellePage = function () { this.flux = []; this.pages.push(this.flux); this.y = this.haut - this.marge; };
  Doc.prototype.saut = function (h) { if (this.y - h < this.marge + 24) this.nouvellePage(); };
  Doc.prototype.texte = function (x, s, taille, gras, droite) {
    taille = taille || 10; var px = droite ? x - largeur(s, taille) : x;
    this.flux.push('BT /' + (gras ? 'F2' : 'F1') + ' ' + taille + ' Tf ' + px.toFixed(1) + ' ' + this.y.toFixed(1) + ' Td (' + echap(s) + ') Tj ET');
  };
  Doc.prototype.ligne = function (gris) { this.flux.push((gris == null ? 0.75 : gris) + ' G 0.6 w ' + this.marge + ' ' + (this.y - 3).toFixed(1) + ' m ' + (this.larg - this.marge) + ' ' + (this.y - 3).toFixed(1) + ' l S 0 G'); };
  Doc.prototype.bas = function (h) { this.y -= h; };
  Doc.prototype.pied = function (txt) {
    var n = this.pages.length, self = this;
    this.pages.forEach(function (f, i) { f.push('BT /F1 8 Tf ' + self.marge + ' 24 Td (' + echap(txt + '  ·  page ' + (i + 1) + '/' + n) + ') Tj ET'); });
  };
  /* Assemble le fichier : objets numérotés, table de références (xref) aux positions exactes. */
  Doc.prototype.octets = function () {
    var objs = [], np = this.pages.length, self = this;
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = []; for (var i = 0; i < np; i++) kids.push((5 + i * 2) + ' 0 R');
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + np + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    this.pages.forEach(function (f, k) {
      var contenu = f.join('\n'), n = 5 + k * 2;
      objs[n] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + self.larg + ' ' + self.haut + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>';
      objs[n + 1] = '<< /Length ' + contenu.length + ' >>\nstream\n' + contenu + '\nendstream';
    });
    var info = objs.length; objs[info] = '<< /Title (' + echap(this.titre) + ') /Producer (Marketing Automatique V3.2.4) >>';
    var out = '%PDF-1.4\n', pos = [];
    for (var j = 1; j < objs.length; j++) { pos[j] = out.length; out += j + ' 0 obj\n' + objs[j] + '\nendobj\n'; }
    var xref = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (var m = 1; m < objs.length; m++) out += ('0000000000' + pos[m]).slice(-10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    var b = new Uint8Array(out.length); for (var q = 0; q < out.length; q++) b[q] = out.charCodeAt(q) & 255;
    return b;
  };
  var P = (R.pdf = { Doc: Doc, echap: echap });
  var mga = function (n) { return O.mga ? O.mga(n) : String(n) + ' Ar'; };
  var dateFr = function (iso) { return iso ? O.dateLocale(new Date(iso)) : ''; };

  /* Facture : en-tête entreprise, client, lignes, totaux, paiements, mention de démonstration. */
  /* Formats : 'a4' (défaut), 'a5' (14,8 × 21 cm) et 'ticket' (rouleau 80 mm, hauteur ajustée au contenu). */
  P.FORMATS = { a4: 'A4', a5: 'A5', ticket: 'Ticket 80 mm' };
  P.facture = function (f, par, vendeur, opt) {
    var format = (opt && opt.format) || 'a4';
    if (format === 'ticket') return P.factureTicket(f, par, vendeur);
    var d = format === 'a5' ? new Doc('Facture ' + f.numero, 420, 595, 30) : new Doc('Facture ' + f.numero), M = d.marge, DR = d.larg - M, C1 = d.larg > 500 ? 200 : 150, C2 = d.larg > 500 ? 110 : 78, NM = d.larg > 500 ? 52 : 30;
    var S = (typeof window !== 'undefined' && window.SOCLE_FEDERATEUR) || (typeof globalThis !== 'undefined' && globalThis.SOCLE_FEDERATEUR);
    var cfg = S && S.lireModeleFacture ? S.lireModeleFacture(par) : {};
    d.texte(M, cfg.name || (par && par.entreprise_nom) || 'Entreprise', 16, true); d.bas(13);
    if (cfg.slogan) { d.texte(M, cfg.slogan, 8); d.bas(10); }
    var idsPdf = [cfg.nif && ('NIF: ' + cfg.nif), cfg.stat && ('STAT: ' + cfg.stat), cfg.rcs && ('RCS: ' + cfg.rcs)].filter(Boolean).join(' · ');
    var contactPdf = [cfg.addr || (par && par.entreprise_contact), cfg.phone && ('Tél: ' + cfg.phone), cfg.email, idsPdf].filter(Boolean).join(' · ');
    if (contactPdf) { d.texte(M, contactPdf.slice(0, 96), 8); d.bas(14); } else { d.bas(8); }
    d.texte(M, (cfg.title || 'FACTURE') + ' ' + f.numero + (f.annulee ? ' — ANNULÉE' : ''), 13, true); d.bas(14);
    d.texte(M, 'Date : ' + dateFr(f.date) + (f.echeance ? '   ·   Échéance : ' + dateFr(f.echeance) : ''), 9); d.bas(12);
    var cl = f.client || { nom: f.client_nom || '—', telephone: f.client_telephone || '' };
    d.texte(M, 'Client : ' + (cl.nom || '—') + (cl.telephone ? ' · ' + cl.telephone : ''), 9); d.bas(12);
    d.texte(M, 'Vendeur : ' + (vendeur || f.vendeur_nom || '—'), 9); d.bas(18);
    d.texte(M, 'Article', 9, true); d.texte(DR - C1, 'Qté', 9, true, true); d.texte(DR - C2, 'Prix unit.', 9, true, true); d.texte(DR, 'Total', 9, true, true); d.ligne(0.2); d.bas(14);
    (f.lignes || []).forEach(function (l) {
      d.saut(14);
      d.texte(M, (l.produit_nom + (l.variante_libelle ? ' — ' + l.variante_libelle : '')).slice(0, NM), 9);
      d.texte(DR - C1, O.nombreFr ? O.nombreFr(l.quantite) + ' ' + (l.unite || '') : String(l.quantite), 9, false, true);
      d.texte(DR - C2, mga(l.prix_unitaire), 9, false, true); d.texte(DR, mga(l.total_ligne), 9, false, true); d.bas(12);
      if (l.remise) { d.texte(M + 10, 'Remise : − ' + mga(l.remise), 8); d.bas(11); }
    });
    d.ligne(0.5); d.bas(16);
    function tot(lib, v, gras) { d.saut(14); d.texte(DR - 150, lib, 10, gras); d.texte(DR, v, 10, gras, true); d.bas(13); }
    tot('Sous-total', mga(f.sous_total_brut));
    if (f.remises) tot('Remises', '− ' + mga(f.remises)); if (f.frais) tot('Frais', mga(f.frais)); if (f.taxes) tot('Taxes (' + f.taxe_pct + ' %)', mga(f.taxes));
    if (f.retourne_mga) tot('Avoir (retours)', '− ' + mga(f.retourne_mga));
    tot('TOTAL', mga(f.total_net != null ? f.total_net : f.total), true); tot('Payé', mga(f.encaisse || 0)); tot('Reste à payer', mga(f.solde || 0), true);
    if ((f.paiements || []).length) {
      d.bas(8); d.saut(30); d.texte(M, 'Paiements', 10, true); d.bas(13);
      f.paiements.forEach(function (x) { d.saut(13); d.texte(M, dateFr(x.date) + ' · ' + (x.mode || '') + (x.reference ? ' · ' + x.reference : ''), 9); d.texte(DR, mga(x.montant_mga), 9, false, true); d.bas(12); });
    }
    if (cfg.showWords !== false && S && S.montantEnLettres) {
      d.bas(8); d.saut(18);
      d.texte(M, 'Arretee la presente facture a la somme de : ' + S.montantEnLettres(f.total_net != null ? f.total_net : f.total, 'MGA') + '.', 8, true);
      d.bas(12);
    }
    if (cfg.payInfo) { d.saut(14); d.texte(M, 'Paiement : ' + String(cfg.payInfo).slice(0, 90), 8); d.bas(11); }
    if (cfg.conditions) { d.saut(14); d.texte(M, 'Conditions : ' + String(cfg.conditions).slice(0, 90), 8); d.bas(11); }
    if (cfg.showSign !== false) { d.bas(10); d.saut(28); d.texte(M, 'Signature du client', 8); d.texte(DR - 140, 'Cachet et signature du vendeur', 8); d.bas(16); }
    if (par && par.est_fictif) { d.bas(10); d.saut(20); d.texte(M, 'Document de DÉMONSTRATION — données fictives, sans valeur légale ni comptable.', 9, true); }
    d.pied((cfg.footer ? cfg.footer + ' · ' : '') + 'Marketing Automatique — V3.2.5 · ' + f.numero);
    return d.octets();
  };

  /* Ticket de caisse 80 mm : une seule colonne étroite, deux lignes par article. La hauteur est mesurée sur un premier tracé puis ajustée. */
  P.factureTicket = function (f, par, vendeur) {
    function tracer(haut) {
      var d = new Doc('Ticket ' + f.numero, 226, haut, 10), M = d.marge, DR = d.larg - M;
      d.texte(M, ((par && par.entreprise_nom) || 'Entreprise').slice(0, 30), 11, true); d.bas(12);
      if (par && par.entreprise_contact) { d.texte(M, String(par.entreprise_contact).slice(0, 44), 7); d.bas(11); }
      d.ligne(0.2); d.bas(12);
      d.texte(M, 'Facture ' + f.numero + (f.annulee ? ' — ANNULÉE' : ''), 9, true); d.bas(11);
      d.texte(M, dateFr(f.date) + ' · ' + ((f.client && f.client.nom) || '—').slice(0, 24), 8); d.bas(10);
      d.texte(M, 'Vendeur : ' + String(vendeur || '—').slice(0, 30), 8); d.bas(12); d.ligne(0.2); d.bas(12);
      (f.lignes || []).forEach(function (l) {
        d.texte(M, (l.produit_nom + (l.variante_libelle ? ' ' + l.variante_libelle : '')).slice(0, 38), 8); d.bas(10);
        d.texte(M + 6, (O.nombreFr ? O.nombreFr(l.quantite) : l.quantite) + ' × ' + mga(l.prix_unitaire), 8); d.texte(DR, mga(l.total_ligne), 8, false, true); d.bas(11);
        if (l.remise) { d.texte(M + 6, 'Remise − ' + mga(l.remise), 7); d.bas(9); }
      });
      d.ligne(0.5); d.bas(13);
      function tot(lib, v, gras) { d.texte(M, lib, gras ? 10 : 8, gras); d.texte(DR, v, gras ? 10 : 8, gras, true); d.bas(gras ? 13 : 11); }
      if (f.remises) tot('Remises', '− ' + mga(f.remises)); if (f.frais) tot('Frais', mga(f.frais)); if (f.taxes) tot('Taxes', mga(f.taxes)); if (f.retourne_mga) tot('Avoir', '− ' + mga(f.retourne_mga));
      tot('TOTAL', mga(f.total_net != null ? f.total_net : f.total), true); tot('Payé', mga(f.encaisse || 0)); tot('Reste à payer', mga(f.solde || 0), true);
      if (par && par.est_fictif) { d.bas(4); d.texte(M, 'DÉMONSTRATION — sans valeur légale', 7, true); d.bas(10); }
      d.pied('V3.2.4'); return d;
    }
    var essai = tracer(3000), utilise = 3000 - essai.y + 34;
    return tracer(Math.max(240, Math.ceil(utilise))).octets();
  };

  /* Rapport personnel : chiffres clés, comparaison avec la période précédente, classements. */
  P.rapport = function (r) {
    var d = new Doc('Rapport ' + r.vendeur), M = d.marge, DR = d.larg - M, c = r.courant, p = r.precedent;
    d.texte(M, 'Rapport de ventes — ' + r.vendeur, 15, true); d.bas(15);
    d.texte(M, 'Période : du ' + r.du + ' au ' + r.au + (r.precedent_du ? '   ·   comparée au ' + r.precedent_du + ' – ' + r.precedent_au : ''), 9); d.bas(20);
    d.texte(M, 'Indicateur', 9, true); d.texte(DR - 160, 'Période', 9, true, true); d.texte(DR - 80, 'Précédente', 9, true, true); d.texte(DR, 'Évolution', 9, true, true); d.ligne(0.2); d.bas(14);
    function ind(lib, a, b, v) { d.saut(14); d.texte(M, lib, 10); d.texte(DR - 160, mga(a), 10, false, true); d.texte(DR - 80, b == null ? '—' : mga(b), 10, false, true); d.texte(DR, v == null ? '—' : (v > 0 ? '+' : '') + String(v).replace('.', ',') + ' %', 10, false, true); d.bas(13); }
    var v = r.variation || {};
    ind('Chiffre d\'affaires', c.ca, p && p.ca, v.ca_pct); ind('Encaissé', c.encaisse, p && p.encaisse, v.encaisse_pct); ind('Panier moyen', c.panier_moyen, p && p.panier_moyen, v.panier_moyen_pct);
    d.saut(14); d.texte(M, 'Nombre de ventes', 10); d.texte(DR - 160, String(c.nb_ventes), 10, false, true); d.texte(DR - 80, p ? String(p.nb_ventes) : '—', 10, false, true); d.texte(DR, v.nb_ventes_pct == null ? '—' : (v.nb_ventes_pct > 0 ? '+' : '') + String(v.nb_ventes_pct).replace('.', ',') + ' %', 10, false, true); d.bas(13);
    d.saut(14); d.texte(M, 'Reste à encaisser', 10); d.texte(DR - 160, mga(c.reste_a_encaisser), 10, false, true); d.bas(13);
    d.saut(14); d.texte(M, 'Retours (avoirs)', 10); d.texte(DR - 160, mga(c.retours_mga), 10, false, true); d.bas(20);
    d.saut(30); d.texte(M, 'Produits les plus vendus', 11, true); d.bas(14);
    c.par_produit.forEach(function (x) { d.saut(13); d.texte(M, x.produit, 9); d.texte(DR - 120, O.nombreFr(x.quantite) + ' ' + x.unite, 9, false, true); d.texte(DR, mga(x.ca), 9, false, true); d.bas(12); });
    d.bas(10); d.saut(30); d.texte(M, 'Meilleurs clients', 11, true); d.bas(14);
    c.par_client.forEach(function (x) { d.saut(13); d.texte(M, x.client, 9); d.texte(DR - 120, x.nb + ' achat(s)', 9, false, true); d.texte(DR, mga(x.ca), 9, false, true); d.bas(12); });
    d.pied('Marketing Automatique — V3.2.4 · rapport généré le ' + dateFr(r.genere_le));
    return d.octets();
  };

  /* ---------- Excel multi-feuilles (SpreadsheetML 2003) ---------- */
  function xml(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function nomFeuille(n, i) { var s = String(n || 'Feuille ' + (i + 1)).replace(/[\\\/?*\[\]:]/g, ' ').trim().slice(0, 31); return s || 'Feuille ' + (i + 1); }
  R.xls = {
    /* feuilles : [{ nom, colonnes: [{titre, cle|valeur}], lignes: [...] }] ; les nombres restent des nombres, le texte est neutralisé contre l'injection de formules. */
    classeur: function (feuilles) {
      var o = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
        '<Styles><Style ss:ID="t"><Font ss:Bold="1"/><Interior ss:Color="#E6F0EC" ss:Pattern="Solid"/></Style></Styles>\n';
      feuilles.forEach(function (f, i) {
        o += '<Worksheet ss:Name="' + xml(nomFeuille(f.nom, i)) + '"><Table>\n<Row>' + f.colonnes.map(function (c) { return '<Cell ss:StyleID="t"><Data ss:Type="String">' + xml(c.titre) + '</Data></Cell>'; }).join('') + '</Row>\n';
        f.lignes.forEach(function (l) {
          o += '<Row>' + f.colonnes.map(function (c) {
            var v = typeof c.valeur === 'function' ? c.valeur(l) : l[c.cle];
            if (typeof v === 'number' && isFinite(v)) return '<Cell><Data ss:Type="Number">' + v + '</Data></Cell>';
            var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
            return '<Cell><Data ss:Type="String">' + xml(s) + '</Data></Cell>';
          }).join('') + '</Row>\n';
        });
        o += '</Table></Worksheet>\n';
      });
      return o + '</Workbook>\n';
    },
    /* Classeur du rapport personnel : Résumé, Produits, Clients, Jours, Modes de paiement. */
    rapport: function (r) {
      var c = r.courant, p = r.precedent, v = r.variation || {};
      return R.xls.classeur([
        { nom: 'Résumé', colonnes: [{ titre: 'Indicateur', cle: 'i' }, { titre: 'Période', cle: 'a' }, { titre: 'Période précédente', cle: 'b' }, { titre: 'Évolution (%)', cle: 'v' }], lignes: [
          { i: 'Chiffre d\'affaires (Ar)', a: c.ca, b: p ? p.ca : '', v: v.ca_pct == null ? '' : v.ca_pct }, { i: 'Nombre de ventes', a: c.nb_ventes, b: p ? p.nb_ventes : '', v: v.nb_ventes_pct == null ? '' : v.nb_ventes_pct },
          { i: 'Panier moyen (Ar)', a: c.panier_moyen, b: p ? p.panier_moyen : '', v: v.panier_moyen_pct == null ? '' : v.panier_moyen_pct }, { i: 'Encaissé (Ar)', a: c.encaisse, b: p ? p.encaisse : '', v: v.encaisse_pct == null ? '' : v.encaisse_pct },
          { i: 'Reste à encaisser (Ar)', a: c.reste_a_encaisser, b: '', v: '' }, { i: 'Retours (Ar)', a: c.retours_mga, b: p ? p.retours_mga : '', v: '' }, { i: 'Période', a: r.du + ' → ' + r.au, b: r.precedent_du ? r.precedent_du + ' → ' + r.precedent_au : '', v: '' }] },
        { nom: 'Produits', colonnes: [{ titre: 'Produit', cle: 'produit' }, { titre: 'Quantité', cle: 'quantite' }, { titre: 'Unité', cle: 'unite' }, { titre: 'CA (Ar)', cle: 'ca' }], lignes: c.par_produit },
        { nom: 'Clients', colonnes: [{ titre: 'Client', cle: 'client' }, { titre: 'Achats', cle: 'nb' }, { titre: 'CA (Ar)', cle: 'ca' }], lignes: c.par_client },
        { nom: 'Par jour', colonnes: [{ titre: 'Jour', cle: 'jour' }, { titre: 'CA (Ar)', cle: 'total' }], lignes: c.par_jour },
        { nom: 'Modes de paiement', colonnes: [{ titre: 'Mode', cle: 'mode' }, { titre: 'Montant (Ar)', cle: 'total' }], lignes: c.par_mode }
      ]);
    }
  };
})();
