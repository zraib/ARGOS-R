# Application web — poste de commandement

`apps/web` — Next.js 16 (App Router) · React 19 · TypeScript strict ·
Tailwind CSS · Zustand · MapLibre GL. Port **3004**.

Recréation haute-fidélité de la référence de design `references/design-handoff/`
(à lire comme une **spécification** ; son runtime de prototype `support.js`
n'est pas réutilisé).

---

## 1. Règles structurantes

1. **Contrat d'abord.** Le frontend ne consomme que le client généré depuis
   l'OpenAPI (`src/lib/api-client/`). **Aucun `fetch` écrit à la main** vers
   l'API.
2. **Les données du domaine viennent de l'API.** `src/lib/data/` ne conserve
   que des types et des données de référence/présentation (géographie).
3. **Toutes les chaînes affichées passent par l'i18n.** Jamais de texte en dur.
4. **Le design system fait foi.** Couleurs en tokens (`bg-surface`, `text-fg`,
   `border-line`, `text-sec`…), composants de `components/ui/`, gabarit de page
   commun : voir [11-design-system.md](11-design-system.md). **Ne pas inventer
   de nouvelles couleurs, ne pas écrire de couleur en dur.**
5. **Le masquage n'est pas de la sécurité.** Le frontend cache ce que l'API
   refuse déjà — voir [04-securite.md](04-securite.md).
6. **Une lecture que le serveur refuserait ne part pas.** Les permissions du
   rôle actif (`/iam/me`) sont lues à l'ouverture de la session et tenues dans
   la tranche `session` (`permissions`). Un écran déclare celle qu'il exige
   dans `lib/nav.ts` (`needs`) ; une lecture s'abstient par
   `mayRead(await loadMyPermissions(), "…:view")` ; un outil ou une couche de
   la carte s'efface par `mayRead(permissions, …)`. Tant que les permissions
   ne sont pas connues, tout est tenté et le serveur tranche. Le parcours de
   chaque rôle ne doit montrer **aucun 403**.
7. **Aucun chemin vers un écran fermé.** Un lien vers un écran passe par
   `components/ui/ScreenLink` ; un bouton ou une alerte demande `useOpens()`
   avant `router.push`. La règle est celle du menu (`opensHref`, ADR 0069) ;
   `lib/__tests__/liens.test.ts` parcourt les sources.

## 2. Structure

```
apps/web/src/
├── app/                      les routes (App Router), rangées par section ;
│   │                         les écrans composés gardent leurs
│   │                         sous-composants dans _parts/
│   ├── page.tsx              l'accueil : le globe et la fenêtre des sections
│   ├── anticipation/         veille (accueil), sismologie, prédiction,
│   │                         retour d'expérience, ORSEC, plans
│   ├── capacite/             vue d'ensemble (accueil), unités, personnel,
│   │                         OPSnet, traceurs, Hospinet, morgue, moyens,
│   │                         abris, ma-responsabilité, supervision
│   ├── operations/           accueil (carte et liste), incidents
│   │                         (+ [id]), carte, répartition, triage, bons de
│   │                         travail, dommages, ICS, rapports, communication
│   ├── simulation/           simulateurs (accueil), scénarios, nrbc, feux,
│   │                         crues, séisme, tsunami, trafic-aérien, épreuve
│   │                         des moyens, exercice, substances
│   ├── administration/       utilisateurs, paramètres
│   └── profil/
├── components/
│   ├── shell/                AppFrame (coquille), TopBar (les quatre sections),
│   │                         SectionRail (menu de section, tiroir mobile),
│   │                         ContextBar (fil d'Ariane, titre ; absente quand
│   │                         l'écran cache son menu, `hidesMenu`), CallBar
│   │                         (bandeau de la salle vocale en cours), ScreenSearch
│   │                         (« aller à un écran », touche /), UserMenu,
│   │                         NotificationBell,
│   │                         Copilot (FAB) + CopilotBody (chargé au 1er ⌘K) ;
│   │                         copilot/ = en-tête, réglages, message, composeur,
│   │                         blocks/ (un bloc structuré par fichier)
│   ├── ui/                   système de composants : Panel, Segmented,
│   │                         ScreenCard, StatTile, Table, Modal, Badge, Pill,
│   │                         ProgressBar, EmptyState, SearchBox, Avatar, Icon
│   ├── home/                 SectionLauncher : la fenêtre des quatre sections
│   │                         posée sur le globe de l'accueil
│   ├── sections/             SectionLanding : page d'accueil d'une section
│   ├── emblems/              emblèmes des quatre sections (3D sur l'accueil,
│   │                         image vectorielle ailleurs)
│   ├── charts/               graphiques SVG et HTML sans bibliothèque : courbes
│   │                         (TrendChart), nuage à zone, matrice chiffrée, flux,
│   │                         jauges à repère, barres, croquis des sites ;
│   │                         ChartCard, DonutChart, LineAreaChart ; palette.ts
│   ├── dashboards/           tableaux de bord de Capacité : un fichier par
│   │                         registre, les panneaux partagés (DashPanel,
│   │                         TrendPanel, SitesPanel), l'onglet dans l'adresse
│   │                         (useView), les relevés (useCapacityHistory)
│   ├── map/                  ops/ (la carte opérationnelle : OpsMap, recherche,
│   │                         pastilles, outils, fiche de lieu, couches),
│   │                         parts/ (pièces de panneau), MapCanvas (MapLibre : carte,
│   │                         contrôles, événements, effets) ; layers/ = une couche par
│   │                         fichier (marqueurs, aérien, séismes, boucles,
│   │                         mesure, panache, météo, fond) ; calculs purs
│   │                         dans lib/map/canvas/
│   ├── flux/                 FluxUI, QuakeAlert, WeatherPopup
│   ├── incidents/            IncidentWizard (la fenêtre de déclaration, sur une
│   │                         page) + wizard/ (lieu, moyens, NRBC, brouillon IA,
│   │                         hooks de formulaire et de localisation), hazard/
│   │                         (le danger d'un incident NRBC : distances et gestes)
│   ├── operations/           accueil d'Opérations : carte et liste, étapes,
│   │                         geste attendu, opération suivie, bilan national
│   ├── health/               Hospinet : HospinetIAPanel + parts/, affecteur IA
│   ├── opsnet/               OPSnet (unités et abris), pendant d'Hospinet
│   ├── abris/maquette/       maquette 3D d'un abri (volet de la fiche, aperçu
│   │                         à la création) ; scene/ = three.js, à la demande
│   ├── abris/plan/           plan 2D d'un abri : feuille, encres, lecture
│   ├── abris/composeur/      configurateur : palette, plan à composer, réglages
│   ├── scenarios/            ce que le registre des scénarios partage : le
│   │                         tableau de l'épreuve des moyens, les mots d'une fiche
│   ├── simulation/           l'habillage commun des simulateurs (SimWorkspace)
│   │                         et leurs panneaux
│   ├── poste/                poste d'un responsable : la fiche de son entité
│   │                         (EntityRecord) et ses onglets Aujourd'hui,
│   │                         Demandes, Comptes rendus (ADR 0043) ; passage
│   │                         d'une entité à l'autre (EntitySwitch, ADR 0058)
│   ├── soins/ · entites/ · morgue/ · materiel/
│   │                         fiches et fenêtres par nature d'entité
│   ├── missions/ · org/ · responsibility/ · substances/
│   ├── roster/               liste nominative et parc de véhicules d'une
│   │                         entité
│   ├── field-hospitals/      hôpitaux de campagne : leur fiche, leur stock, et
│   │                         la liste de ceux d'un établissement
│   ├── exercises/            fenêtres du mode exercice (ouvrir, au besoin sur
│   │                         un scénario du registre — ADR 0108 ; fermer avec
│   │                         un bilan ; effacer) et la fiche ; le bandeau est
│   │                         dans shell/ExerciseBand (ADR 0060)
│   ├── voice/                salle vocale (VoiceRoomPanel), bandeau d'appel
│   │                         (CallBar), useVoiceCall
└── lib/
    ├── store.ts              le magasin Zustand : réunion des tranches
    ├── store/shared.ts       types de session/UI, clés de persistance, garde IA
    ├── store/slices/         session · ui · domain · seismic · map · missions
    │                         · nrbc · realtime · ai · aviation · chat · flood
    │                         · fire · wards · orsec · damage · plans
    │                         · triage · ics · dispatch · inventory · roster
    │                         · field-hospitals · transport · voice · exercises
    ├── api.ts                accès API (jeton, base) ; `station` parle au réel
    │                         depuis un exercice
    ├── exercise-seat.ts      où est l'onglet, dans le réel ou dans un exercice :
    │                         session réelle mise de côté, retour (testé)
    ├── scenario-links.ts     ce qu'un scénario a fait écrire ou jouer : ce qui
    │                         se relie au registre, où mène un lien, quand un
    │                         exercice peut s'ouvrir sur la fiche (ADR 0108, testé)
    ├── api-client/           types générés depuis l'OpenAPI — NE PAS ÉDITER
    ├── i18n/                 translations.{fr,en,ar} (cœur), modules.{fr,en,ar},
    │                         areas/ (un jeu fr/en/ar par aire de la
    │                         plateforme), loader.ts (chargement paresseux EN/AR)
    ├── ai/                   copilot/ (tour de parole, réponse de la première
    │                         couche lue par le serveur) · draft/ (brouillon
    │                         d'incident)
    │                         · client.ts (demandes à /api/assistant) · config.ts
    ├── charts/ · dashboards/  calculs purs des graphiques (échelles, flux,
    │                         projection) et des tableaux de bord de Capacité
    ├── maquette/             d'une fiche d'abri à son plan de site en mètres :
    │                         repères, implantation, inventaire, soleil ; parts,
    │                         layout, editor, drawing = plan composé (pur)
    ├── map/                  style, marqueurs, villes, Maroc, routage, vent ;
    │                         canvas/ = aides pures du rendu (MNT, météo,
    │                         séismes, panache)
    ├── realtime/stream.ts    lecture du flux SSE (fetch + en-tête, reconnexion)
    ├── realtime/tab.ts       identifiant de l'onglet (flux et salles vocales)
    ├── voice.ts · voice-call.ts   salles vocales : règles pures (testées) et
    │                         l'appel de l'onglet (micro, liaisons WebRTC)
    ├── incidents/wizard.ts   ce que la déclaration décide (testé)
    ├── tracking/ · nrbc/ · hazard/   logique métier des lots N-2, N-3, N-5
    ├── data/                 types + référence : seed, dispatch, grades
    ├── derive.ts · helpers.ts · icons.ts · nav.ts · roles.ts · types.ts
    └── __tests__/            tests unitaires (vitest), aussi dans ai/ et map/
```

Deux règles de rangement, vérifiées par le typecheck et les tests :

- **la logique pure vit dans `lib/`, jamais dans un composant** — un fichier de
  `lib/` n'importe jamais `components/` (le moteur de brouillon a été sorti du
  composant pour cette raison) ;
