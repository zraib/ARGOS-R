# ADR 0015 — Quatre sections, un accueil, un design system à tokens

- **Statut :** accepté
- **Date :** 2026-12-02
- **Portée :** `apps/web` uniquement — `src/lib/nav.ts`, `src/app/**` (routes
  rangées par section), `legacy-routes.mjs` et `next.config.mjs`
  (redirections), `src/components/shell/` (coquille), `src/app/globals.css` et
  `tailwind.config.ts` (tokens), `src/components/ui/`,
  `src/components/emblems/` (emblèmes 3D), `src/lib/i18n/areas/`. L'API et son
  contrat ne changent pas.

## Contexte

La plateforme comptait une trentaine d'écrans posés à plat dans une barre
latérale : tableau de bord, incidents, carte, puis trois groupes repliables.
L'ordre racontait l'histoire des lots de développement, pas le travail d'un
poste de commandement. Trouver « les abris » ou « le simulateur de crue »
supposait de connaître le menu par cœur.

L'apparence posait un second problème. Le thème sombre empilait des verts
(fond vert, cartes vertes, texte vert clair) : les couleurs d'**état** — le
rouge d'un incident critique, l'ambre d'un hôpital tendu — s'y noyaient. Les
couleurs étaient écrites en double dans chaque écran (`bg-white
dark:bg-rdia-700`…), si bien qu'aucune retouche d'ensemble n'était possible
sans rouvrir tous les fichiers.

Le propriétaire du produit a demandé une refonte complète : après la
connexion, un accueil à **quatre grandes entrées** — Anticipation, Capacité,
Opérations, Simulation —, chaque écran rangé dans la section qui lui
convient, une présentation professionnelle, des objets 3D pour les quatre
entrées.

## Décision

1. **Quatre sections et une aire d'administration.** Chaque écran appartient à
   une seule section :
   - **Anticipation** — veiller, prévoir, planifier : veille (accueil),
     sismologie, prédiction, analytique, tableau ORSEC, plans ;
   - **Capacité** — les moyens opérationnels : unités, personnel, OPSnet,
     traceurs, Hospinet, morgue, moyens et équipements, abris, et les écrans
     des responsables d'entité ;
   - **Opérations** — la mosaïque des incidents (accueil), le registre, la
     fiche de chaque incident, la situation nationale, la carte, la
     répartition, le triage, les bons de travail, les dommages, l'ICS, les
     rapports, la communication ;
   - **Simulation** — panache NRBC, feux de forêt, crues, trafic aérien,
     What-if, bibliothèque de substances ;
   - **Administration** (à part, dans le menu du compte) — utilisateurs,
     paramètres. Le profil reste hors section.
2. **L'adresse dit la section** : `/capacite/hospinet`, `/operations/carte`,
   `/simulation/feux`. Les anciennes adresses (`/hospinet`, `/map`…) sont
   **redirigées** (`legacy-routes.mjs`, redirections temporaires de Next) : un
   favori ou un lien collé dans un message continue de mener à l'écran.
3. **Un seul modèle de navigation** (`lib/nav.ts`) : aires → groupes → écrans,
   avec une seule règle de visibilité (`itemVisible` : restriction de rôle,
   interrupteur de module, matrice rôle → fonctionnalités). La barre du haut,
   le menu de section, la recherche d'écran, l'accueil et la garde de route
   lisent tous ce modèle. Les clés des modules pilotés par l'API
   (`MODULE_FEATURES`, feature flags) gardent leur nom.
4. **Les simulateurs sont des adresses.** Ils s'exécutent toujours sur la
   carte (`MapWorkspace`), mais chacun a sa route, qui ouvre la carte sur le
   bon panneau et l'annonce comme un exercice. Ils suivent l'interrupteur de
   la carte (`gate`).
