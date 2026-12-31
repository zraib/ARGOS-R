# ADR 0058 — Un responsable peut tenir deux entités, une à la fois

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0043](0043-un-poste-par-responsable.md), [ADR 0044](0044-droits-selon-les-reponses-du-commandement.md)

## Contexte

Un même responsable peut tenir un hôpital et son hôpital de campagne, « il passe de l'une à l'autre
dans son espace » (réponse 86). Un compte ne portait qu'une entité par nature, et seul un Super
Administrateur pouvait lui donner deux rôles. Deux abris, ou une morgue et une morgue mobile, étaient
impossibles : les deux entités ont la même nature.

## Décision

**Une session tient une entité à la fois.** Le jeton dit laquelle (`entity`), et le serveur vérifie à
chaque requête, dans le registre des comptes, qu'elle est toujours au compte. La fiche, les gestes et
les droits sont ceux de l'entité ouverte. Agir sur l'autre est refusé avec la phrase qui l'explique.

- **Deux natures différentes** gardent leur clé : `{ hospital: "H4", field_hospital: "FH-2" }`, avec les
  deux rôles. **Deux entités de même nature** : la seconde se range à part, avec le rôle qui la tient :
  `second: { role: "resp_mobile_morgue", id: "MM1" }`. Un compte tient deux entités au plus.
- **On passe de l'une à l'autre en tête de « Ma responsabilité »**, ou par « Changer de poste » dans le
  menu du compte. Le serveur émet un nouveau jeton (`POST /auth/select-role` avec `entity`), l'écran
  relit ses listes et rouvre le flux temps réel, sans se reconnecter.
- **Les alertes arrivent pour les deux.** Une alerte porte les entités qu'elle regarde (`about`). La
  tuile de l'autre entité dit combien l'attendent, et ouvrir l'alerte y passe d'abord.
- **Un Administrateur peut donner la deuxième entité.** La règle « un seul rôle par compte » tient pour
  les autres rôles. Un compte à plusieurs rôles, posé par un Super Administrateur, garde ses rôles quand
  un Administrateur modifie autre chose.
- **Un hôpital civil peut avoir son responsable.** Le formulaire ne proposait que les hôpitaux
  militaires ; les réponses 52 et 53 parlent du directeur d'un hôpital civil ou militaire.

## Conséquences

- `GET /iam/me` rend `held`, les entités du compte avec leur nom et leur rôle ; `scope` reste celle du
  moment. `UsersService.holdersOf` compte les deux : l'annuaire, les canaux et les alertes les
  connaissent toutes.
- Un compte se modifie en entier ou pas du tout : tout est vérifié avant la première écriture. Avant,
  un refus pouvait laisser les rôles changés et les affectations d'hier.
- Changer de rôle rouvre maintenant le flux temps réel. Il restait ouvert au nom du rôle quitté.
- Un changement d'entité quitte la salle vocale en cours, comme un changement de rôle.
- Un hôpital de campagne tenu par la même personne que son hôpital de rattachement lui adresse ses
  demandes : elle les lit et y répond en passant à l'hôpital. Le circuit reste le même, et il garde sa
  trace.
- Le déploiement sur une opération reste unique par compte : un responsable de deux abris est déployé
  sur la même opération pour les deux.

## Alternatives écartées

- **Les deux entités ouvertes ensemble.** Chaque écran aurait dû demander « pour laquelle ? », et une
  saisie pouvait partir sur la mauvaise.
- **Deux comptes par personne.** Deux mots de passe, deux présences, et l'historique coupé en deux.
- **Une liste d'entités par nature.** Tout le code qui lit « l'entité du compte » aurait changé pour un
  cas rare, sans dire laquelle est en cours.
