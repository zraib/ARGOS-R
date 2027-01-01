# ADR 0104 — Un séisme a la même intensité dans la veille et dans la simulation

**Statut** : accepté. Remplace, dans l'ADR 0083, l'équation d'intensité et les
seuils de vigilance du séisme ; dans l'ADR 0100, le modèle du séisme et les
bornes de son hypothèse. Prolonge les ADR 0041 (un compte civil ne voit rien
des moyens militaires), 0101 (l'espace de modélisation) et 0102 (un résultat ne
s'enregistre que sous l'hypothèse qui l'a produit). La population exposée,
laissée vide ici faute de donnée, est comptée commune par commune depuis
l'ADR 0106, qui ajoute aussi la secousse forte, les séismes connus et la
réplique attendue.

## Contexte

Le séisme était le seul aléa du registre des scénarios qu'aucun écran ne
calculait, et ce que la station en disait ailleurs ne tenait pas ensemble :

- **la fiche promettait un calcul qui n'existait pas.** Un scénario de séisme
  demandait une magnitude, une profondeur et l'heure ; rien ne les jouait. La
  fiche de démonstration portait des chiffres posés à la main (intensité 8,1,
  412 000 personnes exposées) sous le nom d'un modèle ;
- **la veille ignorait la profondeur.** Elle estimait l'intensité par Bakun et
  Wentworth (1997), `1,68 × M − 3,29 − 0,0206 × km` : une droite en distance à
  l'épicentre, établie pour retrouver l'épicentre et la magnitude de séismes
  anciens à partir de leurs intensités. Un foyer à 10 km et un foyer à 80 km y
  secouent pareil ;
- **rejouée sur le séisme d'Al Haouz, elle tombait trop vite avec la distance**
  (tableau plus bas) : deux degrés de moins que ce qui a été publié à Beni
  Mellal et à Casablanca ;
- **les seuils mêlaient deux lectures.** Jaune à 4 et orange à 6 visaient le
  milieu d'un degré, rouge à 7,5 le début d'un autre ;
- **le feu et la crue identifiaient un lieu par son nom.**
  Quarante-six hôpitaux de la démonstration s'appellent « Hôpital Mohammed V » :
  ils se confondaient dans les listes et dans ce qu'une fiche gardait ;
- **le registre nommait des moyens militaires à un compte civil.** Ce qu'un
  calcul disait avoir atteint (un hôpital, une unité) était servi tel quel à
  tous les lecteurs, et l'épreuve des moyens comptait pour tous la capacité
  militaire : l'ADR 0041 n'avait pas été appliqué à ce module.

## Décision

**La station n'a qu'une équation d'intensité, celle d'Allen, Wald et Worden
(2012) en distance au foyer. La veille et le simulateur la portent à
l'identique, et leurs deux suites d'essais attendent les mêmes nombres.**

### L'équation

```
I  = c0 + c1·M + c2·ln √(R² + Rm²)   [+ c4·ln(R / 50) au-delà de 50 km]
Rm = m1 + m2·e^(M − 5)
```

`R` est la distance au foyer en kilomètres (distance à l'épicentre et
profondeur composées), `M` la magnitude de moment. Constantes : c0 = 2,085,
c1 = 1,428, c2 = −1,402, c4 = 0,078, m1 = −0,209, m2 = 2,042. L'écart type
publié avec l'équation est `0,82 + 0,37 / (1 + (R / 22,9)²)` : de 1,2 degré
au-dessus du foyer à 0,8 au loin.

Ses auteurs l'ont ajustée sur les séismes de la croûte active du monde entier,
de magnitude 5,0 à 7,9, pour des intensités de II et plus, jusqu'à 300 km. La
forme en distance au foyer est celle qu'ils destinent à l'alerte, quand on ne
connaît d'un séisme que sa magnitude et son foyer : c'est exactement ce que le
flux sismique donne à la veille, et ce qu'un scénario pose.

- **Un foyer plus haut que 5 km est compté à 5 km.** Sous la magnitude 5,
  l'équation extrapolée s'emballe près du foyer : un séisme de magnitude 4
  annoncé en surface y lirait 8,7. La veille reçoit de tels séismes.
- **Une intensité se lit en degrés entiers.** Le degré VI va de 5,5 à 6,5. Les
  seuils de la vigilance deviennent 3,5, 5,5 et 7,5 : les degrés IV (largement
  ressenti), VI (premiers dégâts) et VIII (dégâts lourds).
- **Une seule distance.** Le poste mesure comme le serveur, sur la sphère, et
  l'intensité se calcule sur la distance exacte : arrondie au kilomètre avant
  le calcul, elle faisait lire 5,7 à Marrakech dans la liste des provinces et
  5,8 partout ailleurs.
- **Au-delà de 300 km, l'écran dit « plus de 300 km »**, dans la veille comme
  dans le simulateur : l'équation n'y a pas été mesurée.
- L'équation donne une intensité sur une échelle à douze degrés. L'écran la lit
  sur l'échelle macrosismique européenne (EMS-98), que le registre emploie
  déjà : les deux sont tenues pour équivalentes dans la plage utile, des degrés
  IV à VIII.

### Le simulateur

- **L'hypothèse** : un épicentre, une magnitude de 5 à 7,9, un foyer de 5 à
  200 km, de jour ou de nuit. L'heure ne change pas le calcul : elle dit où
  sont les gens, et c'est le bilan posé sur la fiche qui en tient compte.
- **Pas de bouton « Lancer ».** Le calcul est immédiat : le résultat suit les
  réglages, et la carte avec lui.
- **Ce qu'on lit**, dans l'ordre : l'intensité à l'épicentre avec l'écart
  attendu, jusqu'où vont les dégâts (degré VI), les dégâts lourds (VIII) et le
  ressenti (IV) ; les zones degré par degré, chacune avec ce qu'elle veut dire
  pour les gens et le bâti ; les provinces, mesurées au chef-lieu ; ce que la
  zone des dégâts contient d'hôpitaux, d'unités et d'abris.
- **Sur la carte**, un cercle par degré, son chiffre romain écrit dessus : la
  teinte ne dit jamais seule. Le séisme simulé ne se voit que sur son écran.
- **« Rejouer Al Haouz (2023) »** pose le séisme du 8 septembre 2023 tel qu'il
  a été publié : l'opérateur voit ce que l'équation en retrouve.
- Dans ces bornes, l'équation ne dépasse pas le degré VIII (8,3 pour une
  magnitude 7,9 à 5 km) : l'écran ne propose pas de degré IX.

