# Sécurité — RBAC, rôles, audit, souveraineté

Référence des mécanismes de sécurité. Le principe qui gouverne tout le reste :

> **Le RBAC+ABAC est appliqué dans la couche API. Le frontend ne fait que
> *masquer* ce que l'API *refuse* déjà. Le filtrage côté client n'est pas un
> contrôle de sécurité.**

---

## 1. Chaîne d'autorisation

Trois gardes globales, dans cet ordre, sur **toutes** les routes :

```
requête ─▶ JwtAuthGuard ─▶ PermissionsGuard ─▶ ScopeGuard ─▶ contrôleur
           401 si absent   403 si permission   403 si hors
           ou invalide      manquante (RBAC)   périmètre (ABAC, §5)
```

- Le **rôle** est lu dans le jeton.
- Les **permissions sont résolues côté serveur** depuis le rôle
  (`permissionsForRole`). Une permission portée par le client est ignorée.
- Un **compte suspendu est refusé** (`401`) à chaque requête, même porteur
  d'un jeton encore valide : la suspension est relue dans le registre, jamais
  dans le jeton. Réactivé, le compte retrouve l'accès avec le même jeton.
- `@Public()` ouvre explicitement une route. Trois seulement : `/health`,
  `/auth/login`, `/auth/dev-token`. Cette dernière répond 403 dès que
  `NODE_ENV=production`, même en `AUTH_MODE=dev` (la station déployée) : elle
  émettait un jeton pour n'importe quel rôle sans mot de passe.
- `@SelfService()` marque les routes ouvertes à **tout compte connecté** :
  authentification exigée, aucune permission de la matrice. Les unes
  n'agissent que sur la **session appelante** (`GET iam/me`,
  `GET/PATCH auth/profile`, `POST auth/select-role`,
  `POST auth/change-password`, `POST auth/logout`,
  `GET` et `POST tracking/trackers/mine`, `DELETE tracking/trackers/mine/position`,
  `POST tracking/trackers/:id/position`) ; les
  autres servent ce dont chaque poste a besoin pour s'afficher juste
  (`GET reference`, `GET flags`, `GET iam/role-features`, `GET catalog`) — un
  module coupé, ou fermé à un rôle, ne l'est vraiment que si la session
  concernée peut lire le réglage. Leur écriture reste gardée
  (`settings:update`, `users:update`). La liste fermée de ces routes est tenue
  par `authz-coverage.spec.ts`.
- `GET catalog` est ouverte, **son contenu ne l'est pas** : chaque section
  n'est servie qu'au rôle qui tient la permission de lecture de son module
  (`CATALOG_SECTION_PERMISSION` — parc d'équipement sous `equipment:view`,
  abris et rapports sous leur `:view`) ;
  `dashboard:view` les ouvre toutes. Une section fermée garde sa forme, vide.
  Verrouillé par `modules/domain/catalog-reader.spec.ts`.
- **Archiver un incident** (`PATCH /incidents/:id` avec `archived`) exige
  `incidents:archive` en plus de `incidents:update` : modifier une fiche ne
  donne pas le droit de la retirer de l'accueil d'Opérations.
- Tout le reste est **refusé par défaut** — et **chaque route doit le dire** :
  `modules/iam/authz-coverage.spec.ts` parcourt tous les contrôleurs et échoue
  si une route ne porte ni `@RequirePermission`, ni `@SelfService`, ni
  `@Public`. Une garde par défaut qui laisse passer les routes muettes est un
  trou qui se rouvre à chaque ajout de route ; ce test le referme.

- Le **corps d'une demande** est relu contre le contrat (`common/pipes/api.pipe.ts`) :
  un champ inconnu est refusé, et un `null` aussi, sauf là où le contrat le dit
  « nullable ». Un champ facultatif s'omet.

Source : `apps/api/src/common/guards/`, `apps/api/src/shared/permissions.ts`.

## 2. Authentification

| Mode | Activation | Mécanisme |
| --- | --- | --- |
| Production | `AUTH_MODE=keycloak` | jetons Keycloak (OIDC), validation **RS256** via JWKS distant, `issuer` + `audience` contrôlés |
| Développement | `AUTH_MODE=dev` (défaut hors production) | jetons **HS256** signés localement — aucun Keycloak requis |

Le realm Keycloak (MFA/TOTP par défaut, protection brute-force, politique de
mot de passe) est livré dans `infra/keycloak/argos-realm.json`.

**Cycle de vie d'un compte** : créé inactif avec un code temporaire → première
connexion → changement de mot de passe obligatoire → actif. Le Super
Administrateur peut forcer l'activation ou régénérer le code.

**Changement de mot de passe** (`POST /auth/change-password`) — deux règles,
appliquées par le serveur :

- le nouveau mot de passe **diffère du secret en cours** : le code provisoire
  au premier login, le mot de passe actuel ensuite (`400`,
  `code: password_unchanged`) ;
- hors premier login, le **mot de passe actuel est exigé** (`currentPassword`) :
  une session laissée ouverte sur un poste ne suffit pas à s'approprier le
  compte. Absent ou faux, la réponse est la même (`400`,
  `code: current_password_invalid`, « Mot de passe actuel incorrect. »). Le
  premier login ne redemande rien : la session vient d'être ouverte avec le
  code provisoire.

Dix mots de passe actuels faux par compte et par quart d'heure, puis `429`.
Un compte suspendu ne change pas son mot de passe — son jeton est refusé —
et seul un administrateur le réactive. Verrouillé par
`modules/iam/password-change.spec.ts`.

**Présence** (« en ligne » dans la gestion des utilisateurs) : un compte est en
ligne s'il a ouvert une session (`POST /auth/login`), ne l'a pas fermée
(`POST /auth/logout`, journalisé au nom du compte), n'est pas suspendu, et si
l'API a servi une requête authentifiée pour lui dans les cinq dernières
minutes (`PRESENCE_WINDOW_MS`). Un navigateur simplement fermé sort donc de la
présence au bout de cinq minutes sans requête ; suspendre ou supprimer un
compte l'en retire aussitôt, et le réactiver ne le reconnecte pas. La
déconnexion ne révoque pas le jeton, qui vaut jusqu'à son expiration : une
requête tardive est servie, sans remettre le compte en ligne. La présence
vit en mémoire : après un redémarrage de l'API, un compte reparaît en ligne à
sa prochaine connexion. Verrouillé par `modules/iam/presence.spec.ts`.

