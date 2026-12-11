/* Marketing Automatique V55.5 — bundle navigateur classique. Généré depuis les modules sources conservés. */
(function(){

/* ===== Source intégrée : Fichier 0001.js ===== */
// ============================================================
// FICHIER 0001 — CONFIGURATION, SÉCURITÉ, CHIFFREMENT, 2FA ET AUDIT
// Application : Marketing Automatique
// ============================================================

const APP_CONFIG = {
  appName: "Marketing Automatique",
  version: "2.0.0",
  locale: "fr-MG",
  currency: "MGA",
  api: {
    baseUrl: "/api/v1",
    timeoutMs: 30000
  },
  security: {
    sessionIdleMinutes: 15,
    maxLoginAttempts: 5,
    lockoutMinutes: 15,
    passwordMinLength: 12,
    requireTwoFactor: true,
    csrfHeaderName: "X-CSRF-Token"
  }
};

const USER_ROLES = {
  ADMIN: "admin",
  MANAGER: "manager",
  ACCOUNTANT: "comptable",
  SALES: "commercial",
  AUDITOR: "auditeur",
  VIEWER: "lecteur"
};

const PERMISSIONS = {
  MANAGE_USERS: "users.manage",
  MANAGE_COMPANY: "company.manage",
  VIEW_WRITES: "writes.view",
  CREATE_WRITE: "writes.create",
  EDIT_WRITE: "writes.edit",
  DELETE_WRITE: "writes.delete",
  VALIDATE_WRITE: "writes.validate",
  EXPORT_DATA: "data.export",
  SEND_CAMPAIGN: "marketing.send",
  VIEW_AUDIT: "audit.view"
};

const WRITE_STATUS = {
  DRAFT: "brouillon",
  PENDING: "en_attente",
  VALIDATED: "validee",
  CANCELLED: "annulee"
};

class SecurityService {
  constructor() {
    this.session = null;
    this.apiBaseUrl = APP_CONFIG.api.baseUrl;
  }

  async login(email, password, totpCode = "") {
    if (!this.validerEmail(email)) {
      throw new Error("Adresse e-mail invalide.");
    }

    if (typeof password !== "string" || password.length < APP_CONFIG.security.passwordMinLength) {
      throw new Error(`Le mot de passe doit contenir au moins ${APP_CONFIG.security.passwordMinLength} caractères.`);
    }

    const response = await this.requete("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, totpCode })
    });

    if (!response || typeof response.token !== "string" || !response.token ||
        !response.user || typeof response.user !== "object" ||
        !Number.isFinite(Number(response.expiresIn)) || Number(response.expiresIn) <= 0) {
      throw new Error("Réponse d'authentification serveur invalide.");
    }
    this.session = {
      token: response.token,
      refreshToken: response.refreshToken,
      user: response.user,
      expiresAt: Date.now() + response.expiresIn * 1000,
      permissions: response.user.permissions || []
    };

    // Session volontairement conservée en mémoire : ne pas créer un second
    // stockage d'authentification concurrent de Supabase Auth.
    return this.session.user;
  }

  logout() {
    this.session = null;
  }

  estConnecte() {
    return Boolean(this.session && this.session.expiresAt > Date.now());
  }

  aPermission(permission) {
    return this.session?.permissions?.includes(permission) || false;
  }

  validerEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
  }

  async requete(endpoint, options = {}) {
    if (typeof endpoint !== "string" || !endpoint.startsWith("/") || endpoint.startsWith("//")) {
      throw new Error("Route API invalide.");
    }
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), APP_CONFIG.api.timeoutMs);
    try {
      const reponse = await fetch(this.apiBaseUrl + endpoint, {
        ...options,
        signal: controleur.signal,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          [APP_CONFIG.security.csrfHeaderName]: this.obtenirCsrf(),
          ...(this.session?.token ? { Authorization: `Bearer ${this.session.token}` } : {}),
          ...(options.headers || {})
        }
      });
      if (reponse.status === 401) {
        this.logout();
        throw new Error("Session expirée. Veuillez vous reconnecter.");
      }
      if (!reponse.ok) throw new Error(`Erreur serveur : ${reponse.status}`);
      if (reponse.status === 204) return null;
      return await reponse.json();
    } finally {
      clearTimeout(minuteur);
    }
  }

  obtenirCsrf() {
    const correspondance = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/);
    return correspondance ? decodeURIComponent(correspondance[1]) : "";
  }
}

const security = new SecurityService();

class ChiffrementService {
  static async deriverCle(motDePasse, sel) {
    const base = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(motDePasse),
      "PBKDF2",
      false,
      ["deriveKey"]
    );

    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: sel,
        iterations: 250000,
        hash: "SHA-256"
      },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  static async chiffrer(texte, motDePasse) {
    const sel = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cle = await this.deriverCle(motDePasse, sel);

    const donnees = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      cle,
      new TextEncoder().encode(texte)
    );

    return {
      sel: this.enBase64(sel),
      iv: this.enBase64(iv),
      donnees: this.enBase64(new Uint8Array(donnees))
    };
  }

  static async dechiffrer(objet, motDePasse) {
    const sel = this.depuisBase64(objet.sel);
    const iv = this.depuisBase64(objet.iv);
    const donnees = this.depuisBase64(objet.donnees);
    const cle = await this.deriverCle(motDePasse, sel);

    const resultat = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      cle,
      donnees
    );

    return new TextDecoder().decode(resultat);
  }

  static enBase64(donnees) {
    let binaire = "";
    const taille = 0x8000;
    for (let i = 0; i < donnees.length; i += taille) {
      binaire += String.fromCharCode(...donnees.subarray(i, i + taille));
    }
    return btoa(binaire);
  }

  static depuisBase64(texte) {
    if (typeof texte !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(texte)) {
      throw new Error("Données Base64 invalides.");
    }
    return Uint8Array.from(atob(texte), (caractere) => caractere.charCodeAt(0));
  }
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

class TOTPService {
  static genererSecret(longueur = 20) {
    const donnees = crypto.getRandomValues(new Uint8Array(longueur));

    return Array.from(donnees)
      .map((octet) => BASE32[octet % 32])
      .join("");
  }

  static decoderBase32(secret) {
    let bits = "";
    const donnees = [];

    const normalise = String(secret || "").replace(/=+$/, "").toUpperCase();
    if (!normalise || !/^[A-Z2-7]+$/.test(normalise)) throw new Error("Secret Base32 invalide.");
    for (const caractere of normalise) {
      const valeur = BASE32.indexOf(caractere);

      bits += valeur.toString(2).padStart(5, "0");

      while (bits.length >= 8) {
        donnees.push(parseInt(bits.slice(0, 8), 2));
        bits = bits.slice(8);
      }
    }

    return new Uint8Array(donnees);
  }

  static async genererCode(secret, periode = 30) {
    const compteur = Math.floor(Date.now() / 1000 / periode);
    const buffer = new ArrayBuffer(8);
    const vue = new DataView(buffer);
    vue.setUint32(4, compteur);

    const cle = await crypto.subtle.importKey(
      "raw",
      this.decoderBase32(secret),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"]
    );

    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cle, buffer));
    const decalage = signature[signature.length - 1] & 0x0f;

    const code =
      ((signature[decalage] & 0x7f) << 24) |
      (signature[decalage + 1] << 16) |
      (signature[decalage + 2] << 8) |
      signature[decalage + 3];

    return String(code % 1000000).padStart(6, "0");
  }

  static async verifierCode(secret, code) {
    const saisi = String(code ?? "").trim();
    if (!/^\d{6}$/.test(saisi)) return false;
    return (await this.genererCode(secret)) === saisi;
  }

  static genererURI(secret, email, application = "Marketing Automatique") {
    return `otpauth://totp/${encodeURIComponent(application)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(application)}`;
  }
}

class AuditChainService {
  constructor() {
    this.journal = [];
    this.dernierHash = "GENESIS";
    this.fileEcritures = Promise.resolve();
  }

  enregistrer(action, module, details = {}) {
    const operation = this.fileEcritures.then(async () => {
      const entree = {
      index: this.journal.length + 1,
      date: new Date().toISOString(),
      action,
      module,
      details: this.masquerDonneesSensibles(details),
      hashPrecedent: this.dernierHash
    };

      entree.hash = await this.calculerHash(JSON.stringify(entree));
      this.journal.push(entree);
      this.dernierHash = entree.hash;
      return entree;
    });
    this.fileEcritures = operation.catch(() => {});
    return operation;
  }

  masquerDonneesSensibles(details) {
    const champsSecrets = /password|mot.?de.?passe|token|secret|authorization|cookie|api.?key/i;
    const masquer = (valeur) => {
      if (Array.isArray(valeur)) return valeur.map(masquer);
      if (!valeur || typeof valeur !== "object") return valeur;
      return Object.fromEntries(Object.entries(valeur).map(([cle, contenu]) =>
        [cle, champsSecrets.test(cle) ? "[masqué]" : masquer(contenu)]
      ));
    };
    return masquer(details);
  }

  async calculerHash(texte) {
    const donnees = new TextEncoder().encode(texte);
    const hash = await crypto.subtle.digest("SHA-256", donnees);

    return Array.from(new Uint8Array(hash))
      .map((octet) => octet.toString(16).padStart(2, "0"))
      .join("");
  }

  async verifierIntegrite() {
    await this.fileEcritures;
    let hashPrecedent = "GENESIS";

    for (const entree of this.journal) {
      const copie = { ...entree };
      delete copie.hash;

      const hashCalcule = await this.calculerHash(JSON.stringify(copie));

      if (hashCalcule !== entree.hash || entree.hashPrecedent !== hashPrecedent) {
        return false;
      }

      hashPrecedent = entree.hash;
    }

    return true;
  }
}

const auditService = new AuditChainService();

/* ===== Source intégrée : Fichier 0002.js ===== */
// ============================================================
// FICHIER 0002 — INTERFACE FIXE, ÉCRITURES, RECHERCHE ET UNDO
// Application : Marketing Automatique
// ============================================================

class FixedSettingsBar {
  constructor(containerId = "settingsBar") {
    this.container = typeof document !== "undefined" ? document.getElementById(containerId) : null;

    if (!this.container) {
      console.warn("Conteneur #settingsBar introuvable.");
      return;
    }

    this.container.classList.add("ma-quickbar");
    this.container.setAttribute("role", "navigation");
    this.container.setAttribute("aria-label", "Paramètres principaux");
  }
}

