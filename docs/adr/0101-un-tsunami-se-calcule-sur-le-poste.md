# ADR 0101 — Un tsunami se calcule sur le poste

**Statut** : accepté. Prolonge l'ADR 0100 (un scénario laisse une trace) ;
s'appuie sur les ADR 0006 (rien ne part vers un tiers), 0010 et 0011 (crues et
feux calculés au poste), 0087 (la carte se lit comme un plan).

## Contexte

Le registre des scénarios connaissait quatre aléas : séisme, panache, feu, crue.
Il manquait celui qui menace le plus de monde d'un seul coup sur la côte
atlantique : le tsunami. Le précédent existe — le séisme de Lisbonne de 1755 a
ravagé le littoral de Tanger à Agadir — et les failles capables de le refaire
sont connues et publiées. Rien dans la plateforme ne permettait de dire à quelle
heure la mer arriverait devant Casablanca, ni à quelle hauteur.

Un tsunami ne se lit pas comme un feu : il traverse un océan, il faut donc des
fonds marins sur des centaines de kilomètres, et un calcul de propagation qu'on
ne remplace pas par une règle de pouce. Et la station doit pouvoir le jouer sans
réseau extérieur.

## Décision

**Le tsunami est le cinquième aléa du registre**, et il se calcule sur le poste,
sur des fonds marins embarqués avec l'application.

### La source : une faille connue, ou un séisme libre

- **Cinq failles du golfe de Cadix**, avec la géométrie publiée par Omira et al.
  (2009, *Nat. Hazards Earth Syst. Sci.* 9, 1327, table 1) : Fer à cheval
  (Mw 8,3), Marquês de Pombal (8,1), banc de Gorringe (8,1), banc de Portimão
  (8,0), prisme de Cadix (8,6). Ce sont les candidates au séisme de 1755.
- **Un séisme libre** : un épicentre en mer, une magnitude (6 à 9), un
  mécanisme, l'azimut, le pendage, la profondeur du haut de la faille. La
  longueur et la largeur de la rupture viennent des relations de Wells et
  Coppersmith (1994, *BSSA* 84, table 2A, tous mécanismes), le glissement de la
  définition du moment sismique (rigidité 3·10¹⁰ Pa, celle de l'article des
  failles).

Le modèle ne connaît que les séismes : ni glissement de terrain sous-marin, ni
effondrement d'un volcan.

### Le calcul, en trois temps

1. **La faille déforme le fond** : solution d'Okada (1985, *BSSA* 75, 1135) pour
   un plan rectangulaire dans un demi-espace élastique ; la surface de la mer
   prend cette forme, avec la contribution du déplacement horizontal là où le
   fond penche (Tanioka et Satake, 1996).
2. **Les heures d'arrivée** : le front avance à √(g·h). Un champ de temps de
   parcours depuis la zone soulevée (plus court chemin sur la grille, seize
   directions) donne tout de suite l'heure devant chaque ville et les lignes
   d'égale heure, avant que la vague ne soit calculée.
3. **La vague** : équations linéaires des ondes longues, grille décalée,
   saute-mouton en temps — le schéma de TUNAMI-N1 (Goto et al., 1997) et de
   COMCOT en mode linéaire (Liu et al., 1998), celui des codes de prévision au
   large. Bords du domaine ouverts ; la côte est un mur posé à dix mètres de
   fond.

**Les fonds marins sont embarqués** : une grille de 1 024 × 1 024 cellules
(environ deux kilomètres), de 22,5° O à 0° et de 41° N à 21,9° N — de Dakhla au
golfe de Cadix et à la mer d'Alboran —, tirée d'ETOPO1 (NOAA, domaine public).
Le fichier pèse 640 Ko (`public/data/bathymetrie-z6.bin.gz`) et se refait par
`scripts/bathymetrie.mjs`. La station le sert elle-même : le calcul ne demande
rien à un tiers, et tourne sans fond de carte.

**Le calcul tourne dans un fil à part** (`tsunami.worker.ts`). Quatre heures de
mer, ce sont 3 400 pas sur un million de cellules : sur le fil de l'écran, la
carte se figeait et le calcul durait des minutes. Dans son fil, il prend une
vingtaine de secondes et la carte reste fluide ; la vague se voit avancer
pendant qu'elle se calcule. Là où le navigateur ne donne pas de fil, le calcul
tourne sur place, par tranches. La politique de sécurité du contenu n'a pas eu à
changer (`worker-src 'self'`).

### Ce qu'on lit à la côte

- **La hauteur** devant chaque ville est la plus haute crête aux cellules du
  rivage (dix mètres de fond), médiane des cellules voisines ; là où la grille
  ne descend pas à dix mètres, la loi de Green (H·h^¼ constant) y mène la vague.
- **Le niveau** est celui du système d'alerte de l'Atlantique nord-est et de la
  Méditerranée (NEAMTWS ; Tinti et al., 2012, *NHESS* 12, 843) : information
  sous 0,2 m, avis de 0,2 à 0,5 m, alerte au-delà.
- Vingt-trois villes et ports du littoral marocain sont suivis, de Saïdia à
  Dakhla, nommés dans la langue de l'écran.

### Dans le registre

