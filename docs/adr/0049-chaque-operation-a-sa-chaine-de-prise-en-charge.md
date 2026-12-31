# ADR 0049 — Chaque opération a sa chaîne de prise en charge

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0027](0027-hopitaux-de-campagne-tenus-par-le-serveur.md),
  [ADR 0037](0037-tableaux-de-bord-de-capacite.md) et
  [ADR 0048](0048-le-lit-se-reserve-avant-le-depart.md)

## Contexte

La chaîne de prise en charge s'affichait une seule fois, sur l'accueil de Capacité, avec les
totaux du pays. Elle disait combien de lits restent libres au Maroc, pas où vont les blessés
d'Al Haouz. Le commandement a demandé qu'elle soit aussi propre à chaque incident, dans une vue
éclatée.

Depuis l'ADR 0048, chaque victime appartient à une opération et à un lit : les trajets réels
sont connus. Il manquait une chose. Un hôpital de campagne ne disait pas pour quelle opération
on l'avait monté ; il n'existait dans la chaîne qu'après son premier blessé.

## Décision

**Le serveur compose la chaîne d'une opération**, à `GET /incidents/:id/care-chain`, sous la
même garde que son tableau de bord : unités affectées, points de tri, établissements, morgues,
abris, et entre eux les trajets. Un trajet compte des victimes, demandées, réservées, en route
ou arrivées ; il ne porte ni étiquette ni nom.

**Une pièce est là parce qu'elle sert.** L'unité affectée ou qui a reçu un ordre, le point de
tri ouvert pour l'opération, l'établissement nommé sur la fiche ou visé par une victime, la
morgue nommée ou qui a reçu un corps, l'abri et l'hôpital de campagne rattachés. Le reste du
réseau n'y figure pas.

**Un hôpital de campagne peut dire l'opération qu'il sert** (`incidentId`), comme un abri. On la
choisit au déploiement ou sur sa fiche, parmi les opérations en cours que le compte voit. Un
compte qui ne la voit pas lit « Une autre opération ». Une entrée de tri garde l'opération du
jour de son ouverture : l'hôpital peut en changer, ses blessés d'hier non. Une opération
supprimée libère l'hôpital, il ne ferme pas.

**La vue est éclatée.** En haut l'axe, cinq étapes et leur chiffre : secours, tri, évacuation,
soins, suites. Dessous, chaque étape ouverte sur ses pièces, et entre elles les trajets : trait
plein pour les arrivées, tirets qui avancent pour ceux qui roulent, pointillé pour un lit
demandé ou réservé. Désigner une pièce éteint ce qui ne lui est pas relié. L'évacuation n'a pas
de pièces : ce sont les traits.

**La vue dit ce qui manque.** Rouges sans lit demandé, demande sans réponse depuis dix
minutes, unité empêchée, aucun point de tri ouvert, établissement sans lit libre, corps
encore au point de tri, aucune morgue, abri plein ou à court. Désigner un manque montre les
pièces en cause.

**Pas de trait qu'on ne sait pas.** IRIS ignore quelle unité a amené quel blessé, et quel
rescapé dort dans quel abri. Les unités et les abris sont dans la chaîne, sans trajet.

**Chacun la lit avec ses yeux.** Un compte civil voit « Hôpital militaire » pour l'ensemble des
hôpitaux militaires qu'on ne lui a pas partagés, sans leur nombre ni leurs lits. Les victimes
comptent quand même : ses totaux sont justes.

**Elle s'ouvre à deux endroits** : sur la fiche de l'incident, sous ses chiffres, et sur
l'accueil de Capacité, où l'on passe du réseau entier à une opération
(`/capacite?incident=INC-2616`).

## Conséquences

- La chaîne se relit quand un blessé avance, qu'un ordre change, qu'un hôpital de campagne ou
  une fiche du domaine bouge.
- Sous 900 pixels, les étapes se suivent de haut en bas et les traits deviennent une liste de
  trajets. Le tableau des mêmes données reste à un clic.
- Un responsable d'hôpital de campagne voit l'opération qu'il sert, même hors de sa région.
- Les hôpitaux de campagne de démonstration servent le séisme d'Al Haouz.

## Vérification

- `incident-dashboard/care-chain.spec.ts` : pièces, trajets, manques, opération close.
- `incident-dashboard/incident-dashboard.spec.ts` : la route et sa garde.
- `triage/application/triage.service.spec.ts` : l'entrée d'un hôpital de campagne et son
  opération.
- `field-hospitals/http/field-hospitals.authz.spec.ts` : opération inconnue refusée, tue à qui
  ne la voit pas.
- `apps/web/src/lib/__tests__/care-chain.test.ts` : colonnes, liens, traits.