function initFixedSettingsBar() {
  document.addEventListener("DOMContentLoaded", () => new FixedSettingsBar());
}

class EcritureService {
  constructor() {
    this.ecritures = [];
  }

  creerEcriture(donnees) {
    const ecriture = {
      id: crypto.randomUUID(),
      reference: donnees.reference || `ECR-${Date.now()}`,
      date: donnees.date || new Date().toISOString(),
      libelle: this.nettoyer(donnees.libelle),
      entrepriseId: donnees.entrepriseId,
      devise: donnees.devise || "MGA",
      statut: WRITE_STATUS.DRAFT,
      lignes: donnees.lignes || [],
      totalDebit: 0,
      totalCredit: 0,
      historique: []
    };

    const montants = ecriture.lignes.flatMap((ligne) => [Number(ligne.debit ?? 0), Number(ligne.credit ?? 0)]);
    if (!montants.every(Number.isFinite) || montants.some((montant) => montant < 0)) {
      throw new Error("Les montants débit/crédit doivent être des nombres positifs ou nuls.");
    }
    ecriture.totalDebit = ecriture.lignes.reduce((total, ligne) => total + Number(ligne.debit ?? 0), 0);
    ecriture.totalCredit = ecriture.lignes.reduce((total, ligne) => total + Number(ligne.credit ?? 0), 0);

    if (Math.abs(ecriture.totalDebit - ecriture.totalCredit) > 0.000001) {
      throw new Error("Écriture déséquilibrée : le total débit doit être égal au total crédit.");
    }

    this.ecritures.push(ecriture);
    auditService.enregistrer("creation_ecriture", "ecritures", { ecritureId: ecriture.id });

    return ecriture;
  }

  validerEcriture(id) {
    if (!security.aPermission("writes.validate")) {
      throw new Error("Permission refusée.");
    }

    const ecriture = this.trouver(id);

    if (Math.abs(ecriture.totalDebit - ecriture.totalCredit) > 0.000001) {
      throw new Error("Impossible de valider une écriture déséquilibrée.");
    }

    ecriture.statut = WRITE_STATUS.VALIDATED;
    ecriture.valideLe = new Date().toISOString();

    auditService.enregistrer("validation_ecriture", "ecritures", { ecritureId: id });
    return ecriture;
  }

  annulerEcriture(id, motif) {
    const ecriture = this.trouver(id);
    ecriture.statut = WRITE_STATUS.CANCELLED;
    ecriture.motifAnnulation = this.nettoyer(motif);

    auditService.enregistrer("annulation_ecriture", "ecritures", { ecritureId: id });
    return ecriture;
  }

  filtrer(filtres = {}) {
    return this.ecritures.filter((ecriture) => {
      const dateDebut = !filtres.dateDebut || ecriture.date >= filtres.dateDebut;
      const dateFin = !filtres.dateFin || ecriture.date <= filtres.dateFin;
      const statut = !filtres.statut || ecriture.statut === filtres.statut;
      const entreprise = !filtres.entrepriseId || ecriture.entrepriseId === filtres.entrepriseId;

      return dateDebut && dateFin && statut && entreprise;
    });
  }

  trouver(id) {
    const ecriture = this.ecritures.find((item) => item.id === id);

    if (!ecriture) {
      throw new Error("Écriture introuvable.");
    }

    return ecriture;
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const ecritureService = new EcritureService();

class EcrituresUI {
  constructor(conteneurId = "ecrituresContainer") {
    this.conteneur = typeof document !== "undefined" ? document.getElementById(conteneurId) : null;

    // Le panneau peut être absent tant que l'écran secondaire n'est pas monté :
    // on n'instancie l'interface qu'à la demande, sans bruit dans la console.
    this.pret = Boolean(this.conteneur);
    if (!this.pret) return;

    this.render([]);
  }

  render(ecritures) {
    if (!this.conteneur) return this;
    this.ecritures = Array.isArray(ecritures) ? ecritures : [];
    this.conteneur.innerHTML = `
      <h2>Écritures comptables</h2>
      <input type="search" id="rechercheEcriture" placeholder="Rechercher une écriture..." />
      <select id="filtreStatut">
        <option value="">Tous les statuts</option>
        <option value="${WRITE_STATUS.DRAFT}">Brouillon</option>
        <option value="${WRITE_STATUS.VALIDATED}">Validée</option>
        <option value="${WRITE_STATUS.CANCELLED}">Annulée</option>
      </select>
      <button type="button" id="boutonNouvelleEcriture">+ Nouvelle écriture</button>
      <div id="listeEcritures"></div>
    `;
    const list = this.conteneur.querySelector("#listeEcritures");
    const search = this.conteneur.querySelector("#rechercheEcriture");
    const filter = this.conteneur.querySelector("#filtreStatut");
    const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const draw = () => {
      const q = String(search?.value || "").trim().toLowerCase();
      const status = filter?.value || "";
      const rows = this.ecritures.filter(item => (!status || item.statut === status) && (!q || `${item.reference} ${item.libelle}`.toLowerCase().includes(q)));
      list.innerHTML = rows.length ? rows.map(item => `<article class="srow"><div class="sl"><b>${safe(item.reference)}</b><small>${safe(item.libelle)} · ${safe(item.statut)}</small></div><div class="sr"><b>${Number(item.totalDebit || 0).toLocaleString("fr-FR")} ${safe(item.devise)}</b></div></article>`).join("") : "<p>Aucune écriture pour ce filtre.</p>";
    };
    search?.addEventListener("input", draw);
    filter?.addEventListener("change", draw);
    draw();
    this.conteneur.querySelector("#boutonNouvelleEcriture")?.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("ecriture:nouvelle"));
    });
  }
}

const ecrituresUI = {
  ui: null,
  monter(conteneurId = "ecrituresContainer") {
    if (typeof document === "undefined") return null;
    const hote = document.getElementById(conteneurId);
    if (!hote) return null;
    if (!this.ui || this.ui.conteneur !== hote) this.ui = new EcrituresUI(conteneurId);
    return this.ui;
  },
  render(ecritures = []) {
    const ui = this.monter();
    return ui ? ui.render(ecritures) : null;
  }
};

class RechercheGlobaleService {
  constructor() {
    this.historique = [];
    this.index = -1;
  }

  rechercher(requete, sources = []) {
    const terme = String(requete || "").toLowerCase();

    return sources.flatMap((source) =>
      source.elements
        .filter((element) => JSON.stringify(element).toLowerCase().includes(terme))
        .map((element) => ({ type: source.type, element }))
    );
  }

  enregistrerAction(action) {
    this.historique = this.historique.slice(0, this.index + 1);
    this.historique.push(action);
    this.index++;
  }

  annuler() {
    if (this.index < 0) return null;

    const action = this.historique[this.index];
    this.index--;

    if (action.type === "creation") action.annuler();

    return action;
  }

  retablir() {
    if (this.index >= this.historique.length - 1) return null;

    this.index++;
    const action = this.historique[this.index];

    if (action.type === "creation") action.retablir();

    return action;
  }

  activerRaccourcis() {
    if (typeof document === "undefined") return false;
    document.addEventListener("keydown", (event) => {
      if (event.ctrlKey && event.key === "k") {
        event.preventDefault();
        document.getElementById("rechercheGlobale")?.focus();
      }

      if (event.ctrlKey && event.key === "z") {
        event.preventDefault();
        this.annuler();
      }

      if (event.ctrlKey && event.key === "y") {
        event.preventDefault();
        this.retablir();
      }
    });
    return true;
  }
}

const rechercheGlobale = new RechercheGlobaleService();

/* ===== Source intégrée : Fichier 0003.js ===== */
// ============================================================
// FICHIER 0003 — MULTI-ENTREPRISE, CRM, PRODUITS, STOCK ET RÉAPPRO
// Application : Marketing Automatique
// ============================================================

class EntrepriseService {
  constructor() {
    this.entreprises = [];
    this.entrepriseActive = null;
  }

  creerEntreprise(donnees) {
    if (!security.aPermission(PERMISSIONS.MANAGE_COMPANY)) {
      throw new Error("Permission refusée.");
    }

    const entreprise = {
      id: crypto.randomUUID(),
      nom: this.nettoyer(donnees.nom),
      nif: this.nettoyer(donnees.nif),
      stat: this.nettoyer(donnees.stat),
      adresse: this.nettoyer(donnees.adresse),
      devise: donnees.devise || "MGA",
      exerciceComptable: donnees.exerciceComptable || new Date().getFullYear(),
      active: true
    };

    this.entreprises.push(entreprise);
    auditService.enregistrer("creation_entreprise", "entreprises", { entrepriseId: entreprise.id });

    return entreprise;
  }

