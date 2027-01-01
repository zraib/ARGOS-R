# ADR 0103 — Une crue dit le danger, sur le relief qui la contient

**Statut** : accepté. Remplace, dans l'ADR 0010, le réglage de l'emprise, ce
que l'écran lit d'un calcul et la vue des stations dans le simulateur (le
courtier des prévisions et l'équation de l'onde restent) ; prolonge les ADR
0100 (un scénario laisse une trace), 0101 (l'espace de modélisation) et 0102
(un résultat ne s'enregistre que sous l'hypothèse qui l'a produit).

## Contexte

Le simulateur de crue de l'ADR 0010 avait le bon moteur et de mauvaises
réponses. Mesuré sur le relief réel, au barrage Lalla Takerkoust :

- **l'eau sortait du relief sans que l'écran le dise.** L'opérateur choisissait
  25 ou 50 km de relief ; pour la rupture du barrage jouée six heures, 96 % du
  volume quittait les 25 km par leurs bords, et la zone inondée affichée n'en
  était qu'un fragment ;
- **il disait une hauteur, pas un danger.** Une lame de 40 cm qui court emporte
  une voiture ; un mètre d'eau qui dort ne fait pas tomber un mur. L'état-major
  demande où l'on ne passe plus à pied, où un véhicule est emporté, où le bâti
  est menacé ;
- **il montrait l'instant, pas la crue.** Après le passage de l'onde, la carte
  se vidait : rien ne gardait la plus haute lame ni l'heure d'arrivée ;
- **la fiche du registre ne portait pas son hypothèse.** Un scénario de crue
  disait « source, débit, durée jouée » : ni le volume d'un déversement, ni la
  hauteur d'un barrage. Il ne pouvait pas être joué tel quel, et le résultat du
  simulateur ne s'enregistrait nulle part ;
- **le panneau mêlait deux métiers** : la veille des stations (une prévision)
  et le calcul (une hypothèse), dans deux vues du même panneau, alors que la
  section Anticipation porte désormais les prévisions (ADR 0083).

## Décision

**Une crue se calcule sur un relief qui la contient, dit le danger de chaque
cellule, et son résultat s'enregistre sur la fiche du scénario.**

### Le modèle

- **La propagation** reste l'onde inertielle locale de Bates, Horritt et
  Fewtrell (2010), celle de LISFLOOD-FP, avec un frottement uniforme (Manning,
  0,05). Seules les cellules mouillées et leurs voisines sont visitées.
- **Chaque cellule garde son enveloppe** : la plus haute lame qu'elle a portée,
  le plus fort danger, l'heure où l'eau l'a atteinte. Une cellule est inondée à
  partir de dix centimètres.
- **Le danger** suit la grille H1 à H6 de Smith, Davey et Cox (2014), reprise
  par le guide australien de gestion des zones inondables (AIDR 2017, Guideline
  7-3). Elle croise la hauteur `D`, la vitesse `V` et leur produit :

  | Classe | D (m) | V (m/s) | D × V (m²/s) | Ce qu'elle dit |
  | --- | --- | --- | --- | --- |
  | H1 | < 0,3 | < 2 | ≤ 0,3 | sans danger particulier |
  | H2 | < 0,5 | < 2 | ≤ 0,6 | dangereux pour les petits véhicules |
  | H3 | < 1,2 | < 2 | ≤ 0,6 | dangereux pour les véhicules, les enfants, les personnes âgées |
  | H4 | < 2 | < 2 | ≤ 1 | dangereux pour tout véhicule et toute personne |
  | H5 | < 4 | < 4 | ≤ 4 | le bâti peut subir des dommages de structure |
  | H6 | au-delà | | | tout bâti peut être ruiné |

  « Dangereuse à pied » compte les classes H3 et plus ; « bâti menacé », H5 et
  H6. La vitesse d'une cellule est la moyenne des débits de ses faces opposées
  sur sa lame, bornée par la célérité de l'onde.
- **La mer boit ce qui l'atteint**, compté à part. N'est la mer qu'une nappe
  d'un seul tenant, à l'altitude zéro ou dessous, d'au moins 1 km² : le relief
  donne aussi zéro à des cuvettes de plaine basse et à ses propres défauts (le
  Gharb en compte plus de cent à vingt kilomètres du rivage), où l'eau doit
  s'accumuler, pas disparaître.
- **Les bords du relief restent ouverts**, et ce qui en sort est compté. Passé
  2 % du volume entré, l'écran dit que la zone inondée est incomplète.

### Le relief se règle seul

L'opérateur ne choisit plus d'emprise. Un **repérage** joue d'abord l'hypothèse
à maille large (130 m, sur 25 tuiles, environ 165 km de côté) : une à deux
secondes, pour savoir jusqu'où l'eau va. Le calcul se fait ensuite à **la
maille la plus fine qui contient cette étendue** avec sa marge, dans la limite
de 64 tuiles et d'un coût prévu de 300 millions de cellules visitées : une
trentaine de mètres pour une crue de plaine, 65 m pour la vallée d'un barrage.
Si l'eau sortait déjà du repérage, le calcul garde ce relief, le plus large.

### L'hypothèse dépend de la source

| Source | Ce qu'elle demande | Comment l'eau entre |
| --- | --- | --- |
| Crue de rivière | débit de pointe, durée | monte, passe sa pointe au tiers de la durée, décroît |
| Déversement (lac, évacuateur, lâcher) | volume, durée | débit constant |
| Rupture de barrage | volume retenu, hauteur d'eau | pointe de Froehlich (1995), `0,607 · V^0,295 · H^1,24`, au quart d'une vidange en triangle |

S'y ajoute la durée jouée, d'une à 48 heures. La fiche ne garde que ce que sa
source demande ; le serveur refuse ce qui manque.

### Le calcul ne gèle pas l'écran

Il court dans un fil à part (`flood.worker.ts`) ; ses images arrivent au fil de
l'eau et la lecture les suit. Là où le navigateur ne donne pas de fil, il court
sur place, par tranches. Le repérage s'interrompt si l'on relance.

### Ce qu'on lit

- Sur la carte : chaque cellule prend la teinte du plus fort danger qu'elle a
  connu, pleine tant que l'eau y est, en transparence quand elle s'est retirée.
  Rien n'est interpolé : une classe de danger n'a pas de valeur intermédiaire.
- Dans le panneau, avant le calcul : ce que les réglages donnent (volume,
  pointe, durée de l'apport).
- Après : surface inondée, plus haute lame, surface dangereuse à pied, surface
  sous l'eau à l'instant lu, eau partie en mer ; par classe, la surface et ce
  qu'elle signifie ; les lieux atteints, leur heure et leur plus haute lame.

### Dans le registre

- Le modèle s'appelle `inertial`. L'ancien, `runoff`, reste lisible, marqué
  « ancien modèle ».
- Deux unités s'ajoutent à la liste fermée : le million de mètres cubes (`hm3`)
  et le mètre cube par seconde (`m3s`).
- Le résultat enregistré : surfaces inondée, dangereuse à pied et où le bâti
  est menacé, plus haute lame, débit de pointe, volume entré, volumes partis en
  mer ou sortis du relief quand il y en a, première arrivée, les lieux atteints
  et **le contour de la zone inondée**. Ni victimes ni population exposée.
- **Les fiches d'avant sont relues sans rien perdre** : « lac ou barrage, débit,
  durée jouée » devient un déversement du même volume (débit × durée) sur la
  même durée ; une crue de rivière garde son débit et prend sa durée jouée pour
  durée de crue. La conversion se fait à la relecture du registre, pas à
  l'écriture : aucune fiche n'est perdue si elle ne passe pas.
- La boucle se ferme dans les deux sens, comme pour le feu et le tsunami.

### À l'écran

La crue a son écran dans l'espace de modélisation (`/simulation/crues`) et sort
de l'ancien espace de travail. **La veille des stations n'y est plus** : une
station suivie sert à poser le point de départ et à proposer ses débits (pic
prévu, seuils) comme débit de pointe. Sous chaque oued des prévisions de
l'Anticipation, « Simuler cette crue » ouvre le simulateur sur sa station.

## Ce qui a été vérifié

- **Sur le relief réel**, à l'écran : rupture du barrage Lalla Takerkoust
  (53 Mm³, 60 m, six heures) : 95 km² inondés dont 68 dangereux à pied, pointe
  de 18 482 m³/s, plus une goutte hors du relief, en 14 secondes ; lâcher de
  39 Mm³ en douze heures : 24 km², 8 secondes ; crue de 1 500 m³/s dans le
  Gharb : 11 km², 11 secondes. Le fil de calcul est bien employé.
- **Le volume se conserve** : ce qui est entré est au sol, en mer ou sorti par
  les bords, à un pour mille près.
- **La grille de danger** a été relue sur le guide publié, seuil par seuil.
- **La mer** : dans le Gharb, 159 cuvettes à l'altitude zéro ou dessous
  n'avalent plus rien ; à l'embouchure du Souss, ce qui « partait en mer » passe de 12 à
  0,7 Mm³ sur 16, le reste s'accumulant dans l'estuaire.
- Une fiche d'avant (barrage, 900 m³/s, douze heures) est relue en déversement
  de 38,88 Mm³, calculée, enregistrée, relue sur sa fiche.
- 32 tests sur le moteur, le danger, la mer, l'enveloppe, le choix du relief,
  le fil de calcul et le passage entre fiche et simulateur ; les tests du
  registre côté serveur couvrent chaque source et la relecture des fiches
  d'avant.
- À l'écran : calcul libre, boucle avec la fiche, départ depuis une station,
  en français, anglais, arabe et au téléphone.

**Deux défauts trouvés à l'écran et corrigés** : la carte dessinait un
rectangle noir à la place de l'eau quand le relief fait un carré dont le côté
est une puissance de deux (le moteur de carte y demande des mipmaps qu'un
canevas n'a pas ; le canevas prend une colonne vide de plus) ; au téléphone, le
point de départ et la zone inondée se cadraient sous le panneau.

## Limites, dites à l'écran

- **Le relief est celui des tuiles d'altitude**, une trentaine de mètres au
  mieux. Il ne connaît ni le lit mineur des rivières (leur surface tient lieu de
  fond), ni les digues, les ponts et les buses, ni les bâtiments.
- **Ni pluie ni infiltration**, et un sol sec au départ : toute l'eau vient du
  point de départ.
- **Un frottement uniforme** : la plateforme n'a pas de carte d'occupation du
  sol.
- **La formule de Froehlich** vient de ruptures de barrages en remblai ; pour
  un barrage en béton elle donne un ordre de grandeur.
- **L'eau entre en un point** (neuf cellules) : tout près de lui, la lame est
  celle qu'il faut pour écouler le débit, pas une mesure.
- Le résultat situe les zones menacées, leur danger et l'heure où l'eau arrive.
  Il ne remplace pas une étude hydraulique.

## Conséquences

- Le contrat de l'API change : `durationH`, `volumeHm3`, `damHeightM` dans
  l'hypothèse d'une crue, le modèle `inertial`, les unités `hm3` et `m3s`. Le
  refus nouveau est traduit (ADR 0079).
- La fiche de démonstration du barrage Lalla Takerkoust porte le résultat du
  modèle pour son hypothèse, plus un chiffre posé à la main.
- L'ancien panneau des crues et 63 textes morts sont retirés. L'ancien espace
  de travail ne garde que le panache et le trafic aérien.
- `lib/sim/spread.ts` élargit d'une colonne le canevas d'un relief carré en
  puissance de deux : le feu et le tsunami en profitent.

## Alternatives écartées

- **Garder l'emprise réglée à la main** : l'opérateur ne peut pas savoir
  d'avance jusqu'où l'eau ira, et l'erreur ne se voyait pas.
- **Toujours le relief le plus large** : à 130 m de maille, une crue de plaine
  de quelques kilomètres carrés se réduit à quelques dizaines de cellules.
- **Les équations de Saint-Venant complètes** (HEC-RAS 2D, TELEMAC) : elles
  demandent un maillage, des ouvrages et des heures de calcul ; sur des tuiles
  d'altitude sans lit mineur, elles ne feraient pas mieux.
- **Une grille de danger à un seul seuil** (le produit hauteur × vitesse) : elle
  ne distingue pas ce qui menace une voiture, une personne et un mur.
- **Calculer sur le serveur** : un calcul de dix secondes qu'un seul poste
  regarde (même raison que pour le tsunami et le feu).
- **Garder la veille des stations dans le simulateur** : une prévision lue dans
  un écran de simulation se lit comme une hypothèse, et inversement.
