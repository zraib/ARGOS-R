# ADR 0083 — La vigilance se mesure, et elle dit ce qui manque

**Statut** : accepté ; l'équation d'intensité du séisme (Bakun et Wentworth) et
ses seuils (4, 6 et 7,5) sont remplacés par l'ADR 0104, le reste tient

## Contexte

La section Anticipation montrait trois écrans qui ne s'accordaient pas. La Veille
listait des séismes et un fil d'événements ; la Sismologie listait les mêmes
séismes ; la Prédiction affichait des « risques » sortis de constantes écrites à
la main, sans source. Rien ne disait quelle région était menacée, par quoi, quel
jour, ni si elle avait un plan, une unité prête ou un abri. La prévision météo
n'était lue que pour un point choisi sur la carte.

## Décision

**Un seul tableau, tenu par le serveur** (`modules/anticipation`). Il compare sept
aléas (séisme, crue, pluie, vent, froid et neige, chaleur, feu de forêt) à des
seuils, pour chacune des 75 provinces et sur sept jours, et rend quatre niveaux :
vert, jaune, orange, rouge. Une région prend le niveau de sa province la plus
exposée. Tous les écrans lisent ce tableau ; aucun ne réécrit un seuil.

**Chaque seuil a une source.**

| Mesure | Jaune | Orange | Rouge | D'où il vient |
| --- | --- | --- | --- | --- |
| Pluie en 24 h (mm) | 30 | 50 | 90 | bulletins de la Direction Générale de la Météorologie : orange 60 à 90, rouge 90 à 110 ; l'orange de la station commence plus tôt |
| Rafale (km/h) | 70 | 85 | 100 | bulletins DGM : orange 85 à 100, rouge 100 à 120 |
| Neige en 24 h (cm) | 5 | 20 | 35 | bulletins DGM : orange 20 à 35, rouge 35 à 60 |
| Maximum (°C) | 38 | 42 | 46 | bulletins DGM : orange 38 à 45 ; choix de la station dans cette plage |
| Minimum (°C) | 0 | −5 | −10 | choix de la station |
| Débit d'un oued | propre à chaque point | | | ses propres débits passés (ADR 0010) |
| Intensité d'un séisme | 4 | 6 | 7,5 | échelle de Mercalli : ressenti par tous, premiers dégâts, dégâts sérieux |
| Feu de forêt (conditions sur 6) | 3 | 4 | 6 | règle des trois trente : 30 °C, 30 % d'humidité, 30 km/h |

**Un séisme se lit par ses effets.** L'intensité au chef-lieu suit Bakun et
Wentworth (1997) : `1,68 × M − 3,29 − 0,0206 × km`. Les répliques suivent
Reasenberg et Jones (1989), paramètres génériques, comptées à partir de
maintenant. Un séisme pèse 72 heures sur la vigilance ; il ne se prévoit pas.

**La vigilance est confrontée aux moyens.** Pour chaque région en orange ou en
rouge, la station dit ce qui manque : pas de plan en vigueur pour l'aléa, un plan
prêt et pas déclenché, aucune unité prête, moins de 15 % de lits libres, aucune
place d'abri. Chaque manque mène à l'écran où il se comble.

**La vigie passe toutes les vingt minutes**, écran ouvert ou non. Un niveau qui
monte en orange ou en rouge prévient ceux qui décident du niveau national et ceux
qui commandent la région, une seule fois par épisode. Les deux cents derniers
changements sont gardés.

**Une capacité se projette à son propre rythme** : lits, réanimation, abris et
morgues, sur les relevés des douze dernières heures, les plus récents pesant le
plus. Aucun afflux supposé n'est ajouté.

**Inconnu n'est pas vert.** Une valeur absente s'affiche « sans donnée ». Une
source muette laisse la dernière lecture et le dit ; jamais lue, elle rend la
vigilance inconnue, et aucun écran n'écrit alors « rien à préparer ».

Les routes : `GET /anticipation/watch`, `forecast`, `projections`, `quakes` et
`quakes/:id`, sous `seismic:view`. Les moyens et les plans n'y figurent que pour
un compte qui lit ces registres.

## Les écrans

- **Veille** : le schéma « de la mesure à la décision » (sources, niveau, manques,
  niveau national, plans), la carte de vigilance par province, la liste « À
  traiter », la matrice régions et aléas, le calendrier, les aléas face aux plans,
  ce qui a changé, les séismes et les capacités à 24 heures.
- **Prévisions** : une région à la fois, ouverte sur celle du compte s'il en a
  une, sinon sur la plus exposée ; ses aléas jour par jour, ses moyens, la météo
  de ses provinces et ses oueds devant leurs seuils.
- **Sismologie** : les séismes du pays et la fiche de chacun (chefs-lieux touchés,
  hôpitaux, abris et unités à vérifier, répliques, opérations et plans) ; le monde
  dans sa propre vue.

## Conséquences

- La station a besoin d'un accès à Open-Meteo et au CSEM. Sans lui, `HAZARD_WATCH=off`
  met la vigie au repos.
- La météo lue est enregistrée : un redémarrage sans réseau garde la dernière
  prévision. Les débits et les séismes, eux, sont relus au redémarrage.
- La vigilance de la station n'est pas celle de la DGM. Elle ne remplace pas ses
  bulletins ; elle dit quoi préparer, et où, avant qu'ils ne tombent.
- Une province est jugée à son chef-lieu : un orage local entre deux chefs-lieux
  peut passer à côté.

## Alternatives écartées

- **Relever le niveau national tout seul** : c'est une décision du COIA, de
  l'État-major ou de l'Intérieur. Le schéma dit seulement que le niveau est en
  retard sur la vigilance.
- **Demander les niveaux à un modèle de langage** : un niveau doit se refaire à la
  main à partir d'une mesure et d'un seuil.
- **Calculer dans le navigateur** : chaque poste aurait interrogé les sources, et
  personne n'aurait été prévenu écran fermé.

## Sources

- Bulletins de la DGM : pluie et rafales (médias24, 8 février 2024), neige
  (médias24, 7 mars 2025), chaleur (SNRTnews, article 47473).
- W. H. Bakun et C. M. Wentworth, 1997, *Estimating earthquake location and
  magnitude from seismic intensity data*.
- P. A. Reasenberg et L. M. Jones, 1989, *Earthquake hazard after a mainshock in
  California* ; paramètres repris dans USGS Open-File Report 96-266.
- Population des régions : RGPH 2024 (HCP).
