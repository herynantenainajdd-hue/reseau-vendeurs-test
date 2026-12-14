/* ============================================================================
   Marketing Automatique — V3.1 « Plateforme »
   Module de vie de l'entreprise : Aujourd'hui, Chantiers, Agenda,
   Ressources, Conformité et Plan 90 jours.
   100 % local, inclus dans les sauvegardes et snapshots existants.
   Aucune instruction SQL, aucune migration, aucun appel réseau.
   ============================================================================ */
(function () {
  'use strict';

  var A = window.__MA_V553_API;
  if (!A || !A.state) return;

  var BASE = null;
  var TABS = [
    ['jour', 'Aujourd’hui', '☀'],
    ['outils', 'Outils', '◆'],
    ['chantiers', 'Chantiers', '▣'],
    ['agenda', 'Agenda', '▤'],
    ['ressources', 'Ressources', '▥'],
    ['conformite', 'Conformité', '✓']
  ];
  var PTYPES = [
    ['commerce', 'Commerce / boutique'],
    ['construction', 'Travaux / construction'],
    ['evenement', 'Événement'],
    ['etude', 'Études'],
    ['voyage', 'Voyage / déplacement'],
    ['famille', 'Maison / famille'],
    ['agriculture', 'Agriculture / élevage'],
    ['formation', 'Formation / certification'],
    ['solaire', 'Énergie solaire'],
    ['equipement', 'Équipement / matériel'],
    ['epargne', 'Épargne / objectif'],
    ['numerique', 'Numérique / site'],
    ['association', 'Association / communauté'],
    ['environnement', 'Environnement / reboisement'],
    ['transport', 'Transport / véhicule'],
    ['artisanat', 'Artisanat / production'],
    ['tourisme', 'Tourisme / accueil'],
    ['sante', 'Santé / soins'],
    ['eau', 'Eau / assainissement'],
    ['patrimoine', 'Terrain / patrimoine'],
    ['autre', 'Autre projet']
  ];
  var PSTATUS = [
    ['planifie', 'Planifié'],
    ['en_cours', 'En cours'],
    ['pause', 'En pause'],
    ['termine', 'Terminé']
  ];
  var ETYPES = [
    ['rdv', 'Rendez-vous'],
    ['livraison', 'Livraison'],
    ['paiement', 'Paiement'],
    ['administratif', 'Administratif'],
    ['personnel', 'Personnel'],
    ['autre', 'Autre']
  ];
  var CTYPES = [
    ['impot', 'Impôt / taxe'],
    ['stat', 'Statistique / administration'],
    ['assurance', 'Assurance'],
    ['bail', 'Bail / local'],
    ['licence', 'Licence / autorisation'],
    ['contrat', 'Contrat'],
    ['autre', 'Autre']
  ];
  var RES = [
    {
      cat: 'Prix & marge',
      title: 'Fixer un prix qui laisse vraiment une marge',
      body: [
        'Prix de vente minimum = prix d’achat + transport + frais + marge voulue. Si vous achetez 10 unités à 2 000 Ar avec 5 000 Ar de transport, le coût réel par unité est 2 500 Ar.',
        'Pour une marge de 30 %, calculez 2 500 × 1,30 = 3 250 Ar. Vérifiez ensuite le prix du marché : si vous êtes trop cher, réduisez le coût ou changez de fournisseur, pas la marge au hasard.',
        'Un prix trop bas peut vendre beaucoup et faire perdre de l’argent. Notez toujours le coût réel dans le produit, pas seulement le prix du fournisseur.'
      ]
    },
    {
      cat: 'Trésorerie',
      title: 'La règle des 7 jours pour ne pas tomber en panne d’argent',
      body: [
        'Chaque lundi, faites trois colonnes : argent disponible, argent qui doit entrer cette semaine, argent qui doit sortir cette semaine.',
        'Si le solde devient négatif, agissez avant : relancez les impayés, décalez un achat non urgent, négociez un délai fournisseur. Ne prenez pas l’argent de la caisse pour un usage personnel sans le noter.',
        'Gardez un fonds de caisse minimal : au moins les charges fixes d’une semaine. Ce fonds n’est pas un bénéfice.'
      ]
    },
    {
      cat: 'Clients',
      title: 'Relancer un impayé sans perdre le client',
      body: [
        'Rappelez le fait, pas le reproche : « Bonjour, la facture FAC-… du … reste à régler, pouvez-vous me confirmer la date ? »',
        'Proposez une solution simple : paiement partiel aujourd’hui, échéancier court, ou rendez-vous. Mettez la promesse par écrit (WhatsApp ou SMS) et notez la date.',
        'Après deux relances sans réponse, suspendez les nouvelles ventes à crédit pour ce client. Vous protégez votre entreprise et vous gardez une relation claire.'
      ]
    },
    {
      cat: 'Stock',
      title: 'Commander la bonne quantité, ni trop ni trop peu',
      body: [
        'Calculez la vente moyenne par jour sur 30 jours. La couverture = stock actuel / vente moyenne. Si elle est inférieure à 10 jours, le produit est fragile.',
        'Quantité à commander pour 30 jours = vente moyenne × 30 − stock actuel. Ajoutez une petite marge pour les jours de forte activité, mais pas deux fois la demande.',
        'Un stock qui dort depuis 60 jours immobilise de l’argent. Faites un lot, une remise ou arrêtez la référence. L’objectif est de faire tourner l’argent, pas de remplir le magasin.'
      ]
    },
    {
      cat: 'Maison',
      title: 'Budget du foyer : la règle 50 / 30 / 20',
      body: [
        'Sur un revenu net mensuel : 50 % pour les besoins (loyer, riz, transport, électricité, santé), 30 % pour les envies, 20 % pour l’épargne et le remboursement.',
        'Si les besoins dépassent 50 %, ce n’est pas un échec : c’est un signal. Cherchez une dépense à réduire ou un revenu à compléter, puis ajustez sans culpabiliser.',
        'L’épargne de précaution se garde séparément. Objectif de départ : un mois de dépenses essentielles, puis trois mois si possible.'
      ]
    },
    {
      cat: 'Projets',
      title: 'Un projet en cinq étapes, même sans logiciel compliqué',
      body: [
        '1. Cadrer : quel résultat concret voulez-vous obtenir, pour qui, et à quelle date ?',
        '2. Découper : trois à sept étapes maximum, chacune avec un responsable et une date.',
        '3. Chiffrer : budget prévu, dépenses déjà engagées, reste disponible.',
        '4. Réaliser : une seule priorité à la fois. Notez les blocages au lieu de les garder en tête.',
        '5. Relire : ce qui a marché, ce qui a coûté trop cher, ce qu’il faut refaire. Un projet terminé doit laisser une leçon.'
      ]
    },
    {
      cat: 'Administratif',
      title: 'Le dossier de conformité à garder à jour',
      body: [
        'Gardez ensemble : identité de l’entreprise, NIF, STAT, RCS, bail ou titre d’occupation, assurances, licences et contrats importants.',
        'Notez pour chaque document : la date d’échéance, la personne responsable et l’endroit où se trouve l’original. Un scan dans le téléphone ne remplace pas toujours l’original.',
        'Ce module vous donne un rappel. Les obligations exactes et les délais dépendent de votre activité et de votre situation : vérifiez auprès de l’administration ou d’un professionnel.'
      ]
    },
    {
      cat: 'Ventes',
      title: 'Une facture claire évite les contestations',
      body: [
        'Une facture doit permettre d’identifier le vendeur, le client, la date, les produits ou services, les quantités, les prix, les remises et le total à payer.',
        'Indiquez les paiements déjà reçus et le reste dû. Pour un paiement partiel, remettez un reçu ou notez le montant et la date dans le dossier client.',
        'Conservez une copie de chaque facture et de chaque preuve de paiement. En cas de litige, c’est la preuve écrite qui compte.'
      ]
    },
    {
      cat: 'Sécurité',
      title: 'Sauvegarder sans perdre le travail',
      body: [
        'Une sauvegarde n’est pas une copie dans le même téléphone. Exportez le fichier et gardez-le dans un autre endroit : carte mémoire, ordinateur, cloud privé.',
        'Testez la restauration au moins une fois par trimestre sur un appareil ou un profil séparé. Une sauvegarde jamais testée n’est pas une sauvegarde fiable.',
        'Ne partagez pas une sauvegarde non chiffrée : elle contient les clients, les prix, les dettes et les coordonnées. Utilisez un mot de passe long et unique.'
      ]
    },
    {
      cat: 'Négociation',
      title: 'Négocier avec un fournisseur sans casser la relation',
      body: [
        'Préparez trois chiffres : votre volume mensuel, votre prix actuel, le prix d’un concurrent crédible. Sans chiffre, vous demandez une faveur ; avec des chiffres, vous proposez un échange.',
        'Demandez une baisse de prix, un délai de paiement ou un transport offert. Comparez le coût total, pas seulement le prix affiché.',
        'Mettez l’accord par écrit, même un message simple : prix, quantité, délai, qualité, conditions de retour. Un accord clair évite les surprises.'
      ]
    },
    {
      cat: 'Pilotage',
      title: 'Calculer le point mort de votre activité',
      body: [
        'Point mort = charges fixes du mois / taux de marge. Exemple : 2 000 000 Ar de charges et 25 % de marge donnent 8 000 000 Ar de chiffre d’affaires à atteindre.',
        'Tant que vous êtes sous ce seuil, chaque vente couvre une partie des charges mais l’activité ne gagne pas encore d’argent. Au-dessus, la marge restante est du résultat.',
        'Recalculez chaque mois : les charges changent, les prix changent, la marge change. Un point mort ancien peut cacher une mauvaise surprise.'
      ]
    },
    {
      cat: 'Vie quotidienne',
      title: 'Organiser une journée qui déborde',
      body: [
        'Le matin, choisissez trois résultats utiles, pas dix tâches. Le premier doit être ce qui bloque le plus les autres.',
        'Bloquez un créneau pour les imprévus. Si tout est planifié à la minute, le premier retard fait tomber toute la journée.',
        'Le soir, notez ce qui est terminé, ce qui reste et la première action de demain. Écrire libère la mémoire et évite de tout recommencer le lendemain.'
      ]
    },
    {
      cat: 'Transmission',
      title: 'Ce qu’il faut laisser derrière soi',
      body: [
        'Une entreprise se transmet mieux quand les informations sont écrites : liste des clients, conditions de vente, fournisseurs, mots de passe et procédures.',
        'Rangez les documents importants par année et par thème. Gardez une copie hors du lieu principal et indiquez à une personne de confiance où elle se trouve.',
        'Les durées de conservation dépendent du type de document et du pays. Vérifiez les règles applicables avant de détruire des archives.'
      ]
    },
    {
      cat: 'Agriculture',
      title: 'La marge d’une culture se calcule avant de planter',
      body: [
        'Estimez d’abord le rendement réaliste par parcelle, pas le meilleur rendement de la région. Multipliez par un prix de vente prudent, puis retirez semences, engrais, main-d’œuvre, transport et location.',
        'Exemple : 1 000 kg à 1 500 Ar = 1 500 000 Ar de recette. Si les charges montent à 1 100 000 Ar, la marge est de 400 000 Ar, soit 27 %. Si la marge est négative, changez de culture ou réduisez les charges avant de planter.',
        'Notez la marge réelle après la récolte. Une culture qui « rapporte beaucoup » peut coûter encore plus cher en eau, en transport ou en pertes après récolte.'
      ]
    },
    {
      cat: 'Énergie',
      title: 'Dimensionner une installation solaire familiale',
      body: [
        'Listez les appareils, leur puissance en watts et le nombre d’heures d’utilisation par jour. Exemple : 4 lampes de 10 W pendant 5 h = 200 Wh ; un réfrigérateur de 150 W qui tourne 8 h = 1 200 Wh.',
        'Additionnez les besoins quotidiens, puis prévoyez une marge de 30 % pour les pertes et les jours moins ensoleillés. La batterie doit couvrir les heures sans soleil ; le panneau doit recharger la batterie et alimenter la journée.',
        'Demandez un devis écrit avec puissance, type de batterie, garantie et installation. Une installation trop petite déçoit ; une installation trop grande coûte cher pour rien.'
      ]
    },
    {
      cat: 'Transport',
      title: 'Le vrai coût d’un véhicule',
      body: [
        'Le carburant n’est qu’une partie du coût. Ajoutez l’assurance, l’entretien, les pneus, les réparations, les taxes et la perte de valeur du véhicule.',
        'Coût par kilomètre = (carburant + entretien + assurance + taxes + perte de valeur) / kilomètres parcourus. Comparez ce chiffre au prix que vous facturez pour un transport.',
        'Un véhicule qui roule peu coûte cher par kilomètre. Notez les dépenses dans le module Transport et révisez le calcul chaque trimestre.'
      ]
    },
    {
      cat: 'Association',
      title: 'Tenir les comptes d’une association simplement',
      body: [
        'Séparez la caisse de l’association de votre argent personnel. Une seule caisse, un seul registre, deux signatures pour les grosses sorties.',
        'Pour chaque cotisation ou don, notez la date, la personne, le montant et le reçu. Pour chaque dépense, gardez la facture ou le reçu et indiquez l’activité concernée.',
        'Présentez un bilan simple à l’assemblée : entrées, sorties, solde, engagements. Les membres doivent pouvoir vérifier sans être experts-comptables.'
      ]
    },
    {
      cat: 'Éducation',
      title: 'Suivre une formation jusqu’au bout',
      body: [
        'Choisissez un objectif vérifiable : obtenir un certificat, savoir faire une tâche, passer un examen. Un objectif vague mène à l’abandon.',
        'Planifiez des créneaux courts et réguliers dans la semaine. Notez les heures réellement travaillées, pas seulement les heures prévues.',
        'Après chaque module, résumez en trois lignes ce que vous savez faire. À la fin, passez l’évaluation ou faites une démonstration pratique.'
      ]
    },
    {
      cat: 'Numérique',
      title: 'Choisir un outil numérique qui sert vraiment',
      body: [
        'Partez du problème, pas de l’outil : que voulez-vous vendre, suivre, partager ou automatiser ? Si la réponse est floue, l’outil ne réglera rien.',
        'Vérifiez le coût total, la connexion nécessaire, la langue, la sauvegarde et la facilité de formation. Un outil que personne n’utilise est un coût, pas une solution.',
        'Commencez petit : un site simple, une fiche produit, un tableau partagé. Mesurez ce qui change avant d’ajouter un abonnement ou une fonctionnalité.'
      ]
    }
,
    {
      cat: 'Santé',
      title: 'Prévoir les soins avant la maladie',
      body: [
        'Mettez de côté chaque mois une petite somme pour la santé, même sans dépense prévue. Un fonds de 3 à 6 mois de soins courants évite de vendre un actif ou d’emprunter au pire moment.',
        'Notez les médicaments habituels, les allergies, le groupe sanguin et les contacts d’urgence de chaque membre de la famille. Gardez une copie papier dans un endroit connu de tous.',
        'Comparez les centres de soins et les pharmacies pour les actes courants. Demandez toujours un reçu : il permet de suivre le budget et de réclamer auprès d’une mutuelle.'
      ]
    },
    {
      cat: 'Eau',
      title: 'Sécuriser l’eau de la maison',
      body: [
        'Estimez le besoin quotidien : boisson, cuisine, hygiène, animaux, jardin. Une famille de cinq personnes consomme souvent 100 à 200 litres par jour selon les usages.',
        'Prévoyez deux niveaux : une réserve de tous les jours et une réserve d’urgence de 3 à 7 jours. Couvrez, ombragez et nettoyez les réservoirs ; l’eau claire n’est pas toujours potable.',
        'Pour un forage ou une citerne, demandez un devis écrit avec profondeur, débit, qualité de l’eau et entretien. Faites analyser l’eau avant de la boire et notez la date de chaque nettoyage.'
      ]
    },
    {
      cat: 'Artisanat',
      title: 'Fixer le prix d’un produit fabriqué',
      body: [
        'Le prix juste couvre la matière, l’énergie, le transport, l’usure des outils, le temps de travail et une marge. Un produit vendu moins cher que son coût fait travailler pour perdre.',
        'Exemple : 20 000 Ar de matière, 5 000 Ar d’énergie et de transport, 3 heures de travail valorisées à 4 000 Ar = 37 000 Ar de coût. Avec 25 % de marge, le prix de départ est 46 250 Ar.',
        'Comptez le temps réel, pas le temps espéré. Une commande qui prend deux fois plus de temps doit être refusée, repricée ou expliquée avant de commencer.'
      ]
    },
    {
      cat: 'Tourisme',
      title: 'Accueillir un voyageur chez soi',
      body: [
        'Définissez ce que vous offrez réellement : chambre, repas, guide, transport, lessive. Un service clair se vend mieux qu’une promesse vague.',
        'Fixez un prix par nuit qui couvre électricité, eau, lessive, entretien et votre temps. Regardez les prix du voisinage, puis ajoutez la valeur que vous apportez (accueil, propreté, repas).',
        'Sécurisez l’essentiel : issue de secours, éclairage, eau potable, consignes écrites, numéro d’urgence, accord sur le paiement avant l’arrivée. Un avis négatif coûte plus cher qu’une nuit offerte.'
      ]
    },
    {
      cat: 'Assurance',
      title: 'Ce qu’une assurance doit vraiment couvrir',
      body: [
        'Assurer, c’est protéger ce que vous ne pouvez pas remplacer seul : santé, habitation, véhicule, récolte, responsabilité envers un client. Assurer un petit risque connu coûte souvent plus que de l’assumer.',
        'Comparez la couverture, la franchise, les exclusions et le délai de remboursement, pas seulement la prime. La moins chère peut refuser le sinistre qui compte.',
        'Conservez les contrats, reçus et photos datées. Déclarez un sinistre rapidement et par écrit. Une assurance n’est utile que si la preuve existe.'
      ]
    },
    {
      cat: 'Patrimoine',
      title: 'Acheter un terrain sans se faire tromper',
      body: [
        'Vérifiez le titre, l’identité du vendeur et les limites du terrain avant de payer. Un reçu manuscrit ne remplace pas un acte reconnu.',
        'Faites borner et décrire le terrain, notez les voisins, la surface et les servitudes. Prenez des photos datées et faites signer par des témoins qui connaissent la parcelle.',
        'Payez par étapes avec reçus, jamais tout en liquide sans trace. Gardez une copie des documents chez une personne de confiance et enregistrez l’acte dès que possible.'
      ]
    },
    {
      cat: 'Aléas',
      title: 'Se préparer à un cyclone ou à une sécheresse',
      body: [
        'Avant la saison difficile : eau, riz, médicaments, bougies, piles, papiers dans un sac étanche, et un point de rendez-vous familial. Vérifiez le toit et coupez les branches dangereuses.',
        'Pendant l’alerte : écoutez les consignes officielles, chargez les téléphones, mettez les animaux et les documents à l’abri, évitez les rivières et les routes inondées.',
        'Après : photographiez les dégâts avant de nettoyer, notez les pertes, prévenez l’assurance et l’administration. La reconstruction se planifie avec un budget et des priorités, pas dans l’urgence.'
      ]
    },
    {
      cat: 'Écoles',
      title: 'Choisir une école ou une formation pour un enfant',
      body: [
        'Regardez d’abord la sécurité du trajet, la distance et l’heure de retour, puis les résultats et la qualité de l’encadrement. Une école prestigieuse loin de la maison peut coûter plus qu’elle ne rapporte.',
        'Calculez le coût complet : frais, uniforme, fournitures, transport, cantine, cours particuliers. Comparez ce montant au budget familial sur douze mois, pas seulement à la rentrée.',
        'Prévoyez un suivi : qui vérifie les devoirs, qui parle aux enseignants, comment sont utilisés les résultats. L’école ne remplace pas l’attention de la famille.'
      ]
    },
    {
      cat: 'Emploi',
      title: 'Trouver un revenu complémentaire sans capital',
      body: [
        'Partez de ce que vous savez déjà faire : cuisiner, coudre, réparer, conduire, enseigner, garder, traduire, vendre. Un service rendu régulièrement vaut mieux qu’une idée séduisante jamais testée.',
        'Testez petit : trois clients, un prix clair, un horaire tenu, pendant 30 jours. Notez le temps réel, les coûts et ce que les clients demandent en plus.',
        'Si le test est positif, fixez un tarif, un lieu et des règles écrites. Si le temps coûte plus que le revenu, changez le prix ou le service au lieu de travailler davantage.'
      ]
    },
    {
      cat: 'Marché',
      title: 'Étudier la demande avant de produire',
      body: [
        'Comptez les clients réels, pas les passants : combien achètent, à quel prix, à quelle fréquence ? Parlez à dix clients et à trois concurrents avant d’acheter un stock important.',
        'Notez la saison : ce qui se vend en décembre ne se vend pas en mars. Prévoyez le stock en fonction des mois forts et des jours de paie.',
        'Testez un petit lot, mesurez la vitesse de vente et le taux de retour. Une demande supposée n’est pas une demande prouvée ; un lot raté coûte moins cher qu’un stock entier.'
      ]
    },
    {
      cat: 'Conservation',
      title: 'Conserver les produits sans perdre la récolte',
      body: [
        'Triez dès la récolte : un fruit abîmé contamine les autres. Séchez, ombragez, aérez ou refroidissez selon le produit, et notez la date d’entrée de chaque lot.',
        'Une perte de 20 % sur une récolte annule souvent toute la marge d’un bon prix. Le coût du stockage doit être comparé à la valeur sauvée, pas considéré comme un détail.',
        'Pour le froid, vérifiez la température, la durée de coupure et le coût de l’énergie. Un congélateur mal dimensionné consomme plus qu’il ne rapporte.'
      ]
    }
  ];
  var PLAN = [
    ['cash', 1, 'Calculer mon fonds de caisse minimum'],
    ['stock', 1, 'Lister les 10 produits qui tournent le plus'],
    ['clients', 1, 'Relancer les 5 plus gros impayés'],
    ['price', 2, 'Vérifier la marge des 5 meilleures ventes'],
    ['cost', 2, 'Négocier avec mon fournisseur principal'],
    ['project', 2, 'Lancer un chantier prioritaire'],
    ['saving', 2, 'Mettre en place une épargne automatique'],
    ['backup', 3, 'Tester une restauration de sauvegarde'],
    ['compliance', 3, 'Mettre à jour mes échéances administratives'],
    ['learn', 3, 'Planifier une formation courte utile'],
    ['review', 3, 'Faire le bilan du trimestre'],
    ['agri', 1, 'Choisir une culture ou un petit élevage à tester']
  ];

  var MODELS = [
    { type: 'commerce', name: 'Ouvrir une boutique de quartier', note: 'Tester un local, un stock de départ et un canal de vente simple.' },
    { type: 'construction', name: 'Construire ou rénover un local', note: 'Plan, devis, matériaux, chantier et réception des travaux.' },
    { type: 'evenement', name: 'Organiser un événement', note: 'Date, lieu, budget, invités et bilan après l’événement.' },
    { type: 'etude', name: 'Préparer un examen ou une étude', note: 'Programme, temps d’étude, révisions et évaluation.' },
    { type: 'voyage', name: 'Préparer un voyage utile', note: 'Destination, budget, transport, documents et retour.' },
    { type: 'famille', name: 'Aménager ou organiser la maison', note: 'Besoin, budget, rôles, travaux et vérification finale.' },
    { type: 'agriculture', name: 'Lancer une culture ou un élevage', note: 'Parcelle, intrants, conduite, récolte et marge.' },
    { type: 'formation', name: 'Suivre une formation professionnelle', note: 'Choix, budget, inscription, modules et certificat.' },
    { type: 'solaire', name: 'Installer l’énergie solaire', note: 'Besoins, dimensionnement, fournisseur, installation et suivi.' },
    { type: 'equipement', name: 'Acheter un équipement rentable', note: 'Besoin, comparaison, commande, réception et amortissement.' },
    { type: 'epargne', name: 'Constituer une épargne de précaution', note: 'Objectif, mensualité, support, versements et contrôle.' },
    { type: 'numerique', name: 'Créer un service numérique', note: 'Besoin, outil, contenus, mise en ligne et formation.' },
    { type: 'association', name: 'Créer ou relancer une association', note: 'Mission, bureau, membres, activités et bilan.' },
    { type: 'environnement', name: 'Planter ou protéger l’environnement', note: 'Site, accords, plants, action et entretien.' },
    { type: 'autre', name: 'Autre projet à cadrer', note: 'Un besoin qui ne rentre pas encore dans une catégorie : cadrez le résultat, le budget et la date.' },
    { type: 'artisanat', name: 'Monter un atelier de transformation', note: 'Matière première, recette, emballage, prix de vente et marge par lot.' },
    { type: 'numerique', name: 'Vendre en ligne avec livraison', note: 'Catalogue simple, photos, commandes, paiement et livraison.' },
    { type: 'equipement', name: 'Louer du matériel', note: 'Achat, entretien, tarif par jour, planning et assurance.' },
    { type: 'transport', name: 'Lancer un transport rémunéré', note: 'Véhicule, carburant, entretien, tarifs et rentabilité au kilomètre.' },
    { type: 'eau', name: 'Forage ou citerne pour la maison', note: 'Besoin, devis, autorisation, travaux et qualité de l’eau.' },
    { type: 'tourisme', name: 'Ouvrir une chambre d’hôtes', note: 'Confort, prix, accueil, repas et respect des voyageurs.' },
    { type: 'formation', name: 'Ouvrir un soutien scolaire', note: 'Niveau, lieu, tarif, programme et suivi des progrès.' },
    { type: 'sante', name: 'Créer une mutuelle familiale', note: 'Cotisation, réserve, règles de remboursement et transparence.' },
    { type: 'patrimoine', name: 'Acheter un terrain', note: 'Titre, bornage, voisins, paiement par étapes et conservation des actes.' },
    { type: 'evenement', name: 'Organiser un mariage ou une fête de famille', note: 'Invités, budget, lieu, repas et souvenirs.' },
    { type: 'construction', name: 'Reconstruire après un cyclone', note: 'Dégâts, assurance, matériaux, étapes et sécurité.' },
    { type: 'patrimoine', name: 'Préparer sa transmission familiale', note: 'Ce qui compte, qui le reçoit, les documents et les conversations à avoir.' },
    { type: 'commerce', name: 'Agrandir ou moderniser la boutique', note: 'Espace, stock, signalétique, caisse et formation de l’équipe.' },
    { type: 'agriculture', name: 'Démarrer un petit élevage', note: 'Race, abri, aliment, santé animale, ventes et marge.' }
  ];
  var EXPCATS = [
    ['matiere', 'Matières / stock'],
    ['transport', 'Transport'],
    ['main', 'Main-d’œuvre'],
    ['admin', 'Administratif'],
    ['energie', 'Énergie / eau'],
    ['autre', 'Autre']
  ];

  function N(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function S_() { return (typeof S !== 'undefined' && S) ? S : A.state(); }
  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function C(v) {
    try { return money(v); } catch (e) { return Math.round(N(v)).toLocaleString('fr-FR') + ' Ar'; }
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { var d = new Date(); d.setHours(12, 0, 0, 0); return d; }
  function parseD(s) {
    if (!s) return null;
    var d = new Date(String(s).slice(0, 10) + 'T12:00:00');
    return isNaN(d.getTime()) ? null : d;
  }
  function plus(days, from) {
    var d = from ? (from instanceof Date ? new Date(from.getTime()) : (parseD(from) || today())) : today();
    d.setDate(d.getDate() + N(days));
    return iso(d);
  }
  function dayDiff(s) {
    var d = parseD(s); if (!d) return null;
    return Math.round((d.getTime() - today().getTime()) / 86400000);
  }
  function dfr(s) {
    var d = parseD(s); if (!d) return '—';
    try { return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
    catch (e) { return iso(d); }
  }
  function dlong(s) {
    var d = parseD(s) || today();
    try { return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return dfr(s); }
  }
  function uid() { return 'v3_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
  function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 500); }
  function arr(v) { return Array.isArray(v) ? v : []; }

  function ensure() {
    var root = S_();
    var v = root.v3;
    if (!v || typeof v !== 'object' || Array.isArray(v)) v = root.v3 = {};
    if (!Array.isArray(v.projects)) v.projects = [];
    if (!Array.isArray(v.agenda)) v.agenda = [];
    if (!Array.isArray(v.compliance)) v.compliance = [];
    if (!Array.isArray(v.notes)) v.notes = [];
    if (!v.plan || typeof v.plan !== 'object' || Array.isArray(v.plan)) v.plan = {};
    if (!v.rituals || typeof v.rituals !== 'object' || Array.isArray(v.rituals)) v.rituals = {};
    var ok = TABS.some(function (t) { return t[0] === v.tab; });
    if (!ok) v.tab = 'jour';
    return v;
  }

  function saveIt() {
    try { A.save(); } catch (e) { try { save(); } catch (x) {} }
  }
  function go(view) {
    S_().view = view; S_().pid = null; refresh(); window.scrollTo(0, 0);
  }
  function notify(msg) { try { A.notify(msg); } catch (e) { try { toast(msg); } catch (x) {} } }

  function clientOpts() {
    var out = [['', '— Aucun —']];
    arr(S_().clients).forEach(function (c) { if (c && c.id && c.name) out.push([c.id, c.name]); });
    return out;
  }
  function clientName(id) {
    var c = arr(S_().clients).find(function (x) { return x && x.id === id; });
    return c ? c.name : '';
  }

  function statusLabel(k) {
    var s = PSTATUS.find(function (x) { return x[0] === k; });
    return s ? s[1] : 'En cours';
  }
  function statusClass(k) {
    return k === 'termine' ? 'ok' : (k === 'pause' ? 'no' : (k === 'planifie' ? 'wa' : ''));
  }
  function pct(p) {
    var ms = arr(p.milestones);
    if (ms.length) {
      var done = ms.filter(function (m) { return m && m.done; }).length;
      return Math.round(done / ms.length * 100);
    }
    return Math.max(0, Math.min(100, N(p.progress)));
  }
  function expenseTotal(p) {
    return arr(p.expenses).reduce(function (a, x) { return a + N(x.amount); }, 0);
  }
  function projectBudget(p) {
    var b = N(p.budget), direct = N(p.spent), extra = expenseTotal(p), sp = direct + extra;
    return { budget: b, spent: sp, direct: direct, extra: extra, rest: b - sp, pct: b > 0 ? Math.min(100, Math.round(sp / b * 100)) : 0 };
  }
  function milestoneTemplates(type, start) {
    var base = start || today();
    var map = {
      commerce: ['Cadrer le besoin et le budget', 'Choisir le local ou le canal', 'Acheter le stock de départ', 'Ouvrir et faire la première vente', 'Bilan à 30 jours'],
      construction: ['Valider le plan et le devis', 'Préparer le terrain', 'Acheter les matériaux', 'Exécuter les travaux', 'Réception et finitions'],
      evenement: ['Fixer la date et le budget', 'Réserver le lieu', 'Inviter et communiquer', 'Préparer le jour J', 'Bilan et remerciements'],
      etude: ['Choisir le programme', 'Organiser le temps d’étude', 'Suivre les cours', 'Réviser', 'Passer l’examen'],
      voyage: ['Choisir la destination et les dates', 'Établir le budget', 'Réserver transport et logement', 'Préparer les documents', 'Partir et revenir'],
      famille: ['Définir le résultat attendu', 'Chiffrer le budget', 'Répartir les rôles', 'Réaliser', 'Vérifier et clôturer'],
      agriculture: ['Choisir la culture ou l’élevage', 'Préparer le terrain et les intrants', 'Planter ou démarrer l’élevage', 'Suivre et récolter', 'Vendre et calculer la marge'],
      formation: ['Choisir la formation', 'Vérifier le budget et le temps', 'S’inscrire et s’organiser', 'Suivre les modules', 'Passer l’évaluation'],
      solaire: ['Évaluer les besoins en énergie', 'Dimensionner et chiffrer', 'Choisir le fournisseur', 'Installer et raccorder', 'Tester et suivre la production'],
      equipement: ['Définir le besoin et le budget', 'Comparer les options', 'Commander', 'Réceptionner et installer', 'Entretenir et amortir'],
      epargne: ['Fixer l’objectif et la date', 'Calculer le montant mensuel', 'Ouvrir un compte ou une caisse', 'Verser régulièrement', 'Vérifier et utiliser'],
      numerique: ['Définir le service numérique', 'Choisir l’outil ou le site', 'Préparer les contenus', 'Mettre en ligne', 'Former l’équipe et suivre'],
      association: ['Définir la mission', 'Constituer le bureau', 'Inscrire les membres', 'Lancer les activités', 'Tenir l’assemblée et le bilan'],
      environnement: ['Choisir le site et l’objectif', 'Obtenir les accords', 'Préparer les plants et le matériel', 'Planter ou agir', 'Suivre et entretenir'],
      transport: ['Définir l’usage et le budget', 'Vérifier l’état et les papiers', 'Acheter et assurer', 'Fixer le tarif et démarrer', 'Suivre le coût au kilomètre'],
      artisanat: ['Choisir le produit et la matière', 'Tester une petite série', 'Fixer le prix et l’emballage', 'Produire et vendre', 'Calculer la marge réelle'],
      tourisme: ['Définir l’offre et le prix', 'Mettre la chambre aux normes', 'Créer la fiche et les photos', 'Accueillir les premiers voyageurs', 'Lire les avis et ajuster'],
      sante: ['Évaluer le besoin et le risque', 'Fixer la cotisation et la réserve', 'Écrire les règles de remboursement', 'Ouvrir et informer les familles', 'Faire le bilan chaque année'],
      eau: ['Mesurer le besoin quotidien', 'Comparer forage et citerne', 'Obtenir devis et autorisation', 'Réaliser les travaux', 'Tester la qualité et entretenir'],
      patrimoine: ['Vérifier le titre et le vendeur', 'Visiter et faire borner', 'Négocier et payer par étapes', 'Enregistrer l’acte', 'Conserver les documents et transmettre'],
      autre: ['Cadrer', 'Planifier', 'Réaliser', 'Vérifier', 'Clôturer']
    };
    var list = map[type] || map.autre;
    return list.map(function (label, i) {
      return { id: uid(), label: label, due: plus(i * 7, base), done: false };
    });
  }

  function projectFields(p) {
    p = p || {};
    return [
      { label: 'Nom du chantier', value: p.name || '', ph: 'Ex. Ouvrir la boutique' },
      { label: 'Type', type: 'select', options: PTYPES, value: p.type || 'commerce' },
      { label: 'Client / bénéficiaire', type: 'select', options: clientOpts(), value: p.client || '' },
      { label: 'Début', type: 'date', value: p.start || iso(today()) },
      { label: 'Échéance', type: 'date', value: p.due || plus(30) },
      { label: 'Budget prévu', type: 'number', value: p.budget == null ? '' : p.budget, ph: '0' },
      { label: 'Dépensé déjà engagé (hors dépenses suivies)', type: 'number', value: p.spent == null ? '' : p.spent, ph: '0' },
      { label: 'Statut', type: 'select', options: PSTATUS, value: p.status || 'en_cours' },
      { label: 'Notes', type: 'textarea', value: p.notes || '', ph: 'Contraintes, contacts, décisions…' }
    ];
  }
  function openProject(p) {
    var v = ensure();
    var seed = (p && typeof p === 'object') ? p : {};
    ask(seed.name ? 'Nouveau chantier depuis un modèle' : 'Nouveau chantier', projectFields(seed), seed.name ? 'Modèle prérempli : ajustez le nom, le budget et la date.' : 'Un chantier = un résultat concret, un budget et une date.').then(function (vals) {
      if (!vals) return;
      var name = clean(vals[0], 120);
      if (!name) return notify('Donnez un nom au chantier.');
      var start = vals[3] || iso(today());
      var due = vals[4] || plus(30);
      var pnew = {
        id: uid(), name: name, type: vals[1] || 'autre', client: vals[2] || '',
        start: start, due: due, budget: N(vals[5]), spent: N(vals[6]),
        status: vals[7] || 'en_cours', notes: clean(vals[8], 2000),
        expenses: [], milestones: milestoneTemplates(vals[1] || 'autre', start),
        createdAt: new Date().toISOString()
      };
      v.projects.unshift(pnew);
      v.open = pnew.id;
      saveIt(); refresh();
      notify('Chantier créé avec ' + pnew.milestones.length + ' étapes.');
    });
  }
  function editProject(p) {
    ask('Modifier le chantier', projectFields(p), 'Ajustez le budget, la date ou l’avancement.').then(function (vals) {
      if (!vals) return;
      var name = clean(vals[0], 120);
      if (!name) return notify('Donnez un nom au chantier.');
      p.name = name; p.type = vals[1] || p.type; p.client = vals[2] || '';
      p.start = vals[3] || p.start; p.due = vals[4] || p.due;
      p.budget = N(vals[5]); p.spent = N(vals[6]);
      p.status = vals[7] || p.status; p.notes = clean(vals[8], 2000);
      saveIt(); refresh(); notify('Chantier mis à jour.');
    });
  }
  function delProject(p) {
    yes('Supprimer le chantier « ' + p.name + ' » ?', 'Supprimer', 'Cette action retire le chantier et ses étapes. Les ventes, clients et factures ne sont pas touchés.').then(function (ok) {
      if (!ok) return;
      var v = ensure();
      v.projects = v.projects.filter(function (x) { return x.id !== p.id; });
      if (v.open === p.id) v.open = '';
      saveIt(); refresh(); notify('Chantier supprimé.');
    });
  }
  function addMilestone(p) {
    ask('Nouvelle étape', [
      { label: 'Étape', value: '', ph: 'Ex. Recevoir le devis' },
      { label: 'Date cible', type: 'date', value: p.due || plus(7) }
    ], 'Une étape doit être vérifiable : on peut dire oui ou non.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 120);
      if (!label) return notify('Donnez un nom à l’étape.');
      p.milestones = arr(p.milestones);
      p.milestones.push({ id: uid(), label: label, due: vals[1] || '', done: false });
      saveIt(); refresh();
    });
  }

  function expenseCard(p, x) {
    var cat = (EXPCATS.find(function (c) { return c[0] === x.cat; }) || ['autre', 'Autre'])[1];
    return '<div class="v3-item v3-expense"><div class="v3-item-main"><div class="v3-item-title"><b>' + E(x.label) + '</b>' +
      '<span class="v3-tag">' + E(cat) + '</span></div>' +
      '<small>' + E(dfr(x.date)) + ' · ' + C(x.amount) + '</small>' +
      (x.note ? '<div class="v3-note">' + E(x.note).replace(/\n/g, '<br>') + '</div>' : '') + '</div>' +
      '<div class="v3-item-actions"><button type="button" class="mini danger" data-v3a="exp-del" data-id="' + E(p.id) + '" data-xid="' + E(x.id) + '" aria-label="Supprimer la dépense">✕</button></div></div>';
  }
  function addExpense(p) {
    ask('Nouvelle dépense de chantier', [
      { label: 'Libellé', value: '', ph: 'Ex. Achat de matériaux' },
      { label: 'Montant', type: 'number', value: '', ph: '0' },
      { label: 'Date', type: 'date', value: iso(today()) },
      { label: 'Catégorie', type: 'select', options: EXPCATS, value: 'matiere' },
      { label: 'Note', type: 'textarea', value: '', ph: 'Fournisseur, justificatif…' }
    ], 'Chaque dépense est comptée dans le budget consommé du chantier.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 140);
      if (!label) return notify('Donnez un libellé à la dépense.');
      p.expenses = arr(p.expenses);
      p.expenses.push({ id: uid(), label: label, amount: N(vals[1]), date: vals[2] || iso(today()), cat: vals[3] || 'autre', note: clean(vals[4], 1200) });
      saveIt(); refresh(); notify('Dépense ajoutée au chantier.');
    });
  }

  function projectCard(p) {
    var b = projectBudget(p), pc = pct(p), d = dayDiff(p.due);
    var late = d != null && d < 0 && p.status !== 'termine';
    return '<div class="v3-item">' +
      '<div class="v3-item-main">' +
      '<div class="v3-item-title"><b>' + E(p.name) + '</b>' +
      '<span class="pill ' + statusClass(p.status) + '">' + E(statusLabel(p.status)) + '</span></div>' +
      '<small>' + E((PTYPES.find(function (t) { return t[0] === p.type; }) || ['', 'Projet'])[1]) +
      (p.client ? ' · ' + E(clientName(p.client)) : '') +
      ' · ' + (p.due ? (late ? '<span class="neg">échéance dépassée</span>' : 'échéance ' + E(dfr(p.due))) : 'sans date') + '</small>' +
      '<div class="v3-bar"><i style="width:' + pc + '%"></i></div>' +
      '<div class="v3-meta"><span>' + pc + ' %</span><span>Budget ' + C(b.budget) + '</span><span>Dépensé ' + C(b.spent) + '</span>' + (arr(p.expenses).length ? '<span>' + arr(p.expenses).length + ' dépense(s) suivie(s)</span>' : '') + '</div>' +
      '</div>' +
      '<div class="v3-item-actions">' +
      '<button type="button" class="mini" data-v3a="proj-open" data-id="' + E(p.id) + '">Ouvrir</button>' +
      '</div></div>';
  }

  function projectDetail(p) {
    var b = projectBudget(p), pc = pct(p), ms = arr(p.milestones);
    var rows = ms.map(function (m) {
      return '<div class="v3-check">' +
        '<input type="checkbox" data-v3a="ms-tog" data-id="' + E(p.id) + '" data-mid="' + E(m.id) + '"' + (m.done ? ' checked' : '') + ' aria-label="' + E(m.label) + '">' +
        '<div class="v3-check-body"><b class="' + (m.done ? 'done' : '') + '">' + E(m.label) + '</b>' +
        '<small>' + (m.due ? E(dfr(m.due)) : 'sans date') + (m.done ? ' · terminé' : '') + '</small></div>' +
        '<button type="button" class="mini danger" data-v3a="ms-del" data-id="' + E(p.id) + '" data-mid="' + E(m.id) + '" aria-label="Supprimer l’étape">✕</button>' +
        '</div>';
    }).join('');
    return '<section class="card v3-detail">' +
      '<div class="v3-detail-top"><button type="button" class="mini" data-v3a="proj-back">← Retour</button>' +
      '<button type="button" class="mini" data-v3a="proj-edit" data-id="' + E(p.id) + '">Modifier</button>' +
      '<button type="button" class="mini danger" data-v3a="proj-del" data-id="' + E(p.id) + '">Supprimer</button></div>' +
      '<h2>' + E(p.name) + '</h2>' +
      '<p class="sub">' + E(statusLabel(p.status)) + (p.client ? ' · ' + E(clientName(p.client)) : '') + ' · ' + E(dfr(p.start)) + ' → ' + E(dfr(p.due)) + '</p>' +
      '<div class="kpis"><div class="kpi"><span>Avancement</span><b>' + pc + ' %</b></div>' +
      '<div class="kpi"><span>Budget</span><b>' + C(b.budget) + '</b></div>' +
      '<div class="kpi"><span>Dépensé</span><b>' + C(b.spent) + '</b></div>' +
      '<div class="kpi"><span>Reste</span><b class="' + (b.rest < 0 ? 'neg' : '') + '">' + C(b.rest) + '</b></div></div>' +
      '<div class="v3-bar"><i style="width:' + b.pct + '%"></i></div>' +
      '<p class="hint">Total dépensé = ' + C(b.spent) + ' (dépensé initial ' + C(b.direct) + ' + dépenses suivies ' + C(b.extra) + '). Le budget de la boutique reste séparé.</p>' +
      (p.notes ? '<div class="v3-note">' + E(p.notes).replace(/\n/g, '<br>') + '</div>' : '') +
      '<div class="v3-sec-head"><h3>Dépenses suivies (' + arr(p.expenses).length + ')</h3>' +
      '<button type="button" class="mini" data-v3a="exp-add" data-id="' + E(p.id) + '">+ Dépense</button></div>' +
      (arr(p.expenses).length ? arr(p.expenses).map(function (x) { return expenseCard(p, x); }).join('') : '<p class="hint">Aucune dépense détaillée. Ajoutez les achats, transports et main-d’œuvre pour voir le coût réel.</p>') +
      '<div class="v3-sec-head"><h3>Étapes (' + ms.filter(function (m) { return m.done; }).length + '/' + ms.length + ')</h3>' +
      '<button type="button" class="mini" data-v3a="ms-add" data-id="' + E(p.id) + '">+ Étape</button></div>' +
      (rows || '<p class="hint">Aucune étape. Découpez le chantier en 3 à 7 actions vérifiables.</p>') +
      '</section>';
  }

  function modelsBlock() {
    return '<details class="v3-models"><summary>' + MODELS.length + ' modèles de projets prêts à l’emploi <span class="v3-tag">Choisir</span></summary>' +
      '<p class="hint">Choisissez un modèle : le formulaire est prérempli, puis vous ajustez le budget et la date. Les étapes sont déjà découpées.</p>' +
      '<div class="v3-model-grid">' + MODELS.map(function (m, i) {
        return '<button type="button" class="v3-model" data-v3a="model" data-i="' + i + '">' +
          '<b>' + E(m.name) + '</b><span>' + E((PTYPES.find(function (t) { return t[0] === m.type; }) || ['', 'Projet'])[1]) + '</span></button>';
      }).join('') + '</div></details>';
  }
  function chantiers() {
    var v = ensure();
    var open = v.open && v.projects.find(function (p) { return p.id === v.open; });
    if (open) return projectDetail(open);
    var active = v.projects.filter(function (p) { return p.status !== 'termine'; });
    var budget = v.projects.reduce(function (a, p) { return a + N(p.budget); }, 0);
    var spent = v.projects.reduce(function (a, p) { return a + projectBudget(p).spent; }, 0);
    return '<section class="card"><div class="v3-sec-head"><h2>Chantiers & projets</h2>' +
      '<button type="button" class="btn" data-v3a="proj-new">+ Nouveau chantier</button></div>' +
      '<p class="sub">Un chantier relie un résultat, un budget, une date et des étapes. Idéal pour ouvrir une boutique, construire, organiser un événement, étudier, cultiver, installer du solaire ou préparer un voyage.</p>' +
      modelsBlock() +
      '<div class="kpis"><div class="kpi"><span>Chantiers actifs</span><b>' + active.length + '</b></div>' +
      '<div class="kpi"><span>Budget total</span><b>' + C(budget) + '</b></div>' +
      '<div class="kpi"><span>Dépensé</span><b>' + C(spent) + '</b></div>' +
      '<div class="kpi"><span>Reste</span><b class="' + (budget - spent < 0 ? 'neg' : '') + '">' + C(budget - spent) + '</b></div></div>' +
      (v.projects.length ? v.projects.map(projectCard).join('') : '<div class="empty"><p>Aucun chantier. Commencez par un projet simple : 3 étapes, un budget, une date.</p><button type="button" class="btn" data-v3a="proj-new">Créer mon premier chantier</button></div>') +
      '</section>';
  }

  function agendaFields(ev) {
    ev = ev || {};
    return [
      { label: 'Titre', value: ev.title || '', ph: 'Ex. Livraison chez le client' },
      { label: 'Date', type: 'date', value: ev.date || iso(today()) },
      { label: 'Heure', type: 'time', value: ev.time || '09:00' },
      { label: 'Type', type: 'select', options: ETYPES, value: ev.type || 'rdv' },
      { label: 'Notes', type: 'textarea', value: ev.notes || '', ph: 'Adresse, personne à appeler, montant…' }
    ];
  }
  function newEvent() {
    ask('Nouvel événement', agendaFields({}), 'Un rendez-vous, une livraison, un paiement ou une démarche administrative.').then(function (vals) {
      if (!vals) return;
      var title = clean(vals[0], 140);
      if (!title) return notify('Donnez un titre à l’événement.');
      var v = ensure();
      v.agenda.push({ id: uid(), title: title, date: vals[1] || iso(today()), time: vals[2] || '09:00', type: vals[3] || 'autre', notes: clean(vals[4], 2000), done: false });
      saveIt(); refresh(); notify('Événement ajouté à l’agenda.');
    });
  }
  function eventLabel(k) { var x = ETYPES.find(function (e) { return e[0] === k; }); return x ? x[1] : 'Autre'; }
  function eventCard(ev, past) {
    var d = dayDiff(ev.date);
    var when = d === 0 ? 'Aujourd’hui' : (d === 1 ? 'Demain' : (d != null && d > 1 ? 'dans ' + d + ' j' : (d != null ? 'il y a ' + Math.abs(d) + ' j' : '—')));
    return '<div class="v3-item ' + (ev.done || past ? 'v3-muted' : '') + '">' +
      '<div class="v3-item-main"><div class="v3-item-title"><b class="' + (ev.done ? 'done' : '') + '">' + E(ev.title) + '</b>' +
      '<span class="pill ' + (d != null && d < 0 && !ev.done ? 'no' : '') + '">' + E(when) + '</span></div>' +
      '<small>' + E(eventLabel(ev.type)) + ' · ' + E(dfr(ev.date)) + (ev.time ? ' à ' + E(ev.time) : '') + '</small>' +
      (ev.notes ? '<div class="v3-note">' + E(ev.notes).replace(/\n/g, '<br>') + '</div>' : '') + '</div>' +
      '<div class="v3-item-actions">' +
      '<input type="checkbox" data-v3a="ev-tog" data-id="' + E(ev.id) + '"' + (ev.done ? ' checked' : '') + ' aria-label="Terminer">' +
      '<button type="button" class="mini" data-v3a="ev-ics" data-id="' + E(ev.id) + '" title="Ajouter au calendrier">Calendrier</button>' +
      '<button type="button" class="mini danger" data-v3a="ev-del" data-id="' + E(ev.id) + '" aria-label="Supprimer">✕</button>' +
      '</div></div>';
  }
  function agenda() {
    var v = ensure();
    var all = v.agenda.slice().sort(function (a, b) { return (a.date + 'T' + (a.time || '00:00')).localeCompare(b.date + 'T' + (b.time || '00:00')); });
    var upcoming = all.filter(function (e) { return !e.done && (dayDiff(e.date) == null || dayDiff(e.date) >= 0); });
    var late = all.filter(function (e) { return !e.done && dayDiff(e.date) != null && dayDiff(e.date) < 0; });
    var done = all.filter(function (e) { return e.done; }).reverse().slice(0, 8);
    return '<section class="card"><div class="v3-sec-head"><h2>Agenda</h2><button type="button" class="btn" data-v3a="ev-new">+ Événement</button></div>' +
      '<p class="sub">Rendez-vous, livraisons, paiements, démarches et vie personnelle. Les événements restent sur cet appareil et partent avec vos sauvegardes.</p>' +
      (upcoming.length ? upcoming.slice(0, 20).map(function (e) { return eventCard(e, false); }).join('') : '<p class="hint">Aucun événement à venir.</p>') +
      (late.length ? '<h3 class="v3-h3">En retard</h3>' + late.map(function (e) { return eventCard(e, true); }).join('') : '') +
      (done.length ? '<details class="v3-done"><summary>Terminés (' + done.length + ')</summary>' + done.map(function (e) { return eventCard(e, true); }).join('') + '</details>' : '') +
      '</section>';
  }

  function compStatus(item) {
    var d = dayDiff(item.date);
    if (d == null) return { k: 'wa', t: 'Sans date' };
    if (d < 0) return { k: 'no', t: 'Expiré depuis ' + Math.abs(d) + ' j' };
    if (d <= 30) return { k: 'wa', t: 'Dans ' + d + ' j' };
    return { k: 'ok', t: 'Dans ' + d + ' j' };
  }
  function compCard(item) {
    var s = compStatus(item);
    return '<div class="v3-item"><div class="v3-item-main"><div class="v3-item-title"><b>' + E(item.label) + '</b>' +
      '<span class="pill ' + s.k + '">' + E(s.t) + '</span></div>' +
      '<small>' + E((CTYPES.find(function (t) { return t[0] === item.type; }) || ['', 'Autre'])[1]) + ' · ' + E(dfr(item.date)) + (item.ref ? ' · réf. ' + E(item.ref) : '') + '</small>' +
      (item.notes ? '<div class="v3-note">' + E(item.notes).replace(/\n/g, '<br>') + '</div>' : '') + '</div>' +
      '<div class="v3-item-actions">' +
      '<button type="button" class="mini" data-v3a="comp-edit" data-id="' + E(item.id) + '">Modifier</button>' +
      '<button type="button" class="mini" data-v3a="comp-renew" data-id="' + E(item.id) + '">+1 an</button>' +
      '<button type="button" class="mini danger" data-v3a="comp-del" data-id="' + E(item.id) + '">✕</button>' +
      '</div></div>';
  }
  function compFields(item) {
    item = item || {};
    return [
      { label: 'Document / obligation', value: item.label || '', ph: 'Ex. Assurance du local' },
      { label: 'Type', type: 'select', options: CTYPES, value: item.type || 'autre' },
      { label: 'Échéance', type: 'date', value: item.date || plus(30) },
      { label: 'Référence', value: item.ref || '', ph: 'Numéro, organisme…' },
      { label: 'Notes', type: 'textarea', value: item.notes || '', ph: 'Où est l’original ? Qui s’en occupe ?' }
    ];
  }
  function newComp() {
    ask('Nouvelle échéance', compFields({}), 'Un rappel pour un document important. Vérifiez toujours les obligations officielles.').then(function (vals) {
      if (!vals) return;
      var label = clean(vals[0], 140);
      if (!label) return notify('Donnez un nom au document.');
      var v = ensure();
      v.compliance.push({ id: uid(), label: label, type: vals[1] || 'autre', date: vals[2] || plus(30), ref: clean(vals[3], 100), notes: clean(vals[4], 2000) });
      saveIt(); refresh(); notify('Échéance ajoutée.');
    });
  }
  function editComp(item) {
    ask('Modifier l’échéance', compFields(item), 'Ajustez la date ou la référence.').then(function (vals) {
      if (!vals) return;
      item.label = clean(vals[0], 140) || item.label;
      item.type = vals[1] || item.type; item.date = vals[2] || item.date;
      item.ref = clean(vals[3], 100); item.notes = clean(vals[4], 2000);
      saveIt(); refresh(); notify('Échéance mise à jour.');
    });
  }
  function conformite() {
    var v = ensure();
    var sorted = v.compliance.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var soon = sorted.filter(function (x) { var d = dayDiff(x.date); return d != null && d <= 30; });
    return '<section class="card"><div class="v3-sec-head"><h2>Conformité & échéances</h2><button type="button" class="btn" data-v3a="comp-new">+ Échéance</button></div>' +
      '<p class="sub">Un endroit unique pour les documents qui ont une date : impôts, statistiques, assurances, bail, licences et contrats.</p>' +
      '<div class="kpis"><div class="kpi"><span>Suivis</span><b>' + v.compliance.length + '</b></div><div class="kpi"><span>À traiter sous 30 j</span><b class="' + (soon.length ? 'neg' : '') + '">' + soon.length + '</b></div></div>' +
      (sorted.length ? sorted.map(compCard).join('') : '<div class="empty"><p>Aucune échéance suivie.</p><button type="button" class="btn" data-v3a="comp-new">Ajouter un document</button></div>') +
      '<p class="hint">Ce module est un rappel personnel. Il ne remplace pas un conseil juridique ou fiscal.</p></section>';
  }

  function resCard(r, i) {
    var search = (r.cat + ' ' + r.title + ' ' + r.body.join(' ')).toLowerCase();
    return '<details class="v3-res" data-search="' + E(search) + '">' +
      '<summary><span class="v3-res-title">' + E(r.title) + '</span><span class="v3-tag">' + E(r.cat) + '</span></summary>' +
      '<div class="v3-res-body">' + r.body.map(function (p) { return '<p>' + E(p) + '</p>'; }).join('') + '</div>' +
      '<button type="button" class="mini" data-v3a="copy-res" data-i="' + i + '">Copier le texte</button>' +
      '</details>';
  }
  function noteCard(n) {
    return '<div class="v3-item"><div class="v3-item-main"><div class="v3-item-title"><b>' + E(n.title) + '</b><span class="v3-tag">Note</span></div>' +
      '<div class="v3-note">' + E(n.body).replace(/\n/g, '<br>') + '</div><small>' + E(dfr(n.date)) + '</small></div>' +
      '<div class="v3-item-actions"><button type="button" class="mini danger" data-v3a="note-del" data-id="' + E(n.id) + '" aria-label="Supprimer">✕</button></div></div>';
  }
  function planBody() {
    var v = ensure(), done = PLAN.filter(function (x) { return v.plan[x[0]]; }).length;
    var pctDone = Math.round(done / PLAN.length * 100);
    return '<h3 class="v3-h3">Plan 90 jours</h3><p class="sub">Neuf actions simples, trois par mois, pour remettre de l’ordre sans tout changer d’un coup.</p>' +
      '<div class="v3-bar"><i style="width:' + pctDone + '%"></i></div><p class="hint">' + done + ' / ' + PLAN.length + ' actions terminées</p>' +
      [1, 2, 3].map(function (ph) {
        return '<h4 class="v3-phase">Mois ' + ph + '</h4>' + PLAN.filter(function (x) { return x[1] === ph; }).map(function (x) {
          return '<label class="v3-check"><input type="checkbox" data-v3a="plan" data-key="' + E(x[0]) + '"' + (v.plan[x[0]] ? ' checked' : '') + '><span>' + E(x[2]) + '</span></label>';
        }).join('');
      }).join('');
  }
  function ressources() {
    var v = ensure();
    var notes = v.notes.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return '<section class="card"><h2>Bibliothèque de ressources</h2>' +
      '<p class="sub">Des repères intemporels pour vendre, gérer l’argent, organiser un projet et tenir la maison. Tout est lisible hors ligne.</p>' +
      '<input id="v3-res-q" type="search" placeholder="Chercher : prix, stock, client, budget…" autocomplete="off">' +
      '<div id="v3-res-list" class="v3-res-list">' + RES.map(resCard).join('') + '</div>' +
      '<p class="hint" id="v3-res-empty" hidden>Aucune ressource pour cette recherche.</p>' +
      '</section>' +
      '<section class="card"><div class="v3-sec-head"><h2>Mes notes</h2><button type="button" class="btn" data-v3a="note-new">+ Note</button></div>' +
      '<p class="sub">Une idée, un contact, une procédure qui marche : écrivez-la ici, elle part avec votre sauvegarde.</p>' +
      (notes.length ? notes.map(noteCard).join('') : '<p class="hint">Aucune note personnelle.</p>') + '</section>' +
      '<section class="card">' + planBody() + '</section>';
  }

  function ritualKeys() { return ['Caisse vérifiée', 'Encaissements notés', 'Stock regardé', 'Agenda du jour', 'Sauvegarde faite']; }
  function rituals() {
    var v = ensure(), d = iso(today());
    var r = v.rituals[d] || (v.rituals[d] = {});
    var done = ritualKeys().filter(function (k) { return r[k]; }).length;
    return '<section class="card"><h2>Rituel du jour</h2><p class="sub">Cinq gestes courts. Faites-les avant d’ouvrir une nouvelle dépense.</p>' +
      ritualKeys().map(function (k, i) {
        return '<label class="v3-check"><input type="checkbox" data-v3a="ritual" data-k="' + i + '"' + (r[i] ? ' checked' : '') + '><span>' + E(k) + '</span></label>';
      }).join('') +
      '<div class="v3-bar"><i style="width:' + Math.round(done / 5 * 100) + '%"></i></div><p class="hint">' + done + ' / 5 aujourd’hui</p></section>';
  }
  function todayStats() {
    var st = S_(), d = iso(today()), inv = arr(st.invoices);
    var sold = 0, paid = 0;
    inv.forEach(function (iv) {
      if (String(iv.date).slice(0, 10) === d) sold += N(iv.total);
      arr(iv.payments).forEach(function (p) { if (String(p.date).slice(0, 10) === d) paid += N(p.amt); });
    });
    var openTasks = arr(st.tasks).filter(function (t) { return !t.done && String(t.due || '').slice(0, 10) <= d; }).length;
    return { sold: sold, paid: paid, tasks: openTasks, invoices: inv.filter(function (iv) { try { return A.invoiceRemaining(iv) > 0.5; } catch (e) { return false; } }).length };
  }
  function priorities() {
    var st = S_(), v = ensure(), out = [], d = iso(today());
    arr(st.tasks).forEach(function (t) {
      if (!t.done && t.due && String(t.due).slice(0, 10) <= d) out.push({ t: 'Tâche : ' + t.title, s: 'échéance ' + dfr(t.due), g: 'taches', c: 'wa' });
    });
    arr(st.invoices).forEach(function (iv) {
      var due = String(iv.ech || '').slice(0, 10);
      var rest = 0; try { rest = A.invoiceRemaining(iv); } catch (e) { rest = Math.max(0, N(iv.total) - N(iv.paid)); }
      if (rest > 0.5 && due && due <= d) out.push({ t: 'Encaisser ' + (iv.no || 'facture'), s: C(rest) + ' · échéance ' + dfr(due), g: 'clients', c: 'no' });
    });
    arr(st.products).forEach(function (p) {
      var stock = 0; try { stock = prodAgg(p).stock; } catch (e) { stock = N(p.stock); }
      if (stock <= N(p.minStock)) out.push({ t: 'Stock bas : ' + p.name, s: stock + ' ' + (p.unit || '') + ' restant(s)', g: 'produits', c: 'wa' });
    });
    v.projects.forEach(function (p) {
      var dd = dayDiff(p.due);
      if (p.status !== 'termine' && dd != null && dd <= 14) out.push({ t: 'Chantier : ' + p.name, s: (dd < 0 ? 'en retard de ' + Math.abs(dd) + ' j' : 'dans ' + dd + ' j'), g: 'projets', c: dd < 0 ? 'no' : 'wa' });
    });
    v.compliance.forEach(function (c) {
      var dd = dayDiff(c.date);
      if (dd != null && dd <= 30) out.push({ t: 'Échéance : ' + c.label, s: (dd < 0 ? 'expiré' : 'dans ' + dd + ' j'), g: 'projets', c: dd < 0 ? 'no' : 'wa' });
    });
    v.agenda.forEach(function (e) {
      if (!e.done && dayDiff(e.date) === 0) out.push({ t: 'Agenda : ' + e.title, s: (e.time || '') + ' · ' + eventLabel(e.type), g: 'projets', c: '' });
    });
    var rank = { no: 0, wa: 1, '': 2 };
    out.sort(function (a, b) { return (rank[a.c] || 0) - (rank[b.c] || 0); });
    return out.slice(0, 8);
  }
  function jour() {
    var v = ensure(), stats = todayStats(), pr = priorities();
    return '<section class="card v3-hero"><span class="v3-eyebrow">Aujourd’hui</span><h2>' + E(dlong(iso(today()))) + '</h2>' +
      '<p class="sub">Trois chiffres, les urgences, puis le rituel. Le but n’est pas de tout faire : c’est de faire ce qui compte.</p>' +
      '<div class="kpis"><div class="kpi"><span>Ventes du jour</span><b>' + C(stats.sold) + '</b></div>' +
      '<div class="kpi"><span>Encaissé</span><b>' + C(stats.paid) + '</b></div>' +
      '<div class="kpi"><span>Factures ouvertes</span><b>' + stats.invoices + '</b></div></div></section>' +
      '<section class="card"><div class="v3-sec-head"><h2>À traiter</h2><button type="button" class="mini" data-v3a="refresh-home">Actualiser</button></div>' +
      (pr.length ? pr.map(function (x) {
        return '<div class="v3-prio"><span class="v3-dot ' + E(x.c) + '"></span><div><b>' + E(x.t) + '</b><small>' + E(x.s) + '</small></div>' +
          '<button type="button" class="mini" data-g="' + E(x.g) + '">Voir</button></div>';
      }).join('') : '<div class="empty"><p>Rien d’urgent. Profitez-en pour préparer la suite.</p></div>') + '</section>' +
      rituals() +
      '<section class="card"><h2>Raccourcis</h2><div class="v3-actions">' +
      '<button type="button" class="btn s" data-g="vente-new">Nouvelle vente</button>' +
      '<button type="button" class="btn s" data-g="tache-new">Nouvelle tâche</button>' +
      '<button type="button" class="btn s" data-v3a="proj-new">Nouveau chantier</button>' +
      '<button type="button" class="btn s" data-v3a="ev-new">Nouvel événement</button></div></section>';
  }

  function tabsBar() {
    var v = ensure();
    return '<div class="v3-tabs" role="tablist" aria-label="Projets et quotidien">' + TABS.map(function (t) {
      return '<button type="button" role="tab" data-v3tab="' + t[0] + '" class="' + (v.tab === t[0] ? 'on' : '') + '" aria-selected="' + (v.tab === t[0]) + '"><span class="v3-tab-ic">' + t[2] + '</span>' + E(t[1]) + '</button>';
    }).join('') + '</div>';
  }
  function hub() {
    var v = ensure(), body = '';
    if (v.tab === 'outils') {
      try { body = BASE ? BASE() : ''; } catch (e) { body = '<section class="card"><p>Les outils ne sont pas disponibles.</p></section>'; }
    } else if (v.tab === 'chantiers') body = chantiers();
    else if (v.tab === 'agenda') body = agenda();
    else if (v.tab === 'ressources') body = ressources();
    else if (v.tab === 'conformite') body = conformite();
    else body = jour();
    return '<section class="card v3-head"><h2>Projets & quotidien</h2><p class="sub">Le même espace pour préparer, agir et garder la mémoire : outils de gestion, chantiers, agenda, ressources et échéances.</p>' + tabsBar() + '</section>' + body;
  }

  function pruneNav() {
    var nav = document.getElementById('nav');
    if (!nav) return;
    var keep = ['home', 'ventes', 'clients', 'projets', 'taches'];
    Array.prototype.slice.call(nav.querySelectorAll('button')).forEach(function (b) {
      if (b.id === 'v3-more') return;
      if (keep.indexOf(b.dataset.g) < 0) b.remove();
    });
    keep.forEach(function (g) {
      var b = nav.querySelector('[data-g="' + g + '"]');
      if (b) nav.appendChild(b);
    });
    var mvb = document.getElementById('v3-more');
    if (mvb) nav.appendChild(mvb);
    if (!document.getElementById('v3-more')) {
      var more = document.createElement('button');
      more.type = 'button'; more.id = 'v3-more'; more.setAttribute('aria-label', 'Toutes les rubriques');
      more.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>Plus';
      more.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var mb = document.getElementById('mb'); if (mb) mb.click();
      });
      nav.appendChild(more);
    }
    nav.classList.add('v3-nav');
  }

  function patchBrand() {
    try {
      document.documentElement.setAttribute('data-app-version', '3.2.2');
      var m = document.querySelector('meta[name="app-version"]'); if (m) m.setAttribute('content', '3.2.2');
      var d = document.querySelector('meta[name="description"]');
      if (d) d.setAttribute('content', 'Marketing Automatique V3.2.5 Horizon — plateforme intégrée : commerce, finances, agriculture, éducation, famille, projets, documents, maison, transport, associations, apprentissage et intelligence décisionnelle. Le moteur de ventes, de facturation, de synchronisation et de sauvegarde existant est conservé.');
      document.title = 'Marketing Automatique · V3.2.5 · Horizon';
      var vt = document.getElementById('verTag'); if (vt) vt.textContent = 'V3.2.5 · Horizon';
    } catch (e) {}
  }

  function homeCard() {
    var st = todayStats(), pr = priorities();
    return '<section class="card"><div class="v3-sec-head"><h2>Aujourd’hui, en un coup d’œil</h2><button class="mini" data-g="projets">Ouvrir</button></div>' +
      '<div class="kpis"><div class="kpi"><span>Ventes</span><b>' + C(st.sold) + '</b></div><div class="kpi"><span>Encaissé</span><b>' + C(st.paid) + '</b></div><div class="kpi"><span>Urgences</span><b>' + pr.length + '</b></div></div>' +
      '<p class="hint">' + (pr.length ? E(pr[0].t) + (pr.length > 1 ? ' · +' + (pr.length - 1) + ' autre(s)' : '') : 'Rien d’urgent aujourd’hui.') + '</p></section>';
  }

  function init() {
    if (typeof VIEWS === 'undefined' || typeof TITLES === 'undefined') return;
    if (!VIEWS.projets) { setTimeout(init, 80); return; }
    if (VIEWS.projets.__v3hub) { pruneNav(); return; }
    BASE = VIEWS.projets;
    VIEWS.projets = hub;
    VIEWS.projets.__v3hub = true;
    TITLES.projets = 'Projets & quotidien';
    if (typeof TITLES_V31 !== 'undefined' && TITLES_V31) TITLES_V31.projets = 'Projets & quotidien';
    patchBrand();
    pruneNav();
    setTimeout(pruneNav, 500);
    setTimeout(pruneNav, 1500);
    if (!VIEWS.home.__v3home) {
      var oldHome = VIEWS.home;
      VIEWS.home = function () { return oldHome() + homeCard(); };
      VIEWS.home.__v3home = true;
    }
    var ml = document.querySelector('#menu [data-g="projets"]');
    if (ml) ml.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M4 20V10l8-6 8 6v10z"/><path d="M9 20v-6h6v6"/></svg>Projets &amp; quotidien';
  }

  function injectCss() {
    if (document.getElementById('ma-v3-css')) return;
    var css = [
      '.v3-head{margin-bottom:6px}',
      '.v3-head>h2{font-size:1.18em}',
      '.v3-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;overflow:visible;padding:8px 0 2px;margin:4px -2px 0}',
      '.v3-tabs::-webkit-scrollbar{display:none}',
      '.v3-tabs button{width:100%;border:1px solid var(--line);background:var(--sf2);color:var(--ink);border-radius:999px;padding:8px 11px;font:600 .8em/1.1 inherit;cursor:pointer;white-space:nowrap;min-height:36px}',
      '.v3-tabs button.on{background:var(--ac);border-color:var(--ac);color:var(--btnfg)}',
      '.v3-tabs .v3-tab-ic{opacity:.7;margin-right:3px}',
      '.v3-hero{border-left:3px solid var(--ac)}',
      '.v3-eyebrow{font-size:.7em;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ac)}',
      '.v3-hero h2{margin:2px 0 4px;text-transform:capitalize}',
      '.v3-sec-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.v3-sec-head h2,.v3-sec-head h3{margin:0}',
      '.v3-h3{margin:16px 0 4px;font-size:1em}',
      '.v3-phase{margin:14px 0 4px;font-size:.8em;color:var(--mut);text-transform:uppercase;letter-spacing:.08em}',
      '.v3-item{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;border-top:1px solid var(--line2);padding:11px 0}',
      '.v3-item:first-child{border-top:0;padding-top:2px}',
      '.v3-item-main{min-width:0;flex:1}',
      '.v3-item-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
      '.v3-item-title b{font-size:.94em;overflow-wrap:anywhere}',
      '.v3-item small{color:var(--mut);display:block;margin-top:3px}',
      '.v3-item-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end}',
      '.v3-muted{opacity:.62}',
      '.v3-note{margin-top:6px;padding:8px 10px;border-left:2px solid var(--line2);background:var(--sf2);border-radius:0 8px 8px 0;font-size:.82em;color:var(--mut);overflow-wrap:anywhere}',
      '.v3-meta{display:flex;gap:8px;flex-wrap:wrap;font-size:.72em;color:var(--mut);margin-top:4px}',
      '.v3-bar{height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:8px 0 3px}',
      '.v3-bar i{display:block;height:100%;background:var(--ac);border-radius:99px;transition:width .2s}',
      '.v3-check{display:flex;align-items:flex-start;gap:9px;padding:8px 0;border-top:1px solid var(--line2);font-size:.9em}',
      '.v3-check:first-child{border-top:0}',
      '.v3-check input{width:18px;height:18px;flex:none;margin:2px 0 0}',
      '.v3-check-body{min-width:0;flex:1}.v3-check-body b.done{text-decoration:line-through;color:var(--mut)}',
      '.v3-check-body small{display:block;color:var(--mut);font-size:.75em;margin-top:2px}',
      '.v3-prio{display:flex;align-items:center;gap:9px;border-top:1px solid var(--line2);padding:9px 0}.v3-prio:first-child{border-top:0}',
      '.v3-prio>div{min-width:0;flex:1}.v3-prio b{display:block;font-size:.9em;overflow-wrap:anywhere}.v3-prio small{color:var(--mut);font-size:.75em}',
      '.v3-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--mut)}.v3-dot.no{background:var(--bad,#c0392b)}.v3-dot.wa{background:#b26a00}.v3-dot.ok{background:var(--ac)}',
      '.v3-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}',
      '.v3-res-list{margin-top:10px}',
      '.v3-res{border-top:1px solid var(--line2);padding:9px 0}.v3-res:first-child{border-top:0}',
      '.v3-res summary{display:flex;gap:8px;align-items:center;justify-content:space-between;cursor:pointer;list-style:none;padding:4px 0;font-weight:650;font-size:.9em}',
      '.v3-res summary::-webkit-details-marker{display:none}',
      '.v3-res-title{min-width:0;overflow-wrap:anywhere}.v3-tag{flex:none;font-size:.62em;font-weight:700;color:var(--ac);background:var(--ac-soft);border-radius:99px;padding:3px 7px;text-transform:uppercase;letter-spacing:.04em}',
      '.v3-res-body p{margin:8px 0 0;font-size:.84em;line-height:1.55;color:var(--ink)}',
      '.v3-detail-top{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}',
      '.v3-detail h2{margin:2px 0 3px;font-size:1.2em}',
      '#v3-res-q{width:100%;margin:6px 0 2px}',
      '#nav.v3-nav button{flex:1 1 0;min-width:0;padding-left:4px;padding-right:4px}',
      '@media(max-width:700px){#nav.v3-nav button{font-size:10px}#nav.v3-nav button .ic{width:16px;height:16px}}',
      '#v3-more{order:99}',
      '.v3-models{margin:10px 0;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--sf2)}',
      '.v3-models summary{cursor:pointer;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.v3-model-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:10px}',
      '.v3-model{text-align:left;border:1px solid var(--line);background:var(--sf);border-radius:10px;padding:9px;cursor:pointer;color:var(--ink);font:inherit;min-height:62px}',
      '.v3-model b{display:block;font-size:.82em;line-height:1.2}',
      '.v3-model span{display:block;margin-top:4px;font-size:.68em;color:var(--mut)}',
      '.v3-expense{border-left:2px solid var(--ac);padding-left:9px}',
      '.v3-expense .v3-item-title b{font-size:.9em}',
      '@media(min-width:640px){.v3-model-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.v3-actions{grid-template-columns:repeat(4,1fr)}.v3-tabs{display:flex;flex-wrap:nowrap;overflow-x:auto}.v3-tabs button{width:auto;flex:0 0 auto}}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'ma-v3-css'; st.textContent = css; document.head.appendChild(st);
  }

  /* ---- événements ---- */
  document.addEventListener('click', function (e) {
    var tab = e.target.closest && e.target.closest('[data-v3tab]');
    if (tab) {
      e.preventDefault(); e.stopPropagation();
      var v = ensure(); v.tab = tab.getAttribute('data-v3tab');
      saveIt(); refresh(); window.scrollTo(0, 0); return;
    }
    var b = e.target.closest && e.target.closest('[data-v3a]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var a = b.getAttribute('data-v3a'), id = b.getAttribute('data-id'), v = ensure();
    if (a === 'proj-new') return openProject();
    if (a === 'model') { var mo = MODELS[N(b.getAttribute('data-i'))]; if (mo) openProject({ type: mo.type, name: mo.name, notes: mo.note }); return; }
    if (a === 'proj-open') { v.open = id; saveIt(); refresh(); return; }
    if (a === 'proj-back') { v.open = ''; saveIt(); refresh(); return; }
    if (a === 'proj-edit') { var p = v.projects.find(function (x) { return x.id === id; }); if (p) editProject(p); return; }
    if (a === 'proj-del') { var pd = v.projects.find(function (x) { return x.id === id; }); if (pd) delProject(pd); return; }
    if (a === 'ms-add') { var pm = v.projects.find(function (x) { return x.id === id; }); if (pm) addMilestone(pm); return; }
    if (a === 'exp-add') { var pe = v.projects.find(function (x) { return x.id === id; }); if (pe) addExpense(pe); return; }
    if (a === 'exp-del') {
      var px = v.projects.find(function (x) { return x.id === id; });
      if (!px) return;
      var xid = b.getAttribute('data-xid');
      yes('Supprimer cette dépense ?', 'Supprimer', 'Le total du chantier sera recalculé.').then(function (ok) {
        if (!ok) return;
        px.expenses = arr(px.expenses).filter(function (x) { return x.id !== xid; });
        saveIt(); refresh(); notify('Dépense supprimée.');
      });
      return;
    }
    if (a === 'ms-tog') {
      var pt = v.projects.find(function (x) { return x.id === id; });
      if (pt) { var m = arr(pt.milestones).find(function (x) { return x.id === b.getAttribute('data-mid'); }); if (m) { m.done = b.checked; saveIt(); refresh(); } }
      return;
    }
    if (a === 'ms-del') {
      var px = v.projects.find(function (x) { return x.id === id; });
      if (px) { px.milestones = arr(px.milestones).filter(function (x) { return x.id !== b.getAttribute('data-mid'); }); saveIt(); refresh(); }
      return;
    }
    if (a === 'ev-new') return newEvent();
    if (a === 'ev-tog') { var ev = v.agenda.find(function (x) { return x.id === id; }); if (ev) { ev.done = b.checked; saveIt(); refresh(); } return; }
    if (a === 'ev-del') {
      yes('Supprimer cet événement ?', 'Supprimer', 'Il sera retiré de l’agenda.').then(function (ok) {
        if (!ok) return; v.agenda = v.agenda.filter(function (x) { return x.id !== id; }); saveIt(); refresh();
      });
      return;
    }
    if (a === 'ev-ics') { var ev2 = v.agenda.find(function (x) { return x.id === id; }); if (ev2) makeIcs(ev2); return; }
    if (a === 'comp-new') return newComp();
    if (a === 'comp-edit') { var c = v.compliance.find(function (x) { return x.id === id; }); if (c) editComp(c); return; }
    if (a === 'comp-renew') {
      var cr = v.compliance.find(function (x) { return x.id === id; });
      if (cr) { var base = parseD(cr.date) || today(); if (base < today()) base = today(); var nd = new Date(base.getTime()); nd.setFullYear(nd.getFullYear() + 1); cr.date = iso(nd); saveIt(); refresh(); notify('Échéance reportée d’un an.'); }
      return;
    }
    if (a === 'comp-del') {
      yes('Supprimer cette échéance ?', 'Supprimer', 'Le rappel sera retiré.').then(function (ok) {
        if (!ok) return; v.compliance = v.compliance.filter(function (x) { return x.id !== id; }); saveIt(); refresh();
      });
      return;
    }
    if (a === 'note-new') {
      ask('Nouvelle note', [
        { label: 'Titre', value: '', ph: 'Ex. Fournisseur de riz' },
        { label: 'Note', type: 'textarea', value: '', ph: 'Ce qu’il faut retenir…' }
      ], 'Une note courte et datée vaut mieux qu’un souvenir flou.').then(function (vals) {
        if (!vals) return;
        var title = clean(vals[0], 120); if (!title) return notify('Donnez un titre à la note.');
        v.notes.unshift({ id: uid(), title: title, body: clean(vals[1], 3000), date: iso(today()) });
        saveIt(); refresh(); notify('Note enregistrée.');
      });
      return;
    }
    if (a === 'note-del') {
      yes('Supprimer cette note ?', 'Supprimer', 'Elle sera retirée de votre bibliothèque.').then(function (ok) {
        if (!ok) return; v.notes = v.notes.filter(function (x) { return x.id !== id; }); saveIt(); refresh();
      });
      return;
    }
    if (a === 'copy-res') {
      var r = RES[N(b.getAttribute('data-i'))];
      if (!r) return;
      var txt = r.title + '\n\n' + r.body.join('\n\n');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { notify('Texte copié.'); }, function () { notify('Copie impossible : sélectionnez le texte.'); });
      else notify('Copie non disponible dans ce navigateur.');
      return;
    }
    if (a === 'plan') { v.plan[b.getAttribute('data-key')] = !!b.checked; saveIt(); refresh(); return; }
    if (a === 'ritual') { var d = iso(today()); var r = v.rituals[d] || (v.rituals[d] = {}); r[b.getAttribute('data-k')] = !!b.checked; saveIt(); refresh(); return; }
    if (a === 'refresh-home') { refresh(); return; }
  }, false);

  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'v3-res-q') return;
    var q = String(e.target.value || '').toLowerCase().trim();
    var list = document.getElementById('v3-res-list'); if (!list) return;
    var shown = 0;
    Array.prototype.forEach.call(list.querySelectorAll('.v3-res'), function (el) {
      var hit = !q || (el.getAttribute('data-search') || '').indexOf(q) >= 0;
      el.hidden = !hit; if (hit) shown++;
    });
    var empty = document.getElementById('v3-res-empty'); if (empty) empty.hidden = shown > 0;
  }, false);

  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function makeIcs(ev) {
    var d = parseD(ev.date) || today();
    var ymd = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    var tm = (ev.time || '09:00').replace(':', '');
    if (tm.length === 4) tm += '00';
    var dt = ymd + 'T' + tm;
    var end = new Date(d.getTime());
    if (ev.time) { end.setHours(Math.min(23, parseInt(ev.time.split(':')[0], 10) + 1), parseInt(ev.time.split(':')[1] || '0', 10)); }
    var endStr = end.getFullYear() + pad(end.getMonth() + 1) + pad(end.getDate()) + 'T' + pad(end.getHours()) + pad(end.getMinutes()) + '00';
    var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marketing Automatique//V3//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:' + ev.id + '@marketing-automatique', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z',
      'DTSTART:' + dt, 'DTEND:' + endStr, 'SUMMARY:' + icsEscape(ev.title),
      'DESCRIPTION:' + icsEscape((ev.notes || '') + (ev.type ? ' (' + eventLabel(ev.type) + ')' : '')),
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var blob = new Blob([txt], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'agenda-' + String(ev.title || 'evenement').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) + '.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    notify('Fichier calendrier créé.');
  }

  /* ---- pont public pour la couche plateforme V3.1 ---- */
  A.ask = ask; A.yes = yes; A.money = C; A.esc = E; A.num = N; A.arr = arr;
  A.notify = notify; A.clean = clean; A.dfr = dfr; A.iso = iso; A.uid = uid; A.today = today;
  A.v3state = ensure;

  /* ---- démarrage ---- */
  injectCss();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); }, { once: true });
  else init();
  setTimeout(function () { pruneNav(); }, 800);
  setTimeout(patchBrand, 300);
})();