### Dans le registre

- Le modèle s'appelle `allen-2012` ; `bakun-wentworth` reste lisible, dit
  « ancien modèle ». Une fiche ancienne hors des nouvelles bornes y est ramenée
  à la relecture, faute de quoi le registre l'écarterait.
- Le résultat garde des chiffres nommés (intensité à l'épicentre, rayons des
  degrés VI, VII et VIII, provinces où il est ressenti, provinces où des dégâts
  sont attendus), les provinces avec leur intensité, les hôpitaux de la zone
  des dégâts, et le contour des zones du degré V au plus fort.
- **La population exposée reste vide** : la station n'a pas de carte de la
  population, et un chiffre serait inventé.
- La boucle va dans les deux sens, comme pour le tsunami, le feu et la crue :
  « Calculer sur la carte » depuis la fiche joue son hypothèse verrouillée ;
  un séisme joué librement devient un scénario par « Inscrire au registre ».
- La fiche de démonstration du séisme est alignée sur la publication (magnitude
  6,8, foyer à 19 km, 31,073° N, 8,407° O) et porte le résultat du modèle. Un
  essai vérifie que chaque fiche de démonstration obéit aux règles du registre.

### De la veille au simulateur

La fiche d'un séisme suivi (Sismologie) offre « Simuler ce séisme » quand sa
magnitude est dans les bornes : le simulateur s'ouvre sur son épicentre, sa
magnitude et sa profondeur. On y essaie d'autres hypothèses, et on en tire un
scénario. Hors des bornes, le pont n'est pas offert : ramener la magnitude
dedans jouerait un autre séisme.

