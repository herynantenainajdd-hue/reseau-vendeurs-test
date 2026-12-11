/* Couche STOCKAGE LOCAL DE DÉMONSTRATION — FICTIVE.
   Interface prévue pour être remplacée plus tard par Supabase sans toucher à l'interface :
   charger(), lire(fn), transaction(fn) [tout ou rien], reinitialiser().
   Ce stockage reste dans CE navigateur : ce n'est ni une synchronisation ni une sécurité. */
(function () {
  'use strict';
  var R = (window.RESEAU = window.RESEAU || {});
  var O = R.outils;

  function Magasin(cle, fabrique) { this.cle = cle; this.fabrique = fabrique; this.db = null; this.memoire = null; this.modeMemoire = false; this.erreurPersistance = false; }
  Magasin.prototype._ls = function () { try { return window.localStorage || null; } catch (e) { return null; } };
  Magasin.prototype.charger = function () {
    var brut = null, ls = this._ls();
    if (this.modeMemoire || !ls) brut = this.memoire; else { try { brut = ls.getItem(this.cle); } catch (e) { brut = null; } }
    this.db = null;
    if (brut) { try { this.db = JSON.parse(brut); } catch (e) { this.db = null; } }
    if (!this.db) { this.db = this.fabrique(); this._sauver(); }
    else if (R.serveur && this.cle.indexOf('metier') !== -1) R.serveur.migrer(this.db);
    return this.db;
  };
  Magasin.prototype._sauver = function () {
    var s = JSON.stringify(this.db), ls = this._ls();
    if (this.modeMemoire || !ls) { this.memoire = s; return; }
    try { ls.setItem(this.cle, s); this.erreurPersistance = false; } catch (e) { this.erreurPersistance = true; this.memoire = s; }
  };
  Magasin.prototype.lire = function (fn) { if (!this.db) this.charger(); return fn(this.db); };
  /* Tout ou rien : on travaille sur une copie ; si fn lève une erreur, rien n'est enregistré. */
  Magasin.prototype.transaction = function (fn) {
    if (!this.db) this.charger();
    var copie = O.clone(this.db), res = fn(copie);
    this.db = copie; this._sauver();
    return res;
  };
  /* Remplace toute la base (restauration d'une sauvegarde contrôlée). */
  Magasin.prototype.remplacer = function (db) { this.db = db; this._sauver(); return this.db; };
  Magasin.prototype.reinitialiser = function () { this.db = this.fabrique(); this._sauver(); return this.db; };

  R.stockage = {
    estFictif: true,
    nom: 'Stockage local de démonstration (données FICTIVES)',
    Magasin: Magasin,
    metier: new Magasin('reseau-vendeurs-demo-metier-v1', function () { return R.donneesDemo.creer(); }),
    auth: new Magasin('reseau-vendeurs-demo-auth-v1', function () { return { pins: {} }; }),
    /* Pour les tests : tout en mémoire, sans localStorage. */
    utiliserMemoire: function () {
      this.metier.modeMemoire = true; this.auth.modeMemoire = true; this.metier.memoire = null; this.auth.memoire = null;
      this.metier.charger(); this.auth.charger();
    }
  };
})();
