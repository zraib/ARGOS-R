# ADR 0111 — La fiche d'un scénario dessine son emprise

**Statut** : accepté. Complète l'ADR 0100 (un scénario laisse une trace) : le
résultat enregistré se lit maintenant sur une carte, dans la fiche.

## Contexte

Quand un simulateur enregistre son résultat au registre, il y laisse ses
chiffres, ce que le phénomène atteint, et ses **contours** : les zones d'un
panache, la surface inondée, la surface brûlée, les cercles d'intensité d'un
séisme. La fiche montrait les chiffres et la liste des lieux atteints. Des
contours, elle ne donnait que le nom : « Contours : zone inondée (23,8 km²) ».

Pour voir où passe l'eau, il fallait rejouer le scénario sur la carte du
simulateur. Or rejouer n'est pas relire : le calcul repart de l'hypothèse, sur
le relief et avec le modèle du jour. Ce qui a été enregistré, ce sur quoi la
leçon a été écrite, n'était montré nulle part. Dans une plateforme dont la
carte est la pièce maîtresse, la fiche d'un scénario était le seul résultat
sans carte.

## Décision

**La fiche d'un scénario dessine les contours de son résultat, tels qu'ils ont
été enregistrés.**

- Une petite carte, dans la partie « Résultat du modèle », sous les chiffres :
  chaque contour rempli et cerné de la couleur que son simulateur lui donne
  (rouge, orange et jaune des zones d'un rejet ; bleu de la crue ; orange du
  feu ; teintes des degrés d'un séisme), et un repère au lieu du scénario.
- Dessous, la légende : chaque contour avec son nom et, quand le modèle la
  donne, sa surface. Le plus grave est nommé d'abord.
- La carte s'ouvre sur l'ensemble des contours et du lieu. On s'y déplace et on
  zoome aux boutons ; la molette reste à la fiche, qui défile.
- Le fond est celui des autres petites cartes de la plateforme (plan quand il
  est disponible, imagerie sinon, contour du Royaume sans aucun fond).
- **On lit, on ne règle rien.** « Rejouer sur la carte » reste le geste pour
  recalculer ; la carte de la fiche ne montre que ce que le registre garde.
- Un résultat sans contour n'a pas de carte : le tsunami donne des heures et
  des hauteurs par ville, pas une surface.
- La carte n'est chargée que pour une fiche qui en a besoin : le registre ne
  s'alourdit pas pour les autres.

## Ce qui a été vérifié

- Sept tests sur le rangement des contours : leur couleur, l'ordre de dessin
  (le plus serré par-dessus), le cadre qui contient le lieu même hors des
  contours, un anneau illisible écarté sans faire tomber les autres.
- Sur la version de production : la fiche d'un séisme (trois degrés), d'un
  rejet (zone de danger et zone de protection) et d'une crue (23,8 km² le long
  de l'oued) ; une fiche sans résultat n'a pas de carte ; en arabe et au
  téléphone ; aucune erreur.

## Limites

- **Les lieux atteints ne sont pas sur la carte.** Le résultat garde leur nom,
  pas leur position : ils restent dans la liste, sous la carte.
- Les contours sont ceux du registre, simplifiés à l'enregistrement (deux
  cents sommets au plus) : on lit une emprise, pas un tracé au mètre.
- Un contour à trous (une île dans la crue) est dessiné plein : le registre ne
  garde qu'un anneau extérieur par zone.

## Écarté

- **Un croquis sans fond.** Des contours seuls disent une forme, pas un lieu :
  sans la côte, les villes et les routes, on ne sait pas ce que l'eau touche.
- **Rejouer le calcul à l'ouverture de la fiche.** Ce serait montrer un autre
  résultat que celui qui est enregistré, et faire attendre pour lire.