- **Le lieu d'un scénario de tsunami est la côte qu'on éprouve**, pas
  l'épicentre : c'est sa province et sa région qui mènent l'épreuve des moyens.
  La source est un paramètre du modèle.
- Une faille connue ne garde dans la fiche que son nom et la durée jouée ; un
  séisme libre s'y décrit en entier, épicentre compris. Le serveur refuse une
  fiche incomplète, dans la langue de l'écran (ADR 0079).
- **Le résultat enregistré** : l'heure et la hauteur devant le lieu du scénario
  quand une ville du littoral est à moins de quarante kilomètres, la première
  ville touchée, la plus haute vague, le nombre de villes en alerte et en avis,
  la magnitude et le soulèvement du fond ; puis les villes atteintes, chacune
  avec son heure et sa hauteur. **Ni victimes, ni population exposée** : ce
  modèle ne les dit pas, et le bilan reste posé par l'auteur (ADR 0100).
- La boucle se ferme dans les deux sens. De la fiche : « Calculer sur la
  carte » ouvre le simulateur sur l'hypothèse de la fiche, verrouillée, et le
  résultat s'enregistre dessus. Du simulateur : un calcul libre s'inscrit au
  registre avec son résultat, la ville la plus touchée proposée comme lieu.

### L'espace de modélisation

Le simulateur ouvre l'**espace de modélisation** (`SimWorkspace`) : la nouvelle
carte (ADR 0087) dans le même habillage que la carte opérationnelle — recherche,
pastilles de couches, barre d'outils en bas —, avec à gauche UN panneau, celui du
modèle. La carte dit en permanence que ce qu'elle montre est calculé, pas
observé. Le tsunami y entre le premier ; panache, feu et crue suivront, et
l'ancien espace (`MapWorkspace`) disparaîtra avec eux.

Sur la carte : la faille et le côté où elle affleure, la surface de la mer
(crête du jaune au rouge, creux en bleu, repos transparent ; un mètre a la même
couleur d'un calcul à l'autre), les lignes d'égale heure, le trait de côte teinté
au niveau du message, un point par ville.

## Ce qui a été vérifié

- Les temps de parcours depuis l'épicentre de la faille du Fer à cheval, face à
  ceux publiés par Omira et al. (2009, table 2) : Sagres 22 min (24 publiés),
  Casablanca 56 (48), Cadix 63 (69) — à un cinquième près, sur une maille de
  deux kilomètres.
- Le schéma : volume d'eau conservé dans un bassin fermé, vitesse √(g·h) sur
  fond plat, sortie de l'onde par les bords ouverts, loi de Green sur un fond
  qui remonte.
- La faille du Fer à cheval jouée en entier : la côte atlantique en alerte de
  Tanger à Essaouira, Casablanca atteinte en trois quarts d'heure à une heure,
  la Méditerranée plus tard et bien moins.
- À l'écran : la boucle dans les deux sens, en français, anglais, arabe et au
  téléphone ; la construction de production sous sa politique de sécurité.

## Limites, dites à l'écran

- **Ni inondation, ni port, ni baie, ni estuaire** : la maille de deux
  kilomètres ne les voit pas. La hauteur réelle peut s'écarter du simple au
  double de celle donnée au pied de la côte.
- **Pas de frottement** : la côte renvoie toute l'onde. Les premières vagues
  sont justes ; passé deux à trois heures, les hauteurs sont des majorants.
- **Pas de marée** : la hauteur est un écart au niveau du moment.
- La couverture s'arrête à 22,5° O et 41° N : une source au-delà (Açores,
  Canaries pour partie) n'est pas jouée, et l'écran le dit.

## Conséquences

- Le registre, la matrice de l'accueil et la fenêtre d'ajout comptent cinq
  aléas. Le tsunami n'a pas de vigilance en face (aucune source ne l'annonce) :
  sa colonne ne signale pas de manque.
- `MapCanvas` reçoit une ligne par besoin : les couches du tsunami, le clic qui
  pose l'épicentre, le curseur en croix. La carte opérationnelle signale qu'un
  tsunami simulé y est encore affiché, et l'efface d'un geste.
- Le contrat de l'API gagne les paramètres de la source ; `minutes` et `exposed`
  y sont désormais des nombres qui peuvent manquer, ce qu'ils étaient déjà.

## Alternatives écartées

- **Calculer sur le serveur** : un calcul de vingt secondes qu'un seul poste
  regarde, et qu'il faudrait diffuser image par image. Le poste le fait mieux.
- **Interroger un service de prévision** : aucun ne joue un séisme hypothétique
  à la demande, et la station ne doit dépendre de personne (ADR 0006).
- **Une base de scénarios précalculés** : c'est ce que font les centres d'alerte
  pour répondre en trois minutes. Ici on prépare, on ne prévient pas : pouvoir
  déplacer l'épicentre et changer la magnitude vaut plus que la vitesse.
- **Un modèle non linéaire avec inondation** : il lui faut un relief côtier à
  dix mètres près, que la plateforme n'a pas. Sans lui, il donnerait des
  distances d'inondation fausses avec l'air d'être précises.
- **Mener la vague jusqu'à un mètre de fond par la loi de Green** : le facteur
  double presque la hauteur et ne correspond plus à rien de mesuré.