5. **Une coquille en trois niveaux** : barre du haut (insigne, quatre
   sections, niveau d'alerte, heure, recherche d'écran, notifications, langue,
   thème, compte) ; menu de la section courante (repliable, tiroir sous
   1024 px) ; bandeau de contexte (fil d'Ariane, titre de la page). Un écran
   ne répète plus son titre.
6. **Un design system à tokens.** Les couleurs qui changent avec le thème sont
   des variables CSS (`--bg`, `--surface`, `--fg`, `--accent`, `--sec`…)
   exposées en classes Tailwind (`bg-surface`, `text-fg`, `border-line`,
   `text-sec`). Les surfaces sombres deviennent presque neutres ; l'or reste
   l'accent ; chaque section a une couleur de repère. Les palettes historiques
   (`rdia`, `or`, `gray`) sont **réaccordées** à ces valeurs plutôt que
   supprimées : tout écran existant change d'apparence sans être réécrit, et
   passe aux tokens quand on le retouche. Les contrastes sont vérifiés par un
   test (`design-tokens.test.ts`, WCAG AA). Le détail est dans
   [docs/11-design-system.md](../11-design-system.md).
7. **Des emblèmes 3D pour les quatre sections**, rendus avec three.js sur
   l'accueil seulement : la bibliothèque est chargée à la demande, jamais par
   les autres écrans. Chaque emblème a une image vectorielle de repli (pas de
   WebGL, mouvement réduit, hors de l'accueil).
8. **Les chaînes par aire.** Les libellés nouveaux vivent dans
   `lib/i18n/areas/<aire>.{fr,en,ar}.ts`, typés d'après le français, pour que
   plusieurs personnes travaillent sur des sections différentes sans se
   marcher dessus dans un fichier unique.

## Conséquences

Positives :

- un opérateur trouve un écran par ce qu'il veut faire, pas par l'historique
  du produit ; la recherche d'écran (touche `/`) couvre le reste ;
- les états se lisent : rouge, ambre et vert ne servent plus qu'à cela ;
- une retouche de thème se fait dans un fichier ; un écran neuf n'écrit plus
  de variante `dark:` ;
- la visibilité par rôle est décidée à un seul endroit, et testée.

Négatives :

- **toutes les adresses ont changé.** Les redirections couvrent les liens
  existants, mais la documentation, les captures d'écran et les habitudes
  sont à reprendre ;
- un niveau de navigation de plus : passer d'Hospinet à la carte, c'est
  changer de section (deux clics, ou la recherche) ;
- deux familles de classes cohabitent (tokens et palettes historiques) tant
  que tous les écrans n'ont pas été retouchés ;
- `three` ajoute environ 150 ko compressés, payés sur l'accueil seulement ;
  quatre contextes WebGL y sont ouverts, mis en pause hors champ ;
- les responsables d'entité n'arrivent plus directement sur « Ma
  responsabilité » mais sur l'accueil, où un raccourci y mène.

## Alternatives écartées

- **Garder les adresses à plat et ne changer que le menu.** Moins de
  redirections, mais l'adresse ne dirait pas où l'on est, et le fil d'Ariane,
  la garde de route et le menu devraient s'appuyer sur une table de
  correspondance parallèle.
- **Supprimer les palettes `rdia`/`or` d'un coup.** Plus propre, mais près de 5 000
  occurrences à réécrire en une fois, sans filet visuel : le réaccord donne le
  même gain d'apparence immédiatement et laisse la migration se faire écran
  par écran.
- **Des icônes 3D en images pré-rendues.** Aucun coût d'exécution, mais des
  images figées qui ne suivent ni le thème ni la couleur de la section, et
  qu'on ne peut pas retoucher sans outil 3D. Les scènes procédurales tiennent
  en quelques fichiers de code.
- **Une bibliothèque de composants externe** (Radix, shadcn…). Refusée pour
  l'instant : nouvelle dépendance à auditer sur une station isolée, alors que
  la dizaine de primitives nécessaires existe déjà dans `components/ui/`.