  selectionnerEntreprise(id) {
    const entreprise = this.entreprises.find((item) => item.id === id);

    if (!entreprise) {
      throw new Error("Entreprise introuvable.");
    }

    this.entrepriseActive = entreprise;
    return entreprise;
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const entrepriseService = new EntrepriseService();

class ClientService {
  constructor() {
    this.clients = [];
    this.prospects = [];
  }

  creerClient(donnees) {
    const client = {
      id: crypto.randomUUID(),
      nom: this.nettoyer(donnees.nom),
      email: this.nettoyer(donnees.email),
      telephone: this.nettoyer(donnees.telephone),
      entrepriseId: donnees.entrepriseId,
      statut: "actif",
      tags: donnees.tags || [],
      historique: []
    };

    this.clients.push(client);
    return client;
  }

  creerProspect(donnees) {
    const prospect = {
      id: crypto.randomUUID(),
      nom: this.nettoyer(donnees.nom),
      email: this.nettoyer(donnees.email),
      source: donnees.source || "site_web",
      statut: "nouveau"
    };

    this.prospects.push(prospect);
    return prospect;
  }

  convertirProspect(prospectId) {
    const prospect = this.prospects.find((item) => item.id === prospectId);

    if (!prospect) {
      throw new Error("Prospect introuvable.");
    }

    const client = this.creerClient({
      nom: prospect.nom,
      email: prospect.email,
      entrepriseId: null,
      tags: ["converti"]
    });

    prospect.statut = "converti";
    return client;
  }

  rechercher(requete) {
    const terme = String(requete || "").toLowerCase();

    return this.clients.filter((client) =>
      client.nom.toLowerCase().includes(terme) ||
      client.email.toLowerCase().includes(terme)
    );
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const clientService = new ClientService();

class ProduitService {
  constructor() {
    this.produits = [];
    this.mouvements = [];
  }

  creerProduit(donnees) {
    const prixVente = Number(donnees.prixVente ?? 0);
    const prixAchat = Number(donnees.prixAchat ?? 0);
    const stock = Number(donnees.stock ?? 0);
    const stockMinimum = Number(donnees.stockMinimum ?? 0);
    const stockCible = Number(donnees.stockCible ?? 0);
    if (![prixVente, prixAchat, stock, stockMinimum, stockCible].every(Number.isFinite) ||
        [prixVente, prixAchat, stock, stockMinimum, stockCible].some((n) => n < 0)) {
      throw new Error("Prix et quantités doivent être des nombres positifs ou nuls.");
    }
    const produit = {
      id: crypto.randomUUID(),
      reference: donnees.reference || `PRD-${Date.now()}`,
      nom: this.nettoyer(donnees.nom),
      prixVente,
      prixAchat,
      stock,
      stockMinimum,
      stockCible,
      entrepriseId: donnees.entrepriseId,
      actif: true
    };

    this.produits.push(produit);
    return produit;
  }

  mouvementStock(produitId, mouvement) {
    const produit = this.trouver(produitId);
    const quantite = Number(mouvement.quantite ?? 0);

    if (!["entree", "sortie"].includes(mouvement.type)) {
      throw new Error("Type de mouvement invalide : utilisez entree ou sortie.");
    }
    if (!Number.isFinite(quantite) || quantite <= 0) {
      throw new Error("Quantité invalide.");
    }

    if (mouvement.type === "sortie" && produit.stock < quantite) {
      throw new Error("Stock insuffisant.");
    }

    if (mouvement.type === "entree") {
      produit.stock += quantite;
    } else if (mouvement.type === "sortie") {
      produit.stock -= quantite;
    }

    this.mouvements.push({
      id: crypto.randomUUID(),
      produitId,
      type: mouvement.type,
      quantite,
      date: new Date().toISOString()
    });

    return produit;
  }

  verifierRuptures() {
    return this.produits.filter((produit) => produit.stock <= produit.stockMinimum);
  }

  trouver(id) {
    const produit = this.produits.find((item) => item.id === id);

    if (!produit) {
      throw new Error("Produit introuvable.");
    }

    return produit;
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const produitService = new ProduitService();

class ReapprovisionnementService {
  constructor() {
    this.commandes = [];
  }

  creerCommandeAutomatique(produits) {
    const produitsAlerte = produits.filter(
      (produit) => produit.stock <= produit.stockMinimum
    );

    const commande = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      statut: "brouillon",
      lignes: produitsAlerte.map((produit) => {
        const stockCible = produit.stockCible || produit.stockMinimum * 3;

        return {
          produitId: produit.id,
          nom: produit.nom,
          quantite: Math.max(0, Math.ceil(stockCible - produit.stock)),
          prixUnitaire: produit.prixAchat
        };
      })
    };

    commande.total = commande.lignes.reduce(
      (total, ligne) => total + ligne.quantite * ligne.prixUnitaire,
      0
    );

    this.commandes.push(commande);
    auditService.enregistrer("commande_reapprovisionnement", "stock", {
      commandeId: commande.id
    });

    return commande;
  }
}

const reapprovisionnementService = new ReapprovisionnementService();

/* ===== Source intégrée : Fichier 0004.js ===== */
// ============================================================
// FICHIER 0004 — FACTURATION, DGI, DEVIS, RÉCURRENTES, EXPORT ET EMAIL
// Application : Marketing Automatique
// ============================================================

class NumerotationService {
  constructor() {
    this.compteurs = {};
    this.documents = [];
  }

  genererNumero(type, entrepriseId, annee = new Date().getFullYear()) {
    const cle = `${entrepriseId}_${type}_${annee}`;
    this.compteurs[cle] = (this.compteurs[cle] || 0) + 1;

    return `${type.toUpperCase()}-${annee}-${String(this.compteurs[cle]).padStart(5, "0")}`;
  }

  creerDocument(type, donnees) {
    const document = {
      id: crypto.randomUUID(),
      type,
      numero: this.genererNumero(type, donnees.entrepriseId),
      date: donnees.date || new Date().toISOString(),
      client: donnees.client,
      entrepriseId: donnees.entrepriseId,
      lignes: donnees.lignes || [],
      total: donnees.total || 0,
      statut: "emis"
    };

    this.documents.push(document);
    auditService.enregistrer("creation_document", "facturation", {
      documentId: document.id
    });

    return document;
  }

  mentionsLegalesDGI(entreprise) {
    return [
      `Nom de l’entreprise : ${entreprise.nom}`,
      `NIF : ${entreprise.nif || "À compléter"}`,
      `STAT : ${entreprise.stat || "À compléter"}`,
      `Adresse : ${entreprise.adresse || "À compléter"}`,
      `Date d’émission : ${new Date().toLocaleDateString("fr-FR")}`,
      "Facture établie conformément aux obligations fiscales applicables."
    ];
  }

  verifierContinuite(entrepriseId, type, annee) {
    const numeros = this.documents
      .filter((document) =>
        document.entrepriseId === entrepriseId &&
        document.type === type &&
        document.numero.includes(String(annee))
      )
      .map((document) => Number(document.numero.split("-").pop()));

    return numeros.every(
      (numero, index) => index === 0 || numero === numeros[index - 1] + 1
    );
  }
}

const numerotationService = new NumerotationService();

class FacturationService {
  constructor() {
    this.documents = [];
  }

  creerDocument(type, donnees) {
    if (!["facture", "devis", "avoir"].includes(type)) {
      throw new Error("Type de document invalide.");
    }

    const document = {
      id: crypto.randomUUID(),
      type,
      numero: numerotationService.genererNumero(type, donnees.entrepriseId),
      date: donnees.date || new Date().toISOString(),
      client: donnees.client,
      entrepriseId: donnees.entrepriseId,
      lignes: donnees.lignes || [],
      statut: "brouillon"
    };

    document.sousTotal = document.lignes.reduce(
      (total, ligne) => total + Number(ligne.quantite || 0) * Number(ligne.prixUnitaire || 0),
      0
    );

    document.tva = document.sousTotal * (Number(donnees.tauxTva || 0) / 100);
    document.total = document.sousTotal + document.tva;

    this.documents.push(document);
    return document;
  }

  validerDocument(id) {
    const document = this.documents.find((item) => item.id === id);

    if (!document) {
      throw new Error("Document introuvable.");
    }

    document.statut = "valide";
    auditService.enregistrer("validation_document", "facturation", {
      documentId: id
    });

    return document;
  }
}

const facturationService = new FacturationService();

class WorkflowDevisService {
  constructor() {
    this.devis = [];
    this.factures = [];
  }

  creerDevis(donnees) {
    const devis = {
      id: crypto.randomUUID(),
      numero: numerotationService.genererNumero("devis", donnees.entrepriseId),
      client: donnees.client,
      entrepriseId: donnees.entrepriseId,
      lignes: donnees.lignes || [],
      statut: "brouillon",
      date: new Date().toISOString()
    };

    devis.total = devis.lignes.reduce(
      (total, ligne) => total + Number(ligne.quantite || 0) * Number(ligne.prixUnitaire || 0),
      0
    );

    this.devis.push(devis);
    return devis;
  }

  validerDevis(devisId) {
    const devis = this.devis.find((item) => item.id === devisId);

    if (!devis) {
      throw new Error("Devis introuvable.");
    }

    devis.statut = "valide";
    return devis;
  }

  convertirEnFacture(devisId) {
    const devis = this.validerDevis(devisId);

    const facture = {
      id: crypto.randomUUID(),
      numero: numerotationService.genererNumero("facture", devis.entrepriseId),
      client: devis.client,
      entrepriseId: devis.entrepriseId,
      lignes: devis.lignes,
      total: devis.total,
      statut: "emise",
      devisOrigine: devis.id,
      date: new Date().toISOString()
    };

    this.factures.push(facture);
    devis.statut = "converti";

    auditService.enregistrer("devis_converti_facture", "facturation", {
      devisId,
      factureId: facture.id
    });

    return facture;
  }
}

const workflowDevisService = new WorkflowDevisService();

class FactureRecurrenteService {
  constructor() {
    this.abonnements = [];
  }

  creerAbonnement(donnees) {
    const montant = Number(donnees.montant ?? 0);
    const frequence = donnees.frequence || "mensuel";
    const prochaineEcheance = donnees.prochaineEcheance || new Date().toISOString();
    if (!Number.isFinite(montant) || montant <= 0) throw new Error("Montant d’abonnement invalide.");
    if (!String(donnees.client || "").trim()) throw new Error("Client d’abonnement obligatoire.");
    if (!["mensuel", "trimestriel", "annuel"].includes(frequence)) throw new Error("Fréquence d’abonnement invalide.");
    if (!Number.isFinite(new Date(prochaineEcheance).getTime())) throw new Error("Date de prochaine échéance invalide.");
    const abonnement = {
      id: crypto.randomUUID(),
      client: String(donnees.client || "").trim(),
      entrepriseId: donnees.entrepriseId,
      montant,
      frequence,
      prochaineEcheance,
      actif: true
    };

    this.abonnements.push(abonnement);
    return abonnement;
  }

  genererFacturesDuJour() {
    const aujourdHui = new Date().toISOString().slice(0, 10);
    const factures = [];

    this.abonnements
      .filter((abonnement) => abonnement.actif)
      .filter((abonnement) => abonnement.prochaineEcheance.slice(0, 10) === aujourdHui)
      .forEach((abonnement) => {
        factures.push({
          id: crypto.randomUUID(),
          numero: numerotationService.genererNumero("facture", abonnement.entrepriseId),
          client: abonnement.client,
          montant: abonnement.montant,
          statut: "emise",
          date: aujourdHui
        });

        this.planifierProchaineEcheance(abonnement);
      });

    return factures;
  }

  planifierProchaineEcheance(abonnement) {
    const date = new Date(abonnement.prochaineEcheance);

    if (abonnement.frequence === "mensuel") {
      date.setMonth(date.getMonth() + 1);
    } else if (abonnement.frequence === "trimestriel") {
      date.setMonth(date.getMonth() + 3);
    } else if (abonnement.frequence === "annuel") {
      date.setFullYear(date.getFullYear() + 1);
    }

    abonnement.prochaineEcheance = date.toISOString();
  }
}

const factureRecurrenteService = new FactureRecurrenteService();

class ExportService {
  exporterCSV(donnees, nomFichier = "export.csv") {
    if (!donnees.length) {
      throw new Error("Aucune donnÃ©e Ã  exporter.");
    }

    const entetes = Object.keys(donnees[0]);
    const cellule = (valeur) => {
      let texte = String(valeur ?? "");
      if (/^[\s]*[=+@\-]/.test(texte)) texte = "'" + texte;
      return `"${texte.replace(/"/g, '""')}"`;
    };
    const lignes = donnees.map((objet) => entetes.map((entete) => cellule(objet[entete])).join(";"));
    const contenu = [entetes.map(cellule).join(";"), ...lignes].join("\n");
    const blob = new Blob(["\uFEFF" + contenu], {
      type: "text/csv;charset=utf-8;"
    });

    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(blob);
    lien.download = nomFichier;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1500);
  }

  async envoyerFactureParEmail() {
    throw new Error(
      "Envoi désactivé : aucun service e-mail compatible et sécurisé n'est configuré dans cette version."
    );
  }
}

const exportService = new ExportService();

/* ===== Source intégrée : Fichier 0005.js ===== */
// ============================================================
// FICHIER 0005 — DASHBOARD, GRAPHIQUES, TRÉSORERIE, RAPPORTS ET ANALYSES
// Application : Marketing Automatique
// ============================================================

class DashboardAvance {
  constructor(canvasId = "graphiqueVentes") {
    this.canvas = typeof document !== "undefined" ? document.getElementById(canvasId) : null;
  }

  filtrerParPeriode(donnees, mois) {
    const limite = new Date();
    limite.setMonth(limite.getMonth() - mois);

    return donnees.filter((element) => new Date(element.date) >= limite);
  }

  calculerSeries(donnees, mois) {
    const series = {};

    this.filtrerParPeriode(donnees, mois).forEach((element) => {
      const date = new Date(element.date);
      const cle = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      series[cle] = (series[cle] || 0) + Number(element.montant || 0);
    });

    return series;
  }

  dessinerGraphique(donnees, mois = 12) {
    if (!this.canvas) return;
    const serie = this.calculerSeries(donnees, mois);
    const maintenant = new Date(), cles = [];
    for (let i = mois - 1; i >= 0; i--) { const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - i, 1); cles.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")); }
    const valeurs = cles.map((c) => serie[c] || 0), maximum = Math.max(...valeurs, 0);
    const css = getComputedStyle(document.documentElement), couleur = (n, f) => css.getPropertyValue(n).trim() || f;
    const L = this.canvas.clientWidth || 320, H = 200, r = window.devicePixelRatio || 1;
    this.canvas.width = L * r; this.canvas.height = H * r; this.canvas.style.height = H + "px";
    const c = this.canvas.getContext("2d"); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, L, H);
    c.font = "11px sans-serif"; c.textAlign = "center";
    if (!maximum) { c.fillStyle = couleur("--mut", "#667"); c.fillText("Aucune vente à afficher pour le moment.", L / 2, H / 2); return; }
    const w = L / cles.length;
    valeurs.forEach((v, i) => {
      const h = (v / maximum) * (H - 44), x = i * w + w * 0.2;
      c.fillStyle = couleur("--ac", "#0d6b4f"); c.fillRect(x, H - 24 - h, w * 0.6, h);
      c.fillStyle = couleur("--mut", "#667"); c.fillText(cles[i].slice(5), i * w + w / 2, H - 8);
    });
  }

  afficherIndicateurs(factures, periode = 12) {
    const facturesFiltrees = this.filtrerParPeriode(factures, periode);
    const total = facturesFiltrees.reduce((somme, facture) => somme + (Number(facture.total) || 0), 0);

    return {
      nombreFactures: facturesFiltrees.length,
      chiffreAffaires: total,
      moyenne: facturesFiltrees.length ? total / facturesFiltrees.length : 0
    };
  }
}

const dashboardAvance = new DashboardAvance();

class TresorerieService {
  constructor() {
    this.encaissements = [];
    this.decaissements = [];
  }

  soldeActuel() {
    const entrees = this.encaissements.reduce((total, e) => total + e.montant, 0);
    const sorties = this.decaissements.reduce((total, d) => total + d.montant, 0);

    return entrees - sorties;
  }

  prevoir(jours) {
    const limite = new Date();
    limite.setDate(limite.getDate() + jours);

    const maintenant = Date.now();
    const entrees = this.encaissements
      .filter((e) => Number.isFinite(new Date(e.date).getTime()) && new Date(e.date).getTime() > maintenant && new Date(e.date) <= limite)
      .reduce((total, e) => total + (Number(e.montant) || 0), 0);

    const sorties = this.decaissements
      .filter((d) => Number.isFinite(new Date(d.date).getTime()) && new Date(d.date).getTime() > maintenant && new Date(d.date) <= limite)
      .reduce((total, d) => total + (Number(d.montant) || 0), 0);

    return {
      jours,
      soldePrevu: this.soldeActuel() + entrees - sorties
    };
  }

  previsionsCompletes() {
    return [30, 60, 90].map((jours) => this.prevoir(jours));
  }
}

const tresorerieService = new TresorerieService();

class AnalyseRentabilite {
  constructor() {
    this.ventes = [];
  }

  calculerMargeProduit(produit) {
    const marge = produit.prixVente - produit.prixAchat;
    const taux = produit.prixAchat ? (marge / produit.prixAchat) * 100 : 0;

    return { marge, taux };
  }

  calculerMargeClient(clientId) {
    const ventesClient = this.ventes.filter((vente) => vente.clientId === clientId);

    const chiffreAffaires = ventesClient.reduce((total, vente) => total + vente.montant, 0);
    const cout = ventesClient.reduce((total, vente) => total + vente.cout, 0);

    return {
      clientId,
      chiffreAffaires,
      marge: chiffreAffaires - cout,
      tauxMarge: chiffreAffaires ? ((chiffreAffaires - cout) / chiffreAffaires) * 100 : 0
    };
  }

  top10Clients() {
    const clients = [...new Set(this.ventes.map((vente) => vente.clientId))];

    return clients
      .map((clientId) => this.calculerMargeClient(clientId))
      .sort((a, b) => b.chiffreAffaires - a.chiffreAffaires)
      .slice(0, 10);
  }

  top10Produits() {
    const produits = {};

    this.ventes.forEach((vente) => {
      produits[vente.produitId] = (produits[vente.produitId] || 0) + vente.quantite;
    });

    return Object.entries(produits)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([produitId, quantite]) => ({ produitId, quantite }));
  }

  detecterStockMort(produits, jours = 90) {
    const limite = new Date();
    limite.setDate(limite.getDate() - jours);

    return produits.filter((produit) => {
      const dernierMouvement = this.ventes
        .filter((vente) => vente.produitId === produit.id)
        .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

      return !dernierMouvement || new Date(dernierMouvement.date) < limite;
    });
  }
}

const analyseRentabilite = new AnalyseRentabilite();

class RapportService {
  constructor() {
    this.rapports = [];
  }

  genererRapportVentes(factures, periode) {
    const facturesFiltrees = factures.filter((facture) => {
      const date = new Date(facture.date);
      return date >= new Date(periode.debut) && date <= new Date(periode.fin);
    });

    const rapport = {
      id: crypto.randomUUID(),
      type: "ventes",
      periode,
      nombreFactures: facturesFiltrees.length,
      totalVentes: facturesFiltrees.reduce((total, facture) => total + facture.total, 0),
      dateGeneration: new Date().toISOString()
    };

    this.rapports.push(rapport);
    return rapport;
  }

  exporterJSON(donnees, nomFichier = "donnees.json") {
    const blob = new Blob([JSON.stringify(donnees, null, 2)], {
      type: "application/json"
    });

    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(blob);
    lien.download = nomFichier;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1500);
  }
}

const rapportService = new RapportService();

/* ===== Source intégrée : Fichier 0006.js ===== */
// ============================================================
// FICHIER 0006 — MARKETING AUTOMATIQUE, NOTIFICATIONS, SCAN, ONBOARDING ET LANGUES
// Application : Marketing Automatique
// ============================================================

class MarketingService {
  constructor() {
    this.campagnes = [];
    this.segments = [];
    this.consentements = [];
  }

