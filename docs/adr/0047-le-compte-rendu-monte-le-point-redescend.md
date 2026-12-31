# ADR 0047 — Le compte rendu monte, la synthèse et le point redescendent

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0007](0007-missions-boucle-fermee.md) et
  [ADR 0041](0041-moyens-militaires-et-civils.md)

## Contexte

Un responsable publiait son compte rendu dans un registre que personne n'était prévenu
d'ouvrir. Le COIA n'avait que les comptes rendus bruts, entité par entité. Les autorités
civiles, elles, ne recevaient rien d'écrit par le PC FAR.

Le commandement a fixé le circuit (réponses 64 et 65) : le compte rendu va tout de suite au
PC tactique et au PC FAR, qui fait la synthèse pour le COIA ; les autorités civiles reçoivent
un point de situation envoyé par le PC FAR.

## Décision

**Un compte rendu arrive à ceux qui conduisent l'opération.** À la publication, IRIS y
inscrit les opérations que l'entité sert, et prévient d'un coup le chef et l'Équipe
opérations du PC tactique, le chef et la Cellule opérations du PC FAR. Une entité civile rend
compte au Secrétariat et à la Cellule opérations du PC opérationnel de sa région. Sans
opération, un compte rendu ordinaire se range dans le registre ; tendu ou débordé, il
prévient la Place d'Armes, ou le PC opérationnel.

**Le PC FAR écrit deux textes, pas un.** La synthèse va au COIA, avec ce qui manque et le
nombre d'unités engagées. Le point de situation va au Ministère de l'Intérieur, au Wali et
au PC opérationnel, avec ce qu'on attend d'eux. Un compte civil ne lit pas la synthèse et ne
sait pas qu'elle existe.

**Un point civil ne nomme pas un moyen caché.** Si le texte cite un moyen militaire que le
PC FAR n'a pas partagé sur l'incident (ADR 0041), l'API le refuse en 400 et dit lequel. Le
texte reste à l'écran, à corriger.

**Seul le PC FAR écrit.** Le chef et la Cellule opérations, qui tient la synthèse, pour
l'opération qu'ils conduisent. Le serveur rend la liste de ces opérations (`writesFor`) ;
l'écran montre le bouton pour celles-là.

**Un point est figé.** Numéroté (`PS-0001`), avec les chiffres d'IRIS à l'heure de l'envoi.
Il annonce le suivant ; passé cette heure, la fiche dit depuis quand il est attendu.

## Conséquences

- Un module `points` (hexagonal, instantané `points`) et deux alertes adressées, `sitrep` et
  `point`. L'événement temps réel `reports` fait relire les registres ouverts.
- Le contrôle des noms porte sur les noms exacts des fiches. Une périphrase, un numéro de
  téléphone ou un surnom d'unité passent : l'auteur reste responsable de son texte.
- `GET /sitreps` rend le nom de l'entité, son côté et le nom de l'auteur : un écran n'a plus
  à les chercher dans des listes que le compte ne lit pas toujours.
