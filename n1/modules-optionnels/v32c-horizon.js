/* Marketing Automatique — V3.2.5 « Horizon ».
   Trois espaces pratiques : documents, agriculture et apprentissage.
   Tous les enregistrements sont conservés dans S.v32.reg : même sauvegarde,
   même chiffrement local facultatif, même snapshot Supabase et même échéancier.
   Aucune API externe, aucune nouvelle table et aucune migration SQL.
*/
(function () {
  'use strict';
  var M = window.MA32, A = window.__MA_V553_API;
  if (!M || !A || !M.X || !M.u) return;

  var u = M.u, N = A.num, E = A.esc, arr = A.arr, C = A.money;
  var uid = A.uid, clean = A.clean, notify = A.notify;
  var td = u.td, fr = u.fr, kpi = u.kpi, btn = u.btn, row = u.row;
  var sr = u.sr, form = u.form, drop = u.drop, byId = u.byId;

  function R(key) {
    var x = M.X();
    if (!x.reg || typeof x.reg !== 'object' || Array.isArray(x.reg)) x.reg = {};
    if (!Array.isArray(x.reg[key])) x.reg[key] = [];
    return x.reg[key];
  }
  function safeNum(v) { return Math.max(0, N(v)); }
  function validDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
  function days(v) { return validDate(v) ? u.left(v) : null; }
  function dueLabel(v) {
    var n = days(v);
    return n === null ? 'Date non définie' : n < 0 ? 'En retard de ' + (-n) + ' j' : n === 0 ? 'Aujourd’hui' : 'Dans ' + n + ' j';
  }
  function empty(s) { return '<div class="p31-empty">' + E(s) + '</div>'; }

  /* Documents : conserver une fiche et une échéance, pas les pièces sensibles. */
  function tabDocuments() {
    var l = R('horizon_docs').slice().sort(function (a, b) { return String(a.expires || '9999').localeCompare(String(b.expires || '9999')); });
    var exp = l.filter(function (v) { var d = days(v.expires); return d !== null && d <= 45; }).length;
    return '<div class="card"><h2>Documents & papiers importants</h2>' +
      '<p class="sub">Registre des papiers de la famille et de l’activité : pièce, titulaire, date de renouvellement et endroit où retrouver l’original. Pour votre sécurité, ne saisissez pas ici de mot de passe, numéro secret ou copie intégrale de pièce d’identité.</p>' +
      '<div class="p31-kpis">' + kpi('Documents suivis', l.length) + kpi('À renouveler sous 45 j', exp, exp ? 'neg' : '') + '</div>' +
      (l.length ? l.map(function (v) {
        var meta = [v.holder, v.place ? 'Rangé : ' + v.place : '', v.reference ? 'Réf. : ' + v.reference : ''].filter(Boolean).join(' · ');
        var deadline = v.expires ? 'Échéance : ' + fr(v.expires) + ' · ' + dueLabel(v.expires) : 'Aucune date de renouvellement';
        return row(E(v.label), E(v.type || 'Document') + (meta ? ' · ' + E(meta) : '') + '<br>' + E(deadline), btn('hz-doc-renew', v.id, 'Modifier') + btn('hz-doc-del', v.id, '🗑'));
      }).join('') : empty('Aucun document enregistré.')) +
      '<div class="p32-btns">' + btn('hz-doc-add', '', '+ Ajouter un document') + '</div></div>';
  }

  /* Agriculture : prévision et clôture de récolte séparées pour garder l’historique. */
  function tabAgriculture() {
    var l = R('horizon_crops').slice().sort(function (a, b) { return String(a.harvest || '9999').localeCompare(String(b.harvest || '9999')); });
    var active = l.filter(function (v) { return v.status !== 'harvested'; });
    var due = active.filter(function (v) { var d = days(v.harvest); return d !== null && d <= 45; }).length;
    return '<div class="card"><h2>Agriculture & récoltes</h2>' +
      '<p class="sub">Suivi simple des parcelles, semis, récoltes prévues, rendements, dépenses et recettes. Les chiffres sont des estimations de gestion, pas une expertise agronomique ni une comptabilité certifiée.</p>' +
      '<div class="p31-kpis">' + kpi('Parcelles / cycles', l.length) + kpi('Cycles en cours', active.length) + kpi('Récoltes sous 45 j', due, due ? 'neg' : '') + '</div>' +
      (l.length ? l.map(function (v) {
        var isDone = v.status === 'harvested';
        var summary = [v.crop, safeNum(v.area) + ' ' + (v.areaUnit || 'ha'), v.sow ? 'Semis : ' + fr(v.sow) : ''].filter(Boolean).join(' · ');
        var result = isDone
          ? 'Récolté le ' + fr(v.harvestedAt) + ' · Rendement : ' + safeNum(v.actualYield) + ' ' + (v.yieldUnit || '') + ' · Solde estimé : ' + C(safeNum(v.revenue) - safeNum(v.actualCost))
          : 'Prévu : ' + (v.harvest ? fr(v.harvest) + ' · ' + dueLabel(v.harvest) : 'date à définir') + (v.targetYield ? ' · objectif : ' + safeNum(v.targetYield) + ' ' + (v.yieldUnit || '') : '');
        var actions = isDone ? btn('hz-crop-del', v.id, '🗑') : btn('hz-crop-harvest', v.id, 'Clôturer récolte') + btn('hz-crop-del', v.id, '🗑');
        return row(E(v.label), E(summary) + '<br>' + E(result), actions);
      }).join('') : empty('Aucune parcelle ou culture suivie.')) +
      '<div class="p32-btns">' + btn('hz-crop-add', '', '+ Nouvelle culture / parcelle') + '</div></div>' +
      '<div class="card"><h2>Conseil de suivi</h2><p class="hint">Notez les mêmes unités à chaque cycle (par exemple ha et kg) pour comparer les saisons. Les traitements, doses et conseils sanitaires doivent être validés auprès d’un technicien agricole local.</p></div>';
  }

  /* Apprentissage : progression concrète, échéances intégrées au calendrier. */
  function tabLearning() {
    var l = R('horizon_learning').slice().sort(function (a, b) { return String(a.date || '9999').localeCompare(String(b.date || '9999')); });
    var active = l.filter(function (v) { return v.status !== 'done'; });
    var hours = l.reduce(function (s, v) { return s + safeNum(v.doneHours); }, 0);
    return '<div class="card"><h2>Apprentissage & compétences</h2>' +
      '<p class="sub">Organisez l’apprentissage personnel, les cours, les formations professionnelles, les langues, l’informatique et les préparations d’examens.</p>' +
      '<div class="p31-kpis">' + kpi('Parcours actifs', active.length) + kpi('Heures réalisées', hours.toLocaleString('fr-FR', { maximumFractionDigits: 1 })) + kpi('Parcours terminés', l.length - active.length) + '</div>' +
      (l.length ? l.map(function (v) {
        var target = safeNum(v.targetHours), done = safeNum(v.doneHours);
        var progress = target > 0 ? Math.min(100, Math.round(done / target * 100)) : null;
        var detail = (v.provider ? v.provider + ' · ' : '') + done + ' h réalisées' + (target ? ' / ' + target + ' h (' + progress + ' %)' : '') + (v.date ? ' · Date cible : ' + fr(v.date) + ' · ' + dueLabel(v.date) : '');
        var actions = (v.status === 'done' ? '' : btn('hz-learn-hour', v.id, '+1 h') + btn('hz-learn-done', v.id, 'Terminé')) + btn('hz-learn-del', v.id, '🗑');
        return row(E(v.label), E(detail), actions);
      }).join('') : empty('Aucun parcours d’apprentissage.')) +
      '<div class="p32-btns">' + btn('hz-learn-add', '', '+ Ajouter un parcours') + '</div></div>';
  }

  /* Actions documents */
  M.act['hz-doc-add'] = function () {
    form('Ajouter un document', [
      { label: 'Type', type: 'select', options: [['Identité', 'Identité'], ['État civil', 'État civil'], ['Entreprise', 'Entreprise'], ['Fiscalité', 'Fiscalité'], ['Assurance', 'Assurance'], ['Scolarité', 'Scolarité'], ['Propriété', 'Propriété'], ['Autre', 'Autre']], value: 'Autre' },
      { label: 'Nom du document', value: '' }, { label: 'Titulaire / responsable', value: '' },
      { label: 'Référence courte (facultatif, non secrète)', value: '' },
      { label: 'Date d’émission', type: 'date', value: '' }, { label: 'Date de renouvellement / expiration', type: 'date', value: '' },
      { label: 'Endroit où se trouve l’original', value: '' }, { label: 'Note', value: '' }
    ], 'Gardez les originaux dans un endroit sûr. Cette fiche est un index, elle ne stocke pas le document lui-même.', function (v) {
      var label = clean(v[1], 100); if (!label) return notify('Donnez un nom au document.');
      R('horizon_docs').push({ id: uid(), type: clean(v[0], 30), label: label, holder: clean(v[2], 80), reference: clean(v[3], 50), issued: validDate(v[4]) ? v[4] : '', expires: validDate(v[5]) ? v[5] : '', place: clean(v[6], 100), note: clean(v[7], 180), createdAt: td() });
      sr(); notify('Document ajouté à votre registre.');
    });
  };
  M.act['hz-doc-renew'] = function (id) {
    var v = byId(R('horizon_docs'), id); if (!v) return;
    form('Modifier · ' + v.label, [
      { label: 'Titulaire / responsable', value: v.holder || '' },
      { label: 'Référence courte (non secrète)', value: v.reference || '' },
      { label: 'Date d’émission', type: 'date', value: v.issued || '' },
      { label: 'Date de renouvellement / expiration', type: 'date', value: v.expires || '' },
      { label: 'Endroit où se trouve l’original', value: v.place || '' }, { label: 'Note', value: v.note || '' }
    ], 'Le changement de date met aussi à jour l’échéancier.', function (a) {
      v.holder = clean(a[0], 80); v.reference = clean(a[1], 50); v.issued = validDate(a[2]) ? a[2] : ''; v.expires = validDate(a[3]) ? a[3] : ''; v.place = clean(a[4], 100); v.note = clean(a[5], 180); sr(); notify('Fiche mise à jour.');
    });
  };
  M.act['hz-doc-del'] = function (id) { drop(R('horizon_docs'), id, 'Supprimer cette fiche documentaire ?'); };

  /* Actions agriculture */
  M.act['hz-crop-add'] = function () {
    form('Nouvelle culture / parcelle', [
      { label: 'Nom de la parcelle / cycle', value: '' }, { label: 'Culture', value: '' },
      { label: 'Surface', type: 'number', value: '' }, { label: 'Unité de surface', type: 'select', options: [['ha', 'hectare (ha)'], ['are', 'are'], ['m2', 'm²'], ['parcelle', 'parcelle']], value: 'ha' },
      { label: 'Date de semis / plantation', type: 'date', value: td() }, { label: 'Date de récolte prévue', type: 'date', value: '' },
      { label: 'Rendement visé', type: 'number', value: '' }, { label: 'Unité de rendement', value: 'kg' },
      { label: 'Dépenses prévues (Ar)', type: 'number', value: '' }, { label: 'Note', value: '' }
    ], 'Saisissez les surfaces et rendements dans des unités cohérentes.', function (v) {
      var label = clean(v[0], 80), crop = clean(v[1], 60); if (!label || !crop) return notify('Indiquez le nom de la parcelle et la culture.');
      R('horizon_crops').push({ id: uid(), label: label, crop: crop, area: safeNum(v[2]), areaUnit: clean(v[3], 15), sow: validDate(v[4]) ? v[4] : '', harvest: validDate(v[5]) ? v[5] : '', targetYield: safeNum(v[6]), yieldUnit: clean(v[7] || 'kg', 15), plannedCost: safeNum(v[8]), note: clean(v[9], 180), actualYield: 0, actualCost: 0, revenue: 0, status: 'active', createdAt: td() });
      sr(); notify('Culture ajoutée. Sa récolte prévue apparaît dans l’échéancier.');
    });
  };
  M.act['hz-crop-harvest'] = function (id) {
    var v = byId(R('horizon_crops'), id); if (!v) return;
    form('Clôturer · ' + v.label, [
      { label: 'Rendement réellement obtenu (' + (v.yieldUnit || 'kg') + ')', type: 'number', value: String(v.targetYield || '') },
      { label: 'Recette / ventes obtenues (Ar)', type: 'number', value: '' },
      { label: 'Dépenses réelles (Ar)', type: 'number', value: String(v.plannedCost || '') },
      { label: 'Date de récolte', type: 'date', value: td() }, { label: 'Note', value: '' }
    ], 'Le solde présenté est une estimation : recettes déclarées moins dépenses déclarées.', function (a) {
      v.actualYield = safeNum(a[0]); v.revenue = safeNum(a[1]); v.actualCost = safeNum(a[2]); v.harvestedAt = validDate(a[3]) ? a[3] : td(); v.harvestNote = clean(a[4], 180); v.status = 'harvested'; sr(); notify('Récolte clôturée et conservée dans votre historique.');
    });
  };
  M.act['hz-crop-del'] = function (id) { drop(R('horizon_crops'), id, 'Supprimer ce cycle agricole ?'); };

  /* Actions apprentissage */
  M.act['hz-learn-add'] = function () {
    form('Nouveau parcours', [
      { label: 'Compétence / formation', value: '' }, { label: 'École, centre ou ressource', value: '' },
      { label: 'Date cible / examen', type: 'date', value: '' }, { label: 'Heures visées', type: 'number', value: '' },
      { label: 'Heures déjà réalisées', type: 'number', value: '0' }, { label: 'Note / prochaine étape', value: '' }
    ], 'Exemples : gestion, comptabilité, langues, numérique, agriculture, lecture ou préparation à un examen.', function (v) {
      var label = clean(v[0], 100); if (!label) return notify('Donnez un nom au parcours.');
      R('horizon_learning').push({ id: uid(), label: label, provider: clean(v[1], 80), date: validDate(v[2]) ? v[2] : '', targetHours: safeNum(v[3]), doneHours: safeNum(v[4]), note: clean(v[5], 180), status: 'active', createdAt: td() });
      sr(); notify('Parcours ajouté.');
    });
  };
  M.act['hz-learn-hour'] = function (id) { var v = byId(R('horizon_learning'), id); if (v) { v.doneHours = safeNum(v.doneHours) + 1; sr(); notify('Une heure ajoutée.'); } };
  M.act['hz-learn-done'] = function (id) { var v = byId(R('horizon_learning'), id); if (v) { v.status = 'done'; v.completedAt = td(); sr(); notify('Parcours marqué comme terminé.'); } };
  M.act['hz-learn-del'] = function (id) { drop(R('horizon_learning'), id, 'Supprimer ce parcours ?'); };

  /* Branchement aux vues communes et au calendrier partagé. */
  M.tabs.push(['documents', 'Documents', tabDocuments]);
  M.tabs.push(['agriculture', 'Agriculture', tabAgriculture]);
  M.tabs.push(['apprentissage', 'Apprentissage', tabLearning]);

  M.feeds.push(function () {
    var o = [];
    R('horizon_docs').forEach(function (v) { if (validDate(v.expires)) o.push({ d: v.expires, t: 'Renouveler : ' + v.label, src: 'Document' }); });
    R('horizon_crops').forEach(function (v) { if (v.status !== 'harvested' && validDate(v.harvest)) o.push({ d: v.harvest, t: 'Récolte prévue : ' + v.crop + ' · ' + v.label, src: 'Agriculture' }); });
    R('horizon_learning').forEach(function (v) { if (v.status !== 'done' && validDate(v.date)) o.push({ d: v.date, t: 'Objectif de formation : ' + v.label, src: 'Apprentissage' }); });
    return o;
  });

  function homeCard() {
    var docs = R('horizon_docs'), crops = R('horizon_crops'), courses = R('horizon_learning');
    var renew = docs.filter(function (v) { var d = days(v.expires); return d !== null && d <= 45; }).length;
    var harvest = crops.filter(function (v) { var d = days(v.harvest); return v.status !== 'harvested' && d !== null && d >= 0 && d <= 45; }).length;
    var learn = courses.filter(function (v) { return v.status !== 'done'; }).length;
    return '<div class="card p31-home"><div class="p31-head"><div><div class="p31-eyebrow">HORIZON · V3.2.5</div><b>Documents, agriculture et compétences</b></div><button type="button" class="mini" data-p32go="documents">Ouvrir</button></div><div class="p31-kpis">' +
      kpi('Renouvellements sous 45 j', renew, renew ? 'neg' : '') + kpi('Récoltes sous 45 j', harvest) + kpi('Parcours actifs', learn) +
      '</div><div class="p32-btns"><button type="button" class="mini" data-p32go="agriculture">Agriculture</button><button type="button" class="mini" data-p32go="apprentissage">Apprentissage</button></div></div>';
  }
  if (A.addHomeCard) A.addHomeCard(homeCard);
  try { console.info('[Marketing Automatique] Horizon prêt : documents, agriculture, apprentissage.'); } catch (e) {}
})();
