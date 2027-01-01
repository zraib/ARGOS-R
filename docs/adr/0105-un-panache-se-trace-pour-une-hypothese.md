# ADR 0105 — Un panache se trace pour une hypothèse comme pour un incident

**Statut** : accepté. Prolonge l'ADR 0005 (le moteur de gabarits ATP-45 et
ERG 2024) ; remplace, dans l'ADR 0100, l'hypothèse du panache et ce que sa
fiche enregistre. Prolonge les ADR 0041 (un compte civil ne voit rien des
moyens militaires), 0101 (l'espace de modélisation) et 0102 (un résultat ne
s'enregistre que sous l'hypothèse qui l'a produit). Complété par l'ADR 0109 (la
fiche d'une substance mène au panache, et le panache à la fiche).

## Contexte

Le panache était le dernier aléa du registre des scénarios dont la fiche ne
pouvait pas se calculer, et le dernier écran de la section resté sur l'ancien
espace de travail de la carte :

- **le moteur ne traçait que pour un incident.** `GET /nrbc/plume/:incidentId`
  lit la substance déclarée sur l'incident et le vent de la prévision. Un
  scénario n'a pas d'incident : rien ne traçait son rejet ;
- **la fiche demandait ce que rien ne lit.** L'hypothèse d'un panache portait
  une masse en kilogrammes et un mode de rejet, instantané ou continu. Ni
  l'ATP-45 ni l'ERG ne lisent l'un ou l'autre : le premier ne lit que le vent,
  le second une substance, une ampleur (petit ou grand déversement) et le jour
  ou la nuit. La substance s'écrivait en texte libre, sans lien avec le
  catalogue ;
- **la fiche de démonstration portait des chiffres posés à la main** sous le
  nom de l'ATP-45 : 47 500 personnes exposées, une ville à 12 minutes, un
  hôpital désigné par un identifiant qui n'existe pas ;
- **l'écran était l'ancien espace de travail**, avec son rail d'outils et son
  arbre de couches, que la carte opérationnelle a remplacés (ADR 0087). Le
  trafic aérien y vivait aussi.

## Décision

**Le serveur trace un panache pour un incident ou pour une hypothèse, avec le
même moteur. L'hypothèse d'un scénario demande ce que les gabarits lisent, et
la fiche enregistre le résultat du référentiel qu'on retient.**

### Une route pour l'hypothèse

`GET /nrbc/plume` (droit `nrbc:view`) prend un point (`ll`), un vent
(`windKmh` de 0 à 200, `windFromDeg` de 0 à 359), et au choix une ampleur
(`spill`, grand par défaut : l'hypothèse prudente), la nuit (`night`), une
fiche du catalogue (`substanceId`) et les référentiels voulus (`models`). Elle
rend la même réponse que la route d'un incident, avec `incidentId` nul et
`wind.time` nul : rien n'est lu d'une prévision, le vent est celui qu'on
donne. Le calcul ne garde rien.

Les deux routes passent par la même fonction du service : un gabarit corrigé
l'est pour les deux. Sans substance, ou pour une substance dont le catalogue
n'a pas la ligne de l'ERG, seul l'ATP-45 se trace ; aucun périmètre n'est
inventé pour avoir quelque chose à montrer (règle de l'ADR 0005).

### Ce que l'hypothèse demande

| Paramètre | Lu par | Valeurs |
|---|---|---|
| `spill` | ERG | `small` ou `large`. Le guide sépare les deux à 208 litres, un fût |
| `windKmh`, `windFromDeg` | ATP-45 et ERG | 0 à 200 km/h ; 0 à 359° |
| `night` | ERG | de nuit, l'air est stable : la table porte la protection plus loin |
| `substanceId` | ERG | une fiche du catalogue ; facultatif |
| `substanceName` | personne | le nom lu en posant l'hypothèse, gardé pour qui n'a pas le catalogue |

La masse et le mode de rejet quittent l'hypothèse. Une fiche écrite avant se
relit : 200 kg ou moins devient un petit déversement, au-delà un grand. Sans
cette conversion le registre l'aurait écartée à la relecture, comme toute
fiche dont l'hypothèse ne passe plus ses règles.

### Le référentiel retenu

Les deux référentiels se tracent ensemble. L'un est **retenu** : rempli sur la
carte, lu dans le panneau, enregistré sur la fiche. L'autre reste en tireté,
pour comparaison.

- Par défaut, l'ERG quand la substance a ses distances : il parle d'elle,
  l'ATP-45 de toute substance.
- L'opérateur peut retenir l'ATP-45. Sans distances de l'ERG, il est seul.

### Dans le registre

Le résultat porte le modèle retenu, `erg` ou `atp45` ; les deux sont des
modèles en vigueur du panache.

| Modèle | Chiffres | Contours |
|---|---|---|
| `erg` | `isolate_m` (m), `protect_km` (km) | `danger`, `protection` |
| `atp45`, vent de plus de 10 km/h | `danger_km`, `hazard_km`, `half_angle` (30°) | `danger`, `protection` |
| `atp45`, vent de 10 km/h ou moins | `danger_km`, `hazard_km` | `danger`, `vigilance` |

Sous 10 km/h, le moteur trace en plus une nappe d'axe qui dit la direction la
plus probable. Ce n'est pas un périmètre à poser : elle ne s'enregistre pas et
ne désigne aucun lieu.

**Les lieux atteints** sont les hôpitaux, unités, abris et villes de la
station que contiennent les périmètres du référentiel retenu, chacun avec sa
distance au point du rejet et un délai : zéro dans la zone d'isolement, tenue
pour atteinte d'emblée ; la distance divisée par la vitesse du vent sous le
vent ; aucun en vigilance, où le vent ne désigne pas de direction. Un lieu pris
dans deux zones compte dans la plus sévère. Les moyens sont nommés un par un,
jamais comptés : le registre ne montre à chaque compte que ceux qu'il voit
(ADR 0041, appliqué au registre par l'ADR 0104).

**Pas de population exposée.** Un gabarit dit où isoler et où protéger ; il ne
dit ni la concentration du nuage ni le nombre de personnes touchées. Le bilan
reste celui que l'auteur du scénario pose.

### L'écran

`/simulation/nrbc` prend l'espace de modélisation des autres aléas (ADR 0101).
Le panneau trace **une hypothèse** ou **un incident en cours** ; le second
choix n'est offert que si le compte suit un incident chimique.

- Le point du rejet se pose d'un clic sur la carte ou par ses coordonnées. Le
  calcul repart à chaque réglage ; la carte se recadre quand le panache sort de
  ce qu'elle montrait, et seulement alors.
- Depuis une fiche (« Calculer sur la carte », `?scenario=SIM-…`), les réglages
  sont ceux de la fiche et ne se changent pas : le résultat s'enregistre
  dessus. Depuis une hypothèse libre, « Inscrire au registre » crée la fiche
  avec son résultat.
- Le panache d'une hypothèse ne se trace que sur cet écran. Il est retiré en le
  quittant : la carte opérationnelle ne montre jamais un rejet supposé.
- Le mode « incident en cours » reprend tel quel ce que l'ancien panneau
  offrait : échéances de la prévision, lecture animée, enveloppe prudente.

### Le trafic aérien, et la fin de l'ancien espace de travail

Le suivi aérien prend le même habillage, sans la marque « Simulation » : rien
n'y est simulé, seule la position entre deux contacts est extrapolée, et la
note de la carte le dit. Les deux écrans masquent le menu latéral à
l'ouverture, comme les autres simulateurs.

L'ancien espace de travail n'a plus d'écran : lui, son arbre de couches, son
rail d'outils et l'ancien panneau NRBC sont supprimés, avec les textes qu'ils
étaient seuls à lire.

### La fiche de démonstration

La fuite d'ammoniac de Mohammédia part maintenant d'un point à un kilomètre au
nord-ouest du centre, que le vent de nord-ouest de l'hypothèse met sous le
nuage. Son résultat est celui que le simulateur enregistre : le jeu de
démonstration appelle le moteur pour tracer ses contours, et une suite
d'essais vérifie ses chiffres (305 m, 1,61 km).

## Ce qui n'a pas été retenu

- **Un modèle de dispersion gaussien.** Il demande un terme source (débit,
  durée), une classe de stabilité, une rugosité ; il rend des concentrations,
  qui se lisent comme des mesures. L'ADR 0005 l'a laissé derrière le port du
  moteur, non engagé ; il le reste. Les gabarits sont ce que la doctrine pose
  dans la première heure.
- **Tracer dans le navigateur.** Il aurait fallu un second moteur à tenir
  d'accord avec le premier. Un gabarit se calcule en quelques millisecondes :
  l'appel au serveur ne se sent pas.
- **Garder la masse et le mode de rejet.** Rien ne les lit. Une fiche qui les
  demande laisse croire que le résultat en dépend.
- **Enregistrer les deux référentiels.** Une fiche nomme un modèle ; des
  chiffres de deux référentiels sous un seul nom se mélangeraient. Rejouer la
  fiche en retenant l'autre l'enregistre à sa place, et le journal de la fiche
  garde la trace des deux calculs.

## Limites

Le panneau dit les trois premières sous « Méthode et limites » et sous la liste des lieux.

- Un gabarit est un périmètre de précaution, pas une dispersion : ni relief,
  ni bâtiments, ni concentration.
- Le vent est uniforme et constant. Le délai d'un lieu est un ordre de
  grandeur, pas une heure d'arrivée.
- Le jour ou la nuit est un choix de l'hypothèse, pas une heure calculée.
- Un lieu est un point : une ville est son centre.
- Les distances de l'ERG valent pour les substances dont le catalogue porte la
  ligne ; pour les autres, seul l'ATP-45 se trace.

## Vérifié

- Serveur : règles de l'hypothèse et relecture des anciennes fiches
  (`scenarios.spec.ts`), route de l'hypothèse pour l'ammoniac de jour, de nuit,
  en petit déversement, sans substance, par vent faible, avec ses refus en
  français et en anglais (`plume-hypothesis.spec.ts`), fiche de démonstration
  (`demo-scenarios.spec.ts`).
- Écran : lecture des zones, lieux atteints, résultat enregistré, boucle avec
  une fiche (`leak.test.ts`).
- À l'écran : hypothèse libre posée d'un clic, ammoniac et chlore, jour et
  nuit, vent faible, changement de référentiel, inscription d'un scénario,
  boucle avec la fiche de démonstration dans les deux sens, incident en cours,
  trafic aérien ; en français, en anglais, en arabe et au téléphone ; compte
  civil et compte militaire.
