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

**Le rôle est la cellule ; la fonction est la sous-cellule.** Les droits se
donnent à la cellule (treize rôles). La sous-cellule est portée par le compte
(`fonction`) : elle donne le titre affiché (« Soutien médical · PCO »), jamais un
droit. Quarante-deux rôles auraient fait autant de colonnes à arbitrer pour des
droits identiques au sein d'une même cellule.

**La portée suit l'échelon.** Le PC opérationnel couvre une région (obligatoire
à la création du compte). Le PC tactique et le PC FAR sont déployés sur une
opération et ne voient rien avant. Un responsable tient son entité.

**Les droits, en bref** (le détail est dans
[Rôles et droits](../roles-et-droits.md)) :

| Geste | Qui |
| --- | --- |
| Déclarer un incident | Cellule opérations du PCO, chef du PC tactique |
| Archiver un incident | Secrétariat et Cellule opérations du PCO |
| Déclencher et lever le plan ORSEC | Wali, Secrétariat du PCO (`orsec:update`) |
| Rédiger un plan | Cellule technique, Secrétariat, planification du PC FAR |
| Mettre un plan en vigueur | Secrétariat (droit sur les plans et sur ORSEC) |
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

- **Un rôle par sous-cellule** : quarante-deux rôles pour treize jeux de droits.
- **Garder les anciens rôles et ne changer que les libellés** : le PC
  opérationnel n'a qu'un rôle là où l'organigramme en montre cinq, et le PC FAR
  n'existait pas.
