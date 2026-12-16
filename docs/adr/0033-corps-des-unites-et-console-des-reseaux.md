# ADR 0033 — Corps des unités et console commune d'Opsnet, Hospinet et Abris

- **Statut :** accepté
- **Date :** 2026-12-16
- **Portée :** `apps/api` : champ `corps` des unités (`shared/unit-corps.ts`,
  `CreateUnitDto`, `UpdateUnitDto`, contrat), deux unités de la DGSN (U13,
  U14) et leurs fiches nommées, typologie et province des abris de
  démonstration, commune de Moulay Brahim au référentiel,
  `DOMAIN_SEED_VERSION` 12. `apps/web` : `components/console/` (bande de
  télémétrie, carte de nœud, groupe, filtres, dossier, cadran), écrans
  Opsnet, Hospinet et Abris, fiches d'unité, d'hôpital et d'abri. Complète
  l'ADR 0032.

## Contexte

Opsnet, Hospinet et Abris avaient chacun leur mise en page : tuiles à
icône, cartes différentes, fiche en fenêtre pour l'un, en volet pour
l'autre. Un opérateur réapprenait la lecture à chaque écran. Les unités
n'étaient rangées que par disponibilité : rien ne disait à quel corps elles
appartiennent, alors qu'en crise on demande d'abord « qu'a la Protection
Civile ? », « que peut fournir la Gendarmerie ? ».

## Décision

1. **Une unité appartient à un corps** : `far` (Forces Armées Royales),
   `gr` (Gendarmerie Royale), `dgsn` (Sûreté nationale), `pc` (Protection
   Civile). Le champ est optionnel : une unité sans corps se range sous
   « Corps non déclaré ». Il se choisit à la création et se corrige sur la
   fiche. Les unités de démonstration le déclarent toutes ; une unité de
   départ modifiée avant ce champ le reçoit de sa graine au démarrage.
2. **Une console commune.** Les trois réseaux se lisent de la même façon :
   une bande de télémétrie (cinq chiffres, puis un rail d'état qui filtre la
   liste au clic), des filtres par famille (corps, catégorie d'établissement,
   type d'abri), des groupes repliables par famille, des cartes de nœud
   (bord et point d'état, sigle, jauge à graduations, trois chiffres). La
   fiche d'une entité s'ouvre en pleine page : une colonne d'identité
   (sigle, nom, cadran, faits) et des volets (personnel, véhicules, lits ou
   situation, engagements).
3. **L'état se lit au mot ET à la couleur.** Six signaux (`ok`, `info`,
   `warn`, `high`, `crit`, `idle`) portent les couleurs d'état ; le sigle
   d'une famille reste neutre.
4. **Abris : les besoins du jour.** Eau, repas, latrines et encadrement sont
   calculés sur les repères Sphère à partir des hébergés déclarés, pour le
   réseau et pour chaque abri ; les ruptures d'approvisionnement sont nommées
   en tête de liste.

## Conséquences

- Hospinet et Opsnet sont presque identiques à l'œil ; un changement de la
  console touche les trois écrans à la fois.
- La fiche en pleine page remplace la fenêtre : un lien profond (`?unite=`,
  `?hopital=`, `?abri=`) ouvre directement la fiche.
- Les repères de besoins sont des ordres de grandeur de planification, pas un
  inventaire : ils se recalculent à chaque mise à jour de la fiche.

## Complément : la création dans la même console

Ajouter une unité, un hôpital ou ouvrir un abri se fait dans un seul
« compositeur » (`components/console/Composer.tsx`), ouvert par le même bouton
sur les trois écrans :

- des étapes numérotées sur un rail (identité, implantation, chiffres,
  compléments), chacune cochée quand elle est complète ;
- les choix exclusifs en tuiles (corps, catégorie d'établissement, type
  d'abri, posture, bâtiment, ravitaillement), au clavier comme à la souris ;
- les nombres au pas (− / + et valeurs rapides), la préparation réglée sur la
  jauge à graduations ;
- à côté, l'aperçu de la carte telle qu'elle apparaîtra dans le réseau, puis
  la liste de ce qui manque avant de créer.

Le corps devient obligatoire dans cette fenêtre (le serveur l'accepte
toujours absent, pour les unités plus anciennes). Les lits, le personnel et
les moyens saisis à la création d'un hôpital sont sa première déclaration :
la fiche ne s'ouvre plus « occupation non déclarée ».
