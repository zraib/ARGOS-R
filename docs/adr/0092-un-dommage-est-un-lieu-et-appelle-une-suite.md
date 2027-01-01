# ADR 0092 — Un dommage est un lieu de l'opération, et il appelle une suite

**Statut** : accepté. Complète les ADR 0019 (le relevé des dommages), 0051 (les familles des
abris), 0057 (les tracés) et 0061 (une opération se referme sans rien oublier).

## Contexte

Le relevé des dommages était une liste : un nom de bâtiment, un lieu écrit à la main, un grade,
une habitabilité. Aucune fiche ne disait de quelle opération elle parlait, aucune n'avait de
point sur la carte. On y lisait que douze maisons étaient au sol sans savoir combien de gens
dormaient dehors, ni si quelqu'un s'en occupait. Le constat ne menait à rien.

## Décision

**Une fiche appartient à une opération, et à un point.** Elle dit ce qui est touché (habitation,
bâtiment public, lieu de soins, route ou pont, réseau, autre ouvrage), et l'état se dit avec les
mots de sa nature : une maison est inhabitable, une route est coupée, une ligne est hors service.
Qui voit l'opération voit ses fiches. Une fiche d'avant garde son histoire ; elle demande à être
rattachée et placée.

**Le constat compte les gens sans abri** à l'heure où il est fait. Un nouveau constat les
recompte.

**Chaque constat appelle ce qu'il reste à faire**, calculé, jamais saisi :

| Ce qui est constaté | Ce qui est appelé | Ce qui l'éteint |
| --- | --- | --- |
| des personnes sans abri | les orienter vers un abri | un abri les attend ou les a inscrites, ou un nouveau constat dit qu'elles sont logées |
| une route coupée | un barrage | un barrage en place à moins de 2 km, ou un périmètre qui la contient |
| un bâtiment de grade 4 ou 5 | un périmètre | un périmètre en place qui le contient |
| un accès restreint | un nouveau passage | un constat de moins de 24 heures |
| une fiche sans opération ou sans point | la rattacher, la placer | la correction |

Le geste est au bout de la ligne, pour qui a le droit de le faire ; le tracé s'ouvre sur la carte,
déjà posé au bon endroit.

**Orienter des familles, c'est prévenir l'abri.** La plateforme propose les abris de l'opération,
puis les plus proches, avec les places qui restent une fois retirées celles déjà promises. L'abri
reçoit un avis, retient les places et inscrit les familles à leur arrivée ; celui qui les a
envoyées voit combien sont arrivées. Si elles ne viennent pas, l'abri ou l'expéditeur le dit : les
places se libèrent, et ces personnes redeviennent sans abri.

**Une opération ne se clôt pas tant que des personnes sont sans abri**, comme elle ne se clôt pas
tant qu'un blessé ou un corps attend. Celles qui font route vers un abri n'empêchent rien : l'abri
les attend toujours, et la clôture le rappelle.

**Les dommages sont sur la carte**, avec leur pastille, leur recherche et leur légende. Un disque
blanc au liseré coloré, pour ne pas les prendre pour un moyen : rouge hors d'usage, ambre
restreint, vert en état, et un signe pour qui ne distingue pas les couleurs. De loin ils
s'effacent ; un écran qui parle d'eux les montre de partout.

## Conséquences

- `PUT /api/damage/{id}/site` corrige ce qu'est la fiche sans toucher au constat ; `/api/arrivals`
  tient les annonces. Annoncer demande `damage:update` ; clore une annonce revient à l'abri ou à
  ceux qui orientent.
- Le module `damage` lit les arrivées par un port (`DamageHousing`) ; le calcul des personnes sans
  abri est le même dans l'écran et à la clôture.
- Le relevé entre dans la partie « Terrain » de la fiche d'opération et dans le briefing.
- Une opération supprimée emporte ses fiches et ses annonces.
- 2 km, 24 heures, le grade 4 et le périmètre proposé de 50 m sont des repères de travail, pas des
  normes : ils ouvrent une ligne à faire, l'officier décide.

## Alternatives écartées

- **Inscrire d'office les familles orientées** : on compterait dans l'abri des gens qui n'y sont
  pas, et un proche les y chercherait en vain.
- **Un périmètre posé automatiquement** : un périmètre engage celui qui le trace.
- **Des constats sans point, placés à la commune** : dix maisons d'un même douar tomberaient au
  même endroit, et l'abri « le plus proche » n'aurait plus de sens.
