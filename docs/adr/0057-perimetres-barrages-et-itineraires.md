# ADR 0057 — Les périmètres, barrages et itinéraires sur la carte

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0001](0001-moteur-de-routage.md), [ADR 0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md)

## Contexte

Sept fonctions peuvent tracer un périmètre, un barrage ou un itinéraire (réponse 51) : le chef, la
planification et les opérations du PC FAR ; le chef, la sécurité et les opérations du PC tactique ; la
Cellule opérations du PC opérationnel. IRIS n'offrait aucun moyen de le faire. Le secteur d'une tâche
se disait en toutes lettres, et un barrage n'existait que dans les messages.

## Décision

**Un module à part, `tracings`, et un outil sur la carte.** Un tracé appartient à une opération ouverte.
Il a un nom, une forme, et une règle qui dit qui passe.

| | Formes | Règles |
| --- | --- | --- |
| Périmètre | cercle ou contour | interdit, secours seulement, à évacuer |
| Barrage | un point | fermé à tous, secours seulement |
| Itinéraire | des points reliés par la route | secours, évacuation, déviation |

- **Prévu, en place, levé.** Un tracé prévu prépare : il est en pointillé, et les responsables d'entité
  ne le voient pas. En place, il vaut pour tous ceux qui lisent l'opération. Levé, il quitte la carte et
  reste dans la liste, avec le motif.
- **On n'efface que ce qui était prévu.** Ce qui a été en place se lève et garde son histoire.
- **Chaque PC tient les siens.** Le PC FAR agit aussi sur ceux du PC tactique. Le PC tactique, qui est sur
  le terrain, met en place un tracé prévu par le PC FAR, sans en changer la forme. Le PC opérationnel
  tient les siens.
- **La couleur dit la règle, le trait dit l'état.** Rouge : personne. Bleu : secours seulement. Orange :
  à évacuer. Vert : évacuation. Jaune : déviation.
- **IRIS signale un itinéraire coupé** par une zone ou un barrage de la même opération, des deux côtés :
  sur l'itinéraire et sur ce qui le coupe. Il ne le refuse pas : une route des secours traverse
  légitimement une zone « secours seulement ».
- **Une unité peut tenir un barrage ou un périmètre.** Un civil à qui cette unité n'est pas partagée lit
  « Une unité militaire », et un nom ou une remarque qui la nomme est refusé avec l'explication.
- **Le tracé sert ailleurs.** Il figure sur la fiche de l'incident, il se choisit comme secteur quand on
  met une unité en œuvre, et la proposition de clôture rappelle ce qui est encore en place.
- **Prévenus** : le PC tactique quand le PC FAR prévoit un tracé, puisque c'est lui qui le mettra en
  place. Quand un tracé est mis en place, déplacé ou levé : les deux PC, les autorités civiles de la
  région et les responsables engagés sur l'opération.

## Conséquences

- (+) Un barrage se voit sur la carte de ceux qui conduisent et de ceux qui roulent.
- (+) Un contour croisé, un tracé hors du pays ou trop grand est refusé avant d'être enregistré.
- (−) L'itinéraire suit la route quand le moteur de routage répond, une ligne droite sinon. L'écran le
  dit.
- (−) Un convoi déjà en route n'est pas détourné : celui qui le conduit décide. Depuis
  l'[ADR 0073](0073-un-convoi-sait-ce-qui-barre-sa-route.md), il est prévenu quand un tracé barre sa route.
- (−) Les tracés ne s'exportent pas vers un autre système.

## Alternatives écartées

- **Dessiner dans les couches des simulateurs.** Une zone simulée est un calcul ; un tracé est une
  décision signée, avec un auteur et une heure.
- **Un seul état « en place ».** La planification n'aurait pas pu préparer sans donner l'ordre.
- **Refuser un itinéraire coupé.** Le terrain a parfois une seule route.
