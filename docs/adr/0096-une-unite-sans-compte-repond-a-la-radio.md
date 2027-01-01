# ADR 0096 — Une unité sans compte répond à la radio

**Statut** : accepté. Complète les ADR 0046 (les ordres), 0061 (la clôture), 0063 (le retrait du
PC FAR) et 0089 (les étapes d'une opération).

## Contexte

Une crue a été rejouée du signalement à la clôture, avec quatorze comptes, puis un feu conduit par
le seul PC opérationnel. Cinq endroits laissaient l'opération sans suite.

- **Un ordre muet.** Seul le responsable d'une unité accuse réception. Une unité que personne ne
  tient dans IRIS, ou dont le responsable n'a jamais ouvert sa session, restait « en attente » pour
  toujours : le PC tactique ne pouvait pas confirmer son arrivée, et à la clôture sa mission
  passait pour annulée.
- **Un bilan qui contredisait le tri.** Quatre blessés au poste médical avancé, et « Blessés : 0 »
  sur la fiche, dans la synthèse et au retour d'expérience.
- **Une opération close qui ne finissait pas.** Le PC FAR restait debout et ses officiers
  désignés, sans que rien ne le rappelle au COIA.
- **Un travail que personne ne peut donner.** Sans cellule logistique désignée, la route coupée
  attendait un bon de travail sans dire pourquoi il ne venait pas.
- **Une étape en défaut à tort.** Une opération conduite par le PC opérationnel affichait le
  dispositif comme manquant.

## Décision

**Le poste note ce que l'unité lui dit.** Quand aucun compte en service ne tient l'unité, celui qui
a donné l'ordre, sa fonction, un niveau au-dessus ou le PC tactique note sa réponse, pas à pas :
ordre reçu, en route, sur zone, mission finie. L'écran dit pourquoi le bouton est là : « Personne
ne tient cette unité dans IRIS. Appelez-la, puis notez ici sa réponse. » La réponse garde le nom du
poste qui l'a notée, et le journal dit « par radio ».

**Un compte qui répond garde la main.** Dès qu'un responsable a ouvert sa session, lui seul
répond : personne n'accepte à sa place, et une unité civile garde son droit de refuser. « En
service » veut dire que le compte a été ouvert ou activé. La même règle vaut pour un lit demandé :
si le responsable de l'établissement n'est jamais venu, le lit est réservé sur la dernière
déclaration et l'écran demande de confirmer par radio, comme pour un établissement sans
responsable.

**Noter une réponse n'est pas prendre la place.** Valider l'identité d'un corps et tenir le tri d'un
hôpital de campagne restent à leur responsable dès qu'il est désigné, même s'il n'a pas encore
ouvert sa session. Ce sont des actes qu'il signe, pas des réponses qu'on relaie.

**Rendre l'unité reste à qui l'a affectée.** Le PC tactique note « reçu » et « en route », confirme
l'arrivée, et déclare finie une tâche qu'il a donnée. La fin d'une affectation revient à celui qui
l'a donnée, ou au-dessus.

**Le tri compte dans le bilan.** Le chiffre lu est le plus haut des trois : ce qui a été déclaré,
les victimes nommées, celles passées par le tri. Un blessé laissé libre reste un blessé. Les
militaires se comptent à part, dans les pertes militaires. Un infecté ou un contaminé trié est déjà
dans son propre compteur : il ne devient pas un blessé de plus.

**Close, l'opération attend encore la fin de son PC FAR.** L'étape « Mettre fin au PC FAR » paraît
sur la fiche et sur l'accueil du COIA. Un tracé encore en place s'ouvre d'un clic.

**Un geste qui n'est pas le vôtre dit à qui il revient.** Sur la fiche d'un dommage, chaque suite
nomme qui s'en charge. Si l'opération n'a pas de logistique, la ligne mène là où la désigner.

**Le PC opérationnel peut conduire seul.** Hors opération critique, dès qu'une unité est engagée
sans PC FAR, le dispositif est en place : « Conduite par le PC opérationnel ».

## Conséquences

- `POST /api/missions/:id/radio` (`missions:update`), corps `{ step }`. L'étape est nommée : deux
  postes qui notent la même réponse n'en font pas avancer deux, le second reçoit `409`. `403` si un
  compte tient l'unité.
- `gestures` gagne `relay`, et la mission porte alors `nextAnswer`. Les réponses notées restent
  dans `radio`.
- `UsersService.answers(kind, id)` dit si un compte en service répond pour une entité.
  `holdersOf` reste la liste de ceux qu'on prévient, et ce qui réserve un geste à son
  responsable.
- Le module `triage` pose ses comptes dans le domaine (`setTriaged`), comme ses lits réservés. Le
  chiffre déclaré est gardé à part : une fiche de tri retirée fait redescendre le bilan. Poser un
  compte ne retire pas à une ligne de démonstration sa marque.
- Un jalon se lit en toutes lettres au fil (« EN ROUTE »), plus par sa clé.
