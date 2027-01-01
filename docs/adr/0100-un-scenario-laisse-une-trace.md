# ADR 0100 — Un scénario laisse une trace

**Statut** : accepté. Fonde la refonte de la section Simulation ; prolonge les
ADR 0005 (panache), 0010 (crues), 0011 (feux), 0060 (exercice) et 0086 (une
seule vigilance). Le modèle du séisme et les bornes de son hypothèse sont
remplacés par l'ADR 0104, qui applique aussi au registre la règle des moyens
militaires (ADR 0041). L'hypothèse du panache (masse, mode de rejet) et ce
que sa fiche enregistre sont remplacés par l'ADR 0105. Le retrait de l'écran
« Et si », décidé ici, est fait par l'ADR 0107, qui pose aussi l'épreuve des
moyens hors de toute fiche. L'exercice qui part d'un scénario, annoncé ici,
est fait par l'ADR 0108.

## Contexte

La section Simulation offrait quatre simulateurs posés sur la carte
opérationnelle, un écran « Et si » et une bibliothèque de substances. On y
jouait un panache, un feu, une crue ; on lisait des distances et des heures
d'arrivée ; puis on fermait l'onglet et **il n'en restait rien**. Aucun
enregistrement, aucun chiffre à montrer, aucun manque relevé, aucun plan écrit
derrière. La plateforme tenait un registre pour tout — opérations, plans, abris,
corps — sauf pour ce qu'elle avait simulé.

L'écran « Et si » faisait pire : il notait un incident réel sur cent à partir de
sept poids choisis à la main, et en tirait une probabilité d'aggravation par une
sigmoïde. L'ADR 0086 a retiré exactement ces chiffres-là partout ailleurs ; ils
survivaient ici.

Le suivi aérien, enfin, n'était pas une simulation : c'est la liste des aéronefs
engagés sur un feu et leurs positions réelles, donc un moyen.

## Décision

**Un scénario est une fiche tenue par le serveur** (`SIM-014`), au même titre
qu'un plan. Elle porte :

1. **Ce qu'on suppose** — l'aléa (séisme, panache, feu, crue), le lieu (province
   et point), les paramètres du modèle, et **le bilan posé par son auteur** ;
2. **Ce que le modèle en dit** — zones, points atteints avec leur heure,
   population exposée, chiffres, chacun avec le modèle qui le produit ;
3. **Ce qui manquerait** — le bilan posé confronté aux moyens du moment ;
4. **Ce qu'on en retient** — la leçon écrite, et ce qu'elle a fait écrire.

Son cycle dit où en est le travail : **brouillon** (on pose l'hypothèse) →
**calculé** (un résultat est enregistré) → **exploité** (la leçon est écrite) →
**archivé**. Un scénario sans résultat ne s'exploite pas ; un scénario archivé ne
compte plus dans ce qui a été joué.

**Un bilan ne se calcule pas, il se pose.** Le modèle dit ce qui se mesure : la
distance, l'heure d'arrivée, l'intensité au chef-lieu, la population exposée. Il
ne dit pas combien de blessés : aucun modèle publié ne donne ce chiffre pour une
province marocaine, et une note sur cent en donnerait l'illusion. L'auteur du
scénario écrit l'hypothèse de bilan — blessés, urgences absolues, morts,
personnes à héberger — et l'écran montre à côté ce que le modèle, lui, a mesuré.
C'est ce que fait un officier qui monte un exercice.

**Chaque chiffre nomme son modèle.** Panache : ATP-45 ou ERG (ADR 0005). Séisme :
intensité de Bakun et Wentworth, comme la veille (ADR 0083). Feu : front calculé
sur le relief (ADR 0011). Crue : ruissellement sur le relief (ADR 0010).

**Le relief se charge au poste ; le scénario garde ses chiffres.** Le front d'un
feu et la lame d'une crue se calculent sur les tuiles d'altitude, que seul le
poste charge. Le serveur garde l'hypothèse et le résultat enregistré : tout poste
rejoue le même scénario et retrouve les mêmes chiffres, et un poste sans source
d'altitude lit quand même ceux de la fiche. Le panache et le séisme, eux, se
calculent sur le serveur.

**Les droits** : une fonctionnalité `scenarios` dans la matrice. Lisent ceux qui
commandent et leurs collaborateurs civils ; écrivent ceux qui préparent la
décision — la Cellule planification et la Cellule opérations du PC FAR, le
Secrétariat Général, la Cellule technique du PC opérationnel, le COIA,
l'état-major général et l'administration. Supprimer reste au seul Super
Administrateur. Un compte de région ne joue que sa région.

Routes : `GET /scenarios`, `POST /scenarios`, `PATCH /scenarios/:id`,
`POST /scenarios/:id/result`, `POST /scenarios/:id/lesson`,
`POST /scenarios/:id/status`, `DELETE /scenarios/:id`.

## Les écrans

- **Accueil de Simulation** : un tableau de bord. Ce qui a été joué face à ce qui
  s'annonce (ADR 0083) et à ce qui est planifié (ADR 0084) : la matrice aléas ×
  régions, les cases jamais jouées en tête ; les scénarios en cours, les leçons
  qui n'ont encore rien fait écrire, les derniers exercices.
- **Scénarios** : le registre et la fiche de chacun, avec son hypothèse, son
  résultat, son épreuve des moyens et sa leçon.
- **Modélisation** : un seul espace de travail, une carte et quatre modèles. On y
  arrive d'un scénario pour le calculer, ou à vide pour essayer.
- **Substances dangereuses** : le référentiel, d'où part un panache (fait par
  l'ADR 0109 : la fiche mène au simulateur, et le simulateur à la fiche).
- **Exercices** : le mode exercice (ADR 0060), qui peut partir d'un scénario.

## Conséquences

- Le suivi aérien quitte Simulation pour Capacité : c'est un moyen, pas une
  hypothèse. Son ancienne adresse y mène.
- L'écran « Et si » et son moteur de notes disparaissent. Ce qu'il promettait —
  « que se passe-t-il si c'est pire ? » — est tenu par l'épreuve des moyens, qui
  ne note rien et ne compare que des quantités.
- Un scénario n'est pas un incident : il n'entre ni dans la situation nationale,
  ni dans les bilans, ni dans le retour d'expérience. Il n'engage aucune unité.
- Une station neuve n'a aucun scénario : la matrice de l'accueil est alors
  entièrement vide, et le dit.
- Un exercice part d'un scénario sans le consommer : le scénario peut resservir.

## Alternatives écartées

- **Laisser le calcul au poste sans rien garder** : c'est l'état d'avant. Une
  simulation qui ne laisse pas de trace ne sert qu'à celui qui l'a regardée.
- **Calculer le front du feu et la crue sur le serveur** : il faudrait y décoder
  les tuiles d'altitude, donc une dépendance nouvelle, pour un calcul qu'un seul
  poste regarde à la fois.
- **Déduire le bilan de la population exposée** : il faudrait un taux par
  intensité, que rien ne publie pour le bâti marocain. Un chiffre inventé dans
  une fiche vaut pire que pas de chiffre.
- **Un scénario rattaché à une opération réelle** : une hypothèse jouée sur une
  opération en cours finirait lue comme une prévision. L'épreuve des moyens, elle,
  se fait sur une opération ouverte, et ne modifie rien.
