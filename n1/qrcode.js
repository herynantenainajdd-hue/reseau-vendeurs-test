/* QR CODE — encodeur (octets, niveau de correction M, versions 1 à 10).
   Vérifié module par module contre une bibliothèque de référence (même masque, même matrice). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var RSB = {"1": [[26, 16]], "2": [[44, 28]], "3": [[70, 44]], "4": [[50, 32], [50, 32]], "5": [[67, 43], [67, 43]], "6": [[43, 27], [43, 27], [43, 27], [43, 27]], "7": [[49, 31], [49, 31], [49, 31], [49, 31]], "8": [[60, 38], [60, 38], [61, 39], [61, 39]], "9": [[58, 36], [58, 36], [58, 36], [59, 37], [59, 37]], "10": [[69, 43], [69, 43], [69, 43], [69, 43], [70, 44]]};   /* [version] = [[codes totaux, codes de données], ...] (niveau M) */
  var POS = {"1": [], "2": [6, 18], "3": [6, 22], "4": [6, 26], "5": [6, 30], "6": [6, 34], "7": [6, 22, 38], "8": [6, 24, 42], "9": [6, 26, 46], "10": [6, 28, 50]};   /* [version] = positions des motifs d'alignement */
  var EXP = [], LOG = [];
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; } for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255]; })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[(LOG[a] + LOG[b]) % 255]; }
  function produitPoly(a, b) { var r = []; for (var i = 0; i < a.length + b.length - 1; i++) r.push(0); for (var i2 = 0; i2 < a.length; i2++) for (var j = 0; j < b.length; j++) r[i2 + j] ^= gmul(a[i2], b[j]); return r; }
  function generateur(deg) { var g = [1]; for (var i = 0; i < deg; i++) g = produitPoly(g, [1, EXP[i]]); return g; }
  function correction(donnees, nb) {
    var g = generateur(nb), reste = donnees.slice();
    for (var i = 0; i < nb; i++) reste.push(0);
    for (var k = 0; k < donnees.length; k++) { var f = reste[k]; if (f !== 0) for (var j = 0; j < g.length; j++) reste[k + j] ^= gmul(g[j], f); }
    return reste.slice(donnees.length);
  }
  function octets(texte) { var o = []; var s = unescape(encodeURIComponent(String(texte))); for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i)); return o; }
  function versionPour(n) {
    for (var v = 1; v <= 10; v++) {
      var donnees = 0; RSB[v].forEach(function (b) { donnees += b[1]; });
      var capBits = donnees * 8, besoin = 4 + (v <= 9 ? 8 : 16) + n * 8;
      if (besoin <= capBits) return v;
    }
    throw new Error('Texte trop long pour ce code (maximum 213 octets).');
  }
  function codesDonnees(octs, v) {
    var bits = [];
    function ajouter(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    var total = 0; RSB[v].forEach(function (b) { total += b[1]; });
    var cap = total * 8;
    ajouter(4, 4); ajouter(octs.length, v <= 9 ? 8 : 16);
    octs.forEach(function (o) { ajouter(o, 8); });
    for (var t = 0; t < 4 && bits.length < cap; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var pad = [0xEC, 0x11], k = 0;
    while (bits.length < cap) { ajouter(pad[k % 2], 8); k++; }
    var mots = []; for (var i = 0; i < bits.length; i += 8) { var m = 0; for (var j = 0; j < 8; j++) m = (m << 1) | bits[i + j]; mots.push(m); }
    return mots;
  }
  function entrelacer(mots, v) {
    var blocs = [], pos = 0;
    RSB[v].forEach(function (b) { var d = mots.slice(pos, pos + b[1]); pos += b[1]; blocs.push({ d: d, e: correction(d, b[0] - b[1]) }); });
    var sortie = [], maxD = Math.max.apply(null, blocs.map(function (b) { return b.d.length; }));
    for (var i = 0; i < maxD; i++) blocs.forEach(function (b) { if (i < b.d.length) sortie.push(b.d[i]); });
    var maxE = Math.max.apply(null, blocs.map(function (b) { return b.e.length; }));
    for (var j = 0; j < maxE; j++) blocs.forEach(function (b) { if (j < b.e.length) sortie.push(b.e[j]); });
    return sortie;
  }
  function creer(taille) { var m = [], f = []; for (var y = 0; y < taille; y++) { m.push(new Array(taille).fill(false)); f.push(new Array(taille).fill(false)); } return { m: m, f: f, n: taille }; }
  function poser(g, x, y, sombre, fonction) { g.m[y][x] = sombre; if (fonction) g.f[y][x] = true; }
  function motifsFixes(g, v) {
    var n = g.n;
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var x = c[0] + dx, y = c[1] + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue; var d = Math.max(Math.abs(dx), Math.abs(dy)); poser(g, x, y, d <= 1 || d === 3, true); } });
    for (var i = 0; i < n; i++) { if (!g.f[6][i]) poser(g, i, 6, i % 2 === 0, true); if (!g.f[i][6]) poser(g, 6, i, i % 2 === 0, true); }
    var p = POS[v];
    for (var a = 0; a < p.length; a++) for (var b = 0; b < p.length; b++) {
      var cx = p[a], cy = p[b];
      if ((a === 0 && b === 0) || (a === 0 && b === p.length - 1) || (a === p.length - 1 && b === 0)) continue;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) poser(g, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1, true);
    }
    poser(g, 8, n - 8, true, true);
    for (var k = 0; k < 9; k++) { g.f[8][k] = true; g.f[k][8] = true; }
    for (var k2 = 0; k2 < 8; k2++) { g.f[n - 1 - k2][8] = true; g.f[8][n - 1 - k2] = true; }
    if (v >= 7) {
      var rem = v << 12; for (var i2 = 17; i2 >= 12; i2--) if ((rem >>> i2) & 1) rem ^= 0x1F25 << (i2 - 12);
      var bits = (v << 12) | rem;
      for (var i3 = 0; i3 < 18; i3++) { var bit = (bits >>> i3) & 1, aa = n - 11 + (i3 % 3), bb = Math.floor(i3 / 3); poser(g, aa, bb, bit === 1, true); poser(g, bb, aa, bit === 1, true); }
    }
  }
  function placerDonnees(g, mots) {
    var n = g.n, i = 0, total = mots.length * 8;
    for (var droite = n - 1; droite >= 1; droite -= 2) {
      if (droite === 6) droite = 5;
      for (var vert = 0; vert < n; vert++) for (var j = 0; j < 2; j++) {
        var x = droite - j, monte = ((droite + 1) & 2) === 0, y = monte ? n - 1 - vert : vert;
        if (!g.f[y][x] && i < total) { g.m[y][x] = ((mots[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
  }
  var MASQUES = [
    function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; },
    function (x, y) { return (x + y) % 3 === 0; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
    function (x, y) { return (x * y) % 2 + (x * y) % 3 === 0; }, function (x, y) { return ((x * y) % 2 + (x * y) % 3) % 2 === 0; },
    function (x, y) { return ((x + y) % 2 + (x * y) % 3) % 2 === 0; }
  ];
  function appliquerMasque(g, m) { for (var y = 0; y < g.n; y++) for (var x = 0; x < g.n; x++) if (!g.f[y][x] && MASQUES[m](x, y)) g.m[y][x] = !g.m[y][x]; }
  function formatBits(masque) {
    var donnees = (0 << 3) | masque, rem = donnees << 10;
    for (var i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    return ((donnees << 10) | rem) ^ 0x5412;
  }
  function dessinerFormat(g, masque) {
    var n = g.n, bits = formatBits(masque), bit = function (i) { return ((bits >>> i) & 1) === 1; };
    for (var i = 0; i <= 5; i++) poser(g, 8, i, bit(i), true);
    poser(g, 8, 7, bit(6), true); poser(g, 8, 8, bit(7), true); poser(g, 7, 8, bit(8), true);
    for (var j = 9; j < 15; j++) poser(g, 14 - j, 8, bit(j), true);
    for (var k = 0; k < 8; k++) poser(g, n - 1 - k, 8, bit(k), true);
    for (var l = 8; l < 15; l++) poser(g, 8, n - 15 + l, bit(l), true);
  }
  function penalite(m, n) {
    var p = 0, x, y, i, k;
    /* N1 : séries de 5 modules identiques ou plus (lignes et colonnes) */
    for (y = 0; y < n; y++) { var c = 0; for (x = 0; x < n; x++) { if (x > 0 && m[y][x] === m[y][x - 1]) c++; else { if (c >= 5) p += 3 + (c - 5); c = 1; } } if (c >= 5) p += 3 + (c - 5); }
    for (x = 0; x < n; x++) { var c2 = 0; for (y = 0; y < n; y++) { if (y > 0 && m[y][x] === m[y - 1][x]) c2++; else { if (c2 >= 5) p += 3 + (c2 - 5); c2 = 1; } } if (c2 >= 5) p += 3 + (c2 - 5); }
    /* N2 : carrés 2x2 de même couleur */
    for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var b = m[y][x]; if (b === m[y][x + 1] && b === m[y + 1][x] && b === m[y + 1][x + 1]) p += 3; }
    /* N3 : motif 1:1:3:1:1 (sombre, clair, sombre x3, clair, sombre) précédé ou suivi de 4 clairs */
    var pat = [true, false, true, true, true, false, true];
    function correspond(get) { for (i = 0; i < 7; i++) if (get(i) !== pat[i]) return false; return true; }
    for (y = 0; y < n; y++) for (x = 0; x + 7 <= n; x++) {
      if (correspond(function (q) { return m[y][x + q]; })) {
        var clairAvant = x - 4 >= 0 && [0, 1, 2, 3].every(function (t2) { return m[y][x - 1 - t2] === false; });
        var clairApres = x + 11 <= n && [0, 1, 2, 3].every(function (t2) { return m[y][x + 7 + t2] === false; });
        if (clairAvant || clairApres) p += 40;
      }
    }
    for (x = 0; x < n; x++) for (y = 0; y + 7 <= n; y++) {
      if (correspond(function (q) { return m[y + q][x]; })) {
        var hautClair = y - 4 >= 0 && [0, 1, 2, 3].every(function (t2) { return m[y - 1 - t2][x] === false; });
        var basClair = y + 11 <= n && [0, 1, 2, 3].every(function (t2) { return m[y + 7 + t2][x] === false; });
        if (hautClair || basClair) p += 40;
      }
    }
    /* N4 : proportion de modules sombres */
    var sombres = 0; for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) sombres++;
    var total = n * n;
    k = Math.floor((Math.abs(sombres * 20 - total * 10) + total - 1) / total) - 1;
    p += k * 10;
    return p;
  }
  function matrice(texte) {
    var octs = octets(texte), v = versionPour(octs.length), n = 17 + 4 * v;
    var donnees = entrelacer(codesDonnees(octs, v), v);
    var base = creer(n);
    motifsFixes(base, v); placerDonnees(base, donnees);
    var meilleur = null, meilleurScore = Infinity, meilleurMasque = 0;
    for (var m = 0; m < 8; m++) {
      var g = { m: base.m.map(function (l) { return l.slice(); }), f: base.f, n: n };
      appliquerMasque(g, m); dessinerFormat(g, m);
      var score = penalite(g.m, n);
      if (score < meilleurScore) { meilleurScore = score; meilleur = g; meilleurMasque = m; }
    }
    return { modules: meilleur.m, taille: n, version: v, masque: meilleurMasque };
  }
  /* SVG prêt à imprimer, avec zone calme de 4 modules. */
  function svg(texte, taillePixel) {
    var q = matrice(texte), n = q.taille, marge = 4, t = taillePixel || 4, total = n + 2 * marge, chemin = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.modules[y][x]) chemin += 'M' + (x + marge) + ' ' + (y + marge) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="' + (total * t) + '" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="' + chemin + '"/></svg>';
  }
  R.qrcode = { matrice: matrice, svg: svg, version: function (texte) { return matrice(texte).version; } };
})();
