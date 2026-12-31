# ADR 0067 — Un moyen suivi se voit sur la carte

- **Statut** : accepté, 31 décembre 2026
- **Révise** : [ADR 0008](0008-ecouteur-tcp-traceurs-fmc920.md) (le partage de position, les droits)
- **Complète** : [ADR 0028](0028-mouvements-de-transport-tenus-par-le-serveur.md), [ADR 0041](0041-moyens-militaires-et-civils.md),
  [ADR 0061](0061-une-operation-se-referme-sans-rien-oublier.md), [ADR 0063](0063-avant-et-apres-le-pc-far.md)

## Contexte

L'écran des traceurs disait qu'un boîtier déclaré « peut écrire sur la carte de l'état-major ». La carte n'en montrait
aucun : la position reçue ne se lisait que dans le registre, en latitude et longitude. Le moyen équipé était un
identifiant tapé à la main, que rien ne vérifiait. Le côté militaire ou civil n'existait pas. Et partager la position de
son téléphone demandait d'abord de se déclarer soi-même, ce que seuls les administrateurs pouvaient faire : les gens
sur le terrain, pour qui c'est fait, recevaient un refus.

## Décision

**Ce qui est suivi au sol paraît sur la carte, là où il a été relevé pour la dernière fois.** Une couche « Moyens
suivis », à côté des convois ; les moyens aériens gardent la leur (réponse 13 du questionnaire).

- **Une flèche au dernier cap** : dorée pour un moyen militaire, claire pour un civil, grise quand la position a plus de
  15 minutes. Au-delà d'un jour, elle quitte la carte et reste au registre. La position n'est jamais devinée entre deux
  relevés. Choisi, le moyen montre le chemin parcouru.
- **Le moyen se choisit dans son registre** : l'entité, puis le véhicule, la personne ou l'article. Il porte alors son nom,
  son entité et l'opération où il est engagé, sans qu'on les écrive. Un véhicule ou une personne n'a qu'un traceur ;
  une unité peut en avoir plusieurs.
- **Un véhicule suivi en convoi** n'est pas dessiné deux fois : le convoi roule à sa place, relu toutes les 20 secondes.
- **Chaque côté règle ses traceurs.** Le COIA, les cellules opérations et logistique du PC FAR et le chef du PC tactique pour les
  moyens militaires ; les cellules opérations et logistique du PC opérationnel pour les civils.

| Qui lit | Ce qu'il voit |
| --- | --- |
| Les militaires | tous les moyens suivis |
| Le Ministère de l'Intérieur, le Wali, le PC opérationnel | les moyens civils ; jamais une position militaire, même celle d'un moyen partagé |
| Le responsable d'une unité ou d'un hôpital | les moyens de son entité |

- **Partager sa position tient en un geste**, dans le menu du compte, pour tout le monde. Le partage s'ouvre au registre tout
  seul ; celui d'un responsable d'unité porte le nom de son unité. Un témoin reste sur l'avatar tant que la position part.
  Une page rechargée reprend le partage ; l'arrêter, ou se déconnecter, retire la position de la carte.
- **À la clôture de l'opération**, les traceurs qu'on y avait rattachés en sont détachés et continuent d'émettre. Quand le
  PC FAR se retire, il en va de même pour ceux des militaires.

## Alternatives écartées

- **Déplacer le repère de l'unité** à la position de son traceur : le repère dit où est la garnison, et une unité a
  plusieurs équipages.
- **Avancer la flèche entre deux relevés**, comme les aéronefs : au sol, on s'arrête et on tourne ; une position devinée
  enverrait quelqu'un au mauvais endroit.
- **Montrer aux civils les positions des moyens militaires partagés** : partager une unité, c'est dire qu'elle vient, pas
  où elle roule.

## Conséquences

- (+) Les positions d'un convoi et d'un moyen suivi bougent d'elles-mêmes sur la carte ouverte.
- (−) Le partage par téléphone demande l'adresse sécurisée de la station (https) et IRIS ouvert à l'écran : un téléphone
  verrouillé n'envoie plus rien. Pour un suivi continu, il faut un boîtier.
- (−) Les traceurs déclarés avant n'ont pas de côté : ils sont tenus pour militaires, et un moyen inconnu des registres
  s'affiche sous son ancien identifiant.
