# ADR 0106 — Un séisme simulé dit combien d'habitants il secoue

**Statut** : accepté. Prolonge l'ADR 0104 (une seule équation d'intensité) et
en remplace deux points : « la population exposée reste vide » et « la station
n'a pas la population ». Prolonge l'ADR 0100 (le bilan d'un scénario se pose,
il ne se calcule pas) et l'ADR 0034 (les communes du Royaume au référentiel).

## Contexte

Le simulateur de séisme (ADR 0104) traçait les zones d'égale intensité et
mesurait les chefs-lieux de province et les hôpitaux. Il s'arrêtait là où la
décision commence :

- **il ne disait pas combien de gens sont dans chaque zone.** Un degré VII sur
  le Haut Atlas et un degré VII sur Casablanca donnaient le même écran ;
- **l'auteur d'un scénario posait son bilan sans repère.** La fiche demande des
  blessés, des morts, des personnes à héberger ; rien ne lui disait l'ordre de
  grandeur ;
- **l'écart connu de l'équation n'avait pas de conséquence lisible.** Le
  panneau écrivait « à un degré près » ; personne ne sait ce qu'un degré de
  plus change pour une province ;
- **une province se lisait à son chef-lieu.** Tahannaout est à 54 km de
  l'épicentre d'Al Haouz ; les communes qui ont été détruites en sont à 12 km.

Or la station porte déjà les 1 503 communes du Royaume avec leur position
(ADR 0034), tirées d'un jeu de données ouvert qui donne aussi leur population
au recensement de 2024.

## Décision

**Chaque commune porte ses habitants, et un séisme simulé les compte au degré
qu'il donne à chacune.**

### La donnée

Le référentiel des villes sert un champ de plus, `pop` : les habitants de la
commune au Recensement général de la population et de l'habitat de 2024
(Haut-Commissariat au Plan, réutilisation aux conditions CC BY 4.0), repris du
jeu de données ouvert « morocco-communes » (v1.10.0) sans y toucher. Les 1 503
communes sont rapprochées par leur nom et leur province ; cinq villes choisies
à la main s'écrivent autrement au recensement (Mohammadia, Kelâat Sraghna,
Taroudannt, Arfoud, Er-Rissani). Un essai tient le total : 36 828 330
habitants, celui du recensement.

### Le compte

L'intensité est lue au centre de chaque commune, par l'équation de l'ADR 0104,
et ses habitants sont comptés à ce degré. Le panneau donne les habitants « au
degré et au-dessus », du degré V au plus fort atteint. Une commune à plus de
300 km n'est pas comptée : l'équation n'y est pas ajustée.

### Deux lectures du même séisme

- **l'estimation** : la médiane de l'équation ;
- **la secousse forte** : un écart type au-dessus, celui que ses auteurs
  publient (`0,82 + 0,37 / (1 + (R / 22,9)²)`), ce qu'un lieu sur six dépasse.

Ce n'est pas un réglage de l'hypothèse : les deux colonnes sont toujours
montrées côte à côte. L'incertitude de l'équation se lit ainsi en habitants, et
c'est à celui qui décide de choisir contre quoi il se prépare.

### Les séismes connus

Al Haouz (8 septembre 2023, Mw 6,8 à 19 km) et Al Hoceïma (24 février 2004,
Mw 6,3 à 12 km) se rejouent d'un geste. Rejoué, un séisme connu rappelle son
bilan réel et le degré le plus fort observé sur le terrain. Sous le tableau de
la population, les deux sont comptés de la même façon que le calcul en cours
(habitants au degré VII et plus) avec leurs morts et leurs blessés : c'est le
repère de qui pose un bilan. « Mon scénario expose quatre fois ce qu'Al Haouz
a exposé » est une phrase qu'on peut maintenant écrire.

### La réplique

Le panneau donne la plus forte réplique attendue : 1,2 de moins que le choc
principal (loi de Båth), et jusqu'où elle secouerait encore au degré VI si
elle partait du même foyer. En dessous de la magnitude 5, que l'équation ne
lit pas, seule la magnitude est donnée.

### Sur la carte

Chaque commune au degré V et plus est un point dont la surface suit la
population : on voit où sont les gens dans chaque zone.

### Dans le registre

- `exposed` : les habitants de la zone des dégâts (degré VI et plus), d'après
  l'estimation ;
- chiffres `pop_vii`, `pop_viii` (estimation), `pop_vi_high`, `pop_vii_high`,
  `pop_viii_high` (secousse forte), unité `people` ; `aftershock` (magnitude) ;
- toute somme d'habitants est gardée à trois chiffres significatifs : c'est
  une estimation, pas un recensement ;
- les 25 communes les plus secouées de la zone des dégâts, puis les plus
  peuplées, rejoignent ce que le phénomène atteint (nature `city`). La fiche
  garde au plus 30 provinces, 25 communes et 25 hôpitaux ;
- la fiche de démonstration SIM-001 porte le résultat que ce calcul donne.

### Ni morts ni blessés

Le bilan d'un scénario reste posé par son auteur (ADR 0100). La méthode
publiée qui tire les décès de l'exposition a été essayée, et écartée sur ses
résultats (voir « Alternatives écartées »).

## Ce qui a été vérifié

**Al Haouz, 2023.** L'USGS a publié après le séisme la population exposée par
degré (PAGER) : environ 3,2 millions au degré VI, plus de 811 000 au degré VII,
environ 157 000 au degré VIII. Le même séisme, compté ici par zone :

| Degré | USGS (PAGER) | Estimation | Secousse forte |
|---|---|---|---|
| VI | 3,2 M | 2,83 M | 5,66 M |
| VII | 811 000 | 209 000 | 2,28 M |
| VIII | 157 000 | 0 | 184 000 |

