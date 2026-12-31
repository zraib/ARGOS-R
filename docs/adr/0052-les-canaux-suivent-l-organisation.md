# ADR 0052 — Les canaux suivent l'organisation

- **Statut** : accepté, 31 décembre 2026
- **Remplace** : la ligne `comms_admin` de l'[ADR 0009](0009-dotations-provisoires-a-arbitrer.md) et
  les salles vocales créées à la main de l'[ADR 0029](0029-salles-vocales-raccordees.md)
- **Complète** : [ADR 0040](0040-roles-selon-le-dispositif-orsec.md) et
  [ADR 0041](0041-moyens-militaires-et-civils.md)

## Contexte

Le centre de communication était une liste de canaux créés, nommés et peuplés à la main. Un PC FAR
activé n'avait pas de canal tant que personne n'y pensait. Un canal « restreint » ne l'était qu'à
l'écran : tout compte pouvait le lire par l'API, et le texte d'une conversation directe partait sur
tous les postes connectés.

Le commandement a tranché (réponses 14 à 25 et 75 à 81) : des canaux militaires fermés aux civils
et un canal commun par incident ; tout est militaire par défaut, on choisit ce qu'on partage ; on
entre dans un canal « automatiquement, selon sa fonction » ; les cellules de même niveau se parlent
entre elles ; un canal privé s'ouvre sur invitation, à accepter ; chacun supprime ses messages, le
superadministrateur lit tout, les messages supprimés compris ; tous les messages se valent.

## Décision

**Une seule question décide de tout : à quel titre ce compte est-il dans ce canal ?** Le serveur y
répond à partir du rôle, du côté (militaire ou civil), de la région et de l'opération du compte.
Personne ne crée ni ne peuple un canal de service. Il y a trois titres : *membre* ;
*commandement*, pour un chef qui lit et peut écrire dans les réseaux de ses cellules ; *contrôle*,
pour le superadministrateur, qui lit sans écrire.

**Les canaux de service.**

| Canal | Ouvert à |
| --- | --- |
| Commandement militaire | COIA, état-major, Places d'Armes, chefs des PC FAR |
| Autorités civiles | Intérieur, Wali, secrétariat du PC opérationnel ; le COIA et l'état-major les lisent |
| PC opérationnel, responsables militaires, responsables civils | ceux d'une même région |
| Canal commun d'une opération | tous ceux qui voient l'opération, militaires et civils |
| Canal militaire d'une opération | les militaires qui la voient |
| Réseau du PC FAR, de chaque PC tactique | les fonctions de ce PC |
| Cinq liaisons : chefs, opérations, logistique, planification, sécurité | la même fonction dans les trois PC, le PC tactique toujours dans la boucle |

**Hors de portée se dit « introuvable ».** Un compte civil ne lit pas qu'un canal militaire existe :
ni dans la liste, ni par son adresse, ni par la recherche, ni par une pièce jointe. Le flux temps
réel ne pousse un message qu'aux postes de ceux qui lisent le canal. L'annuaire et la liste des
présents ne disent pas à un civil qui tient une unité ou un hôpital militaire.

**On partage, on n'ouvre pas.** Un message d'un canal militaire peut être porté dans le canal
commun de la même opération. L'auteur le peut pour les siens ; le COIA, l'état-major, le chef du
PC FAR et sa cellule opérations, pour tous. L'original reste où il est.

**Un canal privé appartient à qui l'ouvre.** Il dit à la création s'il est militaire ou ouvert aux
civils, et cela ne change plus. On y entre en acceptant l'invitation. Son auteur qui le quitte le
transmet au plus ancien membre. Fermé, il se lit encore et ne s'écrit plus.

**Supprimer laisse une trace.** Le message disparaît pour tous et sa place le dit ; le
superadministrateur lit encore le texte.

**L'écran occupe toute l'interface.** À gauche les canaux, au centre le *plan des transmissions* ou
le fil ouvert, à droite le dossier du canal. Le plan montre une opération en vue éclatée : les trois
PC en colonnes, une liaison par ligne, qui tient chaque fonction et qui est connecté. Le canal
ouvert est dans l'adresse (`?canal=…`), pour qu'une alerte y mène. Les conversations flottantes
restent sur les autres écrans, pour les échanges directs et les canaux privés.

## Conséquences

- Module hexagonal `comms` : `domain/channels.ts` (la règle, pure), `domain/conversations.ts`
  (messages, membres, lecture), `application/comms.service.ts` ; instantané `comms`. Le module
  `domain` ne connaît plus les canaux.
- La fonctionnalité `comms_admin` n'existe plus : il n'y a plus de canal à administrer.
- Chaque canal a son appel. Les salles vocales ne se créent plus ; la voix passe toujours d'un
  poste à l'autre.
- Les canaux d'avant sont repris : celui d'un incident devient son canal militaire, une
  conversation directe reste telle quelle, un canal thématique où quelqu'un a écrit devient un canal
  privé fermé, que ses auteurs relisent. Le jeu de démonstration est refait.
- Un canal de service sans message n'apparaît à un chef que lorsqu'on y parle : le commandement
  lit les réseaux de ses cellules sans en encombrer sa liste.
- Qui change de fonction change de canaux aussitôt, sans rien à défaire.
- **Coût accepté** : la portée d'un canal se recalcule pour chaque poste connecté à chaque message.
  Une station compte des dizaines de postes, pas des milliers.

## Alternatives écartées

- **Garder des canaux créés à la main, avec des droits plus stricts.** Un PC FAR activé la nuit
  aurait encore attendu que quelqu'un crée son canal et y convoque les bonnes personnes.
- **Un seul canal par incident, avec des messages marqués « militaire ».** Une erreur de marquage
  montrerait un moyen militaire à un civil. Deux canaux séparés ne le permettent pas.
- **Effacer vraiment un message.** Le commandement veut pouvoir relire ce qui a été dit.
