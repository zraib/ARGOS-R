# ADR 0040 — Rôles selon le dispositif ORSEC

- **Statut** : accepté, 31 décembre 2026
- **Remplace** : la liste des rôles issue de `MATRICE ROLES.xlsx` (OPCOM, TACOM,
  cellules bleue, verte et orange)

## Contexte

La plateforme nommait ses postes d'après une organisation interne : OPCOM,
TACOM, cellules bleue, verte et orange. Le commandement demande de ne plus en
parler et de reprendre les fonctions du dispositif ORSEC, tel que le dessine
l'organigramme `ORSEC_Cellules` : trois postes de commandement (PC opérationnel,
PC tactique, PC FAR), treize cellules et équipes, vingt-neuf sous-cellules. Il
ajoute deux responsables : l'hôpital de campagne et la morgue mobile.

## Décision

**Un compte tient une cellule ; la sous-cellule est une attribution de cette
cellule.** Réponse du commandement au questionnaire du 31 décembre 2026 : « à une
cellule. la sous cellule est fonction ou attribution d'une cellule ». Treize rôles
portent donc les droits. Les vingt-neuf sous-cellules se lisent sur la cellule,
à la création du compte et sur le profil : elles disent ce dont elle a la charge.
Aucune ne se saisit sur un compte.

**La portée suit l'échelon.** Le PC opérationnel et le PC FAR couvrent une région
(obligatoire à la création du compte). Pour le PC FAR, c'est la réponse du
commandement : « toute la région, comme la Place d'Armes ». Le PC tactique est
déployé sur une opération et ne voit rien avant. Un responsable tient son entité.

**Le Wali dirige le PC opérationnel lui-même, sans intermédiaire** (réponse du
commandement). Il ne se contente donc plus de lire : dans sa région il modifie et
clôt un incident, met un plan en vigueur, déclenche l'ORSEC, donne un ordre et
valide un rapport. Déclarer et engager restent le travail des cellules.

**Le rôle « stratégique » est l'état-major général et le COIA** (réponse du
commandement) : tout le pays en lecture, et un seul geste, déclencher ou lever
le plan ORSEC. Il en prend le nom.

**Une relève ne demande rien de particulier** (réponse du commandement) : pas de
passation à signer ; un compte prend la suite, le fil et les listes restent.

**Les droits, en bref** (le détail est dans
[Rôles et droits](../roles-et-droits.md)) :

| Geste | Qui |
| --- | --- |
| Déclarer un incident | Cellule opérations du PCO, chefs du PC tactique et du PC FAR |
| Clore et archiver un incident | Wali, Secrétariat et Cellule opérations du PCO, chef du PC FAR |
| Déclencher et lever le plan ORSEC | Wali, Secrétariat du PCO, état-major général, chef du PC FAR (`orsec:update`) |
| Rédiger un plan | Cellule technique, Secrétariat, planification du PC FAR |
| Mettre un plan en vigueur | Wali, Secrétariat (droit sur les plans et sur ORSEC) |
| Déployer un hôpital de campagne ou une morgue mobile | les trois cellules logistiques (Soutien médical) |
| Tenir un hôpital de campagne, une morgue mobile | son responsable, et lui seul |

**Un responsable, un type de site.** Le Responsable Morgue tient un site fixe,
le Responsable Morgue mobile une morgue mobile ; l'affectation croisée est
refusée. Le Responsable Hôpital de campagne écrit dans son hôpital, qu'il soit
rattaché ou autonome (`/field-hospitals/:id/record`), et lit les autres.

**Les comptes existants sont repris** au démarrage (`LEGACY_ROLE_MAP`) :

| Ancien rôle | Nouveau rôle |
| --- | --- |
| OPCOM | PC opérationnel · Cellule opérations |
| TACOM | PC tactique · Chef PC |
| Cellule bleue | PC tactique · Équipe opérations |
| Cellule verte | PC tactique · Équipe logistique |
| Cellule orange | PC tactique · Équipe sécurité |

Un compte OPCOM repris reçoit la région de l'opération où il était déployé.

**L'écran ne recopie plus de liste de rôles.** Un bouton lit la permission
rendue par le serveur (`useCan("incidents:create")`). Les listes de rôles
restantes ne servent qu'à ranger et à nommer.

## Conséquences

- Les tableaux de `docs/roles-et-droits.md` sont écrits par
  `npm run docs:roles` depuis la matrice.
- Les anciens tableurs (`docs/archive/`) ne décrivent plus les droits.
- Les ADR antérieurs gardent les anciens noms : ce sont des décisions datées.
- Une session ouverte avec un ancien rôle redemande la connexion.
- Deux sous-cellules du PC FAR s'appellent « 3D » et « 2D » dans
  l'organigramme : le nom est repris tel quel, leur sens reste à confirmer.

## Écarté

- **Un rôle par sous-cellule** : vingt-neuf rôles pour treize jeux de droits.
- **Une sous-cellule choisie sur le compte, comme titre** : écartée par la réponse
  du commandement ; c'est la cellule qui a une attribution, pas la personne.
- **Garder les anciens rôles et ne changer que les libellés** : le PC
  opérationnel n'a qu'un rôle là où l'organigramme en montre cinq, et le PC FAR
  n'existait pas.