Loin de la faille, l'estimation est juste ; au ras de la faille, c'est la
secousse forte qui s'est produite ; entre les deux, la réalité est entre les
deux colonnes. C'est ce que l'écran dit.

**Le reste :**

- le total du référentiel est celui du recensement (essai côté serveur) ;
- le compte à l'écran est celui d'un calcul indépendant fait hors de la
  station avec la même équation (209 000 au degré VII et plus, 3,04 millions
  au degré VI et plus pour Al Haouz) ;
- 15 essais de la bibliothèque (compte par degré, cumul, secousse forte,
  limite des 300 km, ordre des communes, enregistrement, réplique, séismes
  connus) ; la fiche de démonstration se restaure à l'identique ;
- à l'écran : les deux séismes connus rejoués, la boucle avec la fiche du
  registre, l'anglais, l'arabe, le téléphone.

## Limites, dites à l'écran ou ici

- **Une commune est un point.** Ses habitants sont tous comptés au degré de
  son centre. Casablanca (3,2 millions d'habitants) tient en un point, comme
  les cinq autres communes à arrondissements.
- **Les habitants de 2024, recensés chez eux.** Ni ceux qui étaient là le jour
  d'un séisme passé, ni ceux qui travaillent ou séjournent ailleurs : le jour
  et la nuit ne changent pas le compte.
- **La secousse forte est lue lieu par lieu.** Chaque commune y est à son
  écart type ; toutes ne le sont pas à la fois dans un même séisme.
- **L'équation garde ses limites** (ADR 0104) : sol moyen, foyer réduit à un
  point. Le degré IX observé à Al Haouz et à Al Hoceïma n'est atteint par
  aucune des deux lectures ; le panneau l'écrit quand on rejoue ces séismes.
- **La loi de Båth est une moyenne** : des répliques plus fortes ont été
  observées.
- **Agadir (1960) n'est pas proposé.** La profondeur de son foyer n'est pas
  établie, et l'équation ne rend pas un foyer à l'aplomb d'une ville.

## Conséquences

- Le référentiel des villes grossit d'un nombre par commune ; trois jeux
  d'essai du web qui fabriquent une ville le portent.
- Le champ `exposed` du registre (ADR 0100) a maintenant un aléa qui le
  remplit. Le panache, le feu, la crue et le tsunami le laissent vide : leurs
  emprises sont plus petites qu'une commune, et compter tous les habitants
  d'une commune dont le centre est atteint serait faux.
- La veille et la sismologie ne changent pas : elles lisent toujours les
  provinces au chef-lieu.

## Alternatives écartées

- **Estimer les décès par la méthode PAGER de l'USGS.** Son modèle empirique
  donne un taux de décès par degré, ajusté pays par pays ; les coefficients du
  Maroc sont publics (θ = 10,04, β = 0,10, ajustés sur trois séismes
  marocains). Appliqué à notre exposition : 34 morts pour Al Haouz avec
  l'estimation, 2 500 avec la secousse forte, pour 2 960 en réalité ; 31 et
  2 300 pour Al Hoceïma, pour 631. Le taux est multiplié par 70 entre le degré
  VII et le degré VIII, et l'équation est juste à un degré près : le chiffre
  varie d'un facteur 70 sans que rien ne permette de choisir. Un nombre de
  morts affiché serait lu comme une prévision.
- **Un réglage « secousse forte » dans l'hypothèse.** Il aurait fait deux
  fiches pour un même séisme et caché l'une des deux lectures.
- **Une faille étendue.** L'équation existe en distance à la rupture ; pour
  Al Haouz, avec une rupture dimensionnée par Wells et Coppersmith (37 km de
  long, sommet à 12 km), elle donne 7,3 au-dessus de la faille, contre 7,4
  aujourd'hui. Elle demanderait l'azimut et le pendage d'une faille que
  l'utilisateur ne connaît pas, pour un résultat qui ne s'approche pas du
  degré IX observé.
- **Corriger l'intensité par le sol** (pente du relief comme indice) :
  l'équation n'a pas de terme de site publié en intensité ; il aurait fallu
  l'inventer.
- **Une grille de population** plus fine que la commune : aucune n'est
  embarquée, et la station ne dépend d'aucun service tiers à l'exécution
  (ADR 0006).
- **Lire les provinces par leurs communes** dans la veille aussi : cela
  change les niveaux de vigilance de l'ADR 0083, qui ont leurs propres seuils.

## Sources

- Haut-Commissariat au Plan, Recensement général de la population et de
  l'habitat 2024 ; jeu de données ouvert « morocco-communes », v1.10.0.
- Allen, T. I., Wald, D. J. et Worden, C. B. (2012), « Intensity attenuation
  for active crustal regions », *Journal of Seismology* 16, 409-433 : l'écart
  type, et la forme en distance à la rupture.
- Båth, M. (1965), « Lateral inhomogeneities of the upper mantle »,
  *Tectonophysics* 2, 483-514.
- Jaiswal, K. et Wald, D. (2010), « An empirical model for global earthquake
  fatality estimation », *Earthquake Spectra* 26, 1017-1037 ; coefficients du
  Maroc dans le modèle public PAGER de l'USGS (version 2.2).
- Wells, D. L. et Coppersmith, K. J. (1994), « New empirical relationships
  among magnitude, rupture length, rupture width, rupture area, and surface
  displacement », *Bulletin of the Seismological Society of America* 84,
  974-1002.
- Foyer, magnitude, bilan et exposition des séismes d'Al Haouz (2023) et d'Al
  Hoceïma (2004) : USGS, tels que rapportés par les articles de Wikipédia
  consacrés à ces séismes (lus le 1er janvier 2027).
