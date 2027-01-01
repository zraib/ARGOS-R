# Carte du code

Où se trouve quoi, et quelles règles de dépendance tiennent l'ensemble. Ce
document se lit avec [01-architecture.md](01-architecture.md) (les composants
et les flux) et [05-frontend.md](05-frontend.md) (l'application web en détail).
Les chiffres (routes, tests) datent de la passe de refonte du 2 septembre 2026.

## 1. Le dépôt

```
ARGOS-RDIA/
├── apps/api/          API NestJS — monolithe modulaire, hexagonal par module
├── apps/web/          application web Next.js 15 (App Router, React 19)
├── packages/api-client/  contrat de l'API et ses types générés
├── infra/             compose (Postgres+PostGIS+Timescale, Redis, Keycloak,
│                      MinIO, EMQX, martin, Traefik), realm Keycloak, schéma Drizzle
├── docs/              cette documentation + docs/adr/ (décisions)
├── scripts/           dev.mjs (lance API + web) · gen-api-doc.mjs (03-api.md)
├── references/       matériaux hors application : design-handoff/ (référence UI
│                      haute-fidélité, spécification), esri-maxar/ et esri-maxar-map/
└── README.md · package.json (commandes racine)
```

Trois fichiers de pilotage sont **volontairement hors de git** (`.gitignore`) :
`MASTER_PLAN.md` (vision), les règles de travail de l'équipe, `CONTEXT.md`
(journal de session). Ils vivent sur le poste de travail, pas dans le dépôt.

## 2. L'API (`apps/api/src`)

```
src/
├── main.ts · app.module.ts        amorçage, préfixe /api, validation, ETag
├── openapi.ts · openapi-export.ts contrat (Swagger /api/docs, export JSON)
├── config/                        chargement de l'environnement
├── common/
│   ├── guards/       jwt-auth · permissions (default-deny) · scope (ABAC)
│   ├── decorators/   @RequirePermission · @SelfService · @Public
│   │                 · @RequireScope · @AuditMeta · @CurrentUser
│   ├── interceptors/ audit des mutations
│   ├── ports/ · types/ · dev-store.ts (instantané JSON de développement)
├── shared/
│   ├── permissions.ts       LA matrice : 25 rôles × ressources × lettres A/M/R/V
│   └── responsibilities.ts  rattachement ABAC (le périmètre d'un responsable)
├── db/                      schéma Drizzle (cible PostgreSQL)
└── modules/                 douze modules, voir ci-dessous
```

| Module | Entrées HTTP (`http/` ou `*.controller.ts`) | Cœur | Tests |
| --- | --- | --- | --- |
| `health` | `GET /health` (publique) | — | — |
| `iam` | `auth.controller` (login, déconnexion, dev-token, profil, rôle actif, mot de passe) · `iam.controller` (me, rôles, permissions, matrice rôle→fonctionnalités) · `users.controller` (comptes) | `iam.service`, `users.service` | authz, authz-coverage, scope, users, role-features-read, password-change, presence, domain-reads |
| `flags` | `flags.controller` | port + mémoire/Drizzle | flags |
| `audit` | `audit.controller` | journal chaîné | (couvert par authz) |
| `domain` | `http/incidents` · `http/resources` · `http/hospitals` · `http/dashboard` · `http/environment` | `domain.service` (état), `domain.types` (contrat), `domain.analytics` (calculs purs), `catalog`, `deployment`, `visibility`, `incident-types`, `dvi.rules` | visibility, deployment, governance, sitrep, dvi, seed |
| `incident-dashboard` | `GET /incidents/{id}/dashboard`, `GET /incidents/{id}/care-chain` | agrégation par opération, chaîne de prise en charge | incident-dashboard |
| `signals` | `http/signals.controller` | `domain/` règles d'un signalement · `application/` · `infrastructure/` : signaler, confirmer, rattacher, écarter (ADR 0042) |
| `points` | `http/points.controller` | `domain/` règles d'un point · `application/` · `infrastructure/` : synthèse au COIA, point de situation aux autorités civiles (ADR 0047) | authz, architecture |
| `missions` | `http/missions.controller` | `domain/` machine d'états · `application/mission.service` · `ports/` · `infrastructure/` (mémoire, publication opérationnelle) | 5 suites (service, contrat, authz, publisher, architecture) |
| `orders` | `http/orders.controller` | idem, bons de travail ; `infrastructure/registrar` (clôture, retrait, suppression, retards) | 4 suites |
| `nrbc` | `http/nrbc.controller` (identifier le danger, library, substances, plume) | `plume/` moteur ATP-45 · `infrastructure/substance-import` | authz, library, plume.engine |
| `aviation` | `http/aviation.controller` (states, aircraft) | `ports/feed` · `infrastructure/opensky.feed` · `exercise.feed` | aircraft.matching |
| `tracking` | `http/tracking.controller` (trackers, positions, mon partage) | `infrastructure/fmc920.tcp-server` (Codec 8/8E) · `infrastructure/adapters` (le moyen lu dans son registre) · `infrastructure/registrar` (clôture, retrait) · `ports/` | codec8, tracking, authz |
| `comms` | `http/comms.controller` (canaux, messages, canaux privés, annuaire, pièces jointes) | `domain/channels` (qui entre dans quel canal) · `domain/conversations` (messages, membres, lecture) · `application/comms.service` · `ports/` · `infrastructure/` (sièges, instantané, reprise, jeu de démonstration) | 5 suites |
| `realtime` | `realtime.controller` (stream SSE, presence) | `realtime.service` (présence = connexion) · `attachments.service` (liste blanche + octets) | comms |
| `capacity-history` | `http/capacity-history.controller` (relevés de capacité) | `domain/readings` (conservation, lecture selon les droits) · `application/capacity-history.service` · `ports/` · `infrastructure/` (sources, horloge, instantané, jeu de démonstration) | 5 suites |
| `anticipation` | `http/anticipation.controller` (tableau de vigilance, prévision d'une région, projections, séismes) | `domain/` (`hazards` les seuils, `outlook` le tableau, `quakes`, `readiness` ce qui manque, `vigil` les changements, `projection`) · `application/anticipation.service` · `ports/` · `infrastructure/` (`province-weather`, `hazard-feeds`, registres, alertes, vigie) | 12 suites |
| `exercises` | `http/exercises.controller` ; la porte `/api/exercise-world` (`infrastructure/world.proxy`) | `domain/` registre, photo de départ, refus · `application/` · `infrastructure/child-world` (le second processus), `exercise-env` (ce qu'il ne reçoit pas) | 7 suites |

**Règle de dépendance** (vérifiée par `architecture.spec.ts` dans `orders` et
`missions`) : `domain` ne dépend de rien ; `application` dépend de `domain` et
des `ports` ; `infrastructure` implémente les ports ; `http` n'appelle que
`application`. Un import qui remonte le courant fait échouer la suite.

## 3. L'application web (`apps/web/src`)

### Les routes (`app/`)

| Route | Écran |
| --- | --- |
| `/` | connexion, puis accueil à quatre sections |
| `/anticipation/…` | veille, prévisions, sismologie (`components/anticipation/`, lectures pures dans `lib/anticipation/`), retour d'expérience (`lib/retex.ts`), ORSEC (`lib/orsec.ts`), plans (`components/plans/`, `lib/plans.ts`) |
| `/capacite` · `/capacite/…` | tableau de bord de la section ; unités, personnel, OPSnet, traceurs GPS (N-2), Hospinet, morgue, moyens, abris, ma-responsabilité(/gestion), supervision |
| `/operations` · `/operations/incidents` · `/operations/incidents/[id]` | carte et liste des opérations, dispositif, ce qui vient, bilan national ; registre et déclaration ; tableau de bord d'une opération |
| `/operations/…` | carte (2D/3D, satellite, couches, météo), répartition, triage, bons de travail, dommages, ICS, rapports, communication temps réel |
| `/simulation/…` | mode exercice, simulateurs sur la carte (NRBC, feux, crues, trafic aérien), What-If, substances dangereuses (N-3/N-5) |
| `/administration/…` · `/profil` | utilisateurs, paramètres (Super Admin) ; profil |

Le détail est dans [05-frontend.md § 3](05-frontend.md#3-écrans). Les adresses
d'avant le rangement en sections sont redirigées (`apps/web/legacy-routes.mjs`).

### Les couches

```
components/   ce qui se voit — un composant par fichier ; les écrans composés
              rangent leurs sous-composants dans parts/ ou _parts/ ; la carte
              range son rendu par couche dans map/layers/ (fonctions
              impératives + objet d'état, sans React) ; le Copilot range ses
              parties dans shell/copilot/ et ses blocs dans shell/copilot/blocks/
lib/          ce qui se calcule — n'importe JAMAIS components/
lib/store/    l'état client : dix tranches Zustand qui ne s'importent pas
lib/api-client/  le contrat généré — ne pas éditer ; jamais de fetch manuel
              (deux exceptions documentées : le flux SSE et les pièces jointes,
              parce qu'EventSource ne porte pas d'en-tête d'autorisation)
lib/i18n/     trois langues, fichiers séparés, parité vérifiée par test
```

| Dossier de `lib/` | Contenu | Tests |
| --- | --- | --- |
| `store/` | `shared.ts` + `slices/{session,ui,domain,seismic,map,missions,nrbc,realtime,ai,aviation}.ts` | — (comportement couvert par les écrans) |
| `ai/copilot/` | `history.ts` · `answer.ts` · `turn.ts` (la première couche est sur le serveur : `apps/api/src/modules/assistant/copilot/`) | copilot.test, client.test |
| `ai/draft/` | `lexicon.ts` · `semantic.ts` · `pools.ts` · `proposal.ts` | draft.test |
| `ai/whatif/` | moteur de simulation « Et si » | — |
| `anticipation/` | `vigilance` (lire le tableau), `ahead` (ce qui s'annonce au lieu d'une opération), cellules de la carte | vigilance, ahead |
| `map/` | `canvas/{dem,weather-raster,weather-grid,weather-render,quakes,plume}.ts`, `wind.ts`, style, marqueurs | canvas.test, wind.test |
| `charts/` | calculs des graphiques : `scale` (graduations, repères de temps, tracés, étiquettes), `flow` (flux entité → opération), `project` (croquis des sites) | charts-scale |
| `dashboards/` | un fichier par tableau de bord de Capacité (`soins`, `unites`, `abris`, `morgues`, `personnel`, `moyens`), `synthese` (chaîne, points à traiter, régions), `history` (lecture des relevés) | dashboards |
| `maquette/` | `planShelter` : d'une fiche d'abri à son plan de site (`camp`, `building`, `services`, `people`), `present.ts` (ce que l'écran en dit), `sun.ts` ; plan composé : `parts` (composants), `layout` (site, contrôles), `editor` (gestes), `drawing` (tracés 2D) | maquette, maquette-present, maquette-layout |
| `incidents/` | `wizard.ts` : formulaire de déclaration — ce qui manque, appariement d'adresse, rattachement région, charge envoyée, pré-remplissage | wizard.test |
| `realtime/` | `stream.ts` (SSE par `fetch`, reconnexion, arrêt sur 401/403) | realtime-stream.test |
| `tracking/` · `nrbc/` · `hazard/` | traceurs, substances, pictogrammes | tracking, substance, pictograms |
| `i18n/` · `nav.ts` · `roles.ts` · `helpers.ts` | langues (cœur + modules, trois fichiers par jeu), `format.ts` (gabarits `tpl`), navigation, rôles, aides | i18n, format, nav, roles, helpers |

## 4. Le contrat entre les deux

```
apps/api (décorateurs @ApiOperation, DTO)
   └─ npm run contract:sync
        ├─ exporte apps/api/openapi.json (copie de travail)
        ├─ met à jour packages/api-client/openapi.json (LE contrat, versionné)
        ├─ régénère les types du client ─▶ apps/web/src/lib/api-client/
        └─ npm run docs:api ─▶ docs/03-api.md (routes × permissions)
   npm run contract:check — échoue si le contrat versionné ne suit plus le code
```

Toute évolution d'une route suit ce chemin, dans cet ordre. Le web ne connaît
l'API que par le client généré.

## 5. Où mettre une nouveauté

| Je veux… | Je vais dans… |
| --- | --- |
| une nouvelle route API | le module concerné, `http/` ; déclarer `@RequirePermission` (ou `@SelfService`/`@Public`) — sinon `authz-coverage` échoue ; puis le chemin du §4 |
| une règle métier côté API | `domain/` du module (hexagonal) ou une fonction pure à côté du service, avec sa suite jest |
| une permission | `shared/permissions.ts` (une ligne, 25 rôles) puis `npm run docs:roles` |
| un écran | `app/<section>/<route>/page.tsx` + `lib/nav.ts` + trois fichiers i18n ; sous-composants dans `_parts/` ; présentation selon [11-design-system.md](11-design-system.md) |
| un calcul pour l'écran | `lib/<domaine>/` avec un test dans `__tests__/` — pas dans le composant |
| de l'état client | la tranche existante de `lib/store/slices/`, ou une nouvelle tranche déclarée dans `lib/store.ts` |
| une chaîne affichée | `lib/i18n/areas/<aire>.{fr,en,ar}.ts` pour un écran ; `translations.{fr,en,ar}.ts` (cœur) ou `modules.{fr,en,ar}.ts` pour le commun — les trois langues, ou le typage et `i18n.test` échouent |
| une dépendance runtime | un ADR d'abord (`docs/adr/`) |