  // Snapshot JSON/gzip is not an authority for marketing consent.
  // Until this browser client calls the dedicated server RPC, fail closed.
  enregistrerConsentement() {
    throw new Error("Enregistrement indisponible dans le client web : utilisez le module natif connecté à la table sécurisée Supabase. Aucun consentement local ne sera considéré comme autorisation d’envoi.");
  }

  aConsentement() {
    return false;
  }

  ciblesAutorisees(campagneId, clients = []) {
    const campagne = this.campagnes.find((item) => item.id === campagneId);
    if (!campagne) throw new Error("Campagne introuvable.");
    const canal = String(campagne.canal || "").toLowerCase();
    if (!["email", "sms", "whatsapp"].includes(canal)) throw new Error("Canal de campagne invalide.");
    return clients.filter((client) => {
      const id = String(client.id || "");
      const destination = canal === "email"
        ? String(client.email || "").trim()
        : String(client.telephone || client.contact || "").trim();
      const destinationValide = canal === "email"
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)
        : destination.replace(/\D/g, "").length >= 9;
      return !!id && destinationValide && this.aConsentement(id, canal);
    });
  }

  // RFM calculé exclusivement depuis les factures canoniques du cœur V55.
  // Une facture brouillon/annulée n'est pas un achat. La méthode ne modifie aucune donnée.
  calculerRFM(clients = [], factures = [], dateReference = new Date()) {
    if (!Array.isArray(clients) || !Array.isArray(factures)) {
      throw new TypeError("Les clients et factures doivent être des tableaux.");
    }
    const reference = dateReference instanceof Date ? dateReference : new Date(dateReference);
    if (!Number.isFinite(reference.getTime())) throw new TypeError("Date de référence invalide.");
    const parClient = new Map();
    const exclus = /^(brouillon|draft|annulee|annulée|cancelled|canceled|void|supprimee|supprimée)$/i;
    for (const facture of factures) {
      const clientId = String(facture.clientId || facture.customer_id || "");
      const statut = String(facture.status || facture.statut || "").trim();
      const date = new Date(facture.date || facture.createdAt || facture.created_at || facture.sold_at || "");
      const brut = Number(facture.total);
      const avoir = Number(facture.avoir || facture.creditNote || 0);
      const montant = Math.max(0, (Number.isFinite(brut) ? brut : 0) - (Number.isFinite(avoir) ? avoir : 0));
      if (!clientId || exclus.test(statut) || !Number.isFinite(date.getTime()) || montant <= 0) continue;
      const item = parClient.get(clientId) || { clientId, derniere: 0, frequence: 0, montant: 0 };
      item.derniere = Math.max(item.derniere, date.getTime());
      item.frequence += 1;
      item.montant += montant;
      parClient.set(clientId, item);
    }
    const clientsParId = new Map(clients.map((client) => [String(client.id || ""), client]));
    const lignes = [...parClient.values()].map((item) => ({
      ...item,
      recenceJours: Math.max(0, Math.floor((reference.getTime() - item.derniere) / 86400000))
    }));
    const score = (value, values, inverse = false) => {
      if (!values.length) return 3;
      let min = values[0], max = values[0];
      for (const current of values) {
        if (current < min) min = current;
        if (current > max) max = current;
      }
      if (min === max) return 3;
      const position = Math.max(0, Math.min(1, (value - min) / (max - min)));
      const normalisee = inverse ? 1 - position : position;
      return Math.max(1, Math.min(5, Math.round(1 + normalisee * 4)));
    };
    const recences = lignes.map((x) => x.recenceJours);
    const frequences = lignes.map((x) => x.frequence);
    const montants = lignes.map((x) => x.montant);
    return lignes.map((x) => {
      const client = clientsParId.get(x.clientId);
      const R = score(x.recenceJours, recences, true);
      const F = score(x.frequence, frequences);
      const M = score(x.montant, montants);
      const segment = R >= 4 && F >= 4 ? "Champions"
        : F >= 4 ? (R >= 3 ? "Fidèles" : "À risque")
        : x.frequence === 1 && x.recenceJours <= 30 ? "Nouveaux"
        : R >= 4 ? "Prometteurs"
        : R === 3 ? "À réveiller"
        : F >= 2 ? "À risque" : "Perdus";
      return {
        clientId: x.clientId,
        client: String(client?.name || client?.nom || "Client"),
        recenceJours: x.recenceJours,
        frequence: x.frequence,
        montant: Math.round(x.montant * 100) / 100,
        R, F, M, segment
      };
    }).sort((a, b) => (b.R + b.F + b.M) - (a.R + a.F + a.M));
  }


