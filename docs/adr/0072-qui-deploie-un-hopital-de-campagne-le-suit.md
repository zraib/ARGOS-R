# ADR 0072 — Qui déploie un hôpital de campagne le suit

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0034](0034-fenetres-de-creation-unifiees-et-morgues-en-console.md),
  [0044](0044-droits-selon-les-reponses-du-commandement.md),
  [0048](0048-le-lit-se-reserve-avant-le-depart.md),
  [0049](0049-chaque-operation-a-sa-chaine-de-prise-en-charge.md)

## Contexte

Le COIA déploie un hôpital de campagne (réponse 52). Ensuite, plus rien : il ne
pouvait ni le rattacher à une autre opération, ni le replier, ni lui désigner un
directeur. Le geste le plus lourd était ouvert, ses suites ne l'étaient pas. Le
droit de modifier, `hospinet:update`, porte aussi sur les lits, le personnel et
les hôpitaux d'infrastructure : le lui donner aurait trop ouvert.

La même fiche laissait une cellule logistique passer un hôpital du réseau
militaire au réseau civil. Elle le perdait aussitôt de vue, et les civils
recevaient un moyen militaire. Pour un abri ou une morgue, ce changement revient
déjà à l'Administration (ADR 0041).

## Décision

**Déployer donne le suivi.** `PATCH /field-hospitals/{fid}/deployment` demande
`field_deployment:create`, le droit même de déployer. On y replie, on y rouvre,
on y rattache à une opération, on y désigne le directeur. Rien d'autre : un lit
ou une occupation y est refusé.

**Les lits restent à ceux qui les tiennent.** `canEdit` ouvre la fenêtre de
modification, `canKeep` ouvre ses chiffres. Le COIA a le premier, jamais le
second, même quand l'hôpital n'a pas encore de responsable.

**Le côté se change à l'Administration.** La règle des abris et des morgues vaut
pour les hôpitaux de campagne, et vit à un seul endroit
(`MeansViewService.assertChangesSide`).

## Conséquences

- Un responsable d'entité ne passe pas par cette route : le sien a sa fiche, ceux
  qu'un établissement a déployés se suivent depuis l'établissement.
- L'écran choisit la route selon le compte en un seul endroit
  (`useFieldWriter`), pour la fenêtre de modification et pour la désignation du
  directeur.
- Replier demande toujours un hôpital vide, sans lit réservé. Le changement
  d'opération prévient les mêmes personnes qu'avant (ADR 0062).
