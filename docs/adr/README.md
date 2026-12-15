# Décisions d'architecture (ADR)

Un ADR par décision structurante. Règle du dépôt (règles de travail de l'équipe) : **toute
déviation du `MASTER_PLAN.md` fait l'objet d'un ADR**, ainsi que toute nouvelle
dépendance runtime.

| # | Décision | Statut | Portée |
| --- | --- | --- | --- |
| [0001](0001-moteur-de-routage.md) | Moteur de routage | accepté | itinéraires, carte |
| [0002](0002-flux-externes-sismologie-meteo.md) | Flux externes : sismologie (EMSC) et météo (Open-Meteo) | accepté | `apps/api` modules `seismic`/`weather`, pages `/seismologie`, `/meteo` |
| [0003](0003-module-orders-architecture-hexagonale.md) | Module `orders` : architecture hexagonale et inversion des dépendances | accepté | `apps/api/src/modules/orders`, schéma `work_orders`, permissions `workorders:*` |
| [0004](0004-suivi-aerien-ads-b.md) | Suivi aérien : flux ADS-B filtré sur liste de suivi | accepté | `apps/api/src/modules/aviation`, carte `/map`, permissions `aviation:*` |
| [0005](0005-capacite-nrbc.md) | Capacité NRBC : déclaration outillée et panache chimique sur carte | **accepté** (phases 1-3) | wizard incident, module `nrbc`, carte, `/parametres` |
| [0006](0006-courtier-de-flux-externes.md) | Courtier de flux externes : séparer ARGOS de ses fournisseurs | **accepté** (phase 1) | `apps/broker`, adaptateurs sortants de `apps/api`, CSP et fond de carte de `apps/web`, `infra/compose` |
| [0007](0007-missions-boucle-fermee.md) | Missions : la boucle fermée des gestes opérationnels | **accepté** (lot S1) | `apps/api/src/modules/missions`, permission `missions:*` |
| [0009](0009-dotations-provisoires-a-arbitrer.md) | Dotations provisoires de la matrice : ce que l'état-major doit arbitrer | **proposé** | `permissions.ts` (bloc `LEGACY`), 14 fonctionnalités |
| [0008](0008-ecouteur-tcp-traceurs-fmc920.md) | Traceurs FMC920 : ARGOS est le serveur du boîtier (Codec 8 sur TCP) ; révision : partage de position par l'application, un compte ne verse que la sienne | **accepté** (lot N-2, révisé) | `apps/api/src/modules/tracking`, permission `tracking:*`, second port en écoute |
| [0010](0010-crues-flood-hub-et-simulateur.md) | Crues : prévisions GloFAS (Open-Meteo, sans clé) ou Google Flood Hub (sur clé) par le courtier, simulateur d'inondation hydraulique local (onde inertielle, débit et volume, animé) | **accepté** | `flood.service.ts`, `flood.openmeteo.ts`, routes `floods/*`, `lib/flood/`, panneau « Crues » de la carte, `FLOOD_API_KEY` |
| [0011](0011-feux-de-foret-simulateur.md) | Feux de forêt : simulateur de propagation local (temps minimal de parcours, vent, pente, combustible), socle commun des propagations | **accepté** | `lib/fire/`, `lib/sim/spread.ts`, `layers/{spread,fire}.ts`, panneau « Feux de forêt » de la carte |
| [0012](0012-service-morgue-chaine-de-garde.md) | Service morgue : morgues mobiles, chaîne de garde, traçabilité hôpital → site (doctrine DVI / OMS-CICR) ; identification progressive signée par mot de passe et tracée | **accepté** (révisé) | `morgue.rules.ts`, routes `morgues/*`, `hospitals/:id/deceased`, page `/morgue`, `components/morgue/`, couche `layers/morgues.ts` |
| [0013](0013-exposition-temporaire-tunnel.md) | Exposition temporaire de la station sur Internet par un tunnel tiers (tunnelto.dev) — démonstrations seulement ; client épinglé ; borne des échecs de connexion | **accepté** (démonstrations) | `deploy/scripts/tunnel.ps1`, `deploy/scripts/package.sh`, `auth.controller.ts` (`RateWindow` sur `login`) |
| [0014](0014-fond-de-carte-externe-station.md) | Fond de carte de la station : fournisseurs externes (Esri/Maxar, OpenStreetMap, relief AWS) par défaut, mode hors ligne conservé — révise l'ADR 0006 sur ce point | **accepté** (révisé : intégrité territoriale) | `lib/map/tiles.ts`, `lib/map/plan.ts` (plan vectoriel, frontières contestées non tracées), `next.config.mjs` (CSP), `deploy/docker-compose.yml` (`MAP_TILES`, profil `sovereign`), `package.sh --map`, `infra/geo/tools/tiles.py` |
| [0015](0015-quatre-sections-et-design-system.md) | Refonte du poste web : accueil à quatre sections (Anticipation, Capacité, Opérations, Simulation), adresses rangées par section avec redirection des anciennes, modèle de navigation unique, design system à tokens, emblèmes 3D | **accepté** | `apps/web` : `lib/nav.ts`, `app/**`, `legacy-routes.mjs`, `components/shell/`, `globals.css`, `tailwind.config.ts`, `components/ui/`, `components/emblems/`, `lib/i18n/areas/` |
| [0016](0016-globe-accueil.md) | Le globe comme accueil : MapLibre 5 en projection globe sur l'imagerie Esri World Imagery (Maxar), fenêtre non modale des quatre sections posée dessus, textes descriptifs et effets décoratifs retirés — révise le point 1 de l'ADR 0015 | **accepté** | `apps/web` : `app/page.tsx`, `components/home/`, `lib/launcher.ts`, `lib/map/globe.ts`, `components/map/`, `components/shell/`, `lib/i18n/areas/` |
| [0017](0017-assistant-derriere-le-serveur.md) | L'assistant passe derrière le serveur : le module `assistant` de l'API est le seul chemin vers le modèle (routes par tâche sous les droits de chaque écran, consignes côté serveur, moteur réglé par `LLM_*`, priorité aux opérateurs, prévisions calculées une fois), relais `/llm` retiré | **accepté** | `apps/api` : `modules/assistant/`, contrat ; `apps/web` : `lib/ai/`, `lib/store/slices/ai.ts`, `app/administration/` ; `deploy/` |
| [0018](0018-tableau-orsec-tenu-par-le-serveur.md) | Le tableau ORSEC est tenu par le serveur : module `orsec` de l'API (déclenchement et levée du plan, organigramme, permanence, main courante en ajout seul datée et signée par le serveur), sous les droits `orsec:*` déjà dans la matrice ; section `orsec` retirée du catalogue | **accepté** | `apps/api` : `modules/orsec/`, contrat, catalogue ; `apps/web` : `lib/orsec.ts`, `lib/store/slices/orsec.ts`, `app/anticipation/` |
| [0019](0019-releve-des-dommages-par-les-agents-de-terrain.md) | Le relevé des dommages est tenu par le serveur (module `damage` : une fiche par bâtiment, grade EMS-98, habitabilité, réévaluations gardées en historique) et rempli par les agents sur le terrain (`resp_unit` A-M-V, décision du 15 décembre 2026) ; section `damage` retirée du catalogue ; module ouvert une fois au menu des stations existantes | **accepté** | `apps/api` : `modules/damage/`, matrice, `iam` (ouvertures), contrat ; `apps/web` : `lib/damage.ts`, `lib/store/slices/damage.ts`, `app/operations/dommages/` |
| [0020](0020-registre-des-plans-tenu-par-le-serveur.md) | Le registre des plans est tenu par le serveur (module `plans` : cycle de vie brouillon → révision → en vigueur → expiré, version en vigueur figée, historique des gestes) ; seul un plan en vigueur se déclenche, et la main courante ORSEC inscrit déclenchement et levée ; section `plans` retirée du catalogue | **accepté** | `apps/api` : `modules/plans/`, `orsec` (deux natures d'entrée), contrat ; `apps/web` : `lib/plans.ts`, `lib/store/slices/plans.ts`, `app/anticipation/plans/`, main courante ORSEC |
| [0021](0021-triage-de-masse-tenu-par-le-serveur.md) | Le triage de masse est tenu par le serveur (module `triage` : points de tri ouverts et fermés, une fiche par étiquette avec sa catégorie START, parcours sur site → évacuation → admission ou sortie, nouveau tri, historique) ; les chiffres se déduisent des fiches ; sections `triageZones`, `triageFlow` et `victims` retirées du catalogue | **accepté** | `apps/api` : `modules/triage/`, contrat ; `apps/web` : `lib/triage.ts`, `lib/store/slices/triage.ts`, `app/operations/triage/` |
| [0022](0022-formulaires-ics-tenus-par-le-serveur.md) | Les formulaires ICS sont tenus par le serveur (module `ics` : huit types de 201 à 214, rubriques propres à chaque type, circuit brouillon → révision → approuvé, formulaire approuvé figé jusqu'à sa réouverture, historique) ; un formulaire suit la portée de l'incident qu'il documente ; section `ics` retirée du catalogue | **accepté** | `apps/api` : `modules/ics/`, contrat ; `apps/web` : `lib/ics.ts`, `lib/store/slices/ics.ts`, `app/operations/ics/` |
| [0023](0023-delais-d-intervention-mesures-par-le-serveur.md) | Les délais d'intervention sont mesurés par le serveur (module `analytics`, route `GET /analytics`) : alerte → acceptation → départ → sur site sur les missions d'engagement d'unité, tri → évacuation → admission sur les fiches de triage, moyennes sur 30 jours avec leur nombre de mesures ; la mission note son acceptation ; section `analytics` retirée du catalogue | **accepté** | `apps/api` : `modules/analytics/`, `missions` (`acceptedAt`), `domain` (catalogue), contrat ; `apps/web` : `lib/store/slices/domain.ts`, `app/anticipation/analytique/`, Copilot |
| [0024](0024-file-du-repartiteur-tenue-par-le-serveur.md) | La file du répartiteur est tenue par le serveur (module `dispatch` : besoins inscrits pour un incident, servis par l'engagement d'une unité qui émet l'ordre, annulés avec motif, remis dans la file quand l'ordre est refusé ou annulé, historique) ; un besoin suit la portée de son incident ; `GET /dispatch/queue` retirée | **accepté** | `apps/api` : `modules/dispatch/`, `missions` (`observe`), `domain`, contrat ; `apps/web` : `lib/data/dispatch.ts`, `lib/store/slices/dispatch.ts`, `app/operations/repartition/` |
| [0025](0025-mouvements-de-stock-tenus-par-le-serveur.md) | Les mouvements de stock sont tenus par le serveur (module `inventory` : entrées, sorties, transferts et corrections inscrits au journal, le stock suit, rien ne se fabrique ; la gestion des parcs s'y inscrit aussi) ; un Responsable Équipement n'inscrit que pour son parc ; section `movements` retirée du catalogue | **accepté** | `apps/api` : `modules/inventory/`, `domain` (`observeEquipment`, catalogue), contrat ; `apps/web` : `lib/inventory.ts`, `lib/store/slices/inventory.ts`, `app/capacite/moyens/` |
| [0026](0026-liste-nominative-et-vehicules-tenus-par-le-serveur.md) | La liste nominative et le parc de véhicules de chaque unité sont tenus par le serveur (module `roster` : une fiche par personne et par véhicule, disponibilité ou état, mutation entre unités, historique) ; liste nominative sous `personnel`, véhicules sous `equipment`, un responsable cantonné à son unité ou à son parc ; section `roster` retirée du catalogue | **accepté** | `apps/api` : `modules/roster/`, catalogue, contrat ; `apps/web` : `lib/roster.ts`, `lib/store/slices/roster.ts`, `components/roster/`, `app/capacite/unites/`, `components/responsibility/EquipmentViews.tsx` |
| [0027](0027-hopitaux-de-campagne-tenus-par-le-serveur.md) | Les hôpitaux de campagne sont déployés et tenus par le serveur (module `field-hospitals` : une fiche par hôpital rattachée à un établissement, position, capacité, occupation déclarée et signée, repli seulement à vide, réouverture, historique) ; droits d'Hospinet, un Responsable Hôpital cantonné à son établissement ; liste figée retirée du domaine | **accepté** | `apps/api` : `modules/field-hospitals/`, `domain`, contrat ; `apps/web` : `lib/field-hospitals.ts`, `lib/store/slices/field-hospitals.ts`, `components/field-hospitals/`, `app/capacite/hospinet/`, `components/responsibility/HospitalViews.tsx` |
| [0028](0028-mouvements-de-transport-tenus-par-le-serveur.md) | Les mouvements de transport sont inscrits, suivis et tenus par le serveur (module `transport` : une fiche par mouvement rattachée à un incident, véhicules nommés, prévu, en route, arrivé ou annulé, points de situation, position du moment tirée d'un traceur GPS, du dernier point ou de l'heure, retard sur l'arrivée prévue, historique) ; droits de la répartition, portée de l'incident ; mouvements figés et itinéraires animés retirés | **accepté** | `apps/api` : `modules/transport/`, `roster`, `domain`, contrat ; `apps/web` : `lib/transport.ts`, `lib/store/slices/transport.ts`, `app/operations/repartition/_parts/`, `components/map/` |

## Écrire un ADR

Nommage : `NNNN-titre-en-minuscules-avec-tirets.md`, numéro incrémental.

Structure attendue :

```markdown
# ADR NNNN — Titre

- **Statut :** proposé | accepté | remplacé par ADR NNNN
- **Date :** AAAA-MM-JJ
- **Portée :** fichiers et modules concernés

## Contexte
Le problème, les contraintes, ce qui a déclenché la décision.

## Décision
Ce qui est décidé, précisément.

## Conséquences
Positives ET négatives. Un ADR sans conséquence négative est incomplet.

## Alternatives écartées
Ce qui a été envisagé et pourquoi ce n'est pas retenu.
```

Un ADR n'est pas un tutoriel : il enregistre **pourquoi**. Le **comment** va
dans la documentation technique (`docs/`) ou le README du module.
