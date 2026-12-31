# ADR 0080 — Les unités de la démonstration ont reçu leurs ordres

**Statut** : accepté

## Contexte

Une unité que la fiche d'un incident nomme a reçu un ordre (ADR 0071). Le jeu de
démonstration y faisait exception : ses fiches nommaient treize unités, et le
registre des missions restait vide par principe, « une mission naît d'un geste
réel ». La station montrée se contredisait donc à l'écran :

- le séisme d'Al Haouz affichait deux unités engagées et « 0 boucle » ;
- le responsable du 3e Bataillon du Génie, déployé, n'avait aucun ordre reçu ;
- la carte ne reliait aucune unité à son incident ;
- les délais d'intervention n'avaient rien à mesurer.

Le mot n'aidait pas : « boucle opérationnelle » est le nom d'un principe de
conception (ADR 0007), pas celui de ce qu'un officier donne.

## Décision

- **Chaque unité nommée par une fiche de démonstration a son ordre**, donné par
  celui que la doctrine désigne : la Place d'Armes ou le PC FAR pour un moyen
  militaire, le PC opérationnel pour un moyen civil. Il est terminé quand
  l'opération est close, ouvert sinon. Deux tâches du PC tactique montrent la
  suite sur le séisme, dont un empêchement tranché.
- **Les heures se comptent depuis l'incident**, et un pas encore à venir n'a pas
  eu lieu. Un ordre intact est réécrit au démarrage : il avance avec l'heure.
- **Un geste d'opérateur l'emporte.** L'ordre de démonstration porte `seeded`,
  que le premier geste fait tomber ; ensuite la démonstration n'y touche plus.
  Une unité retirée de la fiche, ou partie à une autre opération, n'en reçoit pas.
- **`SEED_DEMO_DATA=off` n'en sème aucun** et efface ceux qui restent intacts.
- Semer n'est pas un geste : ni événement au fil, ni alerte.
- **L'écran dit « ordres »**, dans les trois langues. « Boucle » reste le nom du
  principe dans la documentation technique.

## Conséquences

- Une station de démonstration déjà en service reçoit ces ordres à la mise à
  jour, pour les unités que ses fiches nomment encore.
- Un test tient la règle : une unité ajoutée à une fiche de démonstration sans
  son ordre le fait échouer.

## Alternatives écartées

- **Dériver un ordre de la fiche à l'affichage** : un ordre sans émetteur, sans
  heure et sans suite, qu'aucun geste ne pourrait poursuivre.
- **Vider les fiches de démonstration de leurs unités** : juste, mais il ne
  resterait rien à montrer.
