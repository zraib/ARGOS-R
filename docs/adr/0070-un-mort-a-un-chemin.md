# ADR 0070 — Un mort a un chemin, d'où qu'il parte

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0012](0012-service-morgue-chaine-de-garde.md),
  [0048](0048-le-lit-se-reserve-avant-le-depart.md),
  [0050](0050-qui-signe-une-identite-et-les-pertes-militaires.md),
  [0061](0061-une-operation-se-referme-sans-rien-oublier.md)

## Contexte

En rejouant une opération, chaque blessé avait une suite et le mort n'en avait
pas.

- Une fiche de tri noire restait « sur place » pour toujours : « la victime
  reste au point de tri ». La morgue ne l'apprenait pas.
- Un blessé qui mourait dans un hôpital de campagne gardait son lit, et
  l'hôpital, jamais vide, ne pouvait plus se replier. Son responsable n'avait
  aucun geste pour annoncer un décès ; seul un hôpital d'infrastructure en
  avait un.
- Un décès annoncé par un hôpital n'entrait pas dans le bilan de l'opération, et
  ne pouvait pas compter dans les pertes militaires.
- La morgue choisie n'était pas prévenue. L'expéditeur ne savait pas si le corps
  était arrivé.

## Décision

**Un geste, trois départs.** Un hôpital, un hôpital de campagne et un point de
tri annoncent un corps par la même fenêtre. Le dossier s'ouvre à la morgue
choisie, réception à confirmer, comme le veut l'ADR 0012.

**La fiche de tri se ferme sur une étape de plus, « À la morgue ».** Un décès
constaté au point, ou survenu dans l'établissement qui soigne la victime, se
confie depuis la fiche. Le lit se libère. En route, on ne sait pas encore où la
victime est morte : elle arrive ou elle revient d'abord. Le geste revient à ceux
qui tiennent la fiche et au responsable de l'établissement où elle est admise.

**Le décès compte une fois.** Rattaché à une opération, il entre dans son bilan.
Si la personne y est déjà nommée, choisie dans la liste ou reconnue à sa CNI,
elle passe des blessés aux morts. Un militaire compte dans les pertes
militaires ; un compte civil ne peut ni l'écrire ni le lire.

**Chacun sait ce qui vient.** À l'annonce, le responsable de la morgue est
prévenu ; sans responsable, la logistique qui tient le site. À la réception,
celui qui avait confié le corps. Aucune alerte ne porte de nom : elle donne la
référence, le lieu de départ et la morgue.

**Un corps qui attend empêche de clore.** Comme un blessé qui attend (ADR 0061).
Un corps annoncé ne bloque plus : la morgue le suit.

## Conséquences

- Un hôpital de campagne gagne un onglet « Morgue » et, dans « Aujourd'hui »,
  les corps à confier. Il se replie dès que ses lits et ses corps sont partis.
- L'établissement continue de lire le nom de ses anciens patients au registre :
  il les a soignés. Les autres noms suivent toujours l'ADR 0044.
- La chaîne de prise en charge d'une opération montre les corps partis d'un
  point de tri ou d'un hôpital de campagne vers leur morgue.
- Un blessé suivi au tri et admis dans un hôpital d'infrastructure sans compte
  responsable n'a personne pour y déclarer son décès : il se porte au bilan de
  l'opération, d'où le corps s'affecte à une morgue.

## Où

| Quoi | Fichier |
|---|---|
| L'ouverture d'un dossier et le bilan | `declareDeath` dans `apps/api/src/modules/domain/domain.service.ts` |
| Qui peut annoncer, quoi | `apps/api/src/modules/domain/deaths.service.ts` |
| Les alertes | `apps/api/src/modules/domain/body-notices.ts` |
| L'étape de la fiche de tri | `mayEntrust`, `entrustVictim` dans `apps/api/src/modules/triage/domain/triage.ts` |
| La fenêtre | `apps/web/src/components/morgue/DeathModal.tsx` |
| Le volet d'un établissement | `apps/web/src/components/morgue/PlaceBodies.tsx` |