### Ce qu'un compte civil lit du registre

Le registre passe désormais par le lecteur des moyens de l'ADR 0041. Pour un
compte civil :

- ce qu'un calcul dit avoir atteint ne montre que les hôpitaux, unités et abris
  qu'il voit ; un moyen se juge sur sa fiche, et sur son nom quand il n'en a
  plus ;
- un nom de moyen militaire resté dans un texte (nom du scénario, note, leçon)
  est remplacé, comme dans le reste de la station ;
- l'épreuve des moyens ne compte que les moyens qu'il voit.

Pour la même raison, le nombre d'hôpitaux de la zone des dégâts n'est pas
enregistré : un total gardé dans la fiche contredirait la liste d'un compte
civil. Les hôpitaux se lisent un par un.

### Ce que la mise au point a corrigé au passage

- **Un lieu porte l'identifiant de sa fiche.** Le feu, la crue et le séisme
  partagent une seule liste des lieux de la station ; le nom y dit la ville
  quand il ne la dit pas déjà (« Hôpital Mohammed V, Taroudant »).
- **Un clic pose le point, même sur un repère.** Tant qu'un modèle attend son
  point (départ de feu, source d'une crue, épicentre), les repères de la carte
  laissent passer le clic. Viser une ville ouvrait la fiche de l'unité posée
  dessus.
- **Ajouter un modèle ne demande plus de toucher à la carte** : un modèle qui
  attend un point le dit au magasin, la carte lui remet le clic.

## Ce qui a été vérifié

**Le séisme d'Al Haouz du 8 septembre 2023** (USGS : magnitude 6,8, foyer à
19 km), contre les intensités publiées ville par ville dans le bilan PAGER de
l'USGS, relevées dans l'article que Wikipédia consacre au séisme :

| Ville | Distance | Publié | Allen, Wald et Worden | Bakun et Wentworth |
|---|---|---|---|---|
| Marrakech | 74 km | VI | 5,7 (VI) | 6,6 (VII) |
| Taroudant | 81 km | VI | 5,6 (VI) | 6,5 (VI) |
| Ouarzazate | 144 km | VI | 4,9 (V) | 5,2 (V) |
| Agadir | 135 km | V | 5,0 (V) | 5,3 (V) |
| Safi | 158 km | V | 4,8 (V) | 4,9 (V) |
| Beni Mellal | 240 km | V | 4,2 (IV) | 3,2 (III) |
| Casablanca | 288 km | IV | 4,0 (IV) | 2,2 (II) |

La nouvelle équation retrouve le degré publié dans cinq villes sur sept et s'en
écarte d'un degré dans les deux autres. L'ancienne le retrouvait dans trois et
tombait deux degrés trop bas à Beni Mellal et à Casablanca. À l'épicentre, la
nouvelle donne 7,4 (degré VII) alors que le degré IX a été atteint : c'est sa
limite près de la faille.

- Les constantes ont été relues dans le code d'OpenQuake (`allen_2012_ipe`).
- Les deux suites d'essais attendent les mêmes valeurs (5,7 à 74 km pour
  6,8 à 19 km ; 6,5 à l'épicentre pour 5,8 à 15 km ; 5,5 à 300 km pour 7,9 à
  20 km ; 3,7 à 50 km pour 5 à 10 km), les mêmes écarts sur Al Haouz, et la même
  intensité à Marrakech (5,8 à 73 km du chef-lieu).
