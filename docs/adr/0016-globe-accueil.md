# ADR 0016 — Le globe comme accueil, les sections dans une fenêtre posée dessus

- **Statut :** accepté
- **Date :** 2026-12-04
- **Portée :** `apps/web` uniquement — `package.json` (`maplibre-gl` 4 → 5),
  `src/app/page.tsx` (accueil), `src/components/home/` (fenêtre des
  sections), `src/lib/launcher.ts`, `src/lib/map/globe.ts` et les couches de
  `src/components/map/`, `src/components/shell/AppFrame.tsx` et `TopBar.tsx`,
  les chaînes de `src/lib/i18n/areas/`. L'API et son contrat ne changent pas.
  Révise le point 1 de l'ADR 0015 (l'accueil à quatre cartes).

## Contexte

L'ADR 0015 a ouvert la plateforme sur un accueil à quatre grandes cartes. À
l'usage, le propriétaire du produit a jugé que la carte devait être la pièce
maîtresse de l'application : un poste de commandement regarde d'abord le
terrain. Il a demandé d'arriver sur la carte dès la connexion, avec une
fenêtre offrant les quatre sections, et de remplacer la carte plane par un
globe en trois dimensions sur l'imagerie Esri World Imagery (Maxar).

Il a demandé dans le même temps de retirer de l'interface les textes
descriptifs et les effets décoratifs qui donnaient au produit l'allure d'une
vitrine (surtitres, phrases d'accroche, halos, entrées échelonnées).

Contraintes héritées :

- le fond de carte a deux modes, externe et souverain, décidés à la
  construction (ADR 0006 et 0014) : rien ne doit contourner `lib/map/tiles.ts` ;
- la CSP de production n'admet que des scripts servis par la station et des
  workers `blob:` ;
- toutes les couches opérationnelles (marqueurs, séismes, missions, panache
  NRBC, crues, feux, météo, aéronefs, morgues, mesure) sont écrites pour
  MapLibre ;
- pas de clé de fournisseur payant.

## Décision

1. **Moteur : MapLibre GL JS 5, projection `globe`.** La version 5 apporte le
   globe et une atmosphère rendue par le moteur ; le passage de 4 à 5 ne
   change presque rien aux couches existantes (une seule, la fumée NRBC,
   dessine elle-même en WebGL et passe par la fonction de projection fournie
   par MapLibre). Le globe est **toujours** actif, sur l'accueil, la carte
   opérationnelle et les simulateurs ; au-delà du zoom national il se confond
   avec une carte plane, et la bascule 2D/3D garde son sens (vue verticale ou
   relief incliné).
2. **Imagerie : la source `sat` existante.** Esri World Imagery (Maxar) en mode
   externe, les tuiles de la station en mode souverain. Le globe n'ajoute
   aucun hôte : l'atmosphère et le fond spatial sont calculés sur le poste.
3. **L'accueil est le globe.** `/` affiche la carte opérationnelle en plein
   cadre. À l'arrivée, la caméra montre la Terre vue de l'espace, le Maroc au
   centre de la partie visible : son contour porte la couleur du niveau
   d'alerte, les incidents actifs y sont pointés, et une étiquette de
   situation (niveau, incidents actifs et critiques, dernier événement) le
   désigne ; la toucher fait descendre la caméra. La fenêtre des sections est
   posée à côté.
4. **Une fenêtre non modale pour les quatre sections.** Ancrée sur le bord de
   départ de la lecture sur grand écran (à droite en arabe), feuille basse sur
   téléphone. Une ligne par section : son emblème 3D, son nom et ses chiffres
   lus dans l'état déjà chargé, limités à ce que le rôle peut lire ; une
   section fermée au rôle reste visible, verrouillée. La fermer (bouton,
   touche Échap) fait descendre la caméra sur le Maroc et rend les commandes
   de la carte ; un bouton « Sections » en bas de l'écran et le logo de la
   barre du haut la rouvrent. Elle est ouverte à chaque ouverture de session.
   La vue de l'espace ne sert qu'à la première arrivée de la session : ensuite
   l'accueil retrouve la dernière vue laissée.
5. **La carte mesure la fenêtre, elle ne la devine pas.** `lib/launcher.ts`
   rend la part de l'écran couverte par la fenêtre, que la caméra reçoit en
   `padding` : aucune largeur n'est recopiée entre le CSS et la carte.
6. **Un rôle sans accès à la carte** voit le même globe, imagerie seule, sans
   aucune donnée opérationnelle ni requête à l'API.
7. **Moins de mots, moins d'effets.** Surtitres, phrases d'accroche et
   descriptions d'écran sont retirés ; restent les libellés, les chiffres, les
   messages d'erreur et les mentions de sécurité. Halos, dégradés décoratifs,
   entrées échelonnées et soulèvement au survol sont retirés.

## Conséquences

Positives :

- l'opérateur voit la situation dès la connexion, sans clic ;
- une seule carte pour tout le produit : l'accueil, la carte opérationnelle et
  les simulateurs partagent le même moteur, les mêmes couches et le même mode
  de tuiles ;
- aucune nouvelle dépendance, aucun nouvel hôte, aucune clé ; la CSP est
  inchangée.

Négatives :

- l'accueil charge le moteur de carte et les tuiles de l'imagerie avant tout
  le reste : sur une liaison lente, la première image est plus lourde qu'une
  page de cartes ;
- la vue de l'espace demande les tuiles de faible zoom du monde entier : en
  mode souverain, une station qui n'a que les tuiles du Maroc montre un globe
  sombre autour du Royaume ;
- `/` et `/operations/carte` montrent la même carte (la seconde garde le menu
  de la section Opérations) ;
- la version 6 de MapLibre (modules ES seulement, worker servi à part) n'est
  pas retenue pour l'instant : la montée de version sera à faire à part.

## Alternatives écartées

- **CesiumJS.** Le globe le plus réaliste (relief mondial, tuiles 3D), mais
  plusieurs mégaoctets de moteur et de ressources à servir, un jeton Cesium ion
  pour le relief, et toutes les couches opérationnelles à réécrire dans un
  autre modèle. Le mode souverain serait à refaire.
- **ArcGIS Maps SDK for JavaScript (SceneView).** Rendu soigné et imagerie
  native, mais un moteur propriétaire lourd, des services Esri appelés au-delà
  des tuiles d'imagerie, et la même réécriture des couches.
- **MapLibre 6.** Même globe, mais le passage aux modules ES seuls et au
  worker servi comme fichier séparé demande une configuration propre à
  Turbopack et touche la CSP : à faire comme un chantier distinct.
- **Garder l'accueil à cartes et ajouter un globe en fond.** Le globe aurait
  été un décor ; la demande était qu'il soit l'outil.
