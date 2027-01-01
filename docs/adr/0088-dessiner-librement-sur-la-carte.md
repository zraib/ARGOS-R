# ADR 0088 — Dessiner librement sur la carte

**Statut** : accepté. Complète l'ADR 0057 (tracés de la conduite) et l'ADR 0087 (la carte).

## Contexte

On pouvait tracer un périmètre, un barrage ou un itinéraire. Ce sont des consignes : elles
préviennent toute l'opération, se mettent en place, se lèvent, et sept fonctions seulement
les donnent. Il manquait tout le reste de ce qu'on fait d'ordinaire sur une carte : pointer
un endroit, entourer un secteur, montrer un axe, écrire un mot. Les versions précédentes
avaient une boîte à dessin, perdue avec la refonte des rôles.

Une boîte à dessin sans règle pose trois problèmes : un trait rouge se prend pour une route
fermée ; chacun encombre la carte des autres ; un dessin oublié reste après l'opération.

## Décision

**Deux choses différentes, dans un seul outil.** « Dessiner » ouvre deux palettes :

| | Zonage de l'opération | Croquis |
| --- | --- | --- |
| Ce que c'est | une consigne | une idée, un repérage, une explication |
| Sortes | périmètre, barrage, itinéraire | repère, texte, flèche, trait, main levée, zone, cercle |
| Qui | les fonctions de l'ADR 0057 | tous ceux qui lisent la carte, sauf l'Administration qui regarde |
| Qui est prévenu | toute l'opération | personne |
| Trait | plein, ou tireté s'il est prévu | trait plein ; zone en pointillé fin et fond léger |

Les deux ne se confondent donc pas : une zone de croquis est en pointillé, sans cerne blanc,
et aucun croquis ne prend le panneau d'un barrage.

**L'auteur choisit qui le voit** : lui seul, son côté (les militaires ou les civils), ou tous.
Par défaut, son côté. Un croquis rattaché à une opération n'est lu que par ceux qui la voient,
et quitte la carte quand elle se clôt. Un croquis montré à tous ne peut pas nommer un moyen
militaire que les civils ne voient pas ; le serveur le refuse en disant lequel.

**L'auteur reprend et efface.** Les fonctions de commandement de son côté peuvent effacer un
croquis partagé sur leur opération : une carte se tient propre. Le superadmin aussi. Personne
d'autre ne modifie le dessin d'un autre.

**Un croquis devient une consigne.** Qui a le droit de tracer voit « En faire un périmètre »
(un itinéraire, un barrage) sur la fiche du croquis : la forme et le nom sont repris, et le
croquis laisse la place au tracé. On prépare donc en dessinant, puis on commande.

**Un seul geste pour tout.** Toucher pose un point, un fil suit le curseur jusqu'au suivant,
une poignée ajuste. La main levée se tire d'un trait ; le navigateur l'allège avant l'envoi
(400 points au plus). Le nom, la couleur et les lecteurs se choisissent pendant qu'on
dessine, sans seconde fenêtre ; ils sont gardés pour le croquis suivant.

**La carte passe au plan dès l'échelle d'une région.** Sur la sphère, la position d'un trait
dépend de sinus que certaines cartes graphiques arrondissent : au zoom d'une opération, une
zone tombait à 400 m des points posés. Le globe reste pour la vue du pays et du monde ; entre
les zooms 7,5 et 8,5 il se fond dans le plan (`GLOBE_PROJECTION`).

## Conséquences

- `apps/api` : module `sketches` (`CRQ-n`, instantané `sketches`, événement temps réel
  `sketches`), routes `/api/sketches`. Le serveur dit ce que chaque compte peut faire de
  chaque croquis (`may`).
- `apps/web` : `components/drawing` (le panneau commun), `components/sketches`,
  `lib/sketches.ts`, `components/map/layers/draft.ts` (le dessin en cours, commun aux deux)
  et `layers/sketches.ts`.
- Un clic choisit le trait le plus proche, sinon la plus petite zone : un croquis dans un
  périmètre reste accessible, et l'inverse.
- Un croquis n'entre ni dans le calcul des itinéraires coupés, ni dans les alertes, ni dans
  le bilan de clôture.
