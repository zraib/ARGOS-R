# ADR 0073 — Un convoi sait ce qui barre sa route

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0028](0028-mouvements-de-transport-tenus-par-le-serveur.md),
  [0057](0057-perimetres-barrages-et-itineraires.md),
  [0062](0062-chaque-pas-previent-le-suivant.md)

## Contexte

IRIS tenait les convois d'un côté, les barrages et les itinéraires de l'autre, et
rien ne les reliait. Un barrage fermé posé sur la route d'un ravitaillement
sonnait comme tous les barrages, chez tout le monde, sans dire qu'un convoi
allait s'y arrêter. Celui qui le conduit devait le voir seul, sur la carte.

Le serveur connaît le départ et la destination d'un convoi, pas sa route. La
ligne droite entre les deux ne vaut rien : elle passe par des montagnes, et un
hélicoptère se moque des barrages.

## Décision

**Un convoi suit un itinéraire tracé.** Celui qui l'inscrit le choisit parmi les
itinéraires ouverts ou prévus de l'opération (`routeId`). Il peut le changer en
route. Sans itinéraire, IRIS ne sait pas par où le convoi passe : la fiche le dit
et n'annonce rien.

**IRIS regarde ce qui lui reste à faire.** Le convoi rejoint l'itinéraire au plus
près de son départ et le quitte au plus près de sa destination. Un barrage fermé
ou une zone interdite sur ce morceau l'arrête. Ce qui est réservé aux secours le
laisse passer. Dès qu'un traceur ou un point de situation le place plus loin, ce
qu'il a dépassé ne compte plus. Une position estimée à l'heure ne le prouve pas.

**Ceux qui le conduisent sont prévenus, une fois.** Quand un barrage ou une zone
se met en place sur sa route, ou quand son itinéraire est levé, l'alerte va à
ceux qui ont tenu la fiche du convoi, aux responsables de ses véhicules, et aux
cellules opérations et logistique de son côté. Renommer un barrage ne sonne pas
une deuxième fois. Un tracé seulement prévu se lit sur la fiche, sans alerte.

**L'inverse se lit aussi.** La fiche d'un barrage nomme les convois qu'il arrête,
celle d'un itinéraire les convois qui le suivent.

## Conséquences

- (+) La carte dessine le convoi le long de son itinéraire, et l'estime dessus.
- (−) IRIS ne détourne personne et n'arrête personne : il prévient, l'officier
  décide.
- (−) Un barrage d'une autre opération n'est pas signalé : ceux qui conduisent le
  convoi ne voient pas forcément cette opération.
- (−) Un itinéraire tracé en ligne droite, moteur de routage éteint, donne une
  réponse aussi grossière que lui. L'écran du tracé le dit déjà.
- La géométrie est écrite deux fois : au serveur pour les convois
  (`tracings/domain/roads.ts`), à l'écran pour un tracé en cours de dessin
  (`lib/tracings.ts`).
