# ADR 0044 — Droits selon les réponses du commandement

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0041](0041-moyens-militaires-et-civils.md) et
  [ADR 0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md)

## Contexte

Les ADR 0040 à 0043 ont posé les rôles, les deux côtés, les gestes de conduite et le
poste de chaque responsable. Une partie des droits y suivait des choix provisoires. Le
commandement a répondu aux 86 questions sur les interactions : ses réponses remplacent
ces choix. Cet ADR couvre ce qui touche aux droits ; le parcours des demandes et la
communication viennent dans les suivants.

## Décision

**Affecter une unité est un droit à part.** `unit_assignments` se sépare d'`assignments`,
qui garde l'engagement des personnes, des véhicules et du matériel. Affectent une unité :
le COIA, l'état-major général, la Place d'Armes, le chef et la Cellule opérations du PC
FAR, la Cellule opérations du PC opérationnel. Le Wali ne le fait plus. La Place d'Armes
n'affecte que les unités de sa région. La règle tient dans `unit-assignment.ts` : ordre
d'affectation, besoin servi et unité nommée sur une fiche passent tous par elle.

**Déployer est un droit à part.** `field_deployment` pour un hôpital de campagne,
`morgue_deployment` pour une morgue mobile. Un directeur d'hôpital, civil ou militaire,
déploie ceux du sien : ils sont rattachés à son établissement et en prennent le côté.

**Les noms sont réservés.** `identities:view` ouvre les noms des blessés et des morts. Les
autres comptes reçoivent la fiche sans nom et `namesHidden: true`, pour que l'écran dise
« nom réservé » et non « non identifié ». Deux exceptions que le métier impose : le
responsable d'un hôpital ou d'une morgue lit les noms de son site, et chacun relit ce
qu'il a saisi.

**Chaque côté tient ses fiches.** Une cellule ne modifie, n'ouvre et ne déploie que des
moyens de son côté : fiches, listes nominatives, véhicules, parcs, registre mortuaire. Le
serveur le vérifie (`MeansViewService.assertMaintains`, `sideToCreate`) et l'écran ne
montre pas le geste. En contrepartie, la Cellule logistique du PC opérationnel tient les
hôpitaux, abris, morgues et parcs civils, que personne ne tenait. Faire passer un site
d'un côté à l'autre revient à l'Administration, et un responsable n'ouvre pas d'autre
entité que la sienne.

**Une clôture se fait toujours à deux.** L'exception de l'ADR 0042 disparaît : sans PC
tactique, l'autorité ne clôt plus seule. Proposent désormais le PC tactique et le PC FAR
(chef et opérations), la Cellule opérations du PC opérationnel et le Ministère de
l'Intérieur.

**Le reste.** Les quatre fonctions du PC tactique mettent une unité en œuvre. Mettre un
plan en vigueur s'étend à l'état-major général, à la Place d'Armes, au chef du PC
tactique, au Wali et au Secrétariat Général ; réécrire un plan reste à ceux qui en
rédigent. Le journal d'audit n'est lu que par l'Administration. Le Responsable
Équipement a la messagerie, pas la carte.

## Conséquences

- Un compte qui affecte sans être Place d'Armes n'a pas de limite de région : sa portée
  d'incidents suffit.
- Une clôture demande deux comptes en service. Un poste tenu par une seule personne ne
  peut plus clore un incident, ce qui est voulu.
- Un site créé par une cellule militaire est militaire, donc caché aux civils tant qu'il
  n'est pas partagé.
- Une lecture nouvelle qui sert une victime ou un dossier mortuaire passe par `names.ts` ;
  une écriture nouvelle sur un moyen passe par `assertMaintains`.

## Écarté

- **Masquer les noms seulement à l'écran** : l'API les aurait servis à qui la lit
  directement.
- **Laisser une case « affecter » unique et trier par rôle dans le code** : la matrice
  n'aurait plus dit qui affecte une unité, et l'écran « Rôles & fonctionnalités » aurait
  menti.
- **Permettre à un côté d'ouvrir un site pour l'autre** : celui qui l'ouvre ne pourrait
  ni le corriger, ni toujours le voir.