- **un composant par fichier** au-delà de l'écran principal ; ce qu'ils
  partagent (constantes, aides) est dans un `shared.ts` à côté.

## 3. Écrans

La plateforme s'ouvre sur **le globe** : la carte opérationnelle en plein
cadre, vue de l'espace, avec la fenêtre des quatre sections posée dessus
([ADR 0016](adr/0016-globe-accueil.md)). Chaque écran appartient à une seule
section et son adresse commence par elle. Le modèle complet (groupes, rôles,
modules) est dans `lib/nav.ts` ; la décision est expliquée dans
l'[ADR 0015](adr/0015-quatre-sections-et-design-system.md).
Les anciennes adresses (`/hospinet`, `/map`…) sont redirigées
(`apps/web/legacy-routes.mjs`).

| Route | Écran |
| --- | --- |
| `/` | accueil : le globe (carte opérationnelle en projection globe) et la fenêtre des quatre sections, leurs chiffres, l'accès à chacune |
| **Anticipation** | |
| `/anticipation` | veille (ADR 0083) : le schéma « de la mesure à la décision », la carte de vigilance par province, ce qui manque aux régions menacées, la matrice régions et aléas sur sept jours, les aléas face aux plans, ce qui a changé, les séismes et les capacités à 24 heures |
| `/anticipation/sismologie` | séismes du Maroc et abords sur 30 jours ; fiche d'un séisme (`?seisme=…`) : intensité estimée par chef-lieu, hôpitaux, abris et unités à vérifier, répliques, opérations et plans ; le monde (`?vue=monde`) |
| `/anticipation/prediction` | prévisions d'une région (`?region=…`, par défaut celle du compte, sinon la plus exposée) : aléas jour par jour, moyens, météo des provinces et oueds devant leurs seuils, capacités du pays projetées à 24 heures |
| `/anticipation/analytique` | retour d'expérience (ADR 0085) : treize mois lus sur `GET /analytics` ; le schéma des délais, régions et natures face aux plans en vigueur, mois et heures des alertes, délai d'arrivée par région, durée par nature, opérations une par une, enseignements des clôtures et des exercices (lectures pures dans `lib/retex.ts`) |
| `/anticipation/orsec` | tableau ORSEC (ADR 0084) : niveau d'alerte et plan ORSEC, qui commande en deux chaînes (militaire, civile) avec les chiffres de chaque échelon, plans déclenchés, marge restante, main courante par jour, bilan par opération, permanence ; grand écran en lecture seule |
| `/anticipation/plans` | plans (ADR 0084) : le schéma « de la rédaction au déclenchement », les plans déclenchés et leurs actions à cocher, la charge par fonction, la couverture régions et aléas devant la vigilance, ce qui est à reprendre, le registre ; `?plan=…` ouvre une fiche, `&operation=…` prépare son déclenchement |
| **Capacité** | |
| `/capacite` | tableau de bord de la section : chaîne de prise en charge du réseau, ou celle d'une opération en vue éclatée (`?incident=`, ADR 0049), occupation dans le temps, points à traiter, ce que tient chaque registre, carte, capacité libre par région, qui est parti où (ADR 0037) |
| `/capacite/unites` | unités : cartes + détail ; liste nominative et parc de véhicules tenus par le serveur (inscrire, modifier, muter, historique), volets selon les droits de lecture |
| `/capacite/personnel` | personnel de la station : tableau de bord (équipes à former, disponibilité, fatigue, compétences rares), recherche (`?vue=search`), engagements, comptes de la plateforme |
| `/capacite/opsnet` | unités d'intervention : tableau de bord (préparation, aptitudes par corps, implantation), réseau par corps (`?vue=reseau`), engagements ; fiche `?unite=…` |
| `/capacite/traceurs` | traceurs GPS et téléphones suivis (ADR 0067) : déclarer un boîtier et choisir le moyen dans son registre, dernière position et dernier contact, « Voir sur la carte », partage de sa propre position ; un traceur `?traceur=…` |
| `/capacite/hospinet` | hôpitaux : tableau de bord (pression lits et réanimation, régions, vers qui orienter), réseau (`?vue=reseau`), engagements ; fiche `?hopital=…` (personnel, lits, véhicules, hôpitaux de campagne : déploiement, occupation déclarée, repli, selon les droits ; celle d'un hôpital de campagne porte son stock, `&volet=stock`) |
| `/capacite/morgue` | service morgue : tableau de bord (parcours d'identification, prélèvements, sites), réseau (`?vue=reseau`), registre des corps (`?vue=corps`) |
| `/capacite/moyens` | véhicules et matériel : tableau de bord (stock face au seuil, parc, mouvements de la semaine), recherche (`?vue=search`), engagements, catalogue d'équipements, journal des mouvements de stock tenu par le serveur (inscrire une entrée, une sortie, un transfert, une correction), alertes de stock |
| `/capacite/abris` | abris : tableau de bord (hébergés et capacité, besoins demandés, sites vus de dessus, encadrement, besoins des hébergés du jour), réseau (`?vue=reseau`), engagements ; fiche `?abri=…`, registre des familles (`&volet=fam`, ADR 0051) et plan 2D et 3D du site, avec son configurateur (`&volet=3d`, ADR 0038 et 0054) |
| `/capacite/ma-responsabilite` | poste d'un responsable, nommé d'après son entité (« Mon hôpital », « Mon abri »…) : la fiche de Capacité, précédée de « Aujourd'hui » (ordres reçus, ce qui presse) et complétée de « Demandes » et « Comptes rendus » (`?volet=…`, ADR 0043). Un compte qui tient deux entités passe de l'une à l'autre en tête de page (`EntitySwitch`, ADR 0058) |
| `/capacite/supervision` | supervision des responsabilités (Super Administrateur) |
| **Opérations** | |
| `/operations` | accueil (ADR 0089) : la carte des opérations et leur liste côte à côte, l'étape de chacune (`lib/operations/stages.ts`), ce qu'elle attend et de qui, le geste si c'est ce compte ; onglets `?vue=dispositif` (le dispositif militaire par région, `components/command/CommandBoard`, ADR 0068), `?vue=avenir` (les opérations face à la semaine, `components/anticipation/OperationsAhead`, ADR 0086), `?vue=bilan` (bilan humain, moyens, évolution). L'opération suivie se choisit dans le bandeau des écrans marqués `follows` (`lib/nav.ts`), et les borne (`components/operations/useFollowed`) ; `?incident=INC-…` la choisit |
| `/operations/incidents` | registre : liste, recherche, sous-incidents, édition, archivage ; ce que la vigilance annonce au lieu de chaque opération (`components/anticipation/IncidentAhead`, ADR 0086) |
| `/operations/incidents/[id]` | la fiche d'une opération (ADR 0090, `components/operations/record/`) : en tête ce qu'elle est, son étape et ce qu'elle attend ; puis six parties, `?vue=` : **situation** (les cinq étapes et le fait de chacune, les chiffres, les points, les dernières lignes du journal, la vigilance du lieu, les sous-incidents), **moyens** (dispositif, moyens engagés et leurs ordres, plans, moyens de la région `components/command/RegionMeansPanel` ADR 0068, partage avec les civils), **victimes** (bilan `components/incidents/victims/` ADR 0050, chaîne de prise en charge `components/care-chain/` ADR 0049), **terrain** (carte cadrée sur l'opération, tracés, distances NRBC), **journal** (main courante et fil automatique, `components/journal/`), **documents** (briefings signés, communiqués, comptes rendus, formulaires ICS). Ce qu'elle tient encore s'affiche au-dessus des parties dès que sa clôture est proposée (`components/command/StandingList`, ADR 0061) |
| `/operations/briefing` | le briefing de l'opération suivie (ADR 0091, `components/briefing/`, texte établi par `lib/briefing.ts`) : la dernière version signée de son côté ou les données en direct, signature, présentation en plein écran, impression, version donnée à l'autre côté, retrait, briefings précédents ; sans opération suivie, la liste des opérations et leur dernier briefing. `components/briefing/BriefingWindow` : la même chose dans une fenêtre flottante, ouverte depuis la carte |
| `/operations/carte` | carte opérationnelle MapLibre : couches, 2D/3D, satellite/plan, convois, moyens suivis (ADR 0067), séismes, météo ; menu fermé à l'ouverture, recherche, pastilles, fiche de tout ce qu'on choisit (ADR 0087) ; outil « Dessiner » : périmètres, barrages et itinéraires (ADR 0057) : dessiner, prévoir, mettre en place, déplacer, lever ; et croquis libres (ADR 0088) |
| `/operations/repartition` | trois vues (ADR 0094). **Demandes** : à gauche ce qui attend ce compte, ce qui est en chemin, ce qu'un autre poste tient, les opérations à renforcer ; à droite la demande choisie (où elle attend ou ses quatre temps, régler, transmettre, refuser) et ce qui peut y répondre, du plus proche au plus lointain : un dépôt, un hôpital, un abri, une unité. **Unités engagées** (`?vue=engagements`) : les unités empêchées d'abord, à trancher, relever ou réaffecter (ADR 0046). **Convois** (`?vue=mouvements`) : à suivre ou terminés, leur chargement, la demande à laquelle ils répondent et leurs gestes selon les droits (ADR 0028). `?incident=` ouvre sur une opération |
| `/operations/triage` | triage de masse tenu par le serveur : compteurs START déduits des fiches, parcours des victimes, points de tri (ouvrir, fermer, renommer), une fiche par étiquette (enregistrer, retrier, demander un lit, lancer le départ, confirmer l'arrivée, laisser libre), historique de chaque fiche ; filtre par hôpital de campagne, `?fiche=` ouvre une victime ; le même poste de tri (`components/triage/TriageDesk`) sert l'entrée d'un hôpital de campagne, et l'onglet « Arrivées » d'un établissement répond aux demandes de lit (ADR 0021 et 0048) |
| `/operations/bons-de-travail` | bons de travail de l'opération suivie, ou tous (ADR 0066, 0095) : la logistique les donne et les contrôle, le responsable d'une unité ou d'un parc lit les siens et en demande ; tableau rangé par qui doit agir, ou liste, retards en tête ; la cloche ouvre `?bon=`. Les mêmes pièces (`components/bons/`) servent l'onglet « Bons de travail » d'une unité et de son parc, les « Travaux » d'une opération et la fiche de dommage |
| `/operations/dommages` | relevé des dommages (EMS-98) de l'opération suivie (ADR 0019, 0092, 0095, `components/damage/`, calculs dans `lib/damage.ts`) : carte des constats, ce qu'ils appellent (abri, barrage, périmètre, bon de travail, nouveau passage), liste ; `?fiche=EV-…` ouvre une fiche. Les mêmes pièces servent la partie « Terrain » de la fiche d'opération et la carte |
| `/operations/ics` | le dossier ICS de l'opération suivie (ADR 0093, `components/ics/`) : ce qui attend le compte, le plan d'action (202 à 206), le suivi (201, 209, 214) ; un formulaire s'écrit d'avance avec les données de l'opération (`lib/ics-draft.ts`, pur, sur les lectures du briefing), se soumet, s'approuve à deux, se renvoie avec une raison ; le plan approuvé s'imprime d'un bloc ; `?fiche=` ouvre un formulaire. Sans opération suivie, la liste des opérations et l'état de leur dossier |
| `/operations/rapports` | points d'opération du PC FAR (synthèse au COIA, point aux autorités civiles), comptes rendus de situation, entités en retard ; la cloche ouvre `?point=` ou `?cr=` (ADR 0047), l'accueil la rédaction (`?rediger=INC-…`) |
| `/operations/proches` | recherche d'un proche : demandes des familles, pistes trouvées dans les abris, les hôpitaux, les disparus et les morgues, appels ; la cloche ouvre `?demande=` (ADR 0051) |
| `/operations/communication` | centre de communication, sur toute l'interface (ADR 0052) : les canaux à gauche, le plan des transmissions ou le fil au centre, le dossier du canal à droite ; canal ouvert dans l'adresse (`?canal=…`) ; canaux privés, partage vers le canal commun, suppression, appels |
| `/operations/communiques` | communiqués de presse (ADR 0055) : la liste, ce qui attend le lecteur en tête, le texte ouvert avec son circuit et les gestes du moment ; la cloche, l'accueil et la fiche d'incident ouvrent `?cp=` |
| **Simulation** | |
| `/simulation` | accueil de la section : le registre, les modèles et ce qu'il leur faut ; ouvert à qui lit le registre des scénarios, les autres arrivent sur les exercices (ADR 0110) |
| `/simulation/scenarios` | registre des scénarios (ADR 0100) : hypothèse, résultat du modèle, épreuve des moyens, leçon, plans et exercices reliés ; fiche `?scenario=SIM-n`, d'où un exercice s'ouvre (ADR 0108) et qui dessine l'emprise enregistrée du résultat (`components/scenarios/FootprintMap`, ADR 0111) |
| `/simulation/nrbc` · `/feux` · `/crues` · `/seisme` · `/tsunami` · `/trafic-aerien` | simulateurs joués sur la carte (panache, front de feu, crue, séisme, tsunami, aéronefs) ; `?scenario=SIM-n` joue une fiche du registre ; `/simulation/nrbc?substance=<id>` ouvre le panache sur une substance du référentiel (ADR 0109) ; le feu, la crue, le séisme et le tsunami, calculés au poste, s'ouvrent à qui lit le registre des scénarios (ADR 0110) |
| `/simulation/exercice` | mode exercice (ADR 0060) : l'exercice ouvert et la porte pour y entrer, ceux qui sont fermés avec leur bilan ; fiche `?ex=EX-n` ; `?scenario=SIM-n` ouvre la fenêtre d'ouverture sur ce scénario (ADR 0108) |
| `/simulation/epreuve` | épreuve des moyens hors de toute fiche (ADR 0107) : une région et le bilan qui s'y ajouterait ; ce qui manque, où sont les moyens, quelles régions peuvent renforcer ; `?region=&injured=&urgent=&dead=&sheltered=&units=` |
| `/simulation/substances` | bibliothèque des substances dangereuses ; fiche `?fiche=<id>`, d'où un panache se trace (ADR 0109) |
| **Administration** | |
| `/administration` | accueil de l'administration |
| `/administration/utilisateurs` | comptes + onglet « Rôles & fonctionnalités » |
| `/administration/parametres` | réglages de l'assistant pour la station, feature flags, alertes sismiques, journal d'audit |
| `/profil` | profil de l'utilisateur connecté |

L'assistant IA n'a pas d'écran : c'est la fenêtre flottante (⌘K).

## 4. Store

Un seul magasin **Zustand** (`useArgos`), mais assemblé à partir de **vingt-cinq
tranches** typées (`lib/store/slices/*.ts`), chacune exportant son interface et
son `StateCreator` ; `ArgosState` est leur réunion. Une tranche voit tout l'état
par `set`/`get` mais **n'importe jamais une autre tranche** — elles ne
partagent que `lib/store/shared.ts` et le type `ArgosState`.

| Tranche | Porte |
| --- | --- |
| `session` | jeton, rôle actif, profil, drapeaux, matrice rôle→fonctionnalités, permissions du rôle |
| `ui` | langue et dictionnaires, thème, navigation, toasts, assistant de déclaration, Copilot |
| `domain` | incidents, unités, hôpitaux, fil, mouvements de transport (liste de la carte et de l'assistant), catalogue, statistiques, retour d'expérience — chargés depuis l'API ; ce dernier est aussi relu sur les événements temps réel `missions` et `triage` |
| `seismic` | flux EMSC, alerte globale, focus séisme |
| `map` | couches, 3D/satellite, sélection, grille météo |
| `command` | dispositif militaire, clôture, signalements et niveau d'alerte ; la fenêtre ouverte (`commandWindow`), une seule à la fois ; signalements relus sur l'événement temps réel `signals` (ADR 0042) |
| `points` | synthèses et points de situation, relus sur l'événement temps réel `reports` ; `reportsTurn` fait relire les comptes rendus ouverts à l'écran (ADR 0047) |
| `missions` | boucle fermée (ADR 0007, 0046) : un geste (`actOnMission`), relue sur l'événement temps réel `missions` ; niveau d'alerte, comptes rendus |
| `nrbc` | substances, panache et sa lecture dans le temps (ADR 0005) |
| `realtime` | liaison SSE, présence, canal sous les yeux ; passe les messages, accusés et changements de canaux à `comms`, les événements `voice` et `voiceSignal` aux appels, et quitte l'appel à la déconnexion |
| `comms` | canaux, invitations et fils ouverts (`loadComms`, `openThread`), envoi, suppression, partage, canaux privés, annuaire. Les noms, le rangement et le plan des transmissions se calculent dans `lib/comms/channels.ts`, pur |
| `ai` | journal du Copilot, état de l'assistant et modèle préféré |
| `aviation` | aéronefs inscrits et positions |
| `chat` | conversations flottantes (têtes et fenêtres) |
| `flood` | crues : prévisions et simulateur d'inondation (ADR 0010) |
| `fire` | feux de forêt : simulateur de propagation (ADR 0011) |
| `wards` | services de soins déclarés par établissement |
| `orsec` | tableau ORSEC lu sur l'API (plan, organigramme, permanence, main courante) et ses gestes ; relu sur l'événement temps réel `orsec` (ADR 0018, 0084) |
| `briefing` | l'opération dont la fenêtre de briefing est ouverte, et ses gestes (signer, donner, retirer) ; relu sur l'événement temps réel `briefings` (ADR 0091) |
| `plans` | registre des plans lu sur l'API et ses gestes (inscrire, modifier, changer d'état, déclencher, cocher une action, lever, retirer) ; relu sur l'événement temps réel `plans` (ADR 0020, 0084) |
| `triage` | triage lu sur l'API et ses gestes (ouvrir, fermer, renommer, retirer un point ; enregistrer, retrier, demander, réserver, refuser ou rendre un lit, faire avancer, retirer une fiche) ; relu sur l'événement temps réel `triage` (ADR 0021 et 0048) |
| `ics` | formulaires ICS lus sur l'API et leurs gestes (ouvrir, rédiger, soumettre, approuver, renvoyer, rouvrir, retirer) ; relus sur l'événement temps réel `ics` (ADR 0022, 0093) |
| `dispatch` | file du répartiteur lue sur l'API et ses gestes (inscrire, servir par une unité ou par un convoi, régler, transmettre, refuser un besoin, dire un convoi arrivé) ; servir relit les engagements ou les convois ; relue avec les engagements sur l'événement temps réel `dispatch` (ADR 0024) |
| `inventory` | journal des mouvements de stock lu sur l'API et son geste (inscrire un mouvement) ; inscrire relit le domaine pour le stock des parcs ; relu sur l'événement temps réel `inventory` (ADR 0025) |
| `roster` | liste nominative et parc de véhicules de l'unité ouverte (`openRoster`, `loadRoster`, lecture selon `personnel:view` et `equipment:view`) et leurs gestes (inscrire, modifier, muter, retirer) ; une lecture dépassée est ignorée ; relu sur l'événement temps réel `roster` quand l'unité ouverte est concernée (ADR 0026) |
| `field-hospitals` | hôpitaux de campagne de l'établissement ouvert (`openFieldBoard`, `loadFieldBoard`, lecture selon `hospinet:view`) et leurs gestes (déployer, déclarer l'occupation, modifier, replier, rouvrir, retirer) ; chaque geste relit le réseau ouvert (`fieldHosps`) ; relu sur l'événement temps réel `fieldHospitals` (ADR 0027) |
| `transport` | mouvements de transport lus sur l'API (`loadTransport`, lecture selon `dispatch:view`) et leurs gestes (inscrire, modifier, départ, point de situation, arrivée, annuler) ; chaque réponse remplace aussi la liste `movements` de la carte et de l'assistant ; relus sur l'événement temps réel `transport`, et chaque minute tant que la vue est ouverte (ADR 0028) |
| `voice` | appels en cours, un par canal, lus sur l'API (`loadVoice`, selon `comms:view`, relue à chaque reconnexion du flux), mises à jour par l'événement `voice` ; entrer et quitter (`joinVoiceRoom`, `leaveVoiceRoom`). L'appel lui-même (micro, liaisons WebRTC, qui parle) vit hors du magasin, dans `lib/voice-call.ts`, un objet par onglet que les écrans lisent par `useVoiceCall` ; il survit au changement d'écran (ADR 0029) |
| `damage` | relevé des dommages et arrivées annoncées aux abris, lus sur l'API, et leurs gestes (ouvrir, réévaluer, corriger, retirer, orienter, clore une annonce) ; relus sur les événements temps réel `damage` et `families` (ADR 0019, 0092) |
| `exercises` | registre des exercices lu sur l'API (`loadExercises`), ses gestes et l'entrée (`enterExercise`) ; `exercise` dit où est l'onglet ; relu sur l'événement temps réel `exercises` (ADR 0060) |

Les données du domaine sont chargées depuis l'API au montage, via le client
généré. En développement, `window.__argos` expose le magasin pour inspection.

## 5. Internationalisation

- **FR** (défaut), **AR** avec **RTL complet** (police Amiri auto-hébergée), **EN**.
- `lib/i18n/translations.ts` — chaînes du cœur applicatif.
- `lib/i18n/modules.ts` — chaînes des modules métier.
- `lib/i18n/flux.ts` — chaînes du fil d'événements.

Ajouter une chaîne : la déclarer dans les **trois** langues, puis la consommer
via `useDict()` / `useModules()`. Jamais de littéral affiché dans un composant.

Trois règles tenues par les tests et le typecheck :

- **le cœur** (`translations.{fr,en,ar}.ts`, `useDict()`) porte la coquille et
  les écrans historiques ; **les modules** (`modules.{fr,en,ar}.ts`,
  `useModules()`) portent les écrans opérationnels par section — `copilot`,
  `wizard`, `hospinet`, … ;
- **une donnée ne porte jamais un libellé, elle porte une clé** (`labelKey`,
  `unitKey`, `NIV_KEY`, `occLabelKey`) résolue à l'affichage : une table de
  configuration reste valable dans les trois langues ;
- **une phrase chiffrée est un gabarit** : `tpl(m.veille.ops.quiet, { n })`
  (`lib/i18n/format.ts`), jamais une chaîne de gabarit JavaScript en français.

`i18n.test.ts` refuse une clé absente d'une langue ou une valeur vide ;
`i18n-utiles.test.ts`, un texte que plus aucun écran ne montre.

**Un refus du serveur arrive déjà dans la langue de l'écran** : chaque requête
la dit dans `Accept-Language` (`screenLang()`, `lib/api.ts`). L'interface montre
`message` tel quel ; elle ne le traduit pas et n'en écrit pas une autre version
(ADR 0079).

## 6. Carte opérationnelle

`components/map/MapCanvas.tsx` — le composant le plus dense du frontend.

- **Fond** : styles MapLibre (plan / satellite), bascule 2D/3D.
- **Repères** : un seul dessin (`lib/map/pins.ts`), posés et rangés par
  `layers/pinBoard.ts` selon leur importance (`lib/map/declutter.ts`,
  ADR 0087) : unités (à leur garnison, ou autour de l'opération une fois sur
  zone, ADR 0082), hôpitaux, incidents, abris, sites mortuaires, postes,
  barrages, hôpitaux de campagne, convois en route posés à
  leur position du moment servie par l'API (signe « ! » en retard, en contour si la
  position n'est qu'estimée), avec un trait départ → position → destination
  (ADR 0028).
