# ADR 0045 — Le parcours d'une demande de moyens

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0024](0024-file-du-repartiteur-tenue-par-le-serveur.md) et
  [ADR 0043](0043-un-poste-par-responsable.md)

## Contexte

Depuis l'ADR 0043, la demande d'un responsable militaire allait droit au PC FAR et celle
d'un responsable civil au PC opérationnel. Le PC tactique, qui conduit le terrain, ne la
traitait pas, et une demande sans réponse pouvait attendre sans que personne ne le sache.

Le commandement a fixé la règle (réponses 57 et 60 à 63, et 67 pour l'hôpital de
campagne) : une demande monte du PC tactique au PC FAR puis au COIA, chacun la règle ou la
transmet en un clic ; elle va d'elle-même à la bonne cellule ; sans réponse, IRIS alerte le
niveau supérieur.

## Décision

**Une demande attend à un niveau, et un seul.** Hôpital de rattachement, PC tactique, PC
FAR, COIA ou PC opérationnel. Les règles sont pures et tiennent dans
`dispatch/domain/levels.ts` :

| Demande | Premier niveau | Puis |
| --- | --- | --- |
| hôpital de campagne | son hôpital de rattachement | PC tactique, ou PC opérationnel s'il est civil |
| entité militaire | PC tactique | PC FAR, COIA |
| entité civile | PC opérationnel | PC FAR : c'est la demande de concours |
| cellule d'un PC | le PC en face, ou le PC FAR | COIA |

Un poste qui n'est pas installé pour l'incident est sauté : sans PC tactique, la demande va
au PC FAR ; sans PC FAR, au COIA.

**Chaque niveau a quatre gestes.** Affecter une unité, régler avec ses propres moyens en
disant ce qui a été fait, transmettre au-dessus en un clic, ou refuser avec un motif. Le PC
tactique n'affecte pas d'unité : il règle, transmet ou refuse. Un niveau militaire
supérieur peut répondre à la place d'un niveau inférieur, jamais l'inverse.

**La nature désigne la cellule.** Unités aux opérations, vivres, matériel et abri à la
logistique, évacuation et renfort médical au soutien médical, que tient la Cellule
logistique.

**L'alerte n'enlève la main à personne.** Après 15 minutes pour une demande urgente, 60
minutes pour les autres, IRIS alerte une fois le niveau au-dessus ; au COIA, l'État-major
général. La demande reste où elle est. Transmise, elle repart pour un délai entier.

**Le serveur dit ce que chacun peut faire.** Chaque demande arrive avec `canAnswer`,
`canWithdraw`, `canServe` et `forwardTo`. L'écran montre ces gestes et aucun autre.

## Conséquences

- Le COIA lit les demandes de concours du PC opérationnel dès leur arrivée au PC FAR, sans
  avoir à y répondre (réponse 26).
- Les demandes d'avant cet ADR sont relues au PC opérationnel si elles étaient adressées aux
  civils, au PC FAR sinon.
- Le contrôle des délais tourne chaque minute dans l'API. Une station arrêtée alerte à son
  redémarrage.
- Les mots de l'urgence sont les mêmes pour celui qui demande et pour celui qui répond :
  urgent, prioritaire, normal.
