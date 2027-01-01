# ADR 0102 — Un feu de forêt suit Rothermel, sur le relief

**Statut** : accepté. Remplace le modèle de propagation de l'ADR 0011 (le calcul
au poste et la météo par le courtier restent) ; prolonge les ADR 0100 (un
scénario laisse une trace) et 0101 (l'espace de modélisation).

## Contexte

Le simulateur de feu de l'ADR 0011 donnait une forme plausible, pas une mesure.
Sa vitesse de tête venait d'« ordres de grandeur » par combustible, son vent
d'un facteur choisi, sa pente d'une règle de pouce. Trois conséquences :

- **il ne disait rien de la flamme**, donc rien de la question que pose
  l'état-major devant un feu : peut-on encore le tenir de face, et avec quoi ?
- **ses cinq combustibles n'étaient pas ceux du registre** (`grass`, `shrub`,
  `conifer`, `broadleaf`, `sparse` d'un côté ; `grass`, `maquis`, `forest`,
  `crops` de l'autre) : une fiche de scénario ne pouvait pas être jouée telle
  quelle ;
- **son résultat ne s'enregistrait nulle part** : le calcul se regardait, puis
  se perdait.

## Décision

**Le feu se calcule avec le modèle de Rothermel, sur le relief, et son résultat
s'enregistre sur la fiche du scénario.**

### Le modèle

- **La vitesse** : Rothermel (1972, USDA INT-115) avec les retouches d'Albini
  (1976), équations et constantes telles que les récapitule Andrews (2018, USDA
  RMRS-GTR-371). C'est le modèle des outils de prévision du comportement du feu
  (BEHAVE, FARSITE, FlamMap).
- **Le combustible** : les dix premiers des treize modèles normalisés
  (Anderson 1982, USDA INT-122 ; valeurs d'Albini 1976), rangés en trois
  familles — l'herbe (modèles 1 à 3), la broussaille (4 à 6), le couvert (7 à
  10). Les trois derniers, des rémanents de coupe, ne sont pas repris. Les dix
  clés sont les mêmes au serveur et au poste.
- **L'eau du combustible mort** vient de l'air : humidité d'équilibre de Simard
  (1968) à la température et à l'humidité données, × 1,03 pour le combustible
  fin, un et deux points de plus pour les brindilles et les branches (l'écart
  des scénarios normalisés de Scott et Burgan 2005).
- **L'eau de la végétation vivante** se règle (30 à 300 %, 80 % par défaut) :
  aucune source ne la donne. L'humidité au-delà de laquelle le vivant ne brûle
  plus est celle d'Albini.
- **Le vent** donné est celui de la météo, à dix mètres. Il est ramené à celui
  des modèles de feu (÷ 1,15), puis à hauteur de flamme : à découvert, selon
  l'épaisseur du lit (Albini et Baughman 1979) ; sous un couvert, 0,3 ou 0,2
  selon qu'il est clair ou fermé.
- **La pente** a son facteur (Rothermel). Vent et pente s'ajoutent comme deux
  vecteurs (Rothermel 1983) : le feu court dans la direction de leur somme, à la
  vitesse d'un « vent efficace ». De ce vent vient l'allongement de l'ellipse
  (1 + 0,25 par mille à l'heure, Anderson 1983), donc la vitesse des flancs et
  de l'arrière.
- **La flamme** : puissance du front de Byram (1959), longueur de flamme
  0,0775 · I^0,46. Quatre classes (Andrews et Rothermel 1982) disent ce que la
  lutte peut encore : moins de 1,2 m, attaque directe à la main ; 1,2 à 2,4 m,
  engins, lances et largages ; 2,4 à 3,4 m, la tête ne se tient plus ; au-delà,
  aucune lutte en tête.

### La propagation sur le relief

Temps minimal de parcours (Finney 2002) sur la grille d'altitude : depuis le
point d'allumage, chaque cellule reçoit l'heure où le front l'atteint. Le front
avance par des **liens droits jusqu'à huit cellules**, soit 176 directions ;
chaque lien est parcouru cellule par cellule, à la vitesse locale (pente de
chaque cellule, direction du lien), et **s'arrête à la première cellule qui ne
brûle pas** : un bras d'eau large d'une cellule n'est jamais sauté.

Le relief est celui que la station lit déjà (tuiles d'altitude). Neuf tuiles
sont chargées autour du point, au niveau de détail le plus fin dont une tuile
contient la course attendue de la tête : la maille va d'une trentaine de mètres
(emprise de 24 km) à 250 m (190 km). L'opérateur ne règle pas cette emprise.

La mer et les cellules sans altitude ne brûlent pas. La pente est bornée à
45°. Depuis l'ADR 0110, la mer est celle que la crue reconnaît (ADR 0103) :
une nappe d'un seul tenant, à l'altitude zéro ou dessous, d'au moins 1 km².
Une cuvette isolée que le relief donne à zéro n'arrête plus le feu.

### Ce qu'on lit

- Sur la carte : la surface brûlée prend la couleur de la flamme qui l'a
  parcourue, le front la porte pleine. La légende donne, par classe, ce que la
  lutte peut faire et la surface concernée.
- Dans le panneau, avant tout calcul : ce que les réglages donnent en terrain
  plat — vitesse de tête, de flanc, à contre-vent, flamme en tête, humidité du
  combustible mort. Un combustible trop humide pour brûler est dit, et le calcul
  refusé.
- Après : surface, tour du feu, part de la surface où la lutte en tête est
  intenable, point le plus loin du front, lieux atteints et leur heure.

### Dans le registre

- Le modèle s'appelle `rothermel`. L'ancien, `front`, reste lisible sur les
  fiches qui le portent, marqué « ancien modèle ».
- L'hypothèse d'un feu : combustible, vent, direction d'où il vient,
  température, humidité de l'air, eau de la végétation vivante (optionnelle),
  durée jouée de 1 à 24 heures. Le lieu du scénario est le point d'allumage.
- Le résultat enregistré : surface brûlée, tour du feu, course de la tête,
  vitesse et flamme en tête, surface hors de portée de la lutte, les lieux
  atteints, et **le contour de la zone brûlée**. Ni victimes ni population
  exposée (ADR 0100).
- La boucle se ferme dans les deux sens, comme pour le tsunami : de la fiche,
  « Calculer sur la carte » ouvre le simulateur sur son hypothèse, verrouillée ;
  du simulateur, un calcul libre s'inscrit au registre.
- **Un résultat ne s'enregistre que sous l'hypothèse qui l'a produit.** Un
  calcul garde l'hypothèse qu'il a jouée ; si les réglages changent ensuite,
  l'écran le dit et c'est l'hypothèse jouée qui part au registre ; si la fiche
  créée en diffère, le résultat n'y est pas attaché et la fiche est rejouée. Le
  tsunami suit désormais la même règle.

### À l'écran

Le feu a son écran dans l'espace de modélisation (`/simulation/feux`), et sort
de l'ancien espace de travail. Le rappel de la fiche jouée et le bloc « Garder
ce résultat » sont des pièces communes à tous les modèles
(`components/simulation/parts.tsx`), que le tsunami emploie aussi.

## Ce qui a été vérifié

- **Face aux valeurs publiées** (Anderson 1982 : combustible mort à 8 %, vivant
  à 100 %, vent de 5 milles à l'heure à hauteur de flamme) : huit modèles sur
  dix sont à moins de 15 % sur la vitesse et la longueur de flamme, et dans
  l'ordre de la publication. Deux s'en écartent plus : les broussailles basses
  (modèle 5, − 19 % sur la vitesse) et le sous-bois broussailleux (modèle 7,
  + 30 %). **La cause n'est pas établie.** Le modèle 5 est, dans ces
  conditions, proche de l'humidité d'extinction de son combustible vivant, ce
  qui rend son chiffre très sensible ; ce n'est pas une explication démontrée.
- **La forme du feu** : en terrain plat, la surface calculée vaut 95 à 100 % de
  celle de l'ellipse exacte, jusqu'à un allongement de 4,5. Avec seize
  directions, le feu sortait en pointe et perdait jusqu'à la moitié de sa
  surface par vent fort : c'est ce qui a fait retenir 176 directions.
- Un feu ne franchit pas un chenal d'eau d'une cellule ; il s'arrête à la mer,
  au bord du relief chargé (et le dit), à la fin de la durée jouée.
- 42 tests automatiques sur le modèle, la propagation, le résultat et le
  contour.
- À l'écran : la boucle dans les deux sens, en français, anglais, arabe et au
  téléphone. Un calcul prend deux à trois secondes.

## Limites, dites à l'écran

- **Un seul combustible pour tout le terrain.** La plateforme n'a pas de carte
  de la végétation : routes, cultures, zones déjà brûlées, rivières ne
  l'arrêtent pas. Seule la mer l'arrête. Par grand vent dans un combustible
  lourd, l'enveloppe est donc un majorant : le scénario de démonstration du Rif
  (maquis, 45 km/h, 38 °C, 18 %, 8 heures) donne près de 680 km².
- **Ni sautes de feu, ni feu de cimes** : le modèle est celui d'un feu de
  surface. Au-delà de 3,4 m de flamme, l'écran dit que ces phénomènes sont
  probables ; il ne les calcule pas.
- **Aucune lutte** : le feu court comme si personne ne l'attaquait.
- **Une météo constante** sur toute la durée jouée : ni le vent qui tourne, ni
  la nuit qui humidifie.
- **Des combustibles nord-américains** : les modèles normalisés n'ont pas été
  calés sur des relevés de végétation marocains.

## Conséquences

- Le contrat de l'API change : dix combustibles au lieu de quatre, l'eau de la
  végétation vivante, une durée de 1 à 24 heures, le modèle `rothermel`. Les
  refus nouveaux sont traduits (ADR 0079). Les anciennes clés de combustible du
  simulateur sont relues vers les nouvelles.
- L'ancien panneau du feu et ses textes sont retirés. L'ancien espace de travail
  ne garde que le panache, la crue et le trafic aérien, jusqu'à leur passage
  dans l'espace de modélisation.
- `lib/sim/contour.ts` tire un contour d'une grille : il servira à la crue.

## Alternatives écartées

- **Garder l'ancien modèle et l'ajuster** : il n'a pas de flamme, et ses
  facteurs ne renvoient à rien de publié.
- **Les quarante modèles de Scott et Burgan (2005)** : plus de choix, sans
  meilleure raison de choisir pour la végétation d'ici.
- **Le système canadien (FBP)** : ses types de combustible décrivent la forêt
  boréale.
- **Un simulateur à carte de combustible** (FARSITE, Prometheus) : il lui faut
  une carte de la végétation que la plateforme n'a pas ; sans elle il ne ferait
  pas mieux, avec l'air d'être plus précis.
- **Calculer sur le serveur** : un calcul de trois secondes qu'un seul poste
  regarde (même raison que pour le tsunami, ADR 0101).