**Borne des échecs de connexion** (`POST /auth/login`, `RateWindow`) : dix
échecs par compte et par quart d'heure, trois cents par adresse ; seuls les
échecs comptent, et au-delà la réponse est `429` (« trop de tentatives »),
pas `401` — l'appelant apprend qu'il doit attendre, pas si le mot de passe
est faux. Derrière le proxy de la station toutes les requêtes portent la même
adresse : la borne par compte fait le travail, celle par adresse n'est qu'un
frein global. Verrouillé par `modules/iam/login-rate.spec.ts`.

### Mot de passe oublié

Pas de messagerie sur un réseau isolé, donc ni e-mail ni lien secret. Le
circuit est celui de la création du compte :

1. depuis l'écran de connexion, `POST /auth/password-reset-request` (route
   publique) pose la demande sur le compte — la réponse est **identique que
   le compte existe ou non** (202, `{ ok: true }`) : l'écran de connexion
   n'est pas un annuaire ;
2. les administrateurs **capables de servir la demande** reçoivent une alerte
   adressée (`kind: password_reset_requested`, cloche + flux temps réel) — un
   Administrateur n'est pas prévenu d'une demande sur un compte privilégié
   qu'il ne peut pas gérer ; le compte système n'a pas d'administrateur
   au-dessus de lui, son code se remet hors-bande ;
3. un administrateur régénère le code provisoire (`POST /iam/users/:id/reset-code`)
   et le remet par la voie hiérarchique ; l'ancien mot de passe cesse de
   valoir et le compte repasse par le premier login (mot de passe personnel).

Débit borné par compte (une demande par minute) et par adresse (vingt par
dix minutes), en mémoire (`RateWindow`) ; une demande déjà en attente ne fait
pas sonner deux fois ; le journal d'audit garde le nom demandé et si une
demande a été posée. Le drapeau s'efface quand le code est régénéré, qu'un mot
de passe est posé, ou que le compte se reconnecte de lui-même. Tests :
`iam/password-reset.spec.ts`, `iam/rate-window.spec.ts`.

## 3. Catalogue de permissions

Format **`fonctionnalité:action`**, défini dans `apps/api/src/shared/permissions.ts`.

**Actions** — `view` (V) · `create` (A) · `update` (M) · `archive` (Ar) · `delete`.

> **`delete` n'est jamais accordé par la matrice.** La fonction qui développe une
> cellule V/A/M/Ar ne l'émet pas : seul le Super Administrateur l'obtient, via
> son joker `*`. Personne d'autre ne supprime — au mieux on archive.

**Les fonctionnalités** sont la liste `FEATURES` du même fichier : celles de la matrice
d'origine (`MATRIX`) et celles venues avec les modules (`LEGACY`). Leur nom pour un
lecteur est dans [Rôles et droits](roles-et-droits.md).

**Un droit d'écriture accordé ouvre un geste.** `shared/permissions-used.spec.ts` lit la
matrice et le code, et refuse un droit que rien ne demande : on ajoute un droit avec la
route qui l'exige, jamais avant ([ADR 0065](adr/0065-aucun-droit-sans-geste.md)).

Quand un rôle gagne la lecture d'un module, la liste `FEATURE_GRANTS` ouvre
une fois la case correspondante de la matrice rôle → fonctionnalités des
stations déjà en service ; le Super Administrateur peut la refermer ensuite.

## 4. Les 27 rôles

