# ADR 0066 — Un bon de travail va à l'unité qui l'exécute

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0003](0003-module-orders-architecture-hexagonale.md), [ADR 0041](0041-moyens-militaires-et-civils.md),
  [ADR 0061](0061-une-operation-se-referme-sans-rien-oublier.md), [ADR 0063](0063-avant-et-apres-le-pc-far.md),
  [ADR 0065](0065-aucun-droit-sans-geste.md)

## Contexte

Un bon de travail s'écrivait à une unité dont on tapait le nom, avec une échéance en texte libre : « 4 h restantes »
le restait pour toujours. L'unité n'était pas prévenue, son responsable n'avait pas le droit de lire l'écran, et le
parc retrouvait ses bons en comparant des noms. La logistique donnait donc un travail que personne ne recevait, et le
faisait avancer elle-même jusqu'à « terminé ». La logistique civile n'en avait aucun.

## Décision

**La logistique donne et contrôle ; l'unité exécute.** Les cellules logistiques du PC FAR et du PC tactique pour les
unités militaires, celle du PC opérationnel pour les civiles. Le responsable d'une unité et celui de son parc lisent
les bons de cette unité, et d'elle seule.

| Pas | Qui |
| --- | --- |
| Donner un bon (approuvé d'office), ou approuver une demande | la logistique |
| Demander un travail pour son unité | le responsable de l'unité ou du parc |
| Désigner l'exécutant | l'unité, ou la logistique si elle le connaît |
| Commencer, rendre le travail | l'unité |
| Vérifier, ou renvoyer en disant ce qui est à reprendre | la logistique |
| Corriger, annuler | la logistique ; l'unité, tant que sa demande n'est pas approuvée |

- **L'échéance est une date et une heure.** Passée sans que le travail soit rendu, le bon est en retard : l'écran le dit
  et le met en tête, l'unité et la logistique sont alertées, une fois par échéance.
- **Chaque pas prévient celui qui fait le suivant** : l'unité quand on lui confie, corrige, renvoie ou annule un travail ;
  la logistique quand on lui en demande un ou qu'il est rendu.
- **À la Gendarmerie Royale on ne donne pas de travail** : elle demande les siens, comme pour les ordres (ADR 0041).
- **Un bon finit avec ce qu'il servait.** À la clôture de l'opération, les bons inachevés sont annulés et les travaux
  rendus restent à contrôler. Quand le PC FAR se retire, il en va de même pour ses unités.
- Un bon rattaché à une opération que le lecteur ne voit pas dit seulement « une autre opération ».

## Alternatives écartées

- **Un ordre de mission** (ADR 0007) : il engage l'unité sur le terrain, et c'est le PC tactique qui le conduit. Un bon
  porte sur ce qu'il faut réparer, installer ou acheminer.
- **Laisser la logistique faire avancer le bon** : elle le peut encore, pour une unité qui n'a pas de poste, mais
  l'écran le propose d'abord à l'unité.

## Conséquences

- (+) L'écran « Bons de travail » s'ouvre pour les responsables d'unité, la logistique civile et les chefs des deux PC
  militaires, qui le lisent sans y écrire. L'onglet « Bons de travail » est le même dans la fiche d'une unité et dans
  celle de son parc.
- (−) Les bons écrits avant gardent leur échéance en texte : elle s'affiche telle quelle et ne compte pas de retard.