- **Dessin** : `layers/draft.ts` tient le dessin en cours (points, poignées, fil du
  curseur, main levée) pour les tracés de la conduite (`layers/tracings.ts`) comme pour
  les croquis (`layers/sketches.ts`, ADR 0088). Un seul dessin à la fois ; tant qu'il dure,
  la carte donne ses clics au dessin.
- **Projection** : le globe de loin, le plan à partir du zoom 8,5 (`GLOBE_PROJECTION`) :
  un trait tombe où on l'a posé, quelle que soit la carte graphique.
- **Séismes** : couche CSEM/EMSC avec alerte distincte pour les événements
  nationaux (couleur, animation, son).
- **Météo planétaire** : température et précipitations en rasters sur canvas,
  **vent en particules dans l'espace écran** (densité constante quel que soit
  le zoom), températures affichées au-dessus des villes avec niveau de détail
  par zoom, sous leur nom dans la langue de l'écran (`cityName()`,
  `lib/map/cities.ts`).
- **Interactions** : un clic droit (ou un appui long) désigne un lieu ; sa fiche
  propose de déclarer un incident, de mesurer ou de lire la météo à cet endroit.

Pièges MapLibre documentés dans le code : la bibliothèque **mute l'objet de
style** (d'où `structuredClone`), et `isStyleLoaded()` peut rester faux sous
throttling CDN.

## 7. Assistant IA

`lib/ai/` — orchestrateur en **lecture seule**, journalisé, activable par
feature flag. Le poste ne parle **jamais** au moteur de langage : il demande
une tâche à l'API (`/api/assistant/*`, ADR 0017), sous sa session et ses
droits. Le moteur (Ollama, vLLM ou compatible OpenAI), son adresse et sa clé
se règlent sur la station (`LLM_*` dans `deploy/.env`) ; le modèle, la
température et la consigne du Copilot, dans `/administration/parametres`
(Super Administrateur), pour toute la station.

| Dossier | Rôle |
| --- | --- |
| `ai/client.ts` | les demandes à l'API : état, modèles installés, préchauffage, tâches en un message (`runAssistantTask`), Copilot au fil de l'eau en NDJSON (`askCopilot`) |
| `ai/copilot/` | le tour de parole : derniers échanges renvoyés avec la question et purge du fil (`history.ts`), types de la réponse de la première couche venus du contrat (`answer.ts`), flux cadencé, garde-fou de fuite d'invite et verdict (`turn.ts`) |
| `ai/draft/` | moteur de brouillon d'incident : lexique, groupes sémantiques, réserves de formulations, choix reproductible par `salt` — **n'invente aucun fait** |

Rien ici ne prédit. Ce qui s'annonce vient de la vigilance mesurée par le
serveur (`lib/anticipation/`, ADR 0083 et 0086) ; `lib/anticipation/ahead.ts`
la croise avec le lieu et la nature d'une opération.

Le Copilot envoie la **question**, pas le message du modèle (ADR 0030) :
`question`, les 15 derniers échanges, la page ouverte, l'incident sélectionné
et le fuseau du poste. Le serveur lit la question (première couche) sur les
données que le compte a le droit de lire, renvoie d'abord sa réponse chiffrée
et ses blocs (événement `layer1`), puis fait répondre le modèle s'il le faut.
Si le modèle se tait, le poste affiche la réponse chiffrée. Le composant
`CopilotBody` ne garde que la garde locale (injection), la salutation
immédiate et les écritures dans le journal ; la lecture des questions, la
consigne système et le choix du modèle appartiennent au serveur.

## 8. Commandes

```bash
npm run dev        # http://localhost:3004
npm run build
npm run typecheck  # tsc --noEmit (strict)
```

Variable d'environnement : `NEXT_PUBLIC_API_URL` (défaut
`http://127.0.0.1:3005`).

