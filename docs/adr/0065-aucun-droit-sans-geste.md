# ADR 0065 — Aucun droit sans geste, aucun geste sans suite

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0005](0005-capacite-nrbc.md), [ADR 0044](0044-droits-selon-les-reponses-du-commandement.md),
  [ADR 0057](0057-perimetres-barrages-et-itineraires.md), [ADR 0062](0062-chaque-pas-previent-le-suivant.md)

## Contexte

En rejouant la plateforme rôle par rôle, on a comparé la matrice au code. Une trentaine de droits d'écriture
n'étaient demandés par aucune route : corriger un sous-incident, modifier un tableau de bord, archiver une victime.
Certains décrivaient un geste qui manque vraiment. Un sous-incident mal saisi se retirait et se refaisait. Un
incident chimique déclaré « substance inconnue » le restait : la substance ne se changeait qu'en repassant toute
la fiche, et personne n'en était prévenu. La gravité, elle, valait « modérée » pour toujours : aucun écran ne la
demandait.

## Décision

**Un droit d'écriture accordé ouvre un geste, et un test le vérifie.** `shared/permissions-used.spec.ts` lit la
matrice et le code : un droit que rien ne demande fait échouer la suite. Ceux qui ne décrivaient rien sont retirés ;
ceux qui décrivaient un manque ont reçu leur geste.

- **Identifier le danger** (`PATCH /nrbc/incidents/:id`, `nrbc:update`) : la famille, la substance, l'ampleur, le
  rejet. C'est la seule porte : ni la fiche de l'incident ni la fenêtre de modification ne les changent plus.
  Toute l'opération l'apprend aussitôt avec la distance d'isolement : le PC tactique, le PC FAR, le PC opérationnel,
  les responsables de ce qui est engagé, et le COIA, qui décide d'un PC FAR.
- **Tracer l'isolement** : depuis la fiche, le cercle se pose sur l'incident, au rayon du guide ERG et déjà nommé.
  Celui qui trace le vérifie sur la carte et l'enregistre. Le bouton disparaît une fois la zone bouclée à cette
  distance, et revient si la substance corrigée en demande une plus grande.
- **Corriger un sous-incident** (`PATCH /incidents/:id/sub-incidents/:subId`, `subincidents:update`) : il garde son
  numéro et son heure. Nommer une unité reste une affectation, avec la même règle que sur la fiche. Une opération
  close n'en reçoit ni n'en corrige plus (409).
- **Dire la gravité** : à la déclaration et à la modification. Le fil note chaque changement. Un incident qui devient
  critique alerte ceux qui peuvent le renforcer (COIA, état-major, Place d'Armes, Ministère, Wali, PC opérationnel)
  et ceux qui le conduisent.

## Conséquences

- (+) Les tableaux de [Rôles et droits](../roles-et-droits.md) disent ce que chacun fait, plus ce qu'on avait prévu.
- (+) La fiche d'un incident NRBC porte ses distances et ses gestes au même endroit.
- (−) Les distances de plusieurs substances restent à confirmer sur l'ERG 2024, et l'écran le dit ; pour celles qui
  n'en ont pas, l'isolement se décide sur place.
- Un droit nouveau s'ajoute avec la route qui le demande.
