# ADR 0054 — Des abris hybrides, et un plan qu'on compose soi-même

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0033](0033-corps-des-unites-et-console-des-reseaux.md) et
  [ADR 0038](0038-maquette-3d-des-abris.md), dont il lève une alternative écartée
  (l'éditeur de plan)

## Contexte

Un abri était un camp de tentes ou un bâtiment en dur. Sur le terrain, c'est souvent les deux : une
école et des tentes dans sa cour, un gymnase et un camp sur son terrain. La maquette 3D (ADR 0038)
montrait une implantation type, calculée ; personne ne pouvait dire où se trouvaient vraiment les
bâtiments, les tentes et les latrines.

La demande du commandement, le 31 décembre 2026 :

- le configurateur doit permettre « des abris hybrides combinant infrastructure en dur et tente » ;
- un outil de glisser-déposer de composants d'abris, « qu'on peut configurer en 2D mais qu'on peut
  afficher en 3D » ;
- « l'affichage plan 2D aussi pour les abris ».

## Décision

**Un troisième type : hybride.** On saisit les places du bâtiment, sa nature, et les tentes. La
capacité est leur somme, déduite comme celle d'un camp. Changer de type garde ce qui reste vrai :
l'école qui reçoit des tentes garde ses places.

**Un plan composé est une liste de composants en mètres.** Seize composants : bloc de tentes,
bâtiment scolaire, bâtiment d'hébergement, grande salle, latrines, point d'eau, accueil, soins,
repas, stock, espace enfants, stationnement, voie, éclairage, arbre, terrain de sport. Chacun a une
place, une orientation par pas de 15° et quelques réglages (nombre de tentes, niveaux, cabines).
Rien d'autre n'est enregistré : les murs, les lits et la 3D s'en déduisent.

**Le plan composé fait foi.** Tant qu'il existe, le type, les tentes et la capacité de la fiche
viennent de lui, et la fenêtre de modification ne les change plus. Le retirer rend la fiche à
l'implantation type, avec la même capacité. Deux chiffres pour la même chose se contrediraient au
premier ravitaillement.

**On part de ce qui existe.** Le configurateur s'ouvre sur l'implantation type transformée en
composants, sur le plan déjà enregistré, ou sur un terrain vide. Un composant se glisse depuis la
palette, ou s'ajoute d'un appui à la place libre la plus proche ; quand le terrain est plein, il
s'élargit. Un arbre cède la place à ce qu'on pose dessus.

**L'impossible bloque, l'écart à un repère conseille.** Deux composants au même endroit ou un
composant hors du terrain empêchent d'enregistrer. Une latrine à plus de 50 m, des tentes à moins de
2 m, un bâtiment sous 3,5 m² par personne, trop peu d'eau : l'écran le dit et laisse décider.

**Le serveur vérifie ce qui engage.** Il relit les composants et leurs bornes, calcule lui-même les
places, refuse un plan qui laisserait dehors des personnes hébergées ou inscrites, et refuse
d'écraser un plan changé entre-temps par un autre compte. Il ne juge ni les chevauchements ni les
distances : c'est une aide à la composition, pas une règle de droit.

**Le plan 2D est une vraie vue.** Coté, à l'échelle, orienté, jusqu'aux lits quand on s'approche.
Il partage son dessin avec le configurateur et avec le plan de repli d'un poste sans 3D.

**Les mêmes gestes sans souris.** Tout se fait au doigt et au clavier : flèches, R, Suppr, Ctrl+Z,
Ctrl+D, choix du composant dans une liste, annonces pour un lecteur d'écran.

## Conséquences

- `PUT` et `DELETE /api/shelters/{id}/layout`, sous `shelters:update` et le cantonnement habituel :
  un Responsable Abri compose le sien. `POST /api/shelters` accepte aussi un plan : on peut composer
  avant d'ouvrir.
- `apps/api` : `domain/shelter.layout.ts` (composants, bornes, places) et `shelter.rules.ts`. Le web
  tient la même table dans `lib/maquette/parts.ts` ; un test compare les deux.
- Jeu de démonstration : le stade de Tahannaout devient hybride (360 places en dur, 40 tentes de 6).
- La fenêtre « Modifier l'abri » suit la fenêtre commune (`ComposerModal`).
- Le plan composé est ce que son auteur a déclaré, signé et daté sur la fiche. Il n'est pas un levé
  de géomètre, et il n'est pas posé sur la carte.
- Un camp de plus de 1 200 tentes se compose depuis un terrain vide : son implantation type compte
  trop de composants pour servir de départ.

## Alternatives écartées

- **Placer chaque tente une à une** : un camp de deux cents tentes demanderait deux cents gestes.
  Le bloc de tentes règle le nombre et la disposition d'un coup.
- **Composer directement en 3D** : poser et aligner au mètre se fait mal en perspective, surtout au
  doigt. On compose en 2D, on contrôle en 3D.
- **Garder une capacité saisie à côté du plan** : deux vérités, sans savoir laquelle croire.
- **Une bibliothèque de dessin ou de glisser-déposer** : le SVG et les évènements de pointeur du
  navigateur suffisent, et la station reste sans dépendance de plus.
