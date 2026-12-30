/* ======================================================================
   THEME-SYNC DEV-86 — Synchronisation Jour/Nuit entre les 4 logiciels
   - N1 utilise data-th (et data-theme), N2/N3/N4 utilisent data-theme.
   - N2 conserve un mode « auto » (data-theme=auto) : on ne l'écrase jamais
     avec un choix explicite venu d'un autre onglet.
   - data-th porte toujours le thème EFFECTIF (dark/light), y compris en
     mode auto résolu selon le système, pour que les panneaux partagés
     💡🧩🤖 suivent correctement le mode nuit.
   - La préférence explicite est persistée dans localStorage (origine partagée
     entre /n1, /boutique, /livreur et le réseau) et synchronisée entre onglets.
   ====================================================================== */
(function () {
  'use strict';
  if (window.__THEME_SYNC__) return;
  window.__THEME_SYNC__ = true;
  var CLE = 'theme_mode_v1';

  function norm(v) { return v === 'dark' || v === 'light' ? v : ''; }
  function systemDark() {
    try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; }
    catch (e) { return false; }
  }
  function el() { return document.documentElement; }
  function explicit() {
    var h = el();
    return norm(h.getAttribute('data-theme')) || norm(h.getAttribute('data-th'));
  }
  function effectif() {
    return explicit() || (systemDark() ? 'dark' : 'light');
  }

  function appliquerExplicite(v) {
    v = norm(v);
    if (!v) return;
    var h = el();
    if (h.getAttribute('data-theme') !== v && h.getAttribute('data-theme') !== 'auto') h.setAttribute('data-theme', v);
    if (h.getAttribute('data-th') !== v) h.setAttribute('data-th', v);
    try { h.style.colorScheme = v; } catch (e) {}
    window.dispatchEvent(new CustomEvent('themechange', { detail: { mode: v } }));
  }

  /* Recalcule data-th effectif et persiste uniquement les choix explicites. */
  function recalculer() {
    var h = el();
    var dt = h.getAttribute('data-theme');
    var ex = explicit();
    var eff = ex || (systemDark() ? 'dark' : 'light');

    if (dt === 'auto' || (!dt && !norm(h.getAttribute('data-th')))) {
      /* Mode automatique (N2) : data-th reflète le système, sans persister. */
      if (h.getAttribute('data-th') !== eff) h.setAttribute('data-th', eff);
      try { h.style.colorScheme = eff; } catch (e) {}
    } else {
      if (dt && dt !== 'auto' && dt !== eff) h.setAttribute('data-theme', eff);
      if (h.getAttribute('data-th') !== eff) h.setAttribute('data-th', eff);
      if (ex) { try { localStorage.setItem(CLE, ex); } catch (e) {} }
      try { h.style.colorScheme = eff; } catch (e) {}
    }
  }

  var dernier = effectif();
  if ('MutationObserver' in window) {
    new MutationObserver(function () {
      recalculer();
      var c = effectif();
      if (c !== dernier) { dernier = c; }
    }).observe(el(), { attributes: true, attributeFilter: ['data-theme', 'data-th'] });
  }

  /* Changement système en mode auto. */
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (el().getAttribute('data-theme') === 'auto') recalculer(); };
    if (mq.addEventListener) mq.addEventListener('change', onSys);
    else if (mq.addListener) mq.addListener(onSys);
  } catch (e) {}

  /* Choix fait dans un autre onglet / une autre app du même domaine. */
  window.addEventListener('storage', function (e) {
    if (e.key !== CLE || !e.newValue) return;
    var v = norm(e.newValue);
    if (!v) return;
    /* Respecte le mode « auto » de N2 : ne pas imposer un choix distant. */
    if (el().getAttribute('data-theme') === 'auto') return;
    if (effectif() !== v) appliquerExplicite(v);
  });

  recalculer();

  /* N2 : l'en-tête (#b-theme) est masqué sur l'écran de connexion/PIN.
     On ajoute un bouton de secours qui déclenche le vrai bouton (donc la
     persistance appareil+compte de prefs.js). Il disparaît dès que l'en-tête
     est visible. */
  (function boutonSecoursN2() {
    var vrai = document.getElementById('b-theme');
    if (!vrai) return;
    var btn = document.createElement('button');
    btn.id = 'ts-theme-secours';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Changer le thème');
    btn.style.cssText = 'position:fixed;top:calc(10px + env(safe-area-inset-top,0px));right:12px;z-index:99997;width:44px;height:44px;border-radius:50%;border:1px solid var(--ligne,#d7e2dd);background:var(--carte,#ffffff);color:var(--texte,#123c35);font-size:19px;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer;display:none;align-items:center;justify-content:center;';
    document.body.appendChild(btn);
    function icone() { btn.textContent = effectif() === 'dark' ? '☀️' : '🌙'; }
    function visible() {
      var cache = vrai.offsetParent === null;
      btn.style.display = cache ? 'flex' : 'none';
      icone();
    }
    btn.addEventListener('click', function () { vrai.click(); setTimeout(icone, 60); });
    setInterval(visible, 1000);
    window.addEventListener('themechange', icone);
    visible();
  })();

  window.THEME_SYNC = {
    set: function (v) { v = norm(v); if (v) { appliquerExplicite(v); try { localStorage.setItem(CLE, v); } catch (e) {} } },
    get: effectif,
    toggle: function () { window.THEME_SYNC.set(effectif() === 'dark' ? 'light' : 'dark'); }
  };
})();