  creerSegment(nom, conditions = []) {
    const segment = {
      id: crypto.randomUUID(),
      nom: this.nettoyer(nom),
      conditions,
      creeLe: new Date().toISOString()
    };

    this.segments.push(segment);
    auditService.enregistrer("creation_segment", "marketing", {
      segmentId: segment.id
    });

    return segment;
  }

  filtrerClients(clients, segment) {
    return clients.filter((client) =>
      segment.conditions.every((condition) => {
        const valeur = client[condition.champ];

        if (condition.operateur === "egal") {
          return valeur === condition.valeur;
        }

        if (condition.operateur === "contient") {
          return String(valeur || "")
            .toLowerCase()
            .includes(String(condition.valeur).toLowerCase());
        }

        return false;
      })
    );
  }

  creerCampagne(donnees) {
    if (!security.aPermission("marketing.send")) {
      throw new Error("Permission refusée.");
    }
    const canal = String(donnees.canal || "email").toLowerCase();
    if (!["email", "sms", "whatsapp"].includes(canal)) {
      throw new Error("Canal de campagne invalide.");
    }

    const campagne = {
      id: crypto.randomUUID(),
      nom: this.nettoyer(donnees.nom),
      canal,
      segmentId: donnees.segmentId,
      objet: this.nettoyer(donnees.objet),
      message: this.nettoyer(donnees.message),
      statut: "brouillon",
      statistiques: {
        envois: 0,
        ouvertures: 0,
        clics: 0,
        reponses: 0
      }
    };

    this.campagnes.push(campagne);
    auditService.enregistrer("creation_campagne", "marketing", {
      campagneId: campagne.id
    });

    return campagne;
  }

  envoyerCampagne(campagneId, clients) {
    const campagne = this.campagnes.find((item) => item.id === campagneId);

    if (!campagne) {
      throw new Error("Campagne introuvable.");
    }

    throw new Error(
      "Envoi non effectué : aucun fournisseur e-mail/SMS validé n'est configuré. " +
      "La campagne reste en brouillon et aucun destinataire n'est marqué comme contacté."
    );
  }

  calculerPerformance(campagneId) {
    const campagne = this.campagnes.find((item) => item.id === campagneId);

    if (!campagne) {
      throw new Error("Campagne introuvable.");
    }

    const envois = Number(campagne.statistiques.envois) || 0;
    if (envois <= 0) return { tauxOuverture: 0, tauxClic: 0, tauxReponse: 0 };
    return {
      tauxOuverture: (Number(campagne.statistiques.ouvertures) || 0) / envois * 100,
      tauxClic: (Number(campagne.statistiques.clics) || 0) / envois * 100,
      tauxReponse: (Number(campagne.statistiques.reponses) || 0) / envois * 100
    };
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const marketingService = new MarketingService();

class NotificationService {
  constructor() {
    this.notifications = [];
    this.abonnes = [];
  }

  creerNotification(donnees) {
    const notification = {
      id: crypto.randomUUID(),
      titre: this.nettoyer(donnees.titre),
      message: this.nettoyer(donnees.message),
      type: donnees.type || "information",
      gravite: donnees.gravite || "normale",
      lue: false,
      date: new Date().toISOString()
    };

    this.notifications.unshift(notification);
    this.abonnes.forEach((fonction) => fonction(notification));

    return notification;
  }

  marquerCommeLue(id) {
    const notification = this.notifications.find((item) => item.id === id);

    if (notification) {
      notification.lue = true;
    }

    return notification;
  }

  obtenirNonLues() {
    return this.notifications.filter((notification) => !notification.lue);
  }

  sAbonner(fonction) {
    this.abonnes.push(fonction);
  }

  nettoyer(valeur) {
    return String(valeur || "").trim().replace(/[<>]/g, "");
  }
}

const notificationService = new NotificationService();

class ScanCodeBarres {
  constructor(elementVideoId = "videoScan") {
    this.video = typeof document !== "undefined" ? document.getElementById(elementVideoId) : null;
    this.stream = null;
  }

  async demarrer() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Caméra non disponible.");
    }

    if (!this.video) throw new Error("Élément vidéo introuvable.");
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" }
    });

    this.video.srcObject = this.stream;
    try {
      await this.video.play();
    } catch (erreur) {
      this.arreter();
      throw erreur;
    }
  }

  arreter() {
    this.stream?.getTracks().forEach((piste) => piste.stop());
    this.stream = null;
  }

  async capturerCode() {
    if (!this.video) return null;

    const canvas = document.createElement("canvas");
    const contexte = canvas.getContext("2d");

    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;
    contexte.drawImage(this.video, 0, 0);

    if (!window.BarcodeDetector) {
      return null;
    }

    const detecteur = new window.BarcodeDetector();
    const codes = await detecteur.detect(canvas);

    return codes[0]?.rawValue || null;
  }
}

const scanCodeBarres = new ScanCodeBarres();

class OnboardingService {
  constructor() {
    this.etapes = [
      { titre: "Bienvenue", texte: "Créez votre entreprise et configurez vos informations." },
      { titre: "Clients", texte: "Ajoutez vos premiers clients et prospects." },
      { titre: "Produits", texte: "Créez vos produits, services et prix de vente." },
      { titre: "Marketing", texte: "Lancez votre première campagne automatique." }
    ];

    this.etapeActuelle = 0;
  }

  demarrer(conteneurId = "onboarding") {
    const conteneur = document.getElementById(conteneurId);

    if (!conteneur) return;

    this.conteneur = conteneur;
    this.afficherEtape();
  }

  afficherEtape() {
    const etape = this.etapes[this.etapeActuelle];

    this.conteneur.innerHTML = `
      <div class="onboarding">
        <h3>${etape.titre}</h3>
        <p>${etape.texte}</p>

        <p>Étape ${this.etapeActuelle + 1} / ${this.etapes.length}</p>

        <button type="button" id="boutonSuivant">
          ${this.etapeActuelle === this.etapes.length - 1 ? "Terminer" : "Suivant"}
        </button>
      </div>
    `;

    document.getElementById("boutonSuivant").addEventListener("click", () => {
      if (this.etapeActuelle < this.etapes.length - 1) {
        this.etapeActuelle++;
        this.afficherEtape();
      } else {
        this.termine = true;
        this.conteneur.innerHTML = "";
      }
    });
  }
}

const onboardingService = new OnboardingService();

const LANGUES = {
  fr: {
    dashboard: "Tableau de bord",
    factures: "Factures",
    clients: "Clients",
    produits: "Produits",
    marketing: "Marketing",
    parametres: "Paramètres",
    compte_preferences: "Compte & préférences",
    entreprises_synchronisation: "Entreprises & synchronisation",
    modele_facture: "Modèle de facture"
  },

  mg: {
    dashboard: "Tabilao fanaraha-maso",
    factures: "Faktora",
    clients: "Mpanjifa",
    produits: "Entana",
    marketing: "Fampiroboroboana",
    parametres: "Fandrindrana",
    compte_preferences: "Kaonty & safidy",
    entreprises_synchronisation: "Orinasa & fanampiana",
    modele_facture: "Endrika faktora"
  },

  en: {
    dashboard: "Dashboard",
    factures: "Invoices",
    clients: "Customers",
    produits: "Products",
    marketing: "Marketing",
    parametres: "Settings",
    compte_preferences: "Account & preferences",
    entreprises_synchronisation: "Companies & synchronization",
    modele_facture: "Invoice template"
  }
};

class MultiLangueService {
  constructor(langue = "fr") {
    this.langue = LANGUES[langue] ? langue : "fr";
  }

  changerLangue(langue) {
    if (!LANGUES[langue]) {
      throw new Error("Langue non disponible.");
    }

    this.langue = langue;
  }

