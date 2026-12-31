# ADR 0063 — Avant et après le PC FAR

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md), [ADR 0048](0048-le-lit-se-reserve-avant-le-depart.md), [ADR 0061](0061-une-operation-se-referme-sans-rien-oublier.md)

## Contexte

Le commandement a répondu (n° 6) que, tant que le COIA n'a pas activé de PC FAR, « le PC opérationnel [agit],
avec ses moyens civils ». Une opération rejouée une seconde fois a montré deux trous de part et d'autre du PC FAR.

- **Avant lui et après lui, personne ne pouvait trier un blessé** : les seuls à tenir un point de tri étaient
  la cellule opérations du PC FAR et celle du PC tactique. Or la clôture attend que plus aucun blessé n'attende.
- **Quand il partait d'une opération encore en cours, ses unités restaient.** Leurs officiers quittaient
  l'opération, elles demeuraient « déployées », sans personne pour les commander ; les demandes attendaient un
  PC qui n'existait plus.

## Décision

**Une opération a toujours un côté qui la conduit : les militaires quand un PC FAR est actif, le PC
opérationnel sinon.**

- **La cellule opérations du PC opérationnel trie tant qu'aucun PC FAR ne conduit** l'opération : ouvrir un
  point, enregistrer, demander un lit, faire partir. Le PC FAR activé, elle suit sans agir (403, avec la
  raison). Un hôpital de campagne militaire ne lui est jamais confié. Elle peut dire qu'un blessé est
  militaire ; seuls les militaires le lisent ensuite.
- **Le retrait du PC FAR range la part des militaires**, par la même porte que la clôture (`ClosingService`,
  portée `far`, `GET /incidents/{id}/standing?of=far`) :

| Sort | Ce qui est concerné |
| --- | --- |
| **À lever avant** | un tracé militaire en place, que l'opération soit close ou non (409) |
| **Se retire avec lui** | les unités militaires, relevées, retirées de la fiche et du partage ; les personnes et véhicules prêtés par des entités militaires ; les demandes de ses PC et de ses unités ; les convois et tracés militaires prévus |
| **Reste sans lui** | les blessés, que le PC opérationnel reprend ; ce qu'un civil ou un site ouvert attend des militaires, qui passe au COIA ; les convois militaires en route, les hôpitaux de campagne et morgues mobiles militaires |

- **Le COIA voit cette liste avant de décider**, et le chef du PC FAR avant de proposer. Les opérations que ce
  PC FAR conduit en plus y sont, chacune nommée.
- **Chacun l'apprend une fois** : ses officiers et les responsables d'unité sont relevés ; la Place d'Armes, le
  Wali, le PC opérationnel et le Ministère de l'Intérieur lisent que le PC opérationnel reprend l'opération.

## Conséquences

- Un module dont les militaires tiennent une part déclare aussi `retreat` en s'inscrivant à `ClosingService`.
- Les droits de la matrice ne suffisent plus à dire qui trie : `TriageReader.leads` ajoute le côté qui conduit.
- Rappeler les militaires, c'est activer un nouveau PC FAR : les unités se réaffectent.
- Un hôpital de campagne militaire resté sans responsable n'a plus d'équipe de tri après le retrait : on lui
  nomme un responsable.

## Alternatives écartées

- **Refuser de retirer le PC FAR tant que l'opération est en cours** : la relève par les civils est un cas
  normal, et l'opération ne se refermerait que sur ordre militaire.
- **Laisser les unités sous le COIA** : il affecte, il ne met pas en œuvre (réponse du 31 décembre 2026).
- **Donner le tri au PC opérationnel en permanence** : deux équipes tiendraient les mêmes fiches.
