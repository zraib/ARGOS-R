# ADR 0018 — Le tableau ORSEC est tenu par le serveur

- **Statut :** accepté
- **Date :** 2026-12-14
- **Portée :** `apps/api` : nouveau module `src/modules/orsec/`, contrat
  (`OrsecBoardView`, `OrsecActivation`, `OrsecPost`, `OrsecEntry`), événement
  temps réel `orsec`, section `orsec` retirée du catalogue (`/catalog`).
  `apps/web` : `lib/orsec.ts`, `lib/store/slices/orsec.ts`, écran
  `/anticipation/orsec` et ses `_parts/`, vue de veille d'Anticipation,
  synthèse ORSEC du Copilot.

## Contexte

Le tableau ORSEC (section Anticipation) mêlait deux choses :

- des chiffres du poste (niveau d'alerte, bilan humain, moyens, charge
  hospitalière, abris), déjà lus sur leurs sources réelles depuis l'étape 5 ;
- un état du plan (« activé le … »), un organigramme du commandement, un
  journal des décisions et une liste de permanence, servis comme **constantes**
  par le catalogue. Rien ne permettait de déclencher le plan, de consigner une
  décision ou de dire qui tient quelle fonction, alors que la matrice donne déjà
  `orsec:create` et `orsec:update` à `opcom` et `tacom`.

Une main courante de crise n'a de valeur que si l'heure et l'auteur de chaque
entrée sont sûrs et si rien ne s'y efface.

## Décision

1. **Un module `orsec` dans l'API**, hexagonal comme `missions` : `domain/`
   (règles pures), `ports/`, `application/`, `infrastructure/`, `http/`, avec
   son test d'architecture.
2. **Ce que le serveur garde :** l'état du plan (déclenché ou non, depuis
   quand, par qui), l'organigramme et la permanence (listes « fonction →
   titulaire », 30 lignes au plus, 120 caractères par champ), la main courante
   (2 000 entrées gardées, les 300 plus récentes servies). L'état vit dans
   l'instantané persistant (`orsec`, table `state_snapshots` en production).
3. **Routes et droits, ceux de la matrice sans changement :**
   `GET /orsec` (`orsec:view`) ; `POST /orsec/activation` (`orsec:update`,
   409 si le plan est déjà dans l'état demandé) ; `PUT /orsec/organisation` et
   `PUT /orsec/duty` (`orsec:update`, liste complète) ;
   `POST /orsec/decisions` (`orsec:create`). Le tableau rendu dit au poste ce
   que le compte peut faire (`canRecord`, `canManage`).
4. **La main courante est en ajout seul.** L'auteur et l'heure sont ceux de la
   session et de l'horloge du serveur ; un champ en trop dans la requête est
   refusé (400). Le déclenchement et la levée du plan s'y inscrivent d'eux-mêmes.
   Aucune route ne modifie ni ne supprime une entrée.
5. **Les postes l'apprennent en temps réel :** chaque changement émet
   l'événement `orsec`, et le poste qui affiche le tableau le relit.
6. **Données de démonstration :** l'organigramme, la permanence et les
   décisions qui étaient dans le catalogue deviennent des données d'exemple
   (identifiants `demo-…`), retirées au démarrage quand `SEED_DEMO_DATA=off`,
   comme le reste des données d'exemple (étape 4).

## Conséquences

Positives :

- le plan se déclenche et se lève depuis IRIS, sous le droit prévu par la
  matrice, avec une trace datée par le serveur ;
- la main courante sert de journal de crise : qui a décidé quoi, et quand ;
- l'organigramme et la permanence se tiennent à jour sans redéploiement ;
- le Copilot cite l'état du plan et les dernières décisions.

Négatives :

- une erreur consignée ne s'efface pas : on la corrige par une nouvelle entrée ;
- au-delà de 2 000 entrées, les plus anciennes sortent de l'état gardé (le
  journal d'audit garde, lui, chaque geste) ;
- la permanence est du texte libre : elle n'est pas reliée aux comptes IRIS.

## Alternatives écartées

- **Relier l'organigramme aux comptes** (un matricule par fonction) : les
  titulaires d'une crise ne sont pas tous des utilisateurs d'IRIS (préfet,
  services extérieurs) ; le texte libre suffit pour l'affichage.
- **Permettre de corriger une décision** : une main courante modifiable perd
  sa valeur de preuve.
- **Garder ces données dans le catalogue** : le catalogue est en lecture seule
  et sert des données de référence, pas un état qui change pendant une crise.
- **Un journal propre à chaque plan du registre** : depuis l'ADR 0020, le
  déclenchement et la levée d'un plan du registre s'inscrivent aussi dans la
  main courante (natures `plan_activation` et `plan_stand_down`), qui reste
  le journal unique de la crise.
- **Le relevé des dommages** (autre fonction attendue en Anticipation) a été
  écarté de cette étape : dans la matrice, aucun rôle hors Super Administrateur
  ne peut l'écrire (voir ADR 0009). C'est une décision de doctrine — prise
  le 15 décembre 2026 : les agents sur le terrain (ADR 0019).