Les rôles suivent le dispositif ORSEC ([ADR 0040](adr/0040-roles-selon-le-dispositif-orsec.md)) :
le Super Administrateur et l'Administrateur ; le commandement militaire (COIA,
état-major général, Place d'Armes) ; treize cellules et équipes réparties sur le
PC FAR (`far_*`), le PC tactique (`pct_*`) et le PC opérationnel (`pco_*`) ; les
autorités civiles (Ministère de l'Intérieur, Wali), collaborateurs avec le PC
opérationnel ;
sept responsables d'entité (`resp_*`).

**Qui a quel droit : [Rôles et droits](roles-et-droits.md)**, dont les tableaux
sont écrits depuis le code par `npm run docs:roles`. Faire évoluer les droits =
modifier les tables `MATRIX` et `LEGACY` de `shared/permissions.ts`, jamais des
listes à la main.

Un rôle absent d'une ligne n'a **aucun droit** sur la fonctionnalité
(default-deny). Les sous-cellules de l'organigramme sont les attributions des
cellules : elles se lisent, aucun contrôle ne les emploie.

### Moyens militaires et civils

Les droits disent quel geste, la portée sur quel incident ou quelle entité, et une
troisième règle dit **quels moyens** : un compte civil (Ministère de l'Intérieur,
Wali, PC opérationnel, responsable d'une entité civile) ne reçoit rien d'un moyen
militaire, sauf ceux que le COIA ou le PC FAR partage sur un incident qu'il voit
([ADR 0041](adr/0041-moyens-militaires-et-civils.md)). `MeansViewService` tranche
seul ; une nouvelle lecture qui nomme un moyen passe par lui, et se déclare dans
`domain/http/means-privacy.authz.spec.ts`. La même règle des côtés borne
l'affectation (`unit-assignment.ts`) : le COIA, l'état-major général, le PC FAR et, pour
sa région, la Place d'Armes affectent les unités militaires, la Cellule opérations du PC
opérationnel les unités civiles. Elle borne aussi l'écriture
(`MeansViewService.assertMaintains`) : chaque côté tient ses fiches, listes nominatives
et parcs, et lit ceux de l'autre.

Un point de situation du PC FAR aux autorités civiles passe le même filtre à
l'écriture : `POST /api/points` refuse un texte qui nomme un moyen militaire non
partagé. La synthèse d'un PC FAR au COIA n'est pas servie à un compte civil
([ADR 0047](adr/0047-le-compte-rendu-monte-le-point-redescend.md)). Celle du PC
opérationnel, écrite tant qu'aucun PC FAR ne conduit, l'est : elle ne compte que les
unités civiles et tait les pertes militaires
([ADR 0064](adr/0064-le-pc-qui-conduit-ecrit-le-point.md)).

### Gestes à deux

Deux décisions demandent deux personnes, et le serveur compare les comptes : la
**clôture** d'un incident (le PC tactique, le PC FAR, le PC opérationnel ou le
Ministère de l'Intérieur propose, une autorité valide, qu'un PC tactique tienne le
terrain ou non) et un
**signalement** (son auteur ne le tranche pas). Un incident ne passe jamais à
« clos » par une modification ordinaire, et ne s'archive qu'une fois clos
([ADR 0042](adr/0042-qui-fait-quoi-dispositif-signalements-cloture.md),
[ADR 0044](adr/0044-droits-selon-les-reponses-du-commandement.md)).

La clôture est refusée (409) tant qu'un blessé attend ou fait route, la fin d'un PC FAR
tant qu'un de ses tracés est en place, l'archivage tant que quelque chose
sert encore. Le refus compte tout ; `GET /api/incidents/{id}/standing`, lui, ne montre à un
compte civil que ce qu'il a le droit de voir : une ligne militaire (`militaryOnly`, `means`)
ne lui est pas servie
([ADR 0061](adr/0061-une-operation-se-referme-sans-rien-oublier.md)).

Le tri change de mains avec le commandement : `triage:create` et `triage:update` de la
Cellule opérations du PC opérationnel ne valent que sur une opération de sa région qu'aucun
PC FAR actif ne conduit, et jamais dans un hôpital de campagne militaire (`TriageReader.leads`,
[ADR 0063](adr/0063-avant-et-apres-le-pc-far.md)).

### Les noms des blessés et des morts

Le droit `identities:view` ouvre les noms. Un compte qui ne l'a pas reçoit la fiche sans
le nom, la carte d'identité, les notes ni les valeurs de l'historique, avec
`namesHidden: true` : l'écran écrit « nom réservé » et n'offre pas de la modifier
(403 sinon). Le responsable d'un hôpital ou d'une morgue lit ceux de son site, et chacun
ce qu'il a saisi. La règle tient dans `modules/domain/names.ts` ; toute lecture nouvelle
qui sert une victime ou un dossier mortuaire passe par `victimFor` ou `recordFor`.

### Les pertes militaires

Un compte civil ne reçoit ni le compteur (`militaryLosses`, même à zéro), ni la personne, ni
son dossier mortuaire, sauf dans la morgue dont il répond ; en envoyer lui vaut un 403
([ADR 0050](adr/0050-qui-signe-une-identite-et-les-pertes-militaires.md)). `MeansViewService.incident`
retire le compteur, `victimsRead` et `recordsFor` retirent les fiches : toute lecture nouvelle
d'un incident ou d'une victime passe par eux. Gardé par `domain/http/losses.authz.spec.ts` et par
le balayage de `means-privacy.authz.spec.ts`.

### Les familles et les demandes de proches

Le registre d'un abri (`GET shelters/:id/families`) suit la même règle : sans `identities:view`,
et hors de ceux qui tiennent l'abri, ni le nom ni la remarque ne partent (`namesHidden`). Écrire
demande `shelters:update` sur son abri ou sur un abri de son côté, et une destination hors de vue
répond 404. Les demandes de proches portent des noms et des numéros de téléphone : le droit
`relatives` est à part, chaque demande suit son opération, et l'alerte ne va qu'à l'équipe et à
celui qui a pris l'appel ([ADR 0051](adr/0051-les-familles-d-un-abri-et-la-recherche-d-un-proche.md)).
Gardé par `families/http/families.authz.spec.ts`.

### Visibilité du registre des comptes

Un compte **Super Administrateur est invisible** à tout autre rôle. Le filtrage
est fait **côté serveur**, dans `UsersService` :

- `GET /iam/users` ne renvoie jamais de superadmin à un Administrateur ;
- toute opération ciblée sur un superadmin (consulter son code, l'activer, le
  modifier) répond **404 et non 403** — un 403 confirmerait son existence ;
- l'Administrateur peut **désactiver** un compte (`M` sur Utilisateurs) mais
  **jamais le supprimer** : `users:delete` n'appartient qu'au superadmin.

Tests : `modules/iam/users.spec.ts`.

### Règles d'attribution de rôles

Appliquées côté serveur ; le frontend ne fait que les refléter.

- **Super Administrateur** : peut attribuer tous les rôles, y compris
  `superadmin` et `admin`, et **plusieurs rôles** à un même compte.
- **Administrateur** : peut attribuer tous les rôles **sauf** `superadmin` et
  `admin`, et **un seul** rôle par compte. Seule exception : les deux rôles
  d'un responsable qui tient deux entités ([ADR 0058](adr/0058-un-responsable-deux-entites.md)).
- Tout autre rôle : ne peut attribuer aucun rôle.

Un compte multi-rôles choisit son rôle actif à la connexion et peut en changer
en session (menu utilisateur) sans se déconnecter.

### Migration des anciens rôles

Les comptes persistés avec l'ancien modèle sont migrés au démarrage :
`auditor → strategic`, `command → pct_chef`, `dispatcher → pct_operations`,
`unit_commander → resp_unit`, `field_agent → resp_unit`, et les noms d'avant
l'ADR 0040 vers la cellule qui reprend leur travail (`LEGACY_ROLE_MAP`).

## 5. Rattachement ABAC — le périmètre d'un responsable

Le RBAC répond à « ce rôle peut-il modifier un hôpital ? ». Il ne répond pas à
« **lequel** ? ». C'est l'objet du rattachement.

Sept rôles sont **responsables d'une entité précise**, affectée par
l'administrateur à la création du compte :

| Rôle | Nature d'entité | Référentiel |
| --- | --- | --- |
| `resp_hospital` | hôpital militaire | 7 HM servis par l'API |
| `resp_unit` | unité | 6 unités servies par l'API |
| `resp_shelter` | abri | 6 abris servis par l'API |
| `resp_field_hospital` | hôpital de campagne | rattaché ou autonome, servi par l'API |
| `resp_morgue` | morgue fixe | sites fixes + registre DVI |
| `resp_mobile_morgue` | morgue mobile | sites mobiles + registre DVI |
| `resp_equipment` | parc d'équipement | parc de l'unité détentrice (`unitId`) |

Le Wali, la place d'armes et le PC opérationnel portent une **région** ; le PC
FAR et le PC tactique, l'**opération** où ils sont déployés. Le Super
Administrateur, l'Administrateur, le COIA, l'état-major général et le Ministère
de l'Intérieur ne sont rattachés à rien : leur accès est gouverné par le seul RBAC.

### Chaîne complète

```
requête ─▶ JwtAuthGuard ─▶ PermissionsGuard ─▶ ScopeGuard ─▶ contrôleur
           401 si absent   403 si permission   403 si l'entité
                            manquante           n'est pas la sienne
```

Une route se cantonne en ajoutant `@RequireScope` à côté de `@RequirePermission` :

```ts
@Patch("hospitals/:id")
@RequirePermission("hospinet:update")        // RBAC : a-t-il le droit ?
@RequireScope("hospital")                    // ABAC : est-ce bien le sien ?
```

### Règles appliquées côté serveur

- **Affectation obligatoire** — créer ou promouvoir un compte à un rôle `resp_*`
  sans lui affecter d'entité est refusé (`400`).
- **Pas de portée orpheline** — affecter une entité d'une nature qu'aucun rôle
  du compte ne couvre est refusé (`400`). Retirer le rôle **purge** l'affectation.
- **Default-deny** — un responsable sans affectation est refusé (`403`) : un
  compte mal configuré ne vaut jamais passe-partout.
- **Réaffectation immédiate** — la portée est relue dans le registre **à chaque
  requête**, jamais lue dans le jeton. Déplacer un responsable d'un
  établissement à un autre prend effet sans reconnexion, et le client ne peut
  revendiquer aucun périmètre.

- **Une entité à la fois** — un compte peut tenir deux entités. Le jeton dit
  laquelle il sert (`entity`), le registre confirme à chaque requête qu'elle est
  toujours à lui, et agir sur l'autre est refusé (`403`) avec l'explication.

La portée effective est visible dans `GET /api/iam/me` (champ `scope`), et
toutes les entités du compte dans `held`.

### Routes cantonnées

| Route | Permission | Portée |
| --- | --- | --- |
| `PATCH /hospitals/:id` | `hospinet:update` | `hospital` |
| `POST` · `PATCH` · `DELETE /hospitals/:id/wards[/:wid]` | `hospinet:create` · `:update` · `:archive` | `hospital` |
| `PATCH /units/:id` | `units:update` | `unit` |
| `PATCH /shelters/:id` | `shelters:update` | `shelter` |
| `PATCH /morgues/:id` | `morgue:update` | `morgue` |
| `POST` · `PATCH /morgues/:id/records[/:rid]` | `morgue:create` · `:update` | `morgue` |
| `POST` · `PATCH` · `DELETE /equipment-parks/:id/items[/:eid]` | `equipment:create` · `:update` · `:archive` | `equipment` |

**Convention de route** : quand la ressource est un enfant (service de soins,
dossier DVI, article de parc), l'identifiant porté par le chemin est celui de
l'**entité affectée** — l'hôpital, le site, l'unité détentrice. Le `ScopeGuard`
peut ainsi cantonner sans avoir à charger la ressource.

La **lecture** (`GET /hospitals/:id/wards`) reste ouverte à qui peut lire le
réseau : le cantonnement porte sur l'écriture.

Implémentation : `shared/responsibilities.ts`, `common/guards/scope.guard.ts`,
`common/ports/scope-resolver.port.ts`. Tests : `modules/iam/scope.spec.ts`.

### L'exercice

Un exercice est servi par un second processus de l'API, derrière `/api/exercise-world`
([ADR 0060](adr/0060-l-exercice-est-un-monde-a-part.md)). Il n'écoute que la station, ne
reçoit ni la base, ni `AUTH_DEV_SECRET`, ni les réglages d'e-mail, et signe ses jetons avec
un secret tiré au hasard, gardé en mémoire. La porte refuse un jeton du réel (`401`,
`exercise_pass`), un exercice fermé (`503`, `exercise_closed`) et ce qui ne se fait que dans
le réel : comptes, mot de passe, réglages, registre des exercices (`403`,
`exercise_real_only`). Les droits y sont ceux du compte : la matrice, la portée et la règle
des moyens militaires s'appliquent comme ailleurs.

## 6. Matrice rôle → fonctionnalités

Second niveau, distinct du RBAC : quels **modules** (écrans) un rôle voit.
Pilotable par le Super Administrateur, il filtre la navigation du frontend.

L'API tient la matrice sur toutes les fonctionnalités du RBAC (`MODULE_FEATURES`) ; par défaut un rôle voit un module s'il détient le droit `view`
correspondant. L'écran « Rôles & fonctionnalités » en pilote dix-neuf, que le
poste nomme par la clé de l'écran : `dashboard`, `incidents`, `map`,
`dispatch`, `triage`, `equip`, `units`, `personnel`, `workorders`,
`hospitals`, `ics`, `damage`, `shelters`, `orsec`, `plans`, `comms`,
`reports`, `analytics`, `assistant`. Deux noms diffèrent côté API —
`equip` ↔ `equipment`, `hospitals` ↔ `hospinet` — et la traduction se fait en
un seul endroit, à la frontière du client web (`apps/web/src/lib/api.ts`,
table `API_FEATURE_OF` de `lib/data/users.ts`) : l'API refuse un nom d'écran
(`400`).

- Lecture : `GET /api/iam/role-features`, ouverte à **tout compte connecté** —
  un réglage ne vaut que s'il parvient à la session qu'il concerne.
- Écriture : `PATCH /api/iam/role-features/:role` (`users:update`).

Il en va de même des **interrupteurs de module**, qui coupent un module pour
tous les rôles : `GET /api/flags` pour tout compte connecté,
`PATCH /api/flags/:key` sous `settings:update`. Les clés admises sont celles
de `DEFAULT_FLAGS` (les vingt interrupteurs de l'écran Paramètres › Modules) ;
une clé inconnue est refusée (`404`), et un module absent du stockage est
servi à sa valeur par défaut.

Le poste relit interrupteurs et matrice à chaque ouverture de session,
restauration d'onglet et changement de rôle actif, et reprend une lecture qui
a échoué. Ses valeurs par défaut — égales à celles de l'API, la même table
étant figée par un test de chaque côté — ne valent qu'avant la première
réponse.

C'est un **confort d'ergonomie, pas une barrière** : masquer un écran ne
protège rien. La protection reste l'`@RequirePermission` côté API.

## 7. Journal d'audit chaîné

Toutes les mutations sont journalisées par un intercepteur global. Le journal
est **append-only** et **chaîné** : chaque entrée intègre l'empreinte de la
précédente, ce qui rend toute altération détectable. Les inscriptions se
suivent une à une : deux gestes du même instant ont deux rangs
(`audit.service.spec.ts`). L'empreinte ne dépend pas de l'ordre des détails d'un
geste, que PostgreSQL range à sa façon (`audit.db.spec.ts`).

- Lecture : `GET /api/audit` (`audit:view`)
- Vérification d'intégrité : `GET /api/audit/verify` (`audit:view`)
- Consultable dans l'écran `/parametres` par l'Administrateur et le Super
  Administrateur (réponse 82).

Deux routes portent un **signal**, pas un acte, et restent hors du journal
(`@SkipAudit()`, lu par `AuditInterceptor`) : « en train d'écrire »
(`POST /comms/channels/:id/typing`) et les accusés de réception/lecture
(`POST /comms/channels/:id/receipts`). Elles se répètent à chaque frappe et
n'engagent rien ; les journaliser noierait la chaîne. Elles restent gardées
(`comms:view`) et cantonnées aux conversations directes dont l'appelant est
membre — test `realtime/comms.spec.ts`.

## 8. Alertes sismiques et notification des autorités

Deux seuils distincts, configurables dans `/parametres` :

| Seuil | Portée | Effet |
| --- | --- | --- |
| National (`maMinMag`) | séisme sur le territoire | alerte rouge dans l'app (visuelle + sonore) **et SMS + e-mail aux autorités** |
| Mondial (`globalMinMag`) | reste du monde | simple notification dans l'app |

L'envoi passe par un **port** (`common/ports/notification-gateway.port.ts`) et
deux adaptateurs : la **journalisation** (rien ne part — et l'historique le
dit : `via: "log"`, `ok: false`) et le **SMTP** (`common/notifications/
smtp-notification.gateway.ts`, client minimal sans dépendance, TLS et
authentification PLAIN optionnels), choisi dès que `SMTP_HOST` est défini —
mailpit dans `infra/compose`, le relais de l'organisme en production. Chaque
notification historisée porte ses **livraisons** (destinataire, canal, voie
réelle, résultat) : `GET /api/seismic/notifications`. Les SMS restent
journalisés tant qu'aucune passerelle télécom n'est contractualisée ; son
adaptateur se branche sur le même port, sans toucher au domaine.

## 9. Souveraineté et fuite de données

Exigences du `MASTER_PLAN.md` §4.3 :

- **Aucune ressource externe au runtime** — pas de CDN, pas de police distante,
  pas d'analytics. Les polices sont auto-hébergées dans `apps/web/public/fonts`.
- **CSP stricte.** Une exception nommée (ADR 0014) : quand la station est
  construite avec `MAP_TILES=external`, `img-src` et `connect-src` admettent
  les trois hôtes du fond de carte (imagerie Esri/Maxar, plan et toponymes
  OpenFreeMap, relief AWS) — et eux seuls. Le greffon RTL des étiquettes est
  auto-hébergé (`public/vendor`), jamais pris sur un CDN ; il est en
  WebAssembly, d'où `'wasm-unsafe-eval'` dans `script-src` en production
  (compilation Wasm seulement, aucune évaluation de JS). C'est le défaut de la pile de déploiement aujourd'hui ; le
  mode `sovereign` (tuiles servies par la station) reste disponible pour un
  réseau isolé.
- Les prévisions de crue (ADR 0010) suivent la même règle : appel côté
  serveur — GloFAS via Open-Meteo sans clé, Google Flood Hub avec
  `FLOOD_API_KEY`, jamais depuis le navigateur ; le simulateur d'inondation,
  local, n'en dépend pas.
- Le service morgue (ADR 0012) : lecture du registre pour `morgue:view`
  (commandement, stratégique, autorités de région, responsable d'hôpital) ;
  toute écriture cantonnée au site du compte (`@RequireScope("morgue")`) ou
  à son établissement (`hospitals/:id/deceased` et `field-hospitals/:fid/deceased`,
  `@RequireScope`) ; depuis une fiche de tri (`triage/victims/:id/morgue`), à ceux
  qui tiennent la victime (ADR 0070) ;
  la chaîne de garde porte le matricule qui acte chaque étape. Toute
  modification d'un dossier (`PATCH morgues/:id/records/:rid`) est **signée**
  par le mot de passe du compte (step-up vérifié côté API, 403 sinon) et
  **tracée** dans `history[]` (qui, quand, avant → après) — ADR 0012 (ter).
  Valider une identité ou remettre un corps revient au responsable de la
  morgue fixe, avec l'autorité qui a signé (`validatesBodies`, ADR 0050).
- Moyens suivis (ADR 0008, 0067) : le partage de position passe par quatre routes
  `@SelfService` (ouvrir le sien, le lire, verser une position, l'arrêter) ; un
  compte ne dit que sa propre position. À la lecture, un civil ne reçoit
  **aucune position militaire**, même celle d'un moyen partagé, et un
  responsable ne reçoit que celles de son entité ; le reste répond 404.
- **Assistant IA** (ADR 0017) : le moteur de langage n'est joint que par le
  module `assistant` de l'API ; le navigateur n'en connaît ni l'adresse ni la
  clé, et Traefik ne publie plus de relais `/llm`. Chaque tâche est gardée par
  le droit de son écran (`assistant:view` pour le Copilot, `incidents:create`
  pour le brouillon, `hospinet:view` pour les synthèses, `settings:update`
  pour les réglages). Les consignes système
  sont écrites côté serveur et une consigne envoyée par le poste est refusée ;
  la question passe par la détection d'injection (français, anglais, arabe)
  avant tout appel ; tailles bornées, deux demandes en cours par compte
  (`429` au-delà), délai `LLM_TIMEOUT_MS`. L'adresse du moteur (`LLM_URL`) se
  règle sur la station et jamais depuis l'interface. Le port 11434 d'Ollama
  ne s'ouvre pas sur le réseau. Depuis l'ADR 0030, le Copilot n'envoie que sa
  question : le serveur la lit sur les données que le compte a le droit de
  lire, chaque liste sous le droit de sa route (`incidents:view` et la
  doctrine de visibilité, `hospinet:view`, `teams:view`, `orsec:view`,
  `seismic:view` pour la vigilance…), et construit lui-même le message du
  modèle. Un compte ne peut donc pas obtenir par le Copilot une donnée que son
  écran ne lui montre pas.
- Les flux externes (EMSC, Open-Meteo) sont **proxifiés par l'API**, avec cache
  et dégradation gracieuse. Le navigateur ne contacte jamais une source tierce.
- **Exposition temporaire par tunnel** (ADR 0013, `deploy/scripts/tunnel.ps1`) :
  déviation assumée pour les **démonstrations seulement** — un relais tiers
  (tunnelto.dev) voit le trafic en clair et tout Internet atteint l'écran de
  connexion. Données fictives, tunnel fermé dès la fin, client épinglé par son
  empreinte. L'API borne les échecs de connexion (dix par compte et par quart
  d'heure → `429`), tunnel ou pas.
- **Aucun secret dans le dépôt.** `.env.example` sert de gabarit ; le secret de
  développement (`AUTH_DEV_SECRET`) doit être remplacé en production.
- **Aucun jeton dans les journaux.** Le journal des requêtes (pino-http) masque
  l'en-tête `Authorization`, les cookies (`Cookie`, `Set-Cookie`) et les
  paramètres d'adresse qui portent un secret (`token`, `access_token`,
  `password`…) : `[masqué]` à leur place (`common/logging/redact.ts`). Avant ce
  masque, le jeton de chaque compte s'écrivait en clair à chaque requête, lisible
  par quiconque lisait les journaux du conteneur.
- **HTTPS sur le réseau local.** `deploy/compose.https.yml` fait signer le
  certificat de la station par sa propre autorité ([ADR 0031](adr/0031-autorite-https-de-la-station.md)) :
  limitée aux noms de la station et aux réseaux privés, sa clé ne quitte pas un
  volume que seul le service `certificats` monte. Le certificat public se
  télécharge sans compte (`GET /api/station/iris-autorite.crt`) ; l'empreinte à
  comparer est celle que `status.ps1` affiche sur la station.
- Aucune nouvelle dépendance runtime sans [ADR](adr/README.md).

## 10. Tests de sécurité

La gate est automatisée : `npm run test:api` (**1334 tests, 149 suites**, exécutés
en séquence — `jest --runInBand` — parce qu'en parallèle la suite `deployment`
expire sous la contention CPU). Les suites qui portent la sécurité :

| Suite | Ce qu'elle refuse de laisser passer |
| --- | --- |
| `common/logging/redact.spec.ts` | un jeton de session, un cookie ou un jeton passé dans l'adresse écrit en clair dans le journal des requêtes |
| `iam/authz.spec.ts` | 401 sans jeton, permissions résolues depuis le rôle, 403 sur accès non autorisé, intégrité de la chaîne d'audit |
| `iam/authz-coverage.spec.ts` | **toute route sans marqueur d'accès** (`@RequirePermission` / `@SelfService` / `@Public`) |
| `iam/keycloak.spec.ts` | **le mode production** : RS256 vérifié contre un JWKS (joué par un serveur local avec une clé générée), émetteur et audience contrôlés, expiration, autre clé et HS256 refusés, rôle ARGOS résolu depuis `realm_access.roles` ; hors mode dev l'API ne fabrique aucun jeton |
| `iam/scope.spec.ts` | **cantonnement ABAC** : un responsable agit sur son entité, est refusé sur toute autre, un compte sans affectation est refusé |
| `iam/users.spec.ts` | cycle de vie des comptes, règles d'attribution des rôles |
| `flags/flags.spec.ts` · `iam/role-features-read.spec.ts` | un réglage d'accès que la session concernée ne peut pas lire ; une écriture sans `settings:update` / `users:update` ; une clé de module ou un nom d'écran inconnus du serveur |
| `iam/password-change.spec.ts` | un nouveau mot de passe identique au secret en cours ; un changement sans le mot de passe actuel hors premier login ; des essais sans borne |
| `iam/presence.spec.ts` | un compte déconnecté, suspendu, supprimé ou muet depuis cinq minutes encore compté « en ligne » ; un compte suspendu servi sur la foi de son jeton |
| `iam/two-entities.spec.ts` | agir sur la deuxième entité du compte sans y être passé ; un jeton qui garde une entité retirée ; une deuxième entité identique, inexistante, ou de trop ; un compte à moitié modifié par un refus |
| `exercises/http/exercises.authz.spec.ts` · `exercises/infrastructure/*.spec.ts` · `exercises/domain/*.spec.ts` | un exercice ouvert, fermé ou effacé par un compte qui n'en a pas le droit ; un jeton du réel accepté dans l'exercice ; la base, un secret ou l'envoi d'e-mails passés à l'exercice ; un nom de blessé, un incident ou une unité encore engagée dans la photo de départ |
| `domain/catalog-reader.spec.ts` | une section du catalogue servie à un rôle qui n'a pas la lecture de son module |
| `iam/domain-reads.spec.ts` | une lecture du domaine servie sans la permission que le poste lui associe |
| `domain/governance.authz.spec.ts` | qui supprime quoi : la suppression définitive n'appartient qu'au Super Administrateur |
| `domain/visibility.spec.ts` | la doctrine de visibilité (lot V-1) : wali, place d'armes et PC opérationnel → leur région, PC FAR et PC tactique → leur opération, responsable → les opérations où son entité sert |
| `domain/http/means-privacy.authz.spec.ts` · `shared/sides.spec.ts` | un nom, un identifiant ou une position de moyen militaire dans une réponse servie à un compte civil, sur **toutes** les lectures de l'API ; un partage par un civil ; une unité affectée par l'autre côté |
| `domain/deployment.spec.ts` | le déploiement comme acte gardé (lot V-2) |
| `missions/http/missions.authz.spec.ts` | 401/403 sur les routes des missions, cycle de vie via HTTP ; un ordre militaire ne se refuse pas (403), un niveau inférieur ne reprend pas l'unité d'un niveau supérieur (409), un civil ne lit pas l'ordre militaire (404), l'unité lit l'incident où un ordre l'envoie et cesse de le lire quand l'ordre tombe |
| `comms/http/comms.authz.spec.ts` · `comms/domain/*.spec.ts` · `realtime/presence.spec.ts` | un compte civil ne lit aucun canal militaire (liste, adresse, envoi, recherche, pièce jointe, flux : 404 ou rien) ; un message n'est poussé qu'aux postes de ceux qui lisent le canal ; canal privé lu par ses membres et le superadministrateur seulement ; suppression par l'auteur seul, texte gardé pour le contrôle ; partage vers le canal commun selon la fonction ; l'annuaire et la liste des présents taisent à un civil qui tient un moyen militaire ; pièces jointes : liste blanche de types vérifiée sur les octets, nom d'origine jamais utilisé comme chemin (ADR 0052) |
| `assistant/http/assistant.authz.spec.ts` · `assistant/application/assistant.service.spec.ts` | 401 sans jeton, chaque tâche refusée sans le droit de son écran, réglages réservés à `settings`, consigne `system` venue du poste, injection refusée sans appel au modèle ni lecture des données, troisième demande simultanée d'un compte, modèle non installé ou choisi par un compte sans `assistant:update` ; Copilot : ancien champ `messages`, échange `system`, plus de 15 échanges ou incident mal formé refusés (400), données lues sous les droits du compte (un rôle sans Hospinet ni incidents n'en reçoit aucun), vigilance rendue au seul compte qui la lit, incidents cités tous visibles par `GET /incidents` |
| `orsec/http/orsec.authz.spec.ts` · `orsec/application/orsec.service.spec.ts` | 401 sans jeton, lecture refusée sans `orsec:view`, décision sans `orsec:create`, plan sans `orsec:update`, listes sans `orsec_roster:update`, échelon inconnu ; auteur et heure d'une décision pris de la session et du serveur, champ en trop refusé ; pas de modification ni de suppression d'une entrée de la main courante |
| `damage/http/damage.authz.spec.ts` · `damage/application/damage.service.spec.ts` · `iam/feature-grants.spec.ts` | 401 sans jeton, lecture refusée sans `damage:view`, fiche ouverte sans `damage:create`, réévaluation sans `damage:update`, retrait par un autre que le Super Administrateur ; évaluateur et heure pris de la session et du serveur, champ en trop refusé, grade 5 déclaré habitable, opération que le compte ne voit pas (404) ou close (409) ; une case de menu rouverte après que le Super Administrateur l'a refermée |
| `plans/http/plans.authz.spec.ts` · `plans/application/plans.service.spec.ts` | 401 sans jeton, lecture refusée sans `plans:view`, inscription sans `plans:create`, contenu sans `plans:create`, mise en vigueur sans `plans:archive`, déclenchement sans `orsec:update`, retrait par un autre que le Super Administrateur ; plan d'une autre région ou national décidé par un compte de région, action cochée par une autre fonction (403) ; auteur et heure pris de la session et du serveur, champ en trop refusé ; passage d'état hors de la table, plan en vigueur modifié, plan non en vigueur déclenché, plan sans action ni territoire mis en vigueur, plan déclenché changé d'état ou retiré (409) ; opération que le compte ne voit pas tue dans le plan et son historique ; déclenchement, actions et levée inscrits dans la main courante ORSEC |
| `briefings/http/briefings.authz.spec.ts` | 403 pour qui ne tient pas la main courante, 404 sur le briefing de l'autre côté ; version donnée refusée si elle nomme un moyen militaire que les civils ne voient pas (400, avec son nom) ; texte d'origine et motif d'un retrait jamais rendus à l'autre côté ; avis au seul côté qui lit |
| `tracking/tracking.spec.ts` | registre des traceurs = liste blanche de l'écouteur TCP ; un IMEI inconnu est rejeté avant tout décodage |
| `tracking/tracking.authz.spec.ts` | la position d'un moyen militaire lue par un civil, celle d'une autre entité par un responsable (404) ; un traceur posé sur un moyen de l'autre côté (403), inconnu (400) ou déjà suivi (409) ; la position d'un autre versée (403) ; un partage arrêté quitte la carte (ADR 0067) |
| `triage/http/triage.authz.spec.ts` · `triage/application/triage.service.spec.ts` | 401 sans jeton, lecture refusée sans `triage:view`, point ou fiche sans `triage:create`, nouveau tri, déplacement ou point changé sans `triage:update`, retrait par un autre que le Super Administrateur ; auteur et heure pris de la session et du serveur, champ en trop refusé ; étiquette déjà prise, point fermé, départ sans lit réservé, nouveau tri d'une victime partie, point retiré avec des fiches (409) ; réponse d'un autre établissement que celui sollicité, point d'une opération ou d'un hôpital de campagne qui n'est pas le sien (403) ; un compte civil ne lit ni le nom de l'hôpital militaire ni la qualité de militaire (ADR 0048) |
| `orders/http/orders.authz.spec.ts` | un bon donné par qui n'en a pas le droit, à une unité de l'autre côté ou à la Gendarmerie (403) ; le bon d'une autre unité lu par un responsable (404) ; un travail approuvé ou vérifié par l'unité qui l'exécute ; une opération hors de portée nommée (ADR 0066) |
| `shared/permissions-used.spec.ts` | un droit d'écriture accordé à un rôle et qu'aucune route ni règle ne demande (ADR 0065) |
| `nrbc/nrbc.authz.spec.ts` · `domain/http/sub-incidents.authz.spec.ts` | la nature d'un danger dite par qui n'en décide pas (403), hors de portée (404), sur un autre incident (409), ou par la fiche (400) ; un panache lu hors de portée ; un sous-incident corrigé sans le droit, sur une opération close, ou pour affecter une unité de l'autre côté |
| `domain/http/retreat.authz.spec.ts` | le PC opérationnel trie avant et après le PC FAR, jamais pendant (403) ; le retrait refusé tant qu'un tracé militaire est en place (409) ; unités militaires relevées, demandes civiles passées au COIA, moyens civils intacts ; chacun prévenu une fois (ADR 0063) |
| `ics/http/ics.authz.spec.ts` · `ics/application/ics.service.spec.ts` | 401 sans jeton, lecture refusée sans `ics:view`, formulaire ouvert sans `ics:create`, rédaction ou changement d'état sans `ics:update`, retrait par un autre que le Super Administrateur ; formulaire d'un incident hors de la portée du compte (404, en lecture comme en écriture), poste du PC tactique non déployé qui ne voient rien ; auteur et heure pris de la session et du serveur, champ en trop ou rubrique inconnue du type refusés (400) ; passage d'état hors de la table, formulaire approuvé modifié, approbation de sa propre soumission (409) ; renvoi sans raison refusé, brouillon fermé à qui ne rédige pas, formulaire nommant un moyen caché fermé aux civils ; formulaires retirés avec leur incident |
| `capacity-history/http/capacity-history.authz.spec.ts` | relevés de capacité : 401 sans jeton, une série fermée au rôle absente de la réponse, le total du personnel tu au Responsable Unité, le dernier point égal aux registres |
| `anticipation/http/anticipation.authz.spec.ts` | vigilance : 401 sans jeton, 403 sans `seismic:view`, moyens et plans absents pour un compte qui ne lit pas ces registres |
| `analytics/http/analytics.authz.spec.ts` · `iam/domain-reads.spec.ts` | 401 sans jeton, retour d'expérience refusé (403) sans `analytics:view`, opérations nommées selon la portée du compte ; absent du catalogue ; la permission de `GET /analytics` recopiée à l'identique par le poste |
| `dispatch/http/dispatch.authz.spec.ts` · `dispatch/application/dispatch.service.spec.ts` | 401 sans jeton, lecture refusée sans `dispatch:view`, besoin inscrit sans `dispatch:create`, annulé sans `dispatch:update`, servi sans `dispatch:update` et `missions:create` ; besoin d'un incident hors de la portée du compte (404, en lecture comme en écriture) ; auteur et heure pris de la session et du serveur, champ en trop refusé (400) ; besoin déjà servi ou annulé, unité déjà engagée (409), et dans ces cas aucun ordre émis ; réponse refusée à un niveau qui ne tient pas la demande, ou en dessous d'elle (403) ; besoin remis dans la file quand l'unité refuse l'ordre ou que son émetteur la relève |
| `inventory/http/inventory.authz.spec.ts` · `inventory/application/inventory.service.spec.ts` | 401 sans jeton, journal refusé sans `equipment:view`, mouvement inscrit sans `equipment:create` ; responsable de parc sans parc affecté ou sur un autre parc que le sien (403) ; auteur, heure et stock après le mouvement pris de la session et du serveur, champ en trop refusé (400) ; sortie ou transfert au-delà du stock, correction sans écart (409) ; transfert vers le même parc, sortie sans lieu ni incident, correction sans motif (400) ; article, parc ou incident inconnus (404), et dans ces cas le stock ne bouge pas ; mouvements absents du catalogue |
| `roster/http/roster.authz.spec.ts` · `roster/application/roster.service.spec.ts` · `roster/domain/roster.spec.ts` | 401 sans jeton ; liste nominative refusée sans `personnel:view`, et au Responsable Unité hors de son unité (403) ; inscrire, modifier, muter réservés à `personnel:create`/`:update` (Responsable Unité dans sa seule unité, 403 ailleurs), retirer à `personnel:archive` (administration et super-administrateur) ; parc de véhicules lu sous `equipment:view`, écrit par le Responsable Équipement dans son seul parc (403 ailleurs ou sans parc) et par l'administration partout ; ce que l'écran peut proposer (`canAdd`, `canEdit`, `canRemove`) calculé par le serveur pour cette unité ; matricule ou immatriculation déjà pris (409), fiche hors de l'unité de la route ou unité de mutation inconnue (404), champ en trop ou modification vide (400) ; auteur et heure pris de la session et du serveur ; effectifs absents du catalogue |
| `field-hospitals/http/field-hospitals.authz.spec.ts` · `field-hospitals/application/field-hospitals.service.spec.ts` · `field-hospitals/domain/field-hospital.spec.ts` | 401 sans jeton, lecture refusée sans `hospinet:view` (403) ; déploiement sans `hospinet:create`, modification sans `hospinet:update`, retrait sans `hospinet:archive` ; Responsable Hôpital hors de son établissement (403) ; ce que l'écran peut proposer (`canDeploy`, `canEdit`, `canRemove`) calculé par le serveur pour cet établissement ; nom déjà porté, repli d'un hôpital qui garde des patients, modification d'un hôpital replié (409) ; plus de patients que de lits, déploiement replié, champ en trop ou modification vide (400) ; établissement inconnu ou fiche d'un autre établissement que celui de la route (404) ; hôpital autonome déployé et modifié par la Cellule Verte et l'administration, jamais par un Responsable Hôpital (403) ; auteur et heure pris de la session et du serveur; opération servie choisie parmi celles que le compte voit, tue aux autres (ADR 0049) |
| `transport/http/transport.authz.spec.ts` · `transport/application/transport.service.spec.ts` · `transport/domain/movement.spec.ts` | 401 sans jeton, lecture refusée sans `dispatch:view` (403), inscription sans `dispatch:create`, gestes sans `dispatch:update` ; ce que l'écran peut proposer (`canCreate`, `canEdit`) et le parc nommé servis par le serveur, le parc seulement à qui écrit et lit l'équipement ; un poste déployé ne voit et ne touche que les mouvements de son opération, un poste non déployé aucun (404 hors de portée, incident compris) ; incident ou véhicule inconnu (404) ; saisie illisible, champ en trop, point de situation vide, annulation sans motif, modification vide (400) ; départ d'un mouvement parti, point de situation hors route, durée changée en route, geste sur un mouvement arrivé ou annulé (409) ; la position d'un traceur posé sur un véhicule du convoi l'emporte sur un point plus ancien ; ancienne route `/dispatch/movements` retirée (404) ; auteur et heure pris de la session et du serveur |
| `voice/http/voice.authz.spec.ts` · `voice/application/voice.service.spec.ts` · `voice/domain/room.spec.ts` · `voice/infrastructure/adapters.spec.ts` | 401 sans jeton, salles refusées sans `comms:view` (403) ; l'appel d'un canal suit ceux qui y écrivent : hors de portée, le canal est introuvable (404), et qui le lit sans y écrire n'y parle pas (403) ; salle pleine (409) ; session ou onglet illisibles, champ en trop (400) ; un message de mise en relation n'est relayé qu'entre deux sessions présentes dans la même salle (409 sinon), à la seule session visée, avec l'expéditeur pris de la session ; micro coupé refusé hors de la salle (409) ; un compte n'a qu'une place ; un onglet qui perd sa liaison sort après le sursis, même si le compte reste ouvert ailleurs ; nom et initiales pris du registre des comptes |
| `orders/architecture.spec.ts` · `missions/architecture.spec.ts` · `orsec/architecture.spec.ts` · `damage/architecture.spec.ts` · `plans/architecture.spec.ts` · `triage/architecture.spec.ts` · `ics/architecture.spec.ts` · `analytics/architecture.spec.ts` · `capacity-history/architecture.spec.ts` · `anticipation/architecture.spec.ts` · `dispatch/architecture.spec.ts` · `inventory/architecture.spec.ts` · `roster/architecture.spec.ts` · `field-hospitals/architecture.spec.ts` · `transport/architecture.spec.ts` · `voice/architecture.spec.ts` | règle de dépendance hexagonale (échoue sur import interdit) |

**Ajouter une route sensible sans `@RequirePermission` n'est plus seulement une
régression de sécurité : c'est un test rouge.**

Une ligne de la matrice est **provisoire, à arbitrer** avec l'état-major
(commentée comme telle dans `shared/permissions.ts`) : `aviation`.