- À l'écran : séisme libre posé par un clic, réglages, Al Haouz rejoué,
  effacement ; boucle complète avec la fiche SIM-001 ; séisme libre inscrit au
  registre avec son résultat ; de la fiche d'un séisme suivi au simulateur ;
  Sismologie avec un flux de remplacement (le flux réel n'est pas joignable
  depuis l'atelier) ; français, anglais, arabe, téléphone ; construction de
  production sous la politique de sécurité du contenu.
- Le balayage de confidentialité (`means-privacy.authz.spec.ts`) a trouvé la
  fuite du registre dès que la fiche de démonstration a nommé un hôpital
  militaire ; il passe, et un essai du registre la couvre de bout en bout
  (résultat, texte, épreuve).

## Limites, dites à l'écran

- **Une médiane pour un sol moyen.** Ce qu'on observe s'en écarte d'un degré
  environ. Ni le sol de chaque quartier, ni la qualité du bâti n'y entrent.
- **Un foyer réduit à un point.** Un grand séisme rompt une faille de dizaines
  de kilomètres : près d'elle, l'équation reste en dessous de ce qui est
  observé, et les zones réelles ne sont pas des cercles.
- **Les provinces sont mesurées au chef-lieu** : une commune plus proche de
  l'épicentre est plus secouée que lui.
- **Ni dégâts ni victimes.** Les estimer demande la population et la fragilité
  du bâti, que la station n'a pas : le bilan d'un scénario se pose.
- **Dans la veille**, un séisme de magnitude inférieure à 5 et un lieu à plus
  de 300 km sortent du domaine où l'équation a été ajustée : elle y extrapole.
- **Un résultat est enregistré avec les moyens que voit son auteur** : calculé
  par un compte civil, il ne liste pas les hôpitaux militaires.
- Nous n'avons pas trouvé d'équation d'intensité ajustée sur les séismes du
  Maroc ; la recherche n'a pas été exhaustive.

## Conséquences

- Pour un même séisme, la veille change de lecture : plus attentive au loin
  (Casablanca lisait II pour Al Haouz, elle lit IV), moins près de l'épicentre
  (Marrakech lisait VII, elle lit VI), et sensible à la profondeur.
- Les textes de Sismologie nomment les degrés (« degré IV : largement
  ressenti ») au lieu de valeurs (« 4 : ressenti par tous »).
- L'épreuve des moyens d'un compte civil compte moins qu'avant : elle ne compte
  plus la capacité militaire.
- Restent dans l'ancien espace de travail le panache chimique et le trafic
  aérien (ADR suivant).

## Alternatives écartées

- **Garder Bakun et Wentworth partout.** Elle ignore la profondeur que le
  registre exige, et retrouve moins bien le seul séisme récent que nous avons
  pu confronter.
- **Deux équations**, l'ancienne dans la veille et la nouvelle dans le
  simulateur : le même séisme aurait eu deux intensités selon l'écran.
- **La forme en distance à la rupture** de la même publication : elle demande
  la géométrie de la faille, que ni le flux sismique ni un scénario ne donnent.
- **Passer par l'accélération du sol** (équation de mouvement du sol, puis
  conversion en intensité, avec le sol de chaque site) : c'est la méthode des
  cartes de secousses, mais elle demande une carte des sols que la station n'a
  pas.
- **Chiffrer les dégâts ou les victimes** : sans population ni bâti, le chiffre
  serait inventé, ce que l'ADR 0100 interdit.
- **Garder le nombre d'hôpitaux touchés dans la fiche et le recalculer pour
  chaque lecteur** : le serveur devrait rejouer le modèle à chaque lecture ;
  la liste, filtrée, dit la même chose.

## Sources

- T. I. Allen, D. J. Wald et C. B. Worden, 2012, *Intensity attenuation for
  active crustal regions*, Journal of Seismology 16, 409-433,
  doi:10.1007/s10950-012-9278-7.
- OpenQuake Engine, `allen_2012_ipe` : les constantes de la forme en distance
  au foyer.
- USGS, séisme M 6,8 d'Al Haouz (Maroc), 8 septembre 2023 : magnitude, foyer,
  intensités du bilan PAGER.
- G. Grünthal (dir.), 1998, *European Macroseismic Scale 1998 (EMS-98)* : ce
  que chaque degré veut dire.
