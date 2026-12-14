/* CODES-BARRES (Code 128, jeu B) — module commun aux deux logiciels.
   Lecture et calcul hors ligne ; création en ligne (vérification d'unicité côté serveur).
   Vérifié contre une bibliothèque de référence (mêmes motifs et même somme de contrôle). */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var MOTIFS = ["BaBbBb", "BbBaBb", "BbBbBa", "AbAbBc", "AbAcBb", "AcAbBb", "AbBbAc", "AbBcAb", "AcBbAb", "BbAbAc", "BbAcAb", "BcAbAb", "AaBbCb", "AbBaCb", "AbBbCa", "AaCbBb", "AbCaBb", "AbCbBa", "BbCbAa", "BbAaCb", "BbAbCa", "BaCbAb", "BbCaAb", "CaBaCa", "CaAbBb", "CbAaBb", "CbAbBa", "CaBbAb", "CbBaAb", "CbBbAa", "BaBaBc", "BaBcBa", "BcBaBa", "AaAcBc", "AcAaBc", "AcAcBa", "AaBcAc", "AcBaAc", "AcBcAa", "BaAcAc", "BcAaAc", "BcAcAa", "AaBaCc", "AaBcCa", "AcBaCa", "AaCaBc", "AaCcBa", "AcCaBa", "CaCaBa", "BaAcCa", "BcAaCa", "BaCaAc", "BaCcAa", "BaCaCa", "CaAaBc", "CaAcBa", "CcAaBa", "CaBaAc", "CaBcAa", "CcBaAa", "CaDaAa", "BbAdAa", "DcAaAa", "AaAbBd", "AaAdBb", "AbAaBd", "AbAdBa", "AdAaBb", "AdAbBa", "AaBbAd", "AaBdAb", "AbBaAd", "AbBdAa", "AdBaAb", "AdBbAa", "BdAbAa", "BbAaAd", "DaCaAa", "BdAaAb", "AcDaAa", "AaAbDb", "AbAaDb", "AbAbDa", "AaDbAb", "AbDaAb", "AbDbAa", "DaAbAb", "DbAaAb", "DbAbAa", "BaBaDa", "BaDaBa", "DaBaBa", "AaAaDc", "AaAcDa", "AcAaDa", "AaDaAc", "AaDcAa", "DaAaAc", "DaAcAa", "AaCaDa", "AaDaCa", "CaAaDa", "DaAaCa", "BaAdAb", "BaAbAd", "BaAbCb", "BcCaAaB"];
  function largeurs(motif) { return motif.split('').map(function (c) { return c.toLowerCase().charCodeAt(0) - 96; }); }
  function valeurs(texte) {
    var v = [104], somme = 104, i, c;
    texte = String(texte);
    for (i = 0; i < texte.length; i++) {
      c = texte.charCodeAt(i);
      if (c < 32 || c > 126) throw new Error('Caractère non supporté dans le code : ' + texte.charAt(i));
      v.push(c - 32); somme += (i + 1) * (c - 32);
    }
    v.push(somme % 103); v.push(106);
    return v;
  }
  function modules(texte) {
    var sortie = [];
    valeurs(texte).forEach(function (val) { sortie.push.apply(sortie, largeurs(MOTIFS[val])); });
    return sortie;
  }
  /* SVG prêt à imprimer : zone calme de 10 modules, code lisible dessous. */
  function svg(texte, opts) {
    opts = opts || {};
    var m = modules(texte), x = 10, barres = '', noir = true, hauteur = opts.hauteur || 60;
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
    m.forEach(function (w) {
      if (noir) barres += '<rect x="' + x + '" y="0" width="' + w + '" height="' + hauteur + '"/>';
      x += w; noir = !noir;
    });
    var largeur = x + 10;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + largeur + ' ' + (hauteur + 22) + '" width="' + (largeur * 2) + '" role="img" aria-label="Code-barres ' + esc(texte) + '">' +
      '<rect width="100%" height="100%" fill="#fff"/><g fill="#000">' + barres + '</g>' +
      '<text x="' + (largeur / 2) + '" y="' + (hauteur + 17) + '" text-anchor="middle" font-family="monospace" font-size="14" fill="#000">' + esc(texte) + '</text></svg>';
  }
  function valide(code) { return /^[A-Z0-9-]{4,40}$/.test(String(code || '').toUpperCase()); }
  R.codebarre = { valeurs: valeurs, modules: modules, svg: svg, valide: valide };
})();
