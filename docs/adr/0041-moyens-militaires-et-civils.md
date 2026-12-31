# ADR 0041 — Moyens militaires et civils : qui voit, qui engage, qui demande

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0040](0040-roles-selon-le-dispositif-orsec.md), sur trois
  points : qui affecte une unité, ce que lit un collaborateur civil, qui déclare

## Contexte

L'ADR 0040 pose que la chaîne militaire commande et que les civils collaborent.
Il laissait deux questions ouvertes : ce que les civils voient des moyens
militaires, et qui commande les unités de la Protection civile, de la Sûreté et
des Forces auxiliaires. Le commandement a répondu (31 décembre 2026) :

- un compte civil ne voit des moyens militaires « rien, sauf ce que le PC FAR lui
  partage » ;
- le PC opérationnel demande un moyen militaire au chef du PC FAR, et « le COIA
  est dans la boucle » ;
- la Protection civile, la Sûreté nationale et les Forces auxiliaires relèvent du
  PC opérationnel, en coordination avec le PC tactique ;
- la Gendarmerie Royale garde sa hiérarchie : on lui adresse des demandes ;
- le PC opérationnel modifie un incident comme les militaires ;
- un abri ou une morgue peut être tenu par des militaires ou des civils : sa fiche
  le dit ; chaque moyen est marqué « militaire » ou « civil » partout.

## Décision

**Chaque moyen a un côté** (`shared/sides.ts`, redit par `lib/sides.ts` au poste) :

| Moyen | Militaire | Civil |
| --- | --- | --- |
| Unité, d'après son corps | FAR, Gendarmerie Royale, corps inconnu | Protection civile, Sûreté nationale, Forces auxiliaires |
| Hôpital, fixe ou de campagne | réseau militaire | tous les autres |
| Abri | si sa fiche le dit | sinon |
| Morgue | si sa fiche le dit ; sinon comme l'hôpital qui l'abrite ; une morgue mobile | sinon |

Un moyen dont le côté est inconnu est tenu pour militaire : se tromper dans ce sens
cache un moyen, se tromper dans l'autre en révèle un.

**Chaque côté affecte ses unités.** Le COIA et le PC FAR affectent les militaires ;
le Wali et la Cellule opérations du PC opérationnel affectent les civiles. Le PC
tactique met en œuvre les unes et les autres, une fois affectées. Le droit reste
`assignments:create` ; le côté s'ajoute par-dessus (`assignableSides`).

**Un compte civil ne voit un moyen militaire que s'il lui est partagé.** Le partage
se fait sur un incident (`Incident.shares`), par le COIA ou le PC FAR, moyen par
moyen ; il vaut pour tous les comptes civils qui voient l'incident et se retire. Un
seul service tranche (`MeansViewService`) et toutes les lectures passent par lui :
registres, fiche et tableau de bord d'incident, ordres, besoins, mouvements,
comptes rendus, carte. Les textes libres, qui peuvent citer un nom, sont tus (fil,
main courante, formulaires ICS) ou masqués (« Moyen militaire »). Un test ouvre
toutes les lectures de l'API avec des comptes civils et cherche un nom militaire
(`means-privacy.authz.spec.ts`) ; une nouvelle route doit s'y déclarer.

**Un responsable est civil ou militaire comme l'entité qu'il tient.** Le directeur
d'un hôpital civil est un civil.

**Une demande dit à qui elle s'adresse.** Un besoin de la file porte `from` et `to`.
Adressé au PC FAR, il prévient le chef, les opérations et la logistique du PC FAR
déployés sur l'incident, et tous les comptes du COIA. Adressé au PC opérationnel, il
prévient ses opérations, sa logistique et le Wali de la région. Il ne se sert
qu'avec une unité du côté à qui il s'adresse, et se refuse avec un motif, que
l'auteur reçoit. Une unité militaire qui sert une demande civile est partagée
d'office sur l'incident.

**On n'ordonne pas à la Gendarmerie Royale.** La boucle est la même (émis, accepté ou
refusé) ; l'écran dit « Demander » et rappelle qu'elle peut refuser.

**Une fenêtre pour tous les gestes.** Les fenêtres de ce chantier emploient
`ComposerModal` : les étapes à gauche, l'aperçu et ce qui manque à droite, comme
l'ajout d'une unité, d'un hôpital ou d'un abri. Toutes les fenêtres d'ajout et de
modification y passeront.

## Conséquences

- Le Ministère de l'Intérieur perd le tableau de bord national, qui compte les moyens
  militaires. Il garde la carte, les incidents et les registres.
- Le Wali et le PC opérationnel lisent le personnel et le matériel, des entités
  civiles seulement.
- Les postes de commandement restent visibles de tous : savoir à qui s'adresser n'est
  pas connaître les moyens.
- Un civil qui corrige une fiche ne peut pas en retirer un moyen qu'il ne voit pas :
  le serveur le conserve.
- Un abri et une morgue déjà enregistrés sont civils tant que leur fiche ne dit rien.
- Reste à faire : les canaux de communication. Les lignes d'ordre publiées dans le
  canal d'un incident nomment les unités, et les civils le lisent. La refonte de la
  communication sépare les canaux militaires du canal commun.

## Écarté

- **Montrer les moyens militaires sans leur nom ni leur position** : c'était la piste
  de l'ADR 0040, écartée par la réponse du commandement.
- **Un partage par compte ou par rôle** : le PC FAR aurait eu à penser à chacun ;
  l'incident suffit, et l'on sait ce que les civils voient en ouvrant sa fiche.
- **Filtrer à l'écran** : ce qui part du serveur est lu.
