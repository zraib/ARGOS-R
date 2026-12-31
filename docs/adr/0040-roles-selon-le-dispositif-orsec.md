# ADR 0040 — Rôles selon le dispositif ORSEC

- **Statut** : accepté, 31 décembre 2026
- **Remplace** : la liste des rôles issue de `MATRICE ROLES.xlsx` (OPCOM, TACOM,
  cellules bleue, verte et orange)
- **Amendé par** : [ADR 0041](0041-moyens-militaires-et-civils.md) — chaque côté
  affecte ses unités ; un civil voit les moyens militaires qu'on lui partage

## Contexte

La plateforme nommait ses postes d'après une organisation interne : OPCOM,
TACOM, cellules bleue, verte et orange. Le commandement demande de ne plus en
parler et de reprendre les fonctions du dispositif ORSEC, tel que le dessine
l'organigramme `ORSEC_Cellules` : trois postes de commandement (PC opérationnel,
PC tactique, PC FAR), treize cellules et équipes, vingt-neuf sous-cellules. Il
ajoute deux responsables : l'hôpital de campagne et la morgue mobile.

Le même jour, il fixe la doctrine : « IRIS est une plateforme militaire pour les
militaires ». Le Ministère de l'Intérieur, le Wali et le PC opérationnel sont des
collaborateurs. Le COIA active un PC FAR pour un incident ou une mission ; le PC
tactique tient le terrain ; l'affectation d'une unité se décide au COIA ou au PC
FAR, sa mise en œuvre au PC tactique ; les cellules se coordonnent chacune à son
niveau.

## Décision

**La chaîne militaire commande, les civils collaborent.**

| Poste | Ce qu'il fait dans la plateforme |
| --- | --- |
| Ministère de l'Intérieur | déclare un incident n'importe où ; le COIA est prévenu aussitôt |
| COIA | décide de la réponse : compose le PC FAR, installe le PC tactique et son chef, affecte les moyens |
| PC FAR | conduit l'incident ou la mission pour lequel il est activé, affecte les moyens |
| PC tactique | met en œuvre, sur le terrain, les unités qu'on lui a affectées ; demande ce qui manque |
| Wali et PC opérationnel | déclarent (Cellule opérations), demandent un concours, tiennent le bilan de la population, les abris, l'expertise des bâtiments ; le Wali dirige le PC opérationnel |

**Affecter n'est pas mettre en œuvre.** Ce sont deux gestes, deux droits et deux
natures de mission :

- **affecter** une unité, une personne, un véhicule ou du matériel à un incident :
  `assignments:create`, mission `order`. Le COIA et le PC FAR seulement. Nommer une
  unité sur la fiche d'un incident, servir un besoin de la répartition ou engager
  un véhicule, c'est affecter : même droit ;
- **mettre en œuvre** une unité déjà affectée : mission `task`, émise par le PC
  tactique, avec sa zone et sa consigne. Une unité qui n'est pas affectée à cet
  incident est refusée (409).

**Un civil n'émet ni l'une ni l'autre** (403). Il inscrit une demande dans la file
des besoins, que le COIA et le PC FAR servent. Il ne lit pas les listes
nominatives, le parc de matériel, les positions GPS ni le registre des
affectations.

**Le COIA désigne tout le monde au PC FAR et installe le PC tactique avec son chef**
(réponses du commandement). Le chef du PC tactique complète ses équipes. Le chef du
PC FAR appelle l'abri et le parc dont l'opération a besoin, il ne désigne ni sa
propre équipe ni le PC tactique (`mayDeploy`).

**Un compte tient une cellule ; la sous-cellule est une attribution de cette
cellule.** Réponse du commandement : « à une cellule. la sous cellule est fonction
ou attribution d'une cellule ». Treize rôles portent donc les cellules. Les
vingt-neuf sous-cellules se lisent à la création du compte et sur le profil ;
aucune ne se saisit.

**Chaque cellule a sa cellule d'en face** (`VIS_A_VIS`), pour se coordonner « au
niveau parallèle correspondant » :

| PC opérationnel | PC tactique | PC FAR |
| --- | --- | --- |
| Secrétariat et synthèse | Chef PC | Chef PC |
| Cellule opérations | Équipe opérations | Cellule opérations et synthèse |
| Cellule logistique | Équipe logistique | Cellule logistique |
| Cellule technique | Équipe sécurité | Cellule planification et renseignement |
| Cellule communication et information | personne | personne |

