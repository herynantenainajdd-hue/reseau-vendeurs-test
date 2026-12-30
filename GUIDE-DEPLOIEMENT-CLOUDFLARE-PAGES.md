# Guide complet de déploiement & synchronisation — DEV-31 (V3.2.5)

Tous les **4 logiciels** sont **100 % synchronisés sur Supabase** (aucune donnée métier stockée dans Chrome `localStorage` pour N°3 et N°4 ; uniquement la langue, le thème, le panier en cours et le jeton de session JWT).

## 1. Vos 4 adresses officielles (Cloudflare Pages)

Projet Cloudflare Pages recommandé : **`marketing-automatique`**

| Logiciel | Rôle | Adresse |
| :--- | :--- | :--- |
| **N°2** | Réseau vendeurs (salariés N°2 à N°5) | `https://marketing-automatique.pages.dev/` |
| **N°1** | Propriétaire / Marketing Automatique | `https://marketing-automatique.pages.dev/n1/` |
| **N°3** | Boutique en ligne publique & SEO Google | `https://marketing-automatique.pages.dev/boutique/` |
| **N°4** | Livreur N°6 (contrôle Mobile Money 50/50 & audit) | `https://marketing-automatique.pages.dev/livreur/` |
| **SEO** | Sitemap Google | `https://marketing-automatique.pages.dev/boutique/sitemap.xml` |

## 2. Toutes les méthodes de dépôt

### Méthode A — Cloudflare Pages par dépôt ZIP (recommandée)
1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Nom du projet : **`marketing-automatique`**.
3. Déposez directement **`DEPOT-marketing-automatique.zip`** (les fichiers `index.html`, `n1/`, `boutique/`, `livreur/`, `_headers`, `robots.txt` sont à la racine du ZIP).
4. Cliquez sur **Deploy site**.

### Méthode B — Cloudflare Pages par dossier décompressé
1. Décompressez le ZIP complet.
2. Déposez **le contenu** du dossier **`05-SITE-GITHUB-A-DEPOSER/`** dans Cloudflare Pages → **Upload assets**.

### Méthode C — GitHub Pages
1. Remplacez les fichiers à la racine de votre dépôt GitHub (`reseau-vendeurs-test`) par le contenu de **`05-SITE-GITHUB-A-DEPOSER/`**.
2. Poussez (`git commit` + `git push`) sur la branche GitHub Pages.

### Méthode D — Domaine personnalisé (`marketing-automatique.mg`)
1. Achetez le domaine chez un registrar `.mg`.
2. Dans Cloudflare Pages → **`marketing-automatique`** → **Custom domains** → ajoutez `marketing-automatique.mg` et `www.marketing-automatique.mg`.
3. Ajoutez les DNS indiqués par Cloudflare (HTTPS automatique).

### Méthode E — Test local
Servez toujours **`05-SITE-GITHUB-A-DEPOSER/`** comme racine :
```bash
cd 05-SITE-GITHUB-A-DEPOSER
python3 -m http.server 8080
```
Puis ouvrez `http://127.0.0.1:8080/`, `/n1/`, `/boutique/`, `/livreur/`.

## 3. Configuration Supabase Auth indispensable (liens e-mail Gmail)
Dans **Supabase Dashboard → Authentication → URL Configuration** :
- **Site URL** : `https://marketing-automatique.pages.dev/boutique/`
- **Redirect URLs** : `https://marketing-automatique.pages.dev/**`
- Cliquez sur **Save**.

## 4. État des migrations Supabase (toutes actives en direct)

| Migration | Périmètre | Statut |
| :--- | :--- | :--- |
| **`001` → `010`** | Socle N°1 (protégées `MIGRATIONS-SHA256-V3.txt`) | **Intactes** |
| **`011` → `031`** | Réseau N°1 ⇄ N°2, paramètres unifiés, Messagerie Pro, QR/codes-barres | **Actif (15/15 RPC)** |
| **`032`** | Boutique N°3 & Livreur N°4 — sécurité maximale (RLS stricte, `REVOKE ALL`, machine à états, audit immuable) | **Actif (10/10 : 6 tables + 4 RPC)** |
| **`033`** | Synchro automatique entreprise N°1 → N°3 (`boutique_settings`) | **Actif** |
| **`034`** | Édition sécurisée de la Boutique directement depuis N°3 (« À propos », propriétaire uniquement) | **Actif** |
| **`035`** | Synchro bidirectionnelle entreprise **N°1 ⇄ N°2 ⇄ N°3 ⇄ N°4** (anti-boucle `pg_trigger_depth()`) | **Actif** |
| **`036`** | Durcissement sécurité pro (audit 6/6 OK, journal immuable, anti-XSS, intégrité comptable) | **Actif** |

*(Aucun script SQL ni aucune clé secrète `service_role` / `sb_secret_` ne sont présents dans `05-SITE-GITHUB-A-DEPOSER/`.)*
