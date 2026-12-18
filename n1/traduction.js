/* TRADUCTION DE L'INTERFACE (N°2) — traduit automatiquement les libellés courants (boutons, titres, étiquettes)
   à partir du dictionnaire du socle (SOCLE_FEDERATEUR.i18n). Le texte d'origine est conservé (data-fr) pour revenir au français.
   Le malgache est une traduction de travail : à relire par un locuteur natif. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var SELECTEURS = 'button, a, label, h1, h2, h3, h4, th, td, span, li, option, summary, p';
  function langue() {
    var dl = document.documentElement.getAttribute('data-langue');
    if (dl) return dl;
    try { return (R.prefs && R.prefs.appareil && R.prefs.appareil().langue) || 'fr'; } catch (e) { return 'fr'; }
  }
  function table() {
    /* Fusion des deux sources : dictionnaire du socle (s'il existe) + table dédiée (RESEAU_I18N). */
    var S = window.SOCLE_FEDERATEUR, a = (S && S.i18n) || {}, e59 = (S && S.i18nExt) || {}, e60 = (S && S.i18nDev60) || {}, e61 = (S && S.i18nDev61) || {}, e62 = (S && S.i18nDev62) || {}, e63 = (S && S.i18nDev63) || {}, e64 = (S && S.i18nDev64) || {}, e65 = (S && S.i18nDev65) || {}, e66 = (S && S.i18nDev66) || {}, e68 = (S && S.i18nDev68) || {}, e69 = (S && S.i18nDev69) || {}, e70 = (S && S.i18nDev70) || {}, e71 = (S && S.i18nDev71) || {}, e72 = (S && S.i18nDev72) || {}, e76 = (S && S.i18nDev76) || {}, b = window.RESEAU_I18N || {}, I = {};
    ['fr', 'mg', 'en'].forEach(function (l) { I[l] = Object.assign({}, a[l] || {}, e59[l] || {}, e60[l] || {}, e61[l] || {}, e62[l] || {}, e63[l] || {}, e64[l] || {}, e65[l] || {}, e66[l] || {}, e68[l] || {}, e69[l] || {}, e70[l] || {}, e71[l] || {}, e72[l] || {}, e76[l] || {}, b[l] || {}); });
    if (!I.fr || !Object.keys(I.fr).length) return null;
    var inverse = {};
    Object.keys(I.fr).forEach(function (cle) { var f = String(I.fr[cle]).trim(); if (f && !inverse[f]) inverse[f] = cle; });
    return { I: I, inverse: inverse };
  }
  var TABLE = null;
  function traduire() {
    var l = langue();
    TABLE = TABLE || table();
    if (!TABLE) return 0;
    var nb = 0;
    document.querySelectorAll(SELECTEURS).forEach(function (el) {
      if (el.children.length > 0 && el.tagName !== 'BUTTON') return;   /* seulement les feuilles de texte */
      var txt = el.textContent.trim();
      if (!el.hasAttribute('data-fr')) { if (!txt) return; el.setAttribute('data-fr', txt); }
      var origine = el.getAttribute('data-fr');
      var cible = (l === 'fr' || !TABLE.I[l]) ? origine : null;
      if (cible === null) {
        var cle = TABLE.inverse[origine];
        cible = cle && TABLE.I[l][cle] ? TABLE.I[l][cle] : origine;
      }
      if (el.textContent.trim() !== cible && el.textContent.trim() !== origine.trim() || (el.textContent.trim() === origine && cible !== origine)) {
        if (el.textContent !== cible) { el.textContent = cible; nb++; }
      }
    });
    return nb;
  }

  /* Messages (toast) : traduits au moment de l'affichage, à partir de messages-n2.js. */
  function traduireMessage(m) {
    var l = langue(), M = window.RESEAU_MESSAGES;
    if (!M || l === 'fr' || typeof m !== 'string') return m;
    if (M[l] && M[l][m] !== undefined) return M[l][m];
    var pref = (M.prefixes || []).slice().sort(function (a, b) { return b.fr.length - a.fr.length; });
    for (var i = 0; i < pref.length; i++) {
      if (m.indexOf(pref[i].fr) === 0 && pref[i][l]) return pref[i][l] + m.slice(pref[i].fr.length);
    }
    return m;
  }
  function brancherMessages() {
    var U = R.ui;
    if (!U || typeof U.toast !== 'function' || U.toast.__traduit) return;
    var original = U.toast;
    U.toast = function (m, type) { return original.call(this, traduireMessage(m), type); };
    U.toast.__traduit = true;
  }
  brancherMessages();
  setTimeout(brancherMessages, 0);

  /* Affichage des messages dans #toast (N°1 : la fonction d'affichage est interne au logiciel).
     Le texte affiché est traduit sur place ; le texte d'origine reste celui du code. */
  function brancherToastElement() {
    ['toast', 'toastBox'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !el.__traduitToast) brancherUnElement(el);
    });
  }
  function brancherUnElement(el) {
    el.__traduitToast = true;
    new MutationObserver(function () {
      if (el.children.length > 0) return;
      var txt = el.textContent;
      if (!txt || txt === el.getAttribute('data-trad')) return;
      var tr = traduireMessage(txt);
      if (tr !== txt) { el.textContent = tr; el.setAttribute('data-trad', tr); }
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }
  brancherToastElement();
  document.addEventListener('DOMContentLoaded', brancherToastElement);
  /* alert() natif (N°4) : le message est traduit avant affichage. */
  if (typeof window.alert === 'function' && !window.alert.__traduit) {
    var alertOrigine = window.alert;
    window.alert = function (m) { return alertOrigine.call(window, traduireMessage(m)); };
    window.alert.__traduit = true;
  }
  var attente = null;
  function planifier() { clearTimeout(attente); attente = setTimeout(traduire, 60); }
  R.traduction = { traduire: traduire, langue: langue };

  /* === DEV-60 : attributs placeholder / title / aria-label === */
  function traduireAttributs() {
    var l = langue();
    TABLE = TABLE || table();
    if (!TABLE) return;
    ['placeholder', 'title', 'aria-label'].forEach(function (attr) {
      document.querySelectorAll('[' + attr + ']').forEach(function (el) {
        var origKey = 'data-orig-' + attr;
        var orig = el.getAttribute(origKey);
        var cur = el.getAttribute(attr);
        if (!orig && cur) { orig = cur.trim(); el.setAttribute(origKey, orig); }
        if (!orig) return;
        if (l === 'fr') { el.setAttribute(attr, orig); return; }
        var cle = TABLE.inverse[orig];
        if (cle && TABLE.I[l] && TABLE.I[l][cle]) el.setAttribute(attr, TABLE.I[l][cle]);
      });
    });
  }
  var origTraduireFn = R.traduction && R.traduction.traduire;
  if (typeof origTraduireFn === 'function') {
    R.traduction.traduire = function () {
      var nb = origTraduireFn.apply(this, arguments);
      try { traduireAttributs(); } catch (_) {}
      return nb;
    };
  }

  R.traduction.traduireMessage = traduireMessage;
  document.addEventListener('DOMContentLoaded', planifier);
  if (document.readyState !== 'loading') planifier();
  new MutationObserver(function () { planifier(); }).observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
  /* Changement de langue : l'attribut data-langue de la page déclenche aussi une traduction. */
  new MutationObserver(function () { planifier(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-langue'] });

  /* DEV-68 : Dictionnaire additionnel Coupons, Santé unifiée & Anti-fraude (FR / MG / EN) */
  try {
    var R68 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    var ext68 = {
      fr: {
        "Code promo": "Code promo",
        "Remise coupon": "Remise coupon",
        "Appliquer": "Appliquer",
        "Retirer": "Retirer",
        "Frais de livraison": "Frais de livraison",
        "Gratuit": "Gratuit",
        "Coupons actifs": "Coupons actifs",
        "RLS Coupons": "RLS Coupons",
        "Base de données": "Base de données",
        "Chaîne SHA-256": "Chaîne SHA-256",
        "Modules catalogue": "Modules catalogue",
        "Attente > 1 h": "Attente > 1 h",
        "Désactiver": "Désactiver",
        "Activer": "Activer",
        "Expiré": "Expiré",
        "Inactif": "Inactif",
        "Actif": "Actif"
      },
      mg: {
        "Code promo": "Kaody promo",
        "Remise coupon": "Fihenam-bidy promo",
        "Appliquer": "Ampiharo",
        "Retirer": "Esory",
        "Frais de livraison": "Saram-panaterana",
        "Gratuit": "Maimaim-poana",
        "Coupons actifs": "Kaody miasa",
        "RLS Coupons": "RLS Kaody",
        "Base de données": "Tahiry angona",
        "Chaîne SHA-256": "Rohy SHA-256",
        "Modules catalogue": "Sokajy katalaogy",
        "Attente > 1 h": "Miandry > 1 ora",
        "Désactiver": "Atsaharo",
        "Activer": "Alefaso",
        "Expiré": "Lany daty",
        "Inactif": "Tsy miasa",
        "Actif": "Miasa"
      },
      en: {
        "Code promo": "Promo code",
        "Remise coupon": "Coupon discount",
        "Appliquer": "Apply",
        "Retirer": "Remove",
        "Frais de livraison": "Delivery fee",
        "Gratuit": "Free",
        "Coupons actifs": "Active coupons",
        "RLS Coupons": "Coupons RLS",
        "Base de données": "Database",
        "Chaîne SHA-256": "SHA-256 chain",
        "Modules catalogue": "Catalog modules",
        "Attente > 1 h": "Pending > 1h",
        "Désactiver": "Disable",
        "Activer": "Enable",
        "Expiré": "Expired",
        "Inactif": "Inactive",
        "Actif": "Active"
      }
    };
    R68.i18nDev68 = ext68;
    TABLE = null;
  } catch (_) {}

  /* DEV-69 : Dictionnaire additionnel Alertes, Anti-fraude & ROI Coupons (FR / MG / EN) */
  try {
    var R69 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    R69.i18nDev69 = {
      fr: {
        "Niveau de risque": "Niveau de risque",
        "Doublons Trans ID": "Doublons Trans ID",
        "Montants > 10 M (30j)": "Montants > 10 M (30j)",
        "Résoudre": "Résoudre",
        "Actualiser les alertes": "Actualiser les alertes",
        "Drapeau": "Drapeau",
        "Gravité": "Gravité",
        "Catégorie": "Catégorie",
        "Aucune alerte ouverte sur les 4 logiciels.": "Aucune alerte ouverte sur les 4 logiciels.",
        "Aucune commande suspecte détectée.": "Aucune commande suspecte détectée."
      },
      mg: {
        "Niveau de risque": "Haavon'ny risika",
        "Doublons Trans ID": "Trans ID miverina",
        "Montants > 10 M (30j)": "Vola > 10 M (30a)",
        "Résoudre": "Vahao",
        "Actualiser les alertes": "Havaozy ny fampitandremana",
        "Drapeau": "Saina",
        "Gravité": "Havesatra",
        "Catégorie": "Sokajy",
        "Aucune alerte ouverte sur les 4 logiciels.": "Tsy misy fampitandremana misokatra amin'ireo rindrambaiko 4.",
        "Aucune commande suspecte détectée.": "Tsy misy kaomandy mampiahiahy hita."
      },
      en: {
        "Niveau de risque": "Risk level",
        "Doublons Trans ID": "Duplicate Trans ID",
        "Montants > 10 M (30j)": "Amounts > 10M (30d)",
        "Résoudre": "Resolve",
        "Actualiser les alertes": "Refresh alerts",
        "Drapeau": "Flag",
        "Gravité": "Severity",
        "Catégorie": "Category",
        "Aucune alerte ouverte sur les 4 logiciels.": "No open alerts across the 4 apps.",
        "Aucune commande suspecte détectée.": "No suspicious orders detected."
      }
    };
    TABLE = null;
  } catch (_) {}

  /* DEV-70 : Dictionnaire additionnel Audit RLS & Alertes automatiques (FR / MG / EN) */
  try {
    var R70 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    R70.i18nDev70 = {
      fr: {
        "Table Supabase": "Table Supabase",
        "Forcé": "Forcé",
        "Standard": "Standard",
        "ACTIF": "ACTIF",
        "INACTIF": "INACTIF",
        "Générer les alertes auto (052)": "Générer les alertes auto (052)",
        "Audit RLS global (052)": "Audit RLS global (052)"
      },
      mg: {
        "Table Supabase": "Tabilao Supabase",
        "Forcé": "Tereny",
        "Standard": "Mahazatra",
        "ACTIF": "MIASA",
        "INACTIF": "TSY MIASA",
        "Générer les alertes auto (052)": "Mamorona fampitandremana ho azy (052)",
        "Audit RLS global (052)": "Fanamarinana RLS (052)"
      },
      en: {
        "Table Supabase": "Supabase table",
        "Forcé": "Forced",
        "Standard": "Standard",
        "ACTIF": "ACTIVE",
        "INACTIF": "INACTIVE",
        "Générer les alertes auto (052)": "Generate auto alerts (052)",
        "Audit RLS global (052)": "Global RLS audit (052)"
      }
    };
    TABLE = null;
  } catch (_) {}

  /* DEV-71 : Dictionnaire additionnel Snapshot JSON & Franco de port (FR / MG / EN) */
  try {
    var R71 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    R71.i18nDev71 = {
      fr: {
        "Exporter snapshot JSON (053)": "Exporter snapshot JSON (053)",
        "Seuil livraison gratuite": "Seuil livraison gratuite",
        "Sauvegarde complète": "Sauvegarde complète",
        "Version de la suite": "Version de la suite"
      },
      mg: {
        "Exporter snapshot JSON (053)": "Halefa tahiry JSON (053)",
        "Seuil livraison gratuite": "Fetra fandefasana maimaim-poana",
        "Sauvegarde complète": "Tahiry feno",
        "Version de la suite": "Kinova rindrambaiko"
      },
      en: {
        "Exporter snapshot JSON (053)": "Export JSON snapshot (053)",
        "Seuil livraison gratuite": "Free shipping threshold",
        "Sauvegarde complète": "Full backup",
        "Version de la suite": "Suite version"
      }
    };
    TABLE = null;
  } catch (_) {}

  /* DEV-72 : Dictionnaire additionnel Franco de port & Maturité suite (FR / MG / EN) */
  try {
    var R72 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    R72.i18nDev72 = {
      fr: {
        "Enregistrer franco (053)": "Enregistrer franco (053)",
        "Maturité (054)": "Maturité (054)",
        "Livraison offerte dès": "Livraison offerte dès",
        "Prêt pour la production": "Prêt pour la production"
      },
      mg: {
        "Enregistrer franco (053)": "Tehirizo ny fetra (053)",
        "Maturité (054)": "Fahavononana (054)",
        "Livraison offerte dès": "Fandefasana maimaim-poana manomboka",
        "Prêt pour la production": "Vonona hampiasaina"
      },
      en: {
        "Enregistrer franco (053)": "Save threshold (053)",
        "Maturité (054)": "Readiness (054)",
        "Livraison offerte dès": "Free shipping from",
        "Prêt pour la production": "Production ready"
      }
    };
    TABLE = null;
  } catch (_) {}

  /* DEV-76 : Dictionnaire additionnel Palier de prix publié unique P1–P4 (FR / MG / EN) */
  try {
    var R76 = (window.SOCLE_FEDERATEUR = window.SOCLE_FEDERATEUR || {});
    R76.i18nDev76 = {
      fr: {
        "Publier P1": "Publier P1",
        "Publier P2": "Publier P2",
        "Publier P3": "Publier P3",
        "Publier P4": "Publier P4",
        "Appliquer palier (056)": "Appliquer palier (056)"
      },
      mg: {
        "Publier P1": "Avoahy P1",
        "Publier P2": "Avoahy P2",
        "Publier P3": "Avoahy P3",
        "Publier P4": "Avoahy P4",
        "Appliquer palier (056)": "Ampiharo ny vidy (056)"
      },
      en: {
        "Publier P1": "Publish P1",
        "Publier P2": "Publish P2",
        "Publier P3": "Publish P3",
        "Publier P4": "Publish P4",
        "Appliquer palier (056)": "Apply tier (056)"
      }
    };
    TABLE = null;
  } catch (_) {}
})();
