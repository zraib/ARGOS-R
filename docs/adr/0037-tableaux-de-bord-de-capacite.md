# ADR 0037 — Un tableau de bord par registre de Capacité, sur des relevés tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-28
- **Portée :** `apps/api` : module `capacity-history` (`GET
  /api/capacity/history`), contrat. `apps/web` : accueil de la section
  Capacité, écrans OPSnet, Hospinet, Abris, Morgues, Personnel, Moyens et
  équipements ; `components/dashboards/`, `components/charts/`,
  `lib/dashboards/`, `lib/charts/`, textes `tableaux`. Complète les ADR 0032,
  0033 et 0034.

## Contexte

Depuis l'ADR 0032, la section Capacité a six registres, et chacun a sa
console : on y cherche une unité, un hôpital, une personne, on y engage et on
y libère. L'accueil de la section, lui, était une liste de tuiles qui menaient
aux registres. On y lisait des totaux, pas une situation : quel maillon de la
prise en charge va céder, ce qui a changé depuis hier, où il reste de la
place, qui est parti sur quelle opération. Dans chaque registre, un onglet
« Analyse » empilait quelques graphiques à côté de la liste.

La demande est un vrai tableau de bord à l'accueil, puis un tableau propre à
chaque fonction, avec un onglet pour la fonction elle-même.

Il manquait aussi une donnée. Les registres disent l'état du moment ; rien ne
gardait celui d'hier. Une courbe d'occupation aurait dû être inventée.

## Décision

1. **Tableau de bord d'abord, fonction ensuite.** Les six registres ont les
   mêmes onglets de tête : « Tableau de bord » (ouvert par défaut), puis la
   fonction (« Réseau » pour OPSnet, Hospinet, Abris et Morgues ; « Recherche »
   pour Personnel et Moyens), puis ce qui existait déjà (engagements, registre
   des corps, catalogue, alertes, mouvements). Aucun geste n'a disparu. Le
   bandeau de chiffres reste au-dessus des onglets : il vaut pour tous.
2. **L'onglet est dans l'adresse** (`?vue=reseau`). Il se partage, survit au
   rechargement, et la fiche qu'on ferme ramène à l'onglet d'où l'on vient. Le
   tableau de bord est l'adresse nue.
3. **L'accueil raconte la chaîne de prise en charge.** Un schéma suit une
   victime : secourir, évacuer, soigner, accueillir. Chaque maillon dit ce qui
   reste et ce qui est pris ; le plus chargé est nommé. Dessous : l'évolution
   de l'occupation, les points à traiter classés par gravité (chacun mène au
   registre et à l'onglet où il se traite), le tableau des registres, la carte,
   la capacité libre par région, et le flux « qui est parti où ».
4. **Chaque registre répond à sa question.** Pas un gabarit rempli six fois :
   - *Hospinet* : où la pression monte (lits × réanimation), région par
     région, et vers qui orienter les patients ;
   - *OPSnet* : ce que chaque corps sait faire et quelles aptitudes ne sont
     plus couvertes, quelles unités remettre en condition ;
   - *Abris* : ce que demande chaque abri, chaque site vu de dessus et rempli
     de ses places prises (le plan de l'ADR 0038), l'encadrement, ce qu'il
     faut aux hébergés du jour (la maquette dit aussi la pleine capacité) ;
   - *Morgues* : où s'arrête l'identification, quels prélèvements manquent ;
   - *Personnel* : combien d'équipes on peut former et le métier qui les
     limite, la fatigue, les compétences rares ;
   - *Moyens* : chaque article face à son seuil, le parc par type d'entité,
     les mouvements de la semaine.
5. **Des relevés pris par le serveur.** Le module `capacity-history`
   photographie les totaux de la station tous les quarts d'heure : lits,
   réanimation, hôpitaux de campagne, abris, morgues, effectif, personnel,
   véhicules. Chaque relevé est gardé 48 heures, puis un par heure, puis plus
   rien après 14 jours. Un relevé ne porte que des totaux, jamais un nom ni une
   fiche. Le dernier point rendu est toujours l'état du moment : la courbe
   s'arrête au chiffre que le registre affiche.
6. **Les droits suivent la série.** La route est ouverte à tout compte
   connecté, et chaque série suit la permission de lecture du registre dont
   elle vient. Une série fermée est absente de la réponse ; elle n'est pas à
   zéro. Un Responsable Unité ne reçoit pas le total du personnel de la
   station. À l'écran, un panneau sans donnée lisible n'est pas affiché.
7. **Les graphiques sont construits ici, sans bibliothèque.** Courbes, nuage à
   zone, matrice chiffrée, flux, jauges à repère, barres et croquis des sites
   sont des composants SVG et HTML de `components/charts/`, dont les calculs
   sont purs et testés (`lib/charts/`). Une seule échelle par graphique, un axe
   de quantité qui part de zéro, une couleur d'état seulement pour un état et
   toujours avec son mot. Chaque graphique se lit aussi en tableau.
8. **Une seule définition des chiffres.** Les seuils (75 % tendu, 92 %
   critique) et les calculs d'occupation, d'encadrement et de besoins restent
   ceux de `lib/soins`, `lib/entites` et `lib/morgue`. Le tableau de bord, le
   bandeau et la fiche ne peuvent pas se contredire.
9. **Démo.** Avec `SEED_DEMO_DATA=on`, une station sans relevé reçoit une
   semaine de relevés de démonstration, qui finit sur l'état des graines. Ils
   sont marqués et retirés quand le jeu de démonstration est coupé.

## Conséquences

- Une station neuve n'a pas de courbe avant son troisième relevé : l'écran le
  dit et donne l'intervalle. Au redémarrage, un relevé est pris tout de suite ;
  une panne laisse un trou, que la courbe relie sans le signaler.
- On ne remonte pas au-delà de 14 jours : ce n'est pas un outil de bilan. Le
  bilan sur 30 jours reste l'écran Analytique (ADR 0023).
- Les relevés sont des totaux de station. Une courbe par hôpital ou par région
  demanderait un relevé par entité, donc un autre stockage.
- Les équipes qu'on peut former sont estimées d'après la fonction et les
  compétences inscrites sur les fiches ; une fiche mal remplie fausse le
  compte.
- La région d'une unité est celle de la commune la plus proche de sa
  position : une unité en déplacement compte là où elle se trouve.
- Les vignettes de site d'un abri sont une implantation type, pas un relevé ;
  le panneau le dit.
- Des graphiques maison sont à entretenir. En échange, ils parlent les trois
  langues, suivent les deux thèmes et n'ajoutent aucun poids tiers.

## Alternatives écartées

- **Une bibliothèque de graphiques** : plusieurs centaines de kilo-octets, un
  thème à maintenir en double, et un sens de lecture de droite à gauche mal
  servi.
- **Garder l'onglet « Analyse » et l'étoffer** : le tableau de bord restait
  derrière la liste, alors que c'est ce qu'on vient lire en premier.
- **Le même tableau pour les six registres** : un identificateur de corps et un
  gestionnaire de parc ne posent pas la même question.
- **Reconstituer l'historique depuis le journal d'audit** : le journal dit qui
  a fait quoi, pas l'occupation qui en résulte ; la courbe aurait été une
  approximation présentée comme une mesure.
- **Relever à chaque changement** : des milliers de points sans rapport avec le
  rythme d'une décision, et une charge d'écriture sur le chemin des saisies.
