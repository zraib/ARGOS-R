# ADR 0099 — Un civil lit ce qu'il voit, et rien de faux

**Statut** : accepté. Complète les ADR 0041 (qui voit les moyens militaires), 0061 (ce que la
clôture entraîne) et 0089 (les étapes d'une opération).

## Contexte

Un compte civil ne reçoit pas les moyens militaires qu'on ne lui partage pas. Les écrans, eux,
concluaient de ce vide. Relus côte à côte avec le COIA, douze comptes lisaient sur les mêmes
opérations :

- « Aucun ordre donné sur cette opération », là où quatre ordres étaient partis ;
- « Unités : 0 » et « Affecter des unités · COIA, PC FAR ou PC opérationnel », là où une compagnie
  était sur zone ;
- l'étape « Conduite » sur une opération qui n'avait encore personne ;
- « Écrire le point de situation · PC FAR », quand le PC FAR venait de l'écrire au seul COIA ;
- « Plus rien ni personne n'est engagé pour cette opération », au moment de **valider une clôture**
  qui relève une compagnie militaire. Le Ministère de l'Intérieur valide des clôtures.

Ne pas révéler un moyen et nier son existence sont deux choses. La seconde fait décider de travers.

## Décision

**L'écran dit ce que le compte voit, et que c'est ce qu'il voit.** « Aucune unité civile engagée »,
« Aucun ordre à une unité civile », « Visibles de vous ». Ces phrases sont vraies qu'il y ait ou non
des militaires.

**La phrase est la même dans les deux cas.** Un texte qui changerait quand une unité est cachée la
révélerait. Le briefing donné aux civils est comparé, dans un test, avec et sans unité militaire :
il doit être identique.

**Une étape qu'on ne voit pas n'est ni faite ni à faire.** Sans unité visible, l'engagement et la
conduite sont en pointillé, et la ligne dit « Dispositif, suite non visible ». Ce que tous voient
reste dit : un PC FAR en place, une clôture proposée.

**Ce qui est attendu reste vrai pour qui le lit.** Un PC FAR conduit : « Le PC FAR conduit
l'opération. » Il n'y en a pas : « Voir s'il faut des unités civiles · PC opérationnel », avec le
bouton pour qui les affecte.

**Avant de clore, la liste dit ce qu'elle tait.** « Cette liste ne dit rien des moyens militaires
qui ne vous sont pas partagés. S'il y en a, la clôture les relève aussi. » Elle le dit toujours à un
civil, donc ne révèle rien.

**Un registre où chaque côté tient le sien est vide « à lire ».** Main courante, briefings, comptes
rendus, formulaires, points, convois : « Aucune ligne à lire », et non « Rien n'est encore
inscrit ». C'est vrai des deux côtés.

**Un ordre signé d'une fonction n'appartient qu'à sa région.** Le PC opérationnel de Marrakech-Safi
comptait, et pouvait relever, une unité affectée par celui du nord. Une boucle est « la sienne » hors
de sa portée quand elle nomme le compte ou l'entité qu'il tient, jamais par la seule fonction.

**Les mots mis à la place d'un nom se traduisent.** « Hôpital militaire », « Morgue militaire », et
les échelons du réseau (CHU, CHR, CHP, hôpital militaire général) se lisent dans la langue de
l'écran.

## Conséquences

- `StageMark` gagne `unseen` ; `nextStep` rend `units_civil`, ou `conduct` avec `led`.
- `BriefingFacts.forCivils` remplace `unitsUnseen`, qui dépendait de ce qui était caché.
- Un nouvel écran vide se demande d'abord qui le lit : vide, ou vide pour lui ?
- Sur une opération sans unité civile, un civil ne sait pas si des militaires y sont. C'est le choix
  de l'ADR 0041 ; le PC FAR y répond en partageant le moyen.

## Alternatives écartées

- **Donner aux civils l'étape réelle, calculée au serveur** : « Conduite » dirait qu'une unité
  militaire est engagée, que personne ne leur a partagée.
- **« Des moyens militaires ne vous sont pas montrés »**, affiché seulement quand il y en a : même
  fuite.
