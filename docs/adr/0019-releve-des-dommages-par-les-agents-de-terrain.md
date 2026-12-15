# ADR 0019 — Le relevé des dommages est tenu par le serveur et rempli par les agents sur le terrain

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/damage/`, matrice des
  permissions (`damage` : `resp_unit` A-M-V), ouverture du module au menu des
  stations existantes (`FEATURE_GRANTS`), contrat (`DamageBoardView`,
  `DamageAssessmentView`, `DamageEvaluation`), événement temps réel `damage`,
  section `damage` retirée du catalogue (`/catalog`).
  `apps/web` : `lib/damage.ts`, `lib/store/slices/damage.ts`, écran
  `/operations/dommages` et ses `_parts/`, matrice par défaut du poste.

## Contexte

L'écran « Dommages » (section Opérations) affichait dix fiches d'évaluation
de bâtiments servies comme **constantes** par le catalogue. Personne ne
pouvait en ouvrir une : dans la matrice provisoire (ADR 0009), seuls
l'administrateur, le commandement tactique et la cellule bleue avaient
`damage:view`, et aucun rôle hors Super Administrateur n'avait le droit
d'écrire. L'ADR 0018 avait donc écarté ce relevé en attendant une décision
de doctrine : qui évalue les dommages ?

Réponse du propriétaire du produit, le 15 décembre 2026 : **les agents sur
le terrain**. Dans l'organisation actuelle, l'ancien rôle `field_agent` est
repris en `resp_unit` (`LEGACY_ROLE_MAP`).

## Décision

1. **Droits.** La ligne `damage` de la matrice provisoire devient
   `admin V · tacom V · bluecell V · resp_unit A-M-V`. Les agents ouvrent et
   réévaluent les fiches ; le commandement les lit. Retirer une fiche
   (`damage:delete`) reste au seul Super Administrateur, comme toute
   suppression.
2. **Un module `damage` dans l'API**, hexagonal comme `orsec` : `domain/`
   (règles pures), `ports/`, `application/`, `infrastructure/`, `http/`, avec
   son test d'architecture. L'état vit dans l'instantané persistant
   (`damage`, table `state_snapshots` en production).
3. **Une fiche = un bâtiment.** Type de bâtiment ou d'ouvrage, lieu, et
   l'évaluation en vigueur : grade EMS-98 (1 à 5), habitabilité (habitable,
   accès restreint, inhabitable), observation libre (500 caractères), et qui
   et quand — pris de la session et de l'horloge du serveur, jamais du corps
   de la requête (un champ en trop est refusé, 400). Un grade 5 est forcément
   inhabitable.
4. **Réévaluer ne réécrit pas le passé.** L'évaluation en vigueur passe dans
   l'historique de la fiche (20 évaluations gardées) et la nouvelle prend sa
   place. Revenir constater qu'un bâtiment n'a pas bougé est une réévaluation :
   elle date le dernier constat. Le bâtiment et le lieu ne changent pas ; une
   fiche mal ouverte se retire (Super Administrateur) et se rouvre.
5. **Routes :** `GET /damage` (`damage:view`) ; `POST /damage`
   (`damage:create`) ; `PATCH /damage/:id` (`damage:update`, 404 si la fiche
   n'existe pas) ; `DELETE /damage/:id` (`damage:delete`). Le relevé rendu dit
   au poste ce que le compte peut faire (`canRecord`, `canReassess`,
   `canDelete`). Chaque changement émet l'événement temps réel `damage`.
6. **Les stations déjà en service voient le module.** Une station garde sa
   matrice rôle → fonctionnalités telle qu'elle l'a enregistrée ; sans rien
   faire, `resp_unit` aurait le droit sans voir l'entrée de menu. La liste
   `FEATURE_GRANTS` ouvre la case **une fois** au démarrage, puis note
   l'ouverture : si le Super Administrateur la referme ensuite, elle reste
   fermée.
7. **Données de démonstration :** les fiches du catalogue deviennent des
   fiches d'exemple (`seeded`), retirées au démarrage quand
   `SEED_DEMO_DATA=off`.

## Conséquences

Positives :

- le relevé se remplit depuis le terrain, sur téléphone comme sur poste fixe ;
- chaque constat est daté et signé par le serveur, et l'historique montre
  l'évolution d'un bâtiment (une réplique qui aggrave une fissure) ;
- le commandement voit les fiches arriver en direct.

Négatives :

- le relevé n'est pas rattaché à un incident ni à une position sur la carte :
  le lieu est du texte libre ;
- au-delà de 20 réévaluations d'une même fiche, les plus anciennes sortent de
  l'historique (le journal d'audit garde chaque geste) ;
- le registre tient 5 000 fiches au plus ; au-delà, l'ouverture est refusée
  (409) plutôt que de perdre une fiche en silence.

## Alternatives écartées

- **Donner l'écriture à la cellule bleue ou au commandement tactique** : ils
  ne sont pas devant le bâtiment ; la décision de doctrine désigne le terrain.
- **Modifier une fiche en place** : on perdrait l'évolution du constat, qui est
  l'information utile après une réplique.
- **Permettre à l'agent de retirer sa fiche** : une fiche est une trace ; le
  retrait reste exceptionnel (saisie en double) et réservé.
