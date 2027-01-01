# ARGOS — Poste de commandement (`apps/web`)

Application web de commandement (vue nationale) pour la gestion des
catastrophes.

**Next.js 15 (App Router) · React 19 · TypeScript strict · Tailwind CSS ·
Zustand · MapLibre GL.** Port **3004**.

Recréation haute-fidélité de la référence de design `references/design-handoff/`,
à lire comme une **spécification** (son runtime de prototype `support.js`
n'est pas réutilisé).

> Documentation détaillée — écrans, store, i18n, carte, conventions :
> [docs/05-frontend.md](../../docs/05-frontend.md).

---

## Démarrage

Depuis la racine du dépôt, `npm run dev` lance le web et l'API ensemble.
Pour le web seul :

```bash
npm install
npm run dev          # http://localhost:3004
npm run build
npm run typecheck    # tsc --noEmit (strict)
```

Variable d'environnement : `NEXT_PUBLIC_API_URL`
(défaut `http://127.0.0.1:3005`).

## État

Frontend **entièrement câblé sur l'API ARGOS**, en contract-first.
L'authentification, l'IAM, les feature flags, l'audit **et toutes les données
du domaine** (incidents, unités, hôpitaux, fil d'événements, dispatching,
catalogue des modules, sismologie, météo) sont servis par l'API NestJS et
chargés dans le store via le client généré.

`src/lib/data/` ne conserve que des types et des données de
référence/présentation : géographie, routes d'animation de la carte,
générateurs de rosters de détail.

## Règles

1. **Contrat d'abord** — consommer uniquement le client généré
   (`src/lib/api-client/`). **Aucun `fetch` écrit à la main** vers l'API.
   Ces fichiers sont générés : ne pas les éditer.
2. **i18n obligatoire** — toute chaîne affichée passe par `lib/i18n/`,
   déclarée dans les **trois** langues. Jamais de texte en dur.
3. **Le design system fait foi** — couleurs en tokens (`bg-surface`, `text-fg`,
   `border-line`…), composants de `components/ui/`, gabarit de page commun :
   [docs/11-design-system.md](../../docs/11-design-system.md). **Ne pas inventer
   de couleurs, ne pas en écrire en dur.**
4. **Le masquage n'est pas de la sécurité** — le frontend cache ce que l'API
   refuse déjà. Voir [docs/04-securite.md](../../docs/04-securite.md).
5. **Souveraineté** — ressources auto-hébergées uniquement (polices dans
   `public/fonts`). Aucun CDN, aucune analytics, aucune nouvelle dépendance
   runtime sans ADR.
6. `strict: true`, pas de `any` ni de `any` implicite, énumérations traitées
   exhaustivement.

## Structure

```
src/
├── app/            l'accueil et les routes, rangées par section :
│                   anticipation/ · capacite/ · operations/ · simulation/
│                   · administration/ · profil/
├── components/
│   ├── shell/      coquille : barre du haut, menu de section, bandeau de
│   │               contexte, recherche d'écran, écrans de connexion, Copilot
│   ├── ui/         système de composants (Panel, Segmented, Table, Modal…)
│   ├── sections/   page d'accueil d'une section
│   ├── emblems/    emblèmes des quatre sections (3D sur l'accueil)
│   ├── charts/     graphiques
│   ├── map/        MapCanvas — la carte ; ops/ la carte opérationnelle, layers/ une couche par fichier
│   ├── simulation/ SimWorkspace — l'espace de modélisation et le panneau de chaque modèle
│   ├── flux/       fil d'événements, alerte sismique, pop-up météo
│   ├── incidents/  wizard de déclaration, aperçu de localisation
│   ├── dashboard/  situation nationale, conscience situationnelle
│   ├── health/ · morgue/ · opsnet/ · responsibility/   capacité
│   └── org/        modales d'ajout (unité, hôpital)
└── lib/
    ├── nav.ts      modèle de navigation : sections, groupes, écrans, visibilité
    ├── store.ts    store Zustand — source de vérité côté client
    ├── api-client/ types générés depuis l'OpenAPI (NE PAS ÉDITER)
    ├── i18n/       translations · modules · areas/ (un jeu par aire)
    ├── data/       types + référence (seed, dispatch, grades, users)
    ├── map/        style, markers, cities, morocco, overlay, routing
    ├── ai/         assistant IA (LLM local)
    └── types.ts    types du domaine
```

## Écrans

Un accueil à quatre sections — **Anticipation** (veille, sismologie,
prédiction, analytique, ORSEC, plans), **Capacité** (unités, personnel, OPSnet,
traceurs, Hospinet, morgue, moyens, abris), **Opérations** (mosaïque des
incidents, registre, fiche d'incident, situation nationale, carte,
répartition, triage, bons de travail, dommages, ICS, rapports, communication),
**Simulation** (NRBC, feux, crues, trafic aérien, What-if, substances) — plus
l'administration (utilisateurs, paramètres) et le profil.

Tableau détaillé : [docs/05-frontend.md § 3](../../docs/05-frontend.md#3-écrans).

Transverse : thème clair/sombre persisté, i18n **FR / AR / EN** avec **RTL**
complet en arabe (police Amiri auto-hébergée), simulation temps réel (fil
d'événements et convois), toasts, changement de rôle en session pour les
comptes multi-rôles.

## Ajouter un écran

1. `src/app/<section>/<route>/page.tsx`, sur le gabarit du
   [design system](../../docs/11-design-system.md)
2. Le déclarer dans `lib/nav.ts` (`HREF`, icône, groupe d'une section)
3. Ajouter les chaînes dans les trois langues (`lib/i18n/`, dont `areas/`)
4. Si l'écran est pilotable par rôle : ajouter la fonctionnalité à
   `MODULE_FEATURES` côté API, puis côté poste dans `lib/data/users.ts`
   (`API_FEATURE_OF`, `MODULE_FEATURES`, `DEFAULT_ROLE_FEATURES`) ; les deux
   tables par défaut sont figées par un test de chaque côté
5. Consommer les données via le store, jamais par un `fetch` direct
6. **Vérifier dans le navigateur** — le typecheck ne suffit pas
