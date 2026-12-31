# ADR 0038 — La maquette 3D d'un abri, bâtie d'après sa fiche

- **Statut :** accepté ; complété par l'[ADR 0054](0054-abris-hybrides-et-plan-compose.md)
  (abris hybrides, plan 2D, plan composé à la main)
- **Date :** 2026-12-28
- **Portée :** `apps/web` : `lib/maquette/` (plan de site, repères, textes
  dérivés, course du soleil), `components/abris/maquette/` (panneau, cadre,
  plan à plat, scène three.js), volet « Maquette 3D » de la fiche d'abri,
  aperçu dans la fenêtre d'ajout d'un abri, aire de traduction `maquette`.
  Aucune route, aucun champ, aucune donnée nouvelle côté serveur. Complète les
  ADR 0033 et 0036.

## Contexte

La fiche d'un abri dit son type (tentes ou bâtiment en dur), le nombre et la
taille des tentes ou la nature du bâtiment, sa capacité, ses hébergés par âge,
son encadrement, son approvisionnement et ses besoins. Ce sont des chiffres :
rien ne montre ce qu'est un camp de cent tentes ou une école de 450 places, ni
ce que réclament ses occupants en latrines, en eau, en terrain. La demande est
une visualisation 3D de l'abri, construite selon sa configuration.

La plateforme ne connaît pas le plan réel des sites. Elle n'a ni relevé, ni
photo, ni emplacement des tentes ; elle ne sait pas non plus qui dort où.

## Décision

1. **Un plan de site calculé, puis dessiné.** `planShelter` (`lib/maquette`)
   transforme une fiche en plan coté en mètres : tentes ou salles, lits,
   services, chemins, clôture. Il est pur et déterministe : la même fiche donne
   le même plan, sur tous les postes. La scène three.js reçoit ce plan et le
   dessine ; elle ne calcule aucun chiffre.
2. **Cinq formes de site.** Un camp (îlots de seize tentes et de
   quatre-vingts personnes au plus, deux mètres au moins entre deux tentes, coupe-feu de trente mètres tous les trois cents
   mètres), une école ou un lycée (ailes autour d'une cour), une résidence
   universitaire (barres à étages), un complexe sportif ou une grande salle
   (box de huit lits), et une enveloppe neutre quand le type n'est pas
   renseigné. La taille de la tente suit les places par tente de la fiche.
3. **Des repères publiés, et les mêmes qu'ailleurs.** Les services sont
   dimensionnés aux repères Sphère (2018) et HCR : une latrine pour 20
   personnes à 50 m au plus, un robinet pour 250 personnes à 500 m au plus,
   15 litres d'eau par jour, 3,5 m² couverts et 45 m² de terrain par personne.
   Eau et latrines viennent de `SHELTER_RULES`, comme le volet « Situation » :
   les deux volets ne peuvent pas se contredire. Les distances sont vérifiées
   par les tests pour chaque forme, sur une gamme de tailles.
4. **Ce qui est calculé est dit calculé.** Chaque ligne de l'inventaire porte
   sa source : « Fiche », « Repère Sphère » ou « Implantation type ». Le
   panneau dit que la maquette n'est pas un relevé et que la répartition des
   hébergés est un calcul. Un camp trop grand pour être dessiné en entier
   (plus de 1 200 tentes) le dit, et garde les vrais chiffres.
5. **Trois lectures.** « Maquette » (matières, personnes, heure du jour),
   « Occupation » (places prises et libres, tente par tente) et « Services »
   (ce qu'il faut aujourd'hui, ce qu'il faudra en plus à pleine capacité). Les
   besoins cochés sur la fiche entourent le service qui manque. On ouvre les
   toits, on descend d'un étage, on désigne une tente pour lire ses places et
   ses distances.
6. **Essayer sans enregistrer.** « Simuler » change le type, les tentes, la
   capacité ou les hébergés dans la maquette seulement. L'écran le signale et
   rien n'est écrit : la fiche se modifie par sa fenêtre, avec ses droits.
7. **Voir l'abri avant de le créer.** La fenêtre d'ajout montre le site qui va
   s'ouvrir et ce qu'il faudra prévoir, mis à jour pendant la saisie.
8. **La 3D est un supplément, pas une condition.** Le plan à plat (SVG) est
   montré d'abord ; il reste si le poste n'a pas de WebGL ou perd son contexte
   graphique, avec les mêmes chiffres et la même désignation. three.js, déjà
   dans la plateforme, n'est chargé qu'à l'ouverture d'une maquette. Aucune
   ressource extérieure (modèle, texture, police) : tout est construit par le
   code, donc disponible hors ligne et en mode souverain.
9. **Une image à la fois.** La scène ne tourne pas en boucle : elle rend une
   image quand la caméra, la lecture, l'heure ou le plan change. Les objets
   répétés sont instanciés ou fusionnés. Elle libère ses ressources au
   démontage.
10. **Utilisable sans souris.** Le cadre se pilote au clavier, « Aller à »
    désigne une tente ou une salle dans une liste, les étiquettes sont du
    texte traduit, et la mise en mouvement respecte « mouvement réduit ».

## Conséquences

- La maquette ne remplace pas une visite : l'implantation est un type, pas
  l'état des lieux. Un site réel peut avoir ses latrines ailleurs, ou n'en pas
  avoir.
- Les latrines et les robinets dessinés sont ceux qu'il **faut**, pas ceux qui
  existent : la fiche ne les compte pas. Seul un besoin coché signale un
  manque.
- Les repères sont ceux de la première urgence prolongée ; un pays ou une
  organisation qui en suit d'autres les change dans `lib/maquette/norms.ts`.
- three.js sort de `components/emblems/scene/` : il est désormais permis dans
  deux dossiers, et seulement là (`docs/11-design-system.md`).
- L'heure du jour suit l'heure légale du Maroc d'après la base des fuseaux du
  navigateur. Un poste dont la base date d'avant le retour à l'heure GMT
  (20 septembre 2026) montre le soleil avec une heure d'écart.
- Sans carte graphique, la rotation d'un très grand camp est saccadée ; la
  scène baisse sa définition pendant le mouvement.

## Alternatives écartées

- **Des modèles 3D importés (glTF)** : quelques bâtiments figés, qui ne
  suivraient ni la capacité ni le nombre de tentes, et des fichiers lourds à
  embarquer sur une station hors ligne.
- **Un éditeur où l'on place chaque tente** (depuis, l'ADR 0054 a retenu un éditeur
  par blocs) : il demanderait de relever chaque
  site à la main pour une information que personne ne tiendrait à jour en
  crise. Il pourra venir ensuite, le plan de site étant déjà une donnée à part.
- **Poser l'abri en 3D sur la carte** : l'emplacement exact et l'orientation
  des bâtiments ne sont pas connus ; la maquette donnerait à croire l'inverse.
- **Calculer le plan sur le serveur** : rien n'y serait à protéger ni à
  partager, et l'essai d'une configuration demanderait un aller-retour à
  chaque curseur.
- **react-three-fiber** : une dépendance de plus pour une scène unique, quand
  les emblèmes montrent déjà la façon de faire avec three.js seul.
