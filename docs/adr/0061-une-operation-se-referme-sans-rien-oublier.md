# ADR 0061 — Une opération se referme sans rien oublier

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md), [ADR 0045](0045-parcours-d-une-demande.md), [ADR 0057](0057-perimetres-barrages-et-itineraires.md)

## Contexte

Une opération jouée de bout en bout, chaque rôle à sa place, a montré que la clôture ne fermait que la fiche.
L'unité restait « déployée », ses hommes et ses véhicules engagés, les demandes dans la file, les convois
prévus au tableau, les tracés prévus sur la carte. On pouvait clore avec des blessés encore au point de tri.
Les responsables n'en savaient rien, et le PC FAR pouvait se retirer en laissant un barrage à personne.

## Décision

**Chaque module dit ce qu'une opération tient encore, et ce qu'il en advient.** `ClosingService` rassemble
leurs réponses (`GET /incidents/{id}/standing`). Trois sorts, pas davantage.

| Sort | Ce qui est concerné |
| --- | --- |
| **Empêche de clore** | un blessé qui attend à un point de tri, un blessé en route, un corps qui attend une morgue ([ADR 0070](0070-un-mort-a-un-chemin.md)) |
| **Prend fin avec la clôture** | les unités, relevées ; les personnes et les véhicules, rendus à leur entité ; les demandes de l'opération, retirées ; les convois prévus, annulés ; les tracés prévus, effacés ; les points de tri, fermés |
| **Reste après elle** | les abris, les hôpitaux de campagne et les morgues mobiles, avec leurs demandes ; les convois en route ; le matériel à rendre ; les tracés en place |

- **La clôture est refusée tant qu'un blessé attend** (409, avec les points et les nombres). La proposer reste
  permis : la fenêtre montre ce qui manque.
- **On voit avant de décider.** Les fenêtres « Proposer » et « Valider » montrent la liste, et la fiche la garde
  dès la proposition. Après la clôture, la fiche montre ce qui reste, jusqu'à ce que tout soit rendu.
- **Une unité arrivée a fini sa mission ; une unité qui ne l'était pas est relevée.** Ni l'une ni l'autre ne
  reçoit une alerte par ordre : chaque responsable apprend la clôture une fois, avec le mot de celui qui a
  clos, et l'alerte ouvre son poste.
- **On n'envoie plus personne sur une opération close** (409), sauf pour ce qui lui survit : la demande d'un
  abri ou d'un hôpital de campagne trouve encore une unité ou un convoi.
- **Le PC FAR se retire une fois ses tracés levés** (409). C'est la suite de la réponse 11 : son chef propose
  la fin, le COIA la prononce, personne n'hérite d'un barrage oublié.
- **Une opération s'archive quand plus rien ne sert pour elle** (409).
- **Le poste d'un site le lui rappelle** : « L'opération est close », avec le geste qui reste (rattacher
  l'abri, replier l'hôpital, transférer les corps).

Un compte ne lit que ce qu'il a le droit de voir : un collaborateur civil lit les blessés et l'abri, pas les
unités militaires. Le refus, lui, compte tout.

## Conséquences

- Un module qui attache quelque chose à un incident s'inscrit auprès de `ClosingService`, dans son registrar.
  S'il l'oublie, la chose survit à la clôture sans que personne la voie.
- Une partie qui échoue à se ranger est notée au journal technique et n'empêche pas les autres.
- Rouvrir une opération ne rappelle personne : les unités relevées se réaffectent.
- Une unité nommée sur deux incidents n'est relevée que par la clôture du dernier.

## Alternatives écartées

- **Refuser la clôture tant que tout n'est pas rangé à la main** : vingt gestes chez dix personnes, et
  l'opération resterait ouverte faute de l'un d'eux.
- **Tout fermer d'un coup** : un abri plein ne se vide pas parce qu'un séisme est « clos ».
- **Un événement « incident clos » que chacun écoute** : il range, mais ne dit rien avant la décision.
