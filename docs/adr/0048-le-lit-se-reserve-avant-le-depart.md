# ADR 0048 — Le lit se réserve avant le départ

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0021](0021-triage-de-masse-tenu-par-le-serveur.md),
  [ADR 0027](0027-hopitaux-de-campagne-tenus-par-le-serveur.md) et
  [ADR 0044](0044-droits-selon-les-reponses-du-commandement.md)

## Contexte

Une évacuation partait vers un nom d'hôpital tapé à la main. L'hôpital ne le savait pas,
aucun lit n'était retenu, et deux ambulances pouvaient viser le même. Une réservation de lit
existait dans les missions (`transfer`), mais aucun écran ne la créait. Un point de tri ne
disait pas quelle opération il servait : le tri de tout le pays se lisait en un seul tableau.

Le commandement a tranché :

- réponse 67 : l'hôpital de campagne a sa fiche complète, lits, tri d'entrée, personnel ; les
  autres lisent seulement ;
- réponse 68 : l'hôpital accepte et réserve le lit avant le départ, sinon IRIS propose le
  suivant ;
- réponse 69 : un militaire va d'abord dans un hôpital militaire, s'il a la spécialité et un
  lit.

## Décision

**Personne ne part sans lit.** L'équipe de tri demande un lit à un établissement. Le
responsable de cet établissement réserve ou refuse, avec un motif. Le départ n'est possible
qu'une fois le lit réservé. L'arrivée transforme le lit réservé en lit occupé ; un retour ou
un lit rendu le libère.

**IRIS range, l'équipe choisit.** Les établissements ouverts qui ont un lit libre viennent du
plus indiqué au moins indiqué : le service nécessaire, un hôpital militaire pour un
militaire, l'hôpital de rattachement pour un départ d'hôpital de campagne, la réanimation
pour un rouge, puis la distance. Un établissement qui a refusé passe en dernier et reste
choisissable. Quand un refus tombe, l'alerte nomme le suivant.

**Un établissement sans compte dans IRIS ne peut pas répondre.** Le lit est alors réservé
aussitôt sur sa dernière déclaration, et l'écran demande de confirmer par téléphone. Attendre
une réponse qui ne viendra pas bloquerait le blessé.

**Le lit réservé se calcule, il ne se saisit pas.** Le nombre de lits réservés d'un
établissement est le nombre de fiches de tri qui en tiennent un. Libres = armés − occupés −
réservés, partout où IRIS annonce des lits, y compris en hôpital de campagne.

**Un point de tri sert une opération ou l'entrée d'un hôpital de campagne.** On l'ouvre pour
l'une ou pour l'autre. Chacun lit le tri des opérations qu'il suit ; un hôpital de campagne
lit et tient son entrée, son hôpital de rattachement la lit.

**L'hôpital de campagne est tenu par son responsable.** Tant qu'un compte en répond, lui seul
déclare les lits, le tri, le personnel et les véhicules. Les cellules logistiques gardent ce
qui relève d'elles : l'ouvrir, le fermer, le rattacher, lui donner un directeur.
L'Administration garde la main sur les fiches.

**Le serveur dit les gestes.** Chaque fiche arrive avec ce que le compte peut en faire
(`gestures`), chaque point avec `canKeep`. L'écran montre ces boutons-là et n'en déduit
aucun.

**Un compte civil suit la victime, pas l'hôpital militaire.** Il lit « Hôpital militaire » à
la place d'un établissement qui ne lui est pas partagé, et ne sait pas qu'une victime est
militaire. Les victimes comptent quand même dans l'opération.

## Conséquences

- La boucle `transfer` des missions disparaît, avec sa réservation. Une mission est un ordre
  ou une tâche.
- `POST /triage/victims/{id}/move` prend un geste (`depart`, `arrive`, `return`, `admit`,
  `release`) au lieu d'une étape et d'un nom d'hôpital.
- L'alerte adressée `bed` prévient l'établissement d'une demande, d'un départ ou d'un
  retrait, et le demandeur de la réponse.
- Le délai « tri → évacuation » de l'analytique comprend désormais l'attente du lit.
- Deux demandes simultanées sur le dernier lit : la première réservation l'emporte, la
  seconde reçoit un 409 et la liste à jour.
- Un décès ne se pose pas en route. La victime revient au point, ou arrive, puis l'équipe
  pose la catégorie noire.
