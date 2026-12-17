# ADR 0036 — Un abri peut servir une opération

- **Statut :** accepté
- **Date :** 2026-12-17
- **Portée :** `apps/api` : champ `incidentId` des abris (`domain.types.ts`,
  DTO de création et de modification, `domain.service.ts`), masquage
  `incidentElsewhere` (`incident-reach.ts`, `GET /api/shelters`,
  `GET /api/catalog`, données du Copilot), tableau de bord d'incident
  (`engagement.shelters`), graines v14, contrat. `apps/web` :
  `lib/shelter-incident.ts`, fenêtres d'ajout et de modification d'un abri,
  fiche d'abri, liste Abris, sélection sur la carte, tableau de bord du
  responsable d'abri, tableau de bord d'incident, cadrage de la carte des
  fenêtres (`lib/map/plan.ts`, `LocationPreviewMap`). Complète l'ADR 0035.

## Contexte

Depuis l'ADR 0035, une morgue mobile peut être engagée sur un incident, et la
fenêtre propose un point à 2–3 km de lui. Un abri n'avait pas ce lien : on ne
savait pas quelle opération il servait, le tableau de bord d'un séisme ne
montrait pas où logeaient ses sinistrés, et l'abri ouvert pour une crise
restait, sur l'écran, un abri parmi d'autres. Or un abri ouvre souvent pour
une crise précise : les familles d'un village détruit sont logées dans la
localité voisine.

## Décision

1. **Un rattachement facultatif.** Un abri peut porter `incidentId`,
   l'incident dont il accueille les sinistrés. Sans rattachement, c'est un
   abri permanent ou pré-positionné, comme avant. Le rattachement se choisit
   à la création (« Opération servie », en tête de l'étape du lieu) et se
   change ou se retire dans la fenêtre de modification (`""` détache). Le
   serveur refuse un incident inconnu (404) sans rien écrire.
2. **Le même droit et la même portée qu'avant.** Rattacher demande la
   permission de créer ou de modifier l'abri, et que l'incident soit dans la
   portée du compte (ADR 0032) ; hors portée, la réponse est 404 comme pour un
   incident inexistant. Retirer un rattachement reste permis à qui modifie
   l'abri.
3. **Un point proposé dans la localité voisine.** Quand on choisit
   l'incident à la création, la fenêtre propose un point entre 3 et 15 km de
   lui, hors de la zone touchée : la localité la plus proche à au moins 3 km
   si elle est à moins de 15 km, sinon un point à 5 km dans sa direction. La
   cascade (région, province, commune) et la ville se remplissent ; la carte
   montre l'incident avec des cercles de 3 et 15 km, cadrée pour voir à la
   fois l'incident et le point. L'opérateur peut déplacer le point. La morgue
   mobile garde ses 2–3 km : elle doit être près du sinistre, l'abri à
   l'écart.
4. **L'incident tu à qui ne le voit pas.** Pour un lecteur hors de la portée
   de l'incident, la liste des abris, le catalogue et les données du Copilot
   remplacent `incidentId` par `incidentElsewhere: true` : l'écran dit « Une
   autre opération », sans identifiant ni titre.
5. **Le responsable d'abri voit l'opération de son abri.** L'abri rattaché
   compte parmi les entités engagées sur l'incident : le compte affecté à cet
   abri voit l'incident qu'il sert, et lui seul.
6. **L'abri sur l'opération.** Le tableau de bord d'un incident a une partie
   « Abris » sous les moyens engagés (nom, ville, hébergés sur capacité), et
   le fil de l'incident note l'ouverture d'un abri pour l'opération, son
   rattachement et son détachement. La fiche d'abri, la liste Abris, la
   sélection sur la carte et le tableau de bord du responsable d'abri
   affichent l'opération servie, avec un lien quand le lecteur voit
   l'incident.
7. **La suppression d'un incident détache ses abris.** Les abris restent ;
   seul le lien disparaît. Un abri dont l'incident n'existe plus ne renvoie
   plus vers lui.
8. **Démo.** Les abris de démonstration d'Al Haouz (AB-01, AB-02, AB-03,
   AB-05, AB-06) servent le séisme INC-2616 ; AB-04 reste hors opération.
   Graines v14 : les abris de démonstration intacts sont mis à jour, ceux
   qu'on a modifiés ne bougent pas.

## Conséquences

- Un abri ne sert qu'une opération à la fois. Un abri qui loge les
  sinistrés de deux crises se rattache à la principale.
- Le rattachement ne donne aucun droit sur l'incident à qui tient l'abri, au
  delà de le voir (point 5).
- Le point proposé est géométrique, comme celui de la morgue mobile : il ne
  sait rien des routes coupées, du relief ni des bâtiments disponibles.
- Les hébergés ne sont pas encore reliés aux personnes du registre de
  triage : le nombre reste déclaré à la main.
- Le masquage suit la portée au moment de la lecture : un compte dont la
  portée change voit l'opération apparaître ou disparaître sans que l'abri
  ait changé.

## Alternatives écartées

- **Un rattachement obligatoire** : beaucoup d'abris sont permanents ou
  ouverts avant toute crise ; un incident fictif les encombrerait.
- **Plusieurs incidents par abri** : rare, et le tableau de bord compterait
  les mêmes places deux fois.
- **Proposer l'abri à 2–3 km comme la morgue mobile** : c'est souvent encore
  dans la zone touchée ; on loge les familles dans la localité voisine, là où
  les bâtiments tiennent.
- **Montrer l'identifiant de l'incident à tous** : il trahirait une opération
  que le lecteur n'a pas à connaître (ADR 0032).
