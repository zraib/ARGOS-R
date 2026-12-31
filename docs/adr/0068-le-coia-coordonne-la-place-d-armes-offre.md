# ADR 0068 — Le COIA coordonne ses PC FAR ; la Place d'Armes met ses moyens à leur disposition

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md),
  [0044](0044-droits-selon-les-reponses-du-commandement.md),
  [0046](0046-un-ordre-militaire-ne-se-refuse-pas.md)

## Contexte

Deux réponses du commandement étaient dans les droits, pas à l'écran.

> « Il active un PC FAR par région et coordonne lui-même. »

Le COIA pouvait activer plusieurs PC FAR, mais aucun écran ne les montrait
ensemble. Pour savoir qui conduit quoi, il ouvrait les fiches une à une.

> « Elle met ses unités, ses hôpitaux et son matériel à la disposition du PC FAR. »

À l'activation, la Place d'Armes recevait une alerte qui menait à une fiche où
rien ne parlait de ses moyens. Le PC FAR, lui, trouvait en Répartition les
unités de tout le pays, classées, sans savoir ce que sa région avait.

## Décision

**Situation nationale montre le dispositif, région par région.** Une ligne par
opération ouverte : l'état du PC FAR et son chef, les zones tenues par ses PC
tactiques, les unités militaires au travail, ce qui attend le COIA (demandes
montées jusqu'à lui, empêchements sans décision), l'heure du dernier point. Ce
qui l'attend passe devant, puis les opérations critiques que personne ne
conduit ; celles que rien ne presse se replient. Un PC FAR s'active depuis la
ligne. Un PC FAR qui conduit deux opérations compte une fois.

**La fiche d'une opération montre les « Moyens de la Place d'Armes ».** Dès
qu'un PC FAR conduit : les unités militaires de la région, ce qui est libre dans
leur parc, les hôpitaux militaires et de campagne avec leurs lits libres. La
mise à disposition n'est pas un geste : elle suit l'activation, et le PC FAR y
puise. Lisent ce panneau le PC FAR, la Place d'Armes, le COIA, l'État-major
général et l'administration. Ceux qui affectent le font de là, avec la fenêtre
de la répartition ; une unité que la répartition écarte dit pourquoi.

**Une unité nommée sur une fiche, sans ordre, appartient à qui conduit.** Si un
PC FAR conduit l'incident, elle est à son chef ; sinon elle reste à la Place
d'Armes, qui peut la déplacer. Avant, elle était toujours réputée tenue par un
PC FAR, même absent : la Place d'Armes recevait un refus « sur ordre d'un niveau
au-dessus du vôtre » que personne n'avait donné.

**Les mêmes lits libres partout.** Situation nationale et la carte comptaient
comme libres des lits réservés pour des blessés en route. Une seule règle
désormais : armés − occupés − réservés (`freeBeds`).

## Conséquences

- Les deux lectures sont calculées dans le navigateur à partir de ce que le
  compte lit déjà : aucune route ni aucun droit nouveau.
- Répartition s'ouvre sur l'opération d'où l'on vient (`?incident=`), et un
  convoi choisi sur la carte mène aux mouvements (`?vue=mouvements`).
- La tuile d'un incident, dans la mosaïque, dit qu'un PC FAR le conduit.
- La fiche se relit quand un ordre part ou change d'état.

## Où

| Quoi | Fichier |
|---|---|
| Les deux lectures, pures | `apps/web/src/lib/command-board.ts` |
| Le dispositif par région | `apps/web/src/components/command/CommandBoard.tsx` |
| Les moyens de la région | `apps/web/src/components/command/RegionMeansPanel.tsx` |
| À qui est une unité nommée sans ordre | `apps/api/src/modules/missions/infrastructure/domain-unit-posts.ts`, `mayTakeFrom` dans `apps/web/src/lib/command.ts` |