## 9. Ajouter un écran

1. Créer `src/app/<section>/<route>/page.tsx`, sur le gabarit de
   [11-design-system.md § 5](11-design-system.md).
2. Le déclarer dans `lib/nav.ts` : clé, adresse (`HREF`), icône, place dans
   un groupe d'une section (`AREAS`).
3. Ajouter les chaînes dans les trois langues (`lib/i18n/`) : son libellé
   `nav_*`, sa phrase de présentation (`areas/shell.*`, clé `desc`), ses
   textes dans le fichier de son aire (`areas/<aire>.*`).
4. Si l'écran est pilotable par rôle, ajouter la fonctionnalité à
   `MODULE_FEATURES` côté API et à la matrice rôle→fonctionnalités ; côté
   poste, à `API_FEATURE_OF` (clé de l'écran → nom d'API), `MODULE_FEATURES`
   et `DEFAULT_ROLE_FEATURES` de `lib/data/users.ts`.
5. Consommer les données via le store, jamais par un `fetch` direct. Si la
   route est gardée par une permission que tous les rôles de l'écran n'ont
   pas, la lecture s'abstient sans elle (règle 6).
6. Vérifier dans le navigateur — le typecheck ne suffit pas — avec au moins
   un rôle qui n'est pas administrateur.

## 10. Tests

`npm run test:web` (vitest, environnement Node, alias `@`) — les tests vivent
dans `src/lib/**/__tests__/`. Ils fixent ce qui casse en silence : parité des
clés i18n FR/EN/AR, modèle de navigation (sections, visibilité par rôle,
anciennes adresses), contrastes des tokens de design (WCAG AA), matrice des
rôles, affecteurs Hospinet/OPSnet, découpage SSE, décodage des traceurs, aides
pures de la carte, moteur de brouillon (reproductibilité, aucun chiffre
inventé), orchestration du Copilot (budget d'historique, blocs, délais). Un
test se place à côté de la logique qu'il protège ; il n'y a pas de test de rendu.

