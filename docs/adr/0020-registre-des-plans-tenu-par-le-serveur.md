# ADR 0020 — Le registre des plans est tenu par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/plans/`, contrat
  (`PlansRegisterView`, `PlanView`, `PlanEvent`, `PlanTrigger`), événement
  temps réel `plans`, deux natures d'entrée de la main courante ORSEC
  (`plan_activation`, `plan_stand_down`), section `plans` retirée du
  catalogue (`/catalog`).
  `apps/web` : `lib/plans.ts`, `lib/store/slices/plans.ts`, écran
  `/anticipation/plans` et ses `_parts/`, main courante du tableau ORSEC.

## Contexte

L'écran « Plans » (section Anticipation) affichait huit plans servis comme
**constantes** par le catalogue. Personne ne pouvait en inscrire un, le faire
passer de brouillon à en vigueur, ni le déclencher : le bouton « Activer »
avait été retiré à l'étape 5 parce qu'il n'affichait qu'un message, sans rien
activer ni prévenir personne. La matrice donne pourtant déjà `plans:create`
et `plans:update` à `opcom`.

Un plan d'urgence a un cycle de vie (rédigé, validé, en vigueur, révisé,
retiré) et un déclenchement qui doit être daté, signé et connu de tous les
postes.

## Décision

1. **Un module `plans` dans l'API**, hexagonal comme `orsec` et `damage` :
   `domain/` (règles pures), `ports/`, `application/`, `infrastructure/`,
   `http/`, avec son test d'architecture. L'état vit dans l'instantané
   persistant (`plans`, table `state_snapshots` en production).
2. **Un plan :** référence attribuée par le serveur (`PL-031`), nom, type
   (texte libre : « Risque », « Spécialisé », « Contingence »…), zone
   couverte, version du document, note libre (objet, référence, service
   pilote), état, déclenchement, historique des gestes (50 gardés, la
   création toujours en tête).
3. **Cycle de vie, passages permis seulement :** brouillon → en révision ;
   en révision → en vigueur ou → brouillon ; en vigueur → en révision ou →
   expiré ; expiré → brouillon. Un plan s'inscrit en brouillon, en révision,
   ou en vigueur s'il est déjà approuvé sur papier ; jamais expiré.
4. **Une version en vigueur est figée.** Le contenu se modifie en brouillon
   ou en révision ; pour changer un plan en vigueur, on ouvre une révision,
   on modifie, on remet en vigueur. L'historique dit quels champs ont changé
   et la nouvelle version.
5. **Seul un plan en vigueur se déclenche.** Un plan déclenché se lève avant
   de changer d'état ou d'être retiré (409). Le déclenchement et la levée
   s'inscrivent dans l'historique du plan **et dans la main courante ORSEC**
   (« PL-031 · Plan Canicule »), au nom du compte et à l'heure du serveur :
   la main courante reste le journal unique de la crise. Le module `plans`
   l'écrit par un port (`PlansJournal`) que l'infrastructure relie au service
   ORSEC ; le tableau ORSEC se relit sur son propre événement.
6. **Routes et droits, ceux de la matrice sans changement :**
   `GET /plans` (`plans:view`) ; `POST /plans` (`plans:create`) ;
   `PATCH /plans/:id` (contenu), `POST /plans/:id/status`,
   `POST /plans/:id/activation` (`plans:update`) ; `DELETE /plans/:id`
   (`plans:delete`, le seul Super Administrateur). Le registre rendu dit au
   poste ce que le compte peut faire (`canCreate`, `canEdit`, `canDelete`).
   L'auteur et l'heure sont ceux de la session et du serveur ; un champ en
   trop est refusé (400). Chaque changement émet l'événement `plans`.
7. **Données de démonstration :** les plans du catalogue deviennent des plans
   d'exemple (`seeded`) avec un historique plausible ; le plan séisme est
   déclenché avec le plan ORSEC d'exemple. Ils sont retirés au démarrage quand
   `SEED_DEMO_DATA=off`.

## Conséquences

Positives :

- le registre se tient depuis IRIS : inscrire, réviser, mettre en vigueur,
  retirer du service ;
- un déclenchement est daté, signé, visible en direct sur chaque poste et dans
  la main courante de crise ;
- l'historique de chaque plan dit qui a validé quelle version, et quand.

Négatives :

- un plan n'est pas relié au document lui-même (pas de pièce jointe) : la
  note en donne la référence ;
- la validation n'impose pas deux personnes (le rédacteur peut mettre son
  plan en vigueur) : c'est une règle de doctrine, à trancher si besoin ;
- déclencher un plan ne déclenche pas le plan ORSEC, et l'inverse : les deux
  gestes restent distincts, chacun sous son droit.

## Alternatives écartées

- **Laisser modifier un plan en vigueur** : on perdrait la version réellement
  appliquée au moment d'un déclenchement.
- **Tenir le journal des déclenchements dans le seul registre** : la main
  courante ORSEC est le journal de crise que le commandement lit ; deux
  journaux séparés obligeraient à les croiser.
- **Déclencher le plan ORSEC en même temps qu'un plan du registre** : les
  dispositions spécifiques et le plan ORSEC ne se décident pas toujours
  ensemble ; un geste implicite surprendrait.