**La portée suit l'échelon.** Le COIA, l'état-major général et le Ministère de
l'Intérieur voient tout le pays. La Place d'Armes, le Wali et le PC opérationnel
voient leur région (obligatoire à la création du compte). Le PC FAR et le PC
tactique voient l'opération où ils sont déployés, et rien avant. Un responsable
tient son entité.

**Une relève ne demande rien de particulier** (réponse du commandement) : un
compte prend la suite, le fil et les listes restent.

**Les droits, en bref** (le détail est dans
[Rôles et droits](../roles-et-droits.md)) :

| Geste | Qui |
| --- | --- |
| Déclarer un incident | COIA, chefs du PC FAR et du PC tactique, Ministère de l'Intérieur, Cellule opérations du PCO |
| Affecter une unité ou un moyen | COIA, PC FAR (chef, opérations, logistique) |
| Mettre une unité en œuvre | PC tactique, sur ce qui lui est affecté |
| Clore et archiver un incident | Secrétariat du PCO, COIA, chef du PC FAR |
| Déclencher et lever le plan ORSEC | COIA, état-major général, chef du PC FAR, Wali et son Secrétariat (`orsec:update`) |
| Rédiger un plan | planification du PC FAR, Cellule technique |
| Mettre un plan en vigueur | COIA, chef du PC FAR |
| Déployer un hôpital de campagne ou une morgue mobile | chef du PC FAR, Cellule et Équipe logistiques militaires (Soutien médical) |
| Tenir un hôpital de campagne, une morgue mobile | son responsable, et lui seul |

**Un responsable, un type de site.** Le Responsable Morgue tient un site fixe,
le Responsable Morgue mobile une morgue mobile ; l'affectation croisée est
refusée. Le Responsable Hôpital de campagne écrit dans son hôpital, qu'il soit
rattaché ou autonome (`/field-hospitals/:id/record`), et lit les autres.

**Les comptes existants sont repris** au démarrage (`LEGACY_ROLE_MAP`) :

| Ancien rôle | Nouveau rôle |
| --- | --- |
| OPCOM | PC FAR · Chef PC |
| TACOM | PC tactique · Chef PC |
| Cellule bleue | PC tactique · Équipe opérations |
| Cellule verte | PC tactique · Équipe logistique |
| Cellule orange | PC tactique · Équipe sécurité |

L'OPCOM affectait des moyens et conduisait une opération où il était déployé :
c'est le travail du chef du PC FAR, et la portée est la même.

**L'écran ne recopie plus de liste de rôles.** Un bouton lit la permission
rendue par le serveur (`useCan("incidents:create")`). Les listes de rôles
restantes ne servent qu'à ranger et à nommer.

## Conséquences

- Les tableaux de `docs/roles-et-droits.md` sont écrits par
  `npm run docs:roles` depuis la matrice.
- L'émetteur d'une mission est toujours le compte de la session : le corps de la
  requête ne peut plus en nommer un autre.
- Une mission se lit si son incident est visible, ou si elle est la sienne.
- Les anciens tableurs (`docs/archive/`) ne décrivent plus les droits.
- Les ADR antérieurs gardent les anciens noms : ce sont des décisions datées.
- Une session ouverte avec un ancien rôle redemande la connexion.
- Deux sous-cellules du PC FAR s'appellent « 3D » et « 2D » dans
  l'organigramme : le nom est repris tel quel, leur sens reste à confirmer.
- Reste à faire : l'écran d'activation d'un PC FAR et celui de la mise en œuvre,
  et ce que les civils voient des moyens militaires engagés (nombre et mission,
  sans position ni noms).

## Écarté

- **Donner la conduite au Wali et au PC opérationnel** : c'était la première
  lecture de l'organigramme ORSEC, corrigée par la doctrine.
- **Un seul droit pour affecter et mettre en œuvre** : le PC tactique aurait pris
  des unités lui-même, ou n'aurait plus rien pu ordonner à celles qu'il a.
- **Un PC FAR par région** : il est activé pour un incident ou une mission.
- **Un rôle par sous-cellule** : vingt-neuf rôles pour treize jeux de droits.
- **Une sous-cellule choisie sur le compte, comme titre** : écartée par la réponse
  du commandement ; c'est la cellule qui a une attribution, pas la personne.
- **Garder les anciens rôles et ne changer que les libellés** : le PC
  opérationnel n'a qu'un rôle là où l'organigramme en montre cinq, et le PC FAR
  n'existait pas.
