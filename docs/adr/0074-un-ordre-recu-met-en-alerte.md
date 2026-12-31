# ADR 0074 — Un ordre reçu met en alerte

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0046](0046-un-ordre-militaire-ne-se-refuse-pas.md),
  [0071](0071-cocher-une-unite-c-est-donner-l-ordre.md)

## Contexte

Une unité à qui l'on venait de donner un ordre restait « prête » jusqu'à son
accusé de réception. Pendant ce temps OPSnet, la situation nationale et la
répartition la comptaient disponible : le COIA pouvait la choisir pour une autre
opération sans savoir qu'elle avait déjà le sien.

Sur l'écran de répartition, la tuile « Unités disponibles » comptait le pays
entier, y compris pour la Place d'Armes, qui n'affecte que les unités de sa
région, et pour le PC opérationnel, qui n'affecte que les civiles.

## Décision

**L'ordre met en alerte.** La posture passe à « en alerte » dès que l'ordre est
émis, puis à « déployée » quand l'unité part. L'accusé de réception ne change
plus la posture : il dit que l'unité a lu, et le délai de réponse se mesure
toujours sur lui. Un ordre annulé, ou une unité relevée, rend l'unité « prête ».

**Chacun compte ce qu'il peut affecter.** Sur la répartition, les tuiles des
unités portent sur celles que le compte peut affecter. Qui ne fait que lire
compte toutes celles qu'il voit.

## Conséquences

- (+) Un seul chiffre des unités prêtes, le même sur chaque écran, et il ne
  contient plus d'unité sous ordre.
- (−) Une unité dont le responsable ne répond pas reste « en alerte ». L'onglet
  Engagements montre l'ordre qui attend encore son accusé de réception.
