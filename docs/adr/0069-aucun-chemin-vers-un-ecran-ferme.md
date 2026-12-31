# ADR 0069 — Aucun chemin vers un écran fermé

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0044](0044-droits-selon-les-reponses-du-commandement.md),
  [0062](0062-chaque-pas-previent-le-suivant.md),
  [0065](0065-aucun-droit-sans-geste.md)

## Contexte

Le menu ne propose que les écrans ouverts au compte. Les écrans eux-mêmes, non :
chacun posait ses liens à sa façon. Le responsable d'équipement, qui n'a pas la
carte, avait « Voir sur la carte » en bouton principal sur la fiche d'une
opération, et l'alerte d'un incident déclaré dans sa région s'ouvrait sur la
carte. À chaque fois : « Écran non ouvert à votre rôle ». Un superadministrateur
peut fermer d'autres modules à d'autres rôles : le même cul-de-sac pouvait
paraître partout.

La fiche d'une unité, elle, donnait deux commandants : le nom écrit à sa
création, et le compte qui la tient.

## Décision

**Un lien demande d'abord si l'écran s'ouvre.** `opensHref` applique la règle du
menu et de la garde de route. `ScreenLink` s'en sert pour un lien : fermé, le
nom reste en texte, ou le lien disparaît. `useOpens` s'en sert pour un bouton.
Un test parcourt les sources : tout lien vers un écran qui n'est pas ouvert à
tous passe par l'un des deux, ou figure dans une liste avec sa raison.

**Une alerte mène toujours quelque part.** Sans la carte, une déclaration et un
tracé ouvrent la fiche de l'incident. Une alerte de danger chimique ouvre la
fiche pour tous : la substance et ses distances y sont, pas sur le poste d'un
responsable.

**Une unité a un commandant.** Le compte qui la tient ; à défaut, le nom écrit
sur sa fiche. `commanderOf` le dit pour la fiche, la liste, la recherche et la
carte.

## Conséquences

- Aucun droit ne change : l'API refusait déjà.
- Un tracé se lit sur la fiche d'un incident sans s'ouvrir, pour qui n'a pas la
  carte.

## Où

| Quoi | Fichier |
|---|---|
| La règle | `opensHref` dans `apps/web/src/lib/nav.ts`, `useOpens` dans `apps/web/src/lib/useNavContext.ts` |
| Le lien | `apps/web/src/components/ui/ScreenLink.tsx` |
| Le test des sources | `apps/web/src/lib/__tests__/liens.test.ts` |
| Le commandant | `commanderOf` dans `apps/web/src/lib/responsibles.ts` |