  traduire(cle) {
    return LANGUES[this.langue]?.[cle] || LANGUES.fr[cle] || cle;
  }
}

const langueService = new MultiLangueService();

/* ===== Pont V55.4 ===== */
/* V55.5 — adaptateur unique vers l'état central V55 et le snapshot Supabase.
 * Les données complémentaires sont stockées dans S.modulesV553, jamais dans un second store.
 * Les référentiels clients/produits/factures du cœur restent les seuls référentiels maîtres.
 */
const api = window.__MA_V553_API;
const COLLECTIONS = [
  'ecritures','auditJournal','prospects','mouvementsStock','commandesReappro','devis','abonnements',
  'encaissements','decaissements','rapports','campagnes','segments','notifications',
  'onboarding','langue','documentsNumerotes','consentementsMarketing'
];
const emptyState = () => Object.fromEntries(COLLECTIONS.map(k => [k, []]));
function state() {
  if (!api || !api.ready()) throw new Error('Application principale verrouillée ou non initialisée.');
  const root = api.state();
  if (!root.modulesV553 || typeof root.modulesV553 !== 'object') root.modulesV553 = emptyState();
  if (!root.modulesV553.numerotationCompteurs || typeof root.modulesV553.numerotationCompteurs !== 'object') root.modulesV553.numerotationCompteurs = {};
  for (const key of COLLECTIONS) if (!Array.isArray(root.modulesV553[key])) root.modulesV553[key] = [];
  return root.modulesV553;
}
function bindArray(object, property, collection) {
  Object.defineProperty(object, property, {
    configurable: true, enumerable: true,
    get() { return state()[collection]; },
    set(value) { if (!Array.isArray(value)) throw new TypeError(`${property} doit être un tableau.`); state()[collection] = value; }
  });
}
function bindObject(object, property, collection) {
  Object.defineProperty(object, property, {
    configurable: true, enumerable: true,
    get() { return state()[collection]; },
    set(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${property} invalide.`); state()[collection] = value; }
  });
}
function persist() { api.save(); }
function guardOwner(method) { const original=method; return function(...args){ if(!api.isOwner()) throw new Error('Action réservée au propriétaire de l’espace.'); return original.apply(this,args); }; }
function afterPersist(object, names) {
  for (const name of names) {
    const original = object[name]; if (typeof original !== 'function') continue;
    object[name] = function (...args) {
      const result = original.apply(this, args);
      if (result && typeof result.then === 'function') return result.then(value => { persist(); return value; });
      persist(); return result;
    };
  }
}
function readOnly(message) { return function () { throw new Error(message); }; }

if (!api) throw new Error('Pont V55.3 absent : l’entrée principale n’a pas exposé son adaptateur.');
let booted = false;
function boot(){
  if(booted || !api.ready()){ if(!api.ready())console.info('[V55.5] En attente du déverrouillage de l’application principale.'); return; }
  booted = true;
  state();
  // Les listes de données nouvelles sont toutes des vues directes de l'état central.
  bindArray(ecritureService, 'ecritures', 'ecritures');
  bindArray(auditService, 'journal', 'auditJournal');
  bindArray(clientService, 'prospects', 'prospects');
  bindArray(produitService, 'mouvements', 'mouvementsStock');
  bindArray(reapprovisionnementService, 'commandes', 'commandesReappro');
  bindArray(workflowDevisService, 'devis', 'devis');
  bindArray(factureRecurrenteService, 'abonnements', 'abonnements');
  bindArray(tresorerieService, 'encaissements', 'encaissements');
  bindArray(tresorerieService, 'decaissements', 'decaissements');
  Object.defineProperty(analyseRentabilite, 'ventes', { configurable:true, get(){ return (api.state().products||[]).flatMap(p=>{ const buys=p.buys||[]; const q=buys.reduce((a,b)=>a+(Number(b.qty)||0),0); const cost=q?buys.reduce((a,b)=>a+(Number(b.qty)||0)*(Number(b.pu)||0)+(Number(b.transport)||0)+(Number(b.fees)||0),0)/q:0; return (p.sales||[]).map(s=>({clientId:s.clientId||'',produitId:p.id,quantite:Number(s.qty)||0,montant:(Number(s.qty)||0)*(Number(s.pu)||0)+(Number(s.fees)||0),cout:(Number(s.qty)||0)*cost,date:s.date||new Date(0).toISOString()})); }); }, set(_){} });  bindArray(rapportService, 'rapports', 'rapports');
  bindArray(marketingService, 'campagnes', 'campagnes');
  bindArray(marketingService, 'segments', 'segments');
  // Legacy snapshot consent fields are display-only and never authorize delivery.
  marketingService.consentements = [];
  marketingService.calculerRFMDepuisApplication = function () {
    const core = api.state();
    return marketingService.calculerRFM(core.clients || [], core.invoices || []);
  };
  bindArray(notificationService, 'notifications', 'notifications');
  Object.defineProperty(onboardingService, 'etapeActuelle', { configurable:true, get(){ return Number(state().onboarding[0]?.etape)||0; }, set(value){ state().onboarding[0]={...(state().onboarding[0]||{}),etape:Math.max(0,Number(value)||0)}; persist(); } });
  Object.defineProperty(onboardingService, 'termine', { configurable:true, get(){ return !!state().onboarding[0]?.termine; }, set(value){ state().onboarding[0]={...(state().onboarding[0]||{}),termine:!!value}; persist(); } });
  bindArray(numerotationService, 'documents', 'documentsNumerotes');
  bindObject(numerotationService, 'compteurs', 'numerotationCompteurs');

  // L'audit continue sa chaîne depuis le dernier événement réellement persisté.
  Object.defineProperty(auditService, 'dernierHash', { configurable:true, get(){ const a=state().auditJournal; return a.length ? a[a.length-1].hash : 'GENESIS'; }, set(_){} });
  auditService.fileEcritures = Promise.resolve();

  // Référentiels du cœur exposés en lecture seule : pas de deuxième CRM/catalogue/facturation.
  Object.defineProperty(clientService, 'clients', { configurable:true, get(){ return api.state().clients.map(c => ({ id:c.id, nom:c.name, email:c.email||'', telephone:c.contact||'', entrepriseId:null, statut:'actif', tags:[], historique:[] })); }, set(_){} });
  Object.defineProperty(produitService, 'produits', { configurable:true, get(){ return api.state().products.map(p => { const buys=p.buys||[],qty=buys.reduce((a,b)=>a+(Number(b.qty)||0),0),cost=qty?buys.reduce((a,b)=>a+(Number(b.qty)||0)*(Number(b.pu)||0)+(Number(b.transport)||0)+(Number(b.fees)||0),0)/qty:0; return { id:p.id, reference:p.barcode||p.id, nom:p.name, name:p.name, prixVente:Number(p.prices?.[0]?.[0])||0, prixAchat:cost, stock:Number(p.stock)||0, stockMinimum:Number(p.minStock)||0, stockCible:0, actif:true }; }); }, set(_){} });
  Object.defineProperty(entrepriseService, 'entreprises', { configurable:true, get(){ const t=api.tenant(); return t ? [{id:t.id,nom:t.name,nif:api.state().inv?.nif||'',stat:api.state().inv?.stat||'',adresse:api.state().inv?.addr||'',devise:api.state().dev||'MGA',active:true}] : []; }, set(_){} });
  Object.defineProperty(entrepriseService, 'entrepriseActive', { configurable:true, get(){ return this.entreprises[0]||null; }, set(_){} });

  // Les écritures, mouvements de stock, trésorerie, campagnes et rapports se sauvegardent dans S.
  ecritureService.creerEcriture = guardOwner(ecritureService.creerEcriture);
  ecritureService.annulerEcriture = guardOwner(ecritureService.annulerEcriture);
  afterPersist(ecritureService, ['creerEcriture','validerEcriture','annulerEcriture']);
  reapprovisionnementService.creerCommandeAutomatique = guardOwner(reapprovisionnementService.creerCommandeAutomatique);
  clientService.creerProspect = guardOwner(clientService.creerProspect);
  workflowDevisService.creerDevis = guardOwner(workflowDevisService.creerDevis);
  workflowDevisService.validerDevis = guardOwner(workflowDevisService.validerDevis);
  factureRecurrenteService.creerAbonnement = guardOwner(factureRecurrenteService.creerAbonnement);
  notificationService.creerNotification = guardOwner(notificationService.creerNotification);
  afterPersist(reapprovisionnementService, ['creerCommandeAutomatique']);
  afterPersist(clientService, ['creerProspect']);
  afterPersist(workflowDevisService, ['creerDevis','validerDevis']);
  afterPersist(factureRecurrenteService, ['creerAbonnement']);
  afterPersist(marketingService, ['creerSegment','creerCampagne']);
  afterPersist(notificationService, ['creerNotification','marquerCommeLue']);
  afterPersist(rapportService, ['genererRapportVentes']);

  // Mouvements de stock appliqués au vrai produit V55 (et non à une copie prototype).
  produitService.mouvementStock = function (produitId, mouvement) {
    if(!api.isOwner()) throw new Error('Action réservée au propriétaire de l’espace.');
    const p = api.state().products.find(x => String(x.id) === String(produitId));
    if (!p) throw new Error('Produit principal introuvable.');
    const qty = Number(mouvement?.quantite);
    if (!['entree','sortie'].includes(mouvement?.type) || !Number.isFinite(qty) || qty <= 0) throw new Error('Mouvement de stock invalide.');
    const current = Number(p.stock)||0;
    if (mouvement.type === 'sortie' && current < qty) throw new Error('Stock insuffisant.');
    p.stock = current + (mouvement.type === 'entree' ? qty : -qty);
    const entry = { id:crypto.randomUUID(), produitId:p.id, type:mouvement.type, quantite:qty, date:new Date().toISOString(), source:'module-v55.3' };
    state().mouvementsStock.push(entry); persist(); return p;
  };
  produitService.creerProduit = readOnly('Créez le produit dans le catalogue principal V55 pour conserver ses lots, prix, ventes et coûts.');
  clientService.creerClient = readOnly('Créez le client dans le CRM principal V55 afin de conserver un référentiel unique.');
  clientService.convertirProspect = readOnly('La conversion automatique est suspendue pour éviter de créer un doublon CRM. Créez/associez le client dans le CRM principal.');
  entrepriseService.creerEntreprise = readOnly('Créez une entreprise depuis le gestionnaire multi-entreprises V55.');
  facturationService.creerDocument = readOnly('Les factures et avoirs doivent être créés dans la facturation principale V55.');
  facturationService.validerDocument = readOnly('La validation de facture doit passer par le flux principal V55.');
  workflowDevisService.convertirEnFacture = async (devisId) => api.convertQuote(devisId);
  factureRecurrenteService.genererFacturesDuJour = readOnly('La génération automatique de factures est suspendue : elle doit utiliser la numérotation serveur atomique V55.');

  // Autorisations héritées dynamiquement du propriétaire V55; aucune session prototype ni aucun jeton parallèle.
  Object.defineProperty(security, 'session', { configurable:true, get(){ return api.isOwner() ? { user:{id:api.userId()||'owner',role:'owner'}, expiresAt:Date.now()+3600000, permissions:['company.manage','writes.view','writes.create','writes.edit','writes.validate','writes.delete','data.export','marketing.send','audit.view'] } : null; }, set(_){} });
  security.login = readOnly('Connectez-vous avec Supabase Auth dans l’application principale.');
  security.logout = () => {};
  numerotationService.creerDocument = readOnly('La création de facture doit passer par la facturation principale V55.');
  numerotationService.genererNumero = (type, entrepriseId, annee=new Date().getFullYear()) => { if(String(type).toLowerCase()!=='devis')throw new Error('La numérotation des factures est réservée au serveur V55.'); return `DEV-${annee}-${crypto.randomUUID().slice(0,8).toUpperCase()}`; };

  // Trésorerie : méthodes validées; les mouvements sont conservés dans le snapshot partagé.
  const addCashFlow=(collection,entry)=>{ if(!api.isOwner())throw new Error('Action réservée au propriétaire de l’espace.'); const amount=Number(entry?.montant); const date=new Date(entry?.date||Date.now()); if(!Number.isFinite(amount)||amount<0||!Number.isFinite(date.getTime()))throw new Error('Montant ou date de trésorerie invalide.'); const row={id:crypto.randomUUID(),montant:amount,date:date.toISOString(),libelle:String(entry?.libelle||'').slice(0,160),source:'module-v55.3'}; state()[collection].push(row); persist(); return row; };
  tresorerieService.ajouterEncaissement=entry=>addCashFlow('encaissements',entry);
  tresorerieService.ajouterDecaissement=entry=>addCashFlow('decaissements',entry);
  // Les préférences de langue et l'onboarding sont conservés dans le même snapshot.
  Object.defineProperty(langueService, 'langue', { configurable:true, get(){ return state().langue[0]?.value || 'fr'; }, set(value){ state().langue=[{value:String(value||'fr')}]; persist(); } });

  // Synchronisation de la chaîne d'audit après chaque entrée (y compris les entrées créées indirectement).
  const auditOriginal = auditService.enregistrer.bind(auditService);
  auditService.enregistrer = (...args) => auditOriginal(...args).then(entry => { persist(); return entry; });

  window.MarketingAutomatiqueModules = Object.freeze({
    version:'55.5',
    etat:() => JSON.parse(JSON.stringify(state())),
    clients:() => api.state().clients.map(c => ({id:c.id,nom:c.name,telephone:c.contact||''})),
    produits:() => api.state().products.map(p => ({id:p.id,nom:p.name,stock:Number(p.stock)||0,stockMinimum:Number(p.minStock)||0})),
    factures:() => api.state().invoices.map(i => ({id:i.id,numero:i.no,client:i.clientName,total:i.total,restant:api.invoiceRemaining(i)})),
    services:{APP_CONFIG,PERMISSIONS,USER_ROLES,security,ChiffrementService,TOTPService,ecritureService,entrepriseService,clientService,produitService,reapprovisionnementService,numerotationService,facturationService,workflowDevisService,factureRecurrenteService,exportService,dashboardAvance,tresorerieService,analyseRentabilite,rapportService,marketingService,notificationService,scanCodeBarres,onboardingService,langueService,rechercheGlobale,auditService},
    verifierAudit:() => auditService.verifierIntegrite()
  });

  api.addHomeCard(() => {
    const x=state(), products=api.state().products||[], clients=api.state().clients||[], invoices=api.state().invoices||[];
    const rfm=marketingService.calculerRFMDepuisApplication();
    const rfmCounts=rfm.reduce((acc,item)=>{acc[item.segment]=(acc[item.segment]||0)+1;return acc;},{});
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const kpi=(n,l)=>`<div class="kpi"><span>${l}</span><b>${n}</b></div>`;
    const recent=(items,label,field)=>items.slice(-4).reverse().map(item=>`<div class="srow"><div class="sl"><b>${esc(item[field]||label)}</b><small>${esc(item.statut||item.email||item.message||item.client||item.date||'')}</small></div>${label==='Notification'&&!item.lue?`<div class="sr"><button class="btn s" type="button" data-v553-read="${esc(item.id)}">Marquer lue</button></div>`:''}</div>`).join('')||'<p class="hint">Aucun élément.</p>';
    const owner=!!api.isOwner();
    return `<section class="card" id="ma-v553-modules"><h2>Outils complémentaires</h2><p class="sub">Les données complémentaires sont enregistrées dans le même espace et le même instantané que l’application principale.</p>
      <div id="ma-v553-settings" class="actions">
        ${owner?'<button class="btn s" type="button" data-v553="prospect">+ Prospect</button><button class="btn s" type="button" data-v553="devis">+ Devis</button><button class="btn s" type="button" data-v553="ecriture">+ Écriture</button><button class="btn s" type="button" data-v553="stock">Stock</button><button class="btn s" type="button" data-v553="cash-in">Encaissement</button><button class="btn s" type="button" data-v553="cash-out">Décaissement</button><button class="btn s" type="button" data-v553="campagne">Campagne</button><button class="btn s" type="button" data-v553="consent">Consentement</button><button class="btn s" type="button" data-v553="reappro">Réappro</button><button class="btn s" type="button" data-v553="abonnement">Abonnement</button><button class="btn s" type="button" data-v553="notification">Notification</button>':''}
        <button class="btn s" type="button" data-v553="rapport">Rapport</button><button class="btn s" type="button" data-v553="scan">Scanner</button><button class="btn s" type="button" data-v553="onboarding">Guide</button><button class="btn s" type="button" data-v553="audit">Audit</button>
      </div>
      <div class="actions"><input id="ma-v553-search" type="search" placeholder="Recherche clients, produits, factures, prospects…"><div id="ma-v553-search-results" class="hint" aria-live="polite"></div></div>
      <div class="kpis">${kpi(x.ecritures.length,'Écritures')}${kpi(x.prospects.length,'Prospects')}${kpi(x.devis.length,'Devis')}${kpi(x.campagnes.length,'Campagnes')}${kpi(x.notifications.filter(n=>!n.lue).length,'Alertes non lues')}${kpi(x.mouvementsStock.length,'Mouvements stock')}</div>
      <div class="kpis">${kpi(products.length,'Produits principaux')}${kpi(clients.length,'Clients principaux')}${kpi(invoices.length,'Factures principales')}${kpi(x.abonnements.length,'Abonnements')}${kpi(x.rapports.length,'Rapports')}${kpi(x.commandesReappro.length,'Réapprovisionnements')}</div>
      <details><summary>Segmentation RFM des clients</summary><p class="hint">Analyse calculée à partir des factures du cœur de l’application. Les brouillons et factures annulées sont exclus. Aucun message n’est envoyé.</p><div class="kpis">${Object.entries(rfmCounts).map(([nom,n])=>kpi(n,nom)).join('')||'<p class="hint">Pas encore assez de factures clients pour établir les segments.</p>'}</div></details>
      <details><summary>Prospects récents</summary>${recent(x.prospects,'Prospect','nom')}</details><details><summary>Devis récents</summary>${recent(x.devis,'Devis','numero')}${owner?x.devis.slice(-10).reverse().filter(q=>q.statut!=='converti').map(q=>`<div class="srow"><div class="sl"><b>${esc(q.numero||'Devis')}</b><small>${esc(q.client||'Client')} · ${Number(q.total||0).toLocaleString('fr-FR')} Ar · ${esc(q.statut||'brouillon')}</small></div><div class="sr"><button class="btn s" type="button" data-v553-convert="${esc(q.id)}">Convertir en facture</button></div></div>`).join(''):''}</details><details><summary>Campagnes</summary>${recent(x.campagnes,'Campagne','nom')}</details><details><summary>Consentements marketing</summary>${x.consentementsMarketing.slice(-8).reverse().map(c=>`<div class="srow"><div class="sl"><b>${esc(c.clientId)} · ${esc(c.canal)}</b><small>${c.accord?'Autorisé':'Refusé'} · ${esc(c.date)}</small></div></div>`).join('')||'<p class="hint">Aucun consentement enregistré. Par défaut, aucun envoi n’est autorisé.</p>'}</details><details><summary>Notifications</summary>${recent(x.notifications,'Notification','titre')}</details><details><summary>Abonnements</summary>${recent(x.abonnements,'Abonnement','client')}</details>
      <div class="actions"><span class="hint">Solde complémentaire : ${Number(tresorerieService.soldeActuel()||0).toLocaleString('fr-FR')} Ar</span></div>
      <div id="ecrituresContainer"></div><canvas id="ma-v553-graphique" width="800" height="220" style="width:100%;max-height:220px"></canvas><video id="ma-v553-video" playsinline muted style="display:none;width:100%;max-height:240px;background:#111;border-radius:10px"></video>
      <p class="hint">Vos clients, produits et factures restent les mêmes partout dans le logiciel. La conversion d’un devis en facture, les abonnements et les envois d’e-mails ou de SMS demandent une connexion sécurisée et ne se font jamais sans votre accord.</p><p class="hint" id="ma-v553-status" aria-live="polite"></p>
    </section>`;
  });
  function initializePanelUI(){
    try {
      const settings=document.getElementById('ma-v553-settings');if(settings)new FixedSettingsBar('ma-v553-settings');
      const ledgerRoot=document.getElementById('ecrituresContainer');if(ledgerRoot){const ledgerUI=new EcrituresUI('ecrituresContainer');ledgerUI.render(state().ecritures);}
      dashboardAvance.canvas=document.getElementById('ma-v553-graphique');
      const nextVideo=document.getElementById('ma-v553-video');if(scanCodeBarres.stream&&scanCodeBarres.video!==nextVideo)scanCodeBarres.arreter();scanCodeBarres.video=nextVideo;
      const language=document.getElementById('ma-v553-lang'); if(language){language.value=langueService.langue;language.addEventListener('change',()=>langueService.changerLangue(language.value));}
      const search=document.getElementById('ma-v553-search'),results=document.getElementById('ma-v553-search-results');if(search&&results)search.addEventListener('input',()=>{const q=search.value.trim();if(!q){results.textContent='';return;}const sources=[{type:'client',elements:api.state().clients||[]},{type:'produit',elements:api.state().products||[]},{type:'facture',elements:api.state().invoices||[]},{type:'prospect',elements:state().prospects},{type:'écriture',elements:state().ecritures}];const found=rechercheGlobale.rechercher(q,sources).slice(0,12);results.textContent=found.map(r=>r.type+' : '+String(r.element.name||r.element.clientName||r.element.libelle||r.element.nom||r.element.no||r.element.id||'')).join(' · ')||'Aucun résultat.';});
      const invoices=api.state().invoices||[];dashboardAvance.dessinerGraphique(invoices.map(iv=>({date:iv.date,montant:Number(iv.total)||0})),12);
    } catch(e) { console.warn('[V55.5] Initialisation UI secondaire:',e); }
  }
  window.addEventListener('ma:rendered',initializePanelUI);
  api.render();
  document.addEventListener('click', async ev => {
    const convertButton=ev.target.closest?.('[data-v553-convert]');
    if(convertButton){if(convertButton.disabled)return;convertButton.disabled=true;const old=convertButton.textContent;convertButton.textContent='Vérification…';try{const invoice=await api.convertQuote(convertButton.dataset.v553Convert);api.render();api.notify?.('Devis converti : facture '+String(invoice?.no||'créée')+'.');}catch(e){convertButton.disabled=false;convertButton.textContent=old;api.notify?.(String(e&&e.message||e));}return;}
    const readButton=ev.target.closest?.('[data-v553-read]');if(readButton){try{notificationService.marquerCommeLue(readButton.dataset.v553Read);api.render();api.notify?.('Notification marquée comme lue.');}catch(e){api.notify?.(e.message);}return;}
    const b=ev.target.closest?.('[data-v553]'); if(!b)return;
    const status=document.getElementById('ma-v553-status');
    const say=msg=>{if(status)status.textContent=msg;api.notify?.(msg);};
    const ask=(label,def='')=>window.prompt(label,def);
    const amount=label=>{const raw=ask(label,'0');if(raw===null)return null;const n=Number(String(raw).replace(',','.'));if(!Number.isFinite(n)||n<0)throw new Error('Montant invalide.');return n;};
    try {
      const action=b.dataset.v553;
      if(action==='prospect'){
        const nom=ask('Nom du prospect :');if(!nom)return;const email=ask('E-mail (facultatif) :','')||'';
        clientService.creerProspect({nom,email});say('Prospect enregistré dans l’espace actif.');
      } else if(action==='ecriture'){
        const libelle=ask('Libellé de l’écriture :');if(!libelle)return;const total=amount('Montant équilibré en Ariary :');if(total===null)return;
        ecritureService.creerEcriture({libelle,devise:'MGA',lignes:[{compte:'Débit',debit:total,credit:0},{compte:'Crédit',debit:0,credit:total}]});say('Écriture équilibrée enregistrée en brouillon.');
      } else if(action==='stock'){
        const list=api.state().products||[];if(!list.length)throw new Error('Aucun produit dans le catalogue principal.');
        const choice=ask('ID produit :\n'+list.map(p=>`${p.id} — ${p.name}`).join('\n'));if(!choice)return;
        const type=ask('Type de mouvement : entree ou sortie','entree');if(!type)return;const qty=amount('Quantité :');if(qty===null)return;
        produitService.mouvementStock(choice.trim(),{type:type.trim(),quantite:qty});say('Mouvement appliqué au stock principal et historisé.');
      } else if(action==='cash-in'||action==='cash-out'){
        const libelle=ask('Libellé :');if(!libelle)return;const montant=amount('Montant en Ariary :');if(montant===null)return;
        (action==='cash-in'?tresorerieService.ajouterEncaissement:tresorerieService.ajouterDecaissement)({libelle,montant});say('Flux de trésorerie enregistré dans le snapshot partagé.');
      } else if(action==='campagne'){
        const nom=ask('Nom de la campagne :');if(!nom)return;const objet=ask('Objet :','Information');const message=ask('Message :','');
        const canal=ask('Canal : email, sms ou whatsapp','email');if(!canal)return;
        const segment=marketingService.creerSegment('Tous les clients');
        const c=marketingService.creerCampagne({nom,objet:objet||'',message:message||'',segmentId:segment.id,canal:canal.trim().toLowerCase()});say('Campagne créée en brouillon. Aucun message n’a été envoyé.');
      } else if(action==='consent'){
        const clients=api.state().clients||[];if(!clients.length)throw new Error('Aucun client dans le CRM principal.');
        const clientId=ask('ID client :\\n'+clients.map(c=>`${c.id} — ${c.name}`).join('\\n'));if(!clientId)return;
        const canal=ask('Canal : email, sms ou whatsapp','email');if(!canal)return;
        const decision=ask('Consentement explicite ? Saisir OUI ou NON.','OUI');if(decision===null)return;
        const choix=decision.trim().toUpperCase();if(!['OUI','NON'].includes(choix))throw new Error('Réponse invalide : saisir OUI ou NON.');
        const source=ask('Source du consentement (facultatif) :','')||'';
        marketingService.enregistrerConsentement(clientId.trim(),canal.trim().toLowerCase(),choix==='OUI',source);
        say('Consentement enregistré et synchronisé. Aucun message n’a été envoyé.');
      } else if(action==='reappro'){
        const order=reapprovisionnementService.creerCommandeAutomatique(produitService.produits);say(`Commande de réapprovisionnement créée (${order.lignes.length} ligne(s)), en brouillon.`);
      } else if(action==='abonnement'){
        const client=ask('Nom du client :');if(!client)return;const montant=amount('Montant récurrent en Ariary :');if(montant===null)return;const frequence=ask('Fréquence : mensuel, trimestriel ou annuel','mensuel');if(!['mensuel','trimestriel','annuel'].includes(frequence))throw new Error('Fréquence invalide.');
        factureRecurrenteService.creerAbonnement({client,montant,frequence,prochaineEcheance:new Date().toISOString()});say('Abonnement enregistré. La génération de factures reste suspendue jusqu’à la numérotation serveur.');
      } else if(action==='notification'){
        const titre=ask('Titre de la notification :');if(!titre)return;const message=ask('Message :');if(message===null)return;
        notificationService.creerNotification({titre,message});say('Notification enregistrée.');
      } else if(action==='devis'){
        const client=ask('Nom du client :');if(!client)return;const libelle=ask('Désignation :','Prestation');const montant=amount('Montant total du devis en Ariary :');if(montant===null)return;
        const tenant=api.tenant();const quote=workflowDevisService.creerDevis({entrepriseId:tenant?.id||'local',client,lignes:[{description:libelle||'Prestation',quantite:1,prixUnitaire:montant}]});say(`Devis ${quote.numero} créé en brouillon. La facture n’a pas été créée.`);
      } else if(action==='rapport'){
        const debut=ask('Date de début (AAAA-MM-JJ) :',new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().slice(0,10));if(!debut)return;
        const fin=ask('Date de fin (AAAA-MM-JJ) :',new Date().toISOString().slice(0,10));if(!fin)return;
        const report=rapportService.genererRapportVentes(api.state().invoices||[],{debut,fin});say(`Rapport généré : ${report.nombreFactures} facture(s), total ${Number(report.totalVentes).toLocaleString('fr-FR')} Ar.`);
      } else if(action==='scan'){
        const video=document.getElementById('ma-v553-video');scanCodeBarres.video=video;
        if(!video)throw new Error('Élément vidéo indisponible.');
        if(scanCodeBarres.stream){const code=await scanCodeBarres.capturerCode();if(code){say('Code détecté : '+code);scanCodeBarres.arreter();video.style.display='none';}else say('Aucun code détecté. Réessayez ou vérifiez la compatibilité BarcodeDetector.');}
        else {video.style.display='block';await scanCodeBarres.demarrer();say('Caméra active. Appuyez de nouveau sur Scanner pour lire le code.');}
      } else if(action==='onboarding'){
        const steps=onboardingService.etapes;const current=onboardingService.etapeActuelle;const step=steps[Math.min(current,steps.length-1)];
        alert(`${step.titre}\n\n${step.texte}\n\nÉtape ${Math.min(current+1,steps.length)} / ${steps.length}`);
        if(current<steps.length-1)onboardingService.etapeActuelle=current+1;else onboardingService.termine=true;
        say(onboardingService.termine?'Guide terminé.':'Progression du guide enregistrée.');
      } else if(action==='audit'){
        const ok=await auditService.verifierIntegrite();say(ok?'Chaîne d’audit vérifiée.':'Anomalie détectée dans la chaîne d’audit.');
      }
      if(action!=='scan'&&action!=='audit'&&action!=='onboarding'){api.render();}
      else if(action==='audit'||action==='onboarding') { api.render(); }
    } catch(error) { say(error?.message||'Opération impossible.'); console.warn('[V55.5]',error); }
  });
  window.addEventListener('ecriture:nouvelle',()=>{try{const libelle=window.prompt('Libellé de l’écriture :');if(!libelle)return;const raw=window.prompt('Montant équilibré en Ariary :','0');if(raw===null)return;const total=Number(String(raw).replace(',','.'));if(!Number.isFinite(total)||total<0)throw new Error('Montant invalide.');ecritureService.creerEcriture({libelle,devise:'MGA',lignes:[{debit:total,credit:0},{debit:0,credit:total}]});api.render();}catch(e){console.warn('[V55.5]',e);}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){try{scanCodeBarres.arreter();}catch(_){}}});
  window.addEventListener('beforeunload',()=>{try{scanCodeBarres.arreter();}catch(_){}});
  console.info('[V55.5] Adaptateur chargé : stockage central V55 activé.');
}
window.addEventListener('ma:state-ready', boot);
boot();

})();
