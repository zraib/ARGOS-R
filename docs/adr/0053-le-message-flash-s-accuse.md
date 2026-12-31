# ADR 0053 — Le message Flash s'accuse

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0052](0052-les-canaux-suivent-l-organisation.md)

## Contexte

Deux réponses du commandement semblent se contredire. La réponse 55 veut un message Flash, « à
accuser obligatoirement », et nomme les fonctions qui l'envoient. La réponse 79 dit que tous les
messages se valent : pas de niveaux d'urgence.

Un message ordinaire laisse d'ailleurs un vrai trou. Quand un chef écrit « évacuez les bâtiments »,
il sait que le message est arrivé dans le canal, pas que chacun l'a lu.

## Décision

**Un Flash n'est pas un niveau d'urgence, c'est un accusé.** Il vit dans le fil du canal, à sa date,
comme les autres ; ce qui le distingue est la liste de ceux qui doivent l'accuser, et l'heure à
laquelle chacun l'a fait.

- **À qui.** Aux autres membres du canal, figés à l'envoi. Celui qui rejoint le canal ensuite le lit
  sans rien devoir. L'administrateur et le superadministrateur, qui voient toutes les opérations sans
  y tenir de fonction, peuvent en envoyer un et n'en doivent jamais.
- **À l'écran.** Il s'ouvre au milieu de l'écran, où que l'on soit dans IRIS. Ni la croix, ni Échap,
  ni un clic à côté ne le ferment : on l'accuse, ou on l'accuse et on répond. Un absent le trouve à sa
  prochaine connexion. Plusieurs Flash se suivent, du plus ancien au plus récent.
- **Une seule issue sans accuser** : la liaison est coupée et l'accusé ne part pas. La fenêtre
  s'écarte pour ne pas bloquer le poste, et revient avec la liaison.
- **Pour l'expéditeur, et tout le canal** : « 7 sur 12 ont accusé réception », et la liste, ceux
  qu'on attend encore en tête, avec leur présence.
- **Il cesse d'attendre** quand son auteur le supprime, quand le canal se ferme, ou quand le
  destinataire quitte la fonction qui l'y plaçait.
- **Qui l'envoie** (`flash:create`) : le COIA, l'état-major général, la Place d'Armes, le chef et la
  cellule opérations du PC FAR, le chef du PC tactique, les responsables d'une entité, le Ministère de
  l'Intérieur, le Wali, le secrétariat du PC opérationnel, l'administrateur et le
  superadministrateur. Accuser, et voir qui l'a fait, suit le canal (`comms:view`).

**Un civil ne compte pas ceux qu'il ne peut nommer.** Dans un canal commun, un Flash atteint aussi le
responsable d'une unité militaire que le PC FAR n'a pas partagée. L'écran d'un civil ne le montre pas
et ne le compte pas : un total plus grand que la liste dirait combien il y en a. Une phrase, toujours
la même, dit que ces responsables le reçoivent aussi.

## Conséquences

- (+) L'expéditeur sait qui a reçu, et qui rappeler par téléphone.
- (+) Pas d'échelle de priorités à arbitrer : la réponse 79 tient.
- (−) La fenêtre interrompt un travail en cours. C'est le but ; ce qu'on saisissait dans une autre
  fenêtre est toujours là après l'accusé.
- (−) Aucun délai ni relance automatique : le commandement n'a pas fixé de délais, et l'expéditeur
  voit qui manque.
- (−) Le compte d'un même Flash diffère entre un écran militaire et un écran civil.

## Alternatives écartées

- **Un champ « urgence » sur chaque message.** C'est ce que la réponse 79 refuse, et tout finit
  urgent.
- **Se contenter de « lu par ».** Un fil ouvert sur un écran sans personne devant marque ses messages
  comme lus. Un accusé demande un geste.
- **Renvoyer le Flash par la cloche.** Une alerte de plus dans une liste se manque, et s'efface.
