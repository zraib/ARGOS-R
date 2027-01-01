# ADR 0087 — La carte se lit comme un plan

**Statut** : accepté. Remplace la partie « symboles » et « arbre des couches » de la
carte opérationnelle ; prolonge les ADR 0016, 0057 et 0082.

## Contexte

La carte est la pièce maîtresse des opérations, et c'était l'écran le plus chargé de la
plateforme. Chaque espèce de moyen avait son dessin : triangle, hexagone, tente, croix,
carré doré, pastille à texte. Au zoom du pays, trente repères se recouvraient autour de
trois villes. Un rail de sept boutons sans nom cachait les outils : personne n'y trouvait
le zonage. Le menu de la section prenait un cinquième de la largeur, et un clic droit
ouvrait un menu que rien n'annonçait.

Tout le monde sait déjà lire un plan grand public. Il n'y a aucune raison que celui-ci
demande un apprentissage.

## Décision

**Un seul dessin de repère.** Pastille de couleur, signe blanc, liseré blanc, ombre, nom
dessous. La forme et la couleur portent chacune une information, et une seule :

| Forme | Ce que c'est |
| --- | --- |
| goutte, pointe sur le lieu | une opération |
| carré arrondi | un moyen militaire |
| rond | un moyen civil |
| étiquette | un poste de l'opération, avec son sigle |
| disque blanc à flèche | un moyen suivi par traceur, orienté selon son cap |

La couleur dit la famille : vert des forces, bleu des secours civils, rose de la santé,
violet des abris, ardoise des sites mortuaires, canard des convois. Une opération prend la
couleur de sa gravité. Ce qui compte vraiment se lit sans la couleur : le chiffre de
gravité, le taux d'un abri plein, le signe d'un convoi en retard sont écrits en coin.

Le même dessin sert partout : carte, légende, recherche, listes, fiches (`lib/map/pins.ts`,
`PinIcon`).

**La place se gagne par importance.** Un repère garde son signe et son nom s'il a la
place, sinon son signe seul, sinon un point de sa couleur (`lib/map/declutter.ts`). Une
opération se place la première, avec son nom ; un hôpital ne la recouvre jamais. Rien ne
disparaît : un point se choisit comme un repère, et s'approcher rend tout.

**On ouvre sur la carte seule.** Le menu de la section est fermé, le bouton ☰ de la barre
du haut l'ouvre par-dessus. Tout le reste tient à quatre endroits :

- en haut, un champ qui cherche une opération, un moyen, un tracé, une commune ou des
  coordonnées ;
- à côté, des pastilles qui allument et éteignent ce qu'on voit ;
- au milieu du bas, les outils, **nommés** : Dessiner, Mesurer, Postes ;
- à la fin de la ligne, les couches, le relief, le plein écran et le zoom.

**Choisir ouvre une fiche.** Un repère, une commune ou un point désigné d'un clic droit
(ou d'un appui long) ouvre la même fiche, avec les gestes possibles : ouvrir la fiche,
dessiner autour, mesurer d'ici, déclarer ici, lire la météo. Elle dit aussi ce qui se
trouve au plus près : l'unité prête, l'hôpital qui a des lits, l'abri qui a des places. Le
menu du clic droit n'existe plus.

**On conduit sur le plan.** La carte opérationnelle s'ouvre sur le plan, où les noms et les
routes se lisent ; l'accueil garde l'imagerie, pour la descente depuis l'espace. Qui
choisit un fond le garde.

## Conséquences

- Les opérations closes ne sont plus sur la carte tant qu'on ne les demande pas.
- Abris et sites mortuaires sont des repères comme les autres ; leurs couches à part sont
  supprimées.
- Les simulateurs gardent leurs panneaux (`MapWorkspace`) et reçoivent les mêmes repères.
- Un nouvel élément sur la carte n'invente pas de dessin : il prend une des cinq formes, une
  couleur de `PIN_COLOR`, et un rang dans `PIN_RANK`.
- Un écran déclaré `hidesMenu` dans `lib/nav.ts` s'ouvre menu fermé.
