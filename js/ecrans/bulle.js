/* BULLE — pastille de discussion flottante (V3.2.5 / DEV-32)
   Une bulle visible sur tous les écrans du N°2 : elle compte ce qui est arrivé du centre
   (réponses aux demandes + messages) depuis la dernière visite de l'écran « Demandes ».
   Aucune écriture en base, aucun appel supplémentaire lourd : deux lectures, toutes les 60 s,
   uniquement quand l'application est connectée et visible. */
(function () {
  'use strict';
  var R = window.RESEAU, U = R.ui, etat = U.etat, CFG = R.config;
  if (!U || document.getElementById('bulle-dem')) return;

  var style = document.createElement('style');
  style.textContent = [
    '#bulle-dem{position:fixed;right:14px;bottom:78px;z-index:45;width:54px;height:54px;border-radius:50%;border:0;',
    'background:#0d6b4f;color:#fff;font-size:1.35em;line-height:1;box-shadow:0 6px 18px rgba(0,0,0,.22);cursor:pointer;',
    'display:flex;align-items:center;justify-content:center;transition:transform .12s ease}',
    '#bulle-dem:active{transform:scale(.94)}',
    '#bulle-dem .n{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;border-radius:999px;background:#c0392b;',
    'color:#fff;font-size:.62em;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 5px;',
    'border:2px solid #fff}',
    '#bulle-dem .n.cache{display:none}',
    '@media print{#bulle-dem{display:none}}'
  ].join('');
  document.head.appendChild(style);

  var b = document.createElement('button');
  b.id = 'bulle-dem';
  b.type = 'button';
  b.setAttribute('aria-label', 'Demandes et messages');
  b.title = 'Demandes et messages';
  b.innerHTML = '💬<span class="n cache">0</span>';
  document.body.appendChild(b);

  function vu() { var t = 0; try { t = Number(localStorage.getItem('rv.dem.vu') || 0); } catch (e) { t = 0; } return t; }
  function maj(n) {
    var s = b.querySelector('.n');
    if (n > 0) { s.textContent = n > 99 ? '99+' : String(n); s.classList.remove('cache'); b.title = n + ' nouveau(x) du centre'; }
    else { s.classList.add('cache'); b.title = 'Demandes et messages'; }
    b.style.display = (etat.compte && etat.vue !== 'demandes' && etat.vue !== 'connexion' && CFG.mode === 'supabase') ? 'flex' : 'none';
  }

  function compter() {
    if (!etat.compte || CFG.mode !== 'supabase' || navigator.onLine === false) { maj(0); return; }
    var seuil = vu();
    Promise.all([
      U.appel('list_my_changes', {}).catch(function () { return []; }),
      U.appel('list_chat', { groupe: false }).catch(function () { return []; })
    ]).then(function (r) {
      var n = 0;
      (Array.isArray(r[0]) ? r[0] : []).forEach(function (x) {
        var d = new Date(x.date_traitement || 0).getTime();
        if (x.statut !== 'en_attente' && d > seuil) n++;
      });
      (Array.isArray(r[1]) ? r[1] : []).forEach(function (m) {
        var d = new Date(m.date || 0).getTime();
        var duCentre = m.expediteur === 'owner' || m.expediteur === 'proprietaire';
        if (duCentre && d > seuil) n++;
      });
      maj(n);
    }, function () { maj(0); });
  }

  b.addEventListener('click', function () { U.aller('demandes'); });

  /* Le compte est rafraîchi à l'ouverture, au retour sur l'onglet, et toutes les 60 s. */
  var dernier = 0;
  setInterval(function () {
    var t = Date.now();
    if (t - dernier < 60000) return;
    if (document.hidden) return;
    dernier = t;
    compter();
  }, 5000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { dernier = 0; } });
  setTimeout(compter, 2500);

  /* La bulle suit l'écran : elle disparaît sur sa propre page et hors connexion. */
  var rendre = U.rendre;
  if (typeof rendre === 'function' && !rendre.__bulle) {
    var enveloppe = function () { var r = rendre.apply(this, arguments); setTimeout(function () { maj(Number((b.querySelector('.n').textContent || '0')) || 0); }, 0); return r; };
    enveloppe.__bulle = true;
    U.rendre = enveloppe;
  }
})();
