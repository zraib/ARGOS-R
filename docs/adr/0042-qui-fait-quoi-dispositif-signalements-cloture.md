# ADR 0042 — Qui fait quoi : dispositif militaire, signalements, clôture

- **Statut** : accepté, 31 décembre 2026
- **Amendé par** : [ADR 0044](0044-droits-selon-les-reponses-du-commandement.md) (clôture toujours
  à deux, qui affecte, qui met en œuvre)
- **Amende** : [ADR 0040](0040-roles-selon-le-dispositif-orsec.md) et
  [ADR 0041](0041-moyens-militaires-et-civils.md) sur les gestes de conduite

## Contexte

Les rôles suivent le dispositif ORSEC et chaque moyen a un côté. Il restait à dire
par quels gestes une opération s'ouvre, se conduit et se ferme. Jusqu'ici :

- déclarer un incident suffisait à tout ouvrir ; rien ne disait si un PC FAR le
  conduisait, ni depuis quand ;
- un responsable qui voyait un événement n'avait aucun moyen de le dire ;
- une liste déroulante faisait passer un incident à « clos », sans auteur ni motif ;
- le niveau d'alerte national se changeait par l'API, jamais à l'écran.

Le commandement a répondu (31 décembre 2026) : le COIA « déclenche un PC FAR pour un
incident ou mission », « l'affectation d'une unité se fait à partir du COIA ou PC
FAR, la mise en œuvre au niveau du PC tactique », et une liste nominative dit qui
signale, déclare, confirme, active, propose et valide.

## Décision

| Geste | Qui |
| --- | --- |
| Signaler un événement | Place d'Armes, PC FAR opérations, chef et opérations du PC tactique, responsables d'entité, Wali, Secrétariat Général, PC opérationnel opérations |
| Confirmer, rattacher ou écarter un signalement | COIA, état-major général, chef et opérations du PC FAR, Ministère de l'Intérieur, PC opérationnel opérations |
| Déclarer un incident | COIA, état-major général, chef et opérations du PC FAR, Ministère de l'Intérieur, Administrateur |
| Activer un PC FAR | COIA, Administrateur ; le Ministère de l'Intérieur en fait la demande |
| Installer un PC tactique | COIA, chef du PC FAR |
| Mettre une unité en œuvre | chef et opérations du PC tactique |
| Proposer la clôture | chef et opérations du PC tactique |
| Valider la clôture, rouvrir, archiver | COIA, état-major général, Ministère de l'Intérieur, Administrateur |
| Changer le niveau d'alerte | COIA, état-major général, Ministère de l'Intérieur, Administrateur |

**Le dispositif est sur l'incident.** `Incident.command` porte la demande, le PC FAR
(qui l'a activé, ses quatre fonctions, sa fin) et les PC tactiques, un par zone.
`command.rules.ts` dit ce qui est permis dans chaque état, sans rien connaître du
reste ; `CommandService` l'applique, désigne les officiers et prévient.
`DeploymentService` tient la composition à jour quand un officier est désigné ou
retiré ailleurs.

**Le Ministère de l'Intérieur active en demandant.** Le commandement lui donne le
droit d'activer ; or un civil ne voit pas les moyens militaires, donc ne peut pas
choisir des officiers. Son geste alerte le COIA aussitôt, l'incident porte
« Attend le COIA », et le COIA compose.

**Un PC FAR peut conduire plusieurs incidents.** Le COIA lui en confie un de plus au
lieu d'en activer un second (`far.leadId`) ; la composition se lit et se change sur
l'incident d'origine.

**Une mission sans incident vit comme un incident.** Même fiche, mêmes gestes,
marquée « Mission ».

**Un signalement n'est pas un incident.** Il a son registre (`signals`), son numéro et
son auteur. Celui qui tranche ouvre l'incident, le rattache à un incident ouvert ou
l'écarte avec un motif, que l'auteur reçoit. On ne tranche pas son propre signalement.

**La clôture se fait à deux.** Le PC tactique propose avec un motif ; une autre
personne valide ou renvoie. Un incident sans PC tactique n'a personne pour proposer :
l'autorité le clôt seule, avec un motif. La liste des statuts ne propose plus « clos ».
On n'archive que ce qui est clos.

**Une seule fenêtre à la fois, ouverte de partout.** `commandWindow` (magasin) dit
laquelle ; `CommandWindows` la monte. La fiche, le registre, la mosaïque, la barre
haute et la cloche ouvrent les mêmes. Toutes emploient `ComposerModal`.

**Un seul bouton ressort.** `pressingGesture` dit le geste que l'incident attend de ce
compte ; les autres restent à côté, sans presser.

**Le menu ne montre que ce qui se lit.** Un écran dont le rôle n'a pas le droit de
lecture disparaît du menu, sans attendre que l'Administrateur ferme le module.

## Conséquences

- La mosaïque et le registre ouvrent sur « Attend votre décision » : demandes de
  dispositif, signalements, clôtures et fins de PC FAR à trancher.
- Un officier n'a qu'une opération : l'activer ailleurs le retire de la première. La
  fenêtre le dit devant son nom. Le jeu de démonstration compte une équipe en réserve.
- Le nom d'un compte se lit avec son grade une seule fois, partout
  (`leadLabel`).
- L'API refuse `st: "closed"` par la modification ordinaire : un client écrit avant
  cette décision doit passer par `closure`.
- Rien ne relance encore celui qui tarde à trancher : les délais et l'escalade
  viennent avec les interactions entre cellules.

## Écarté

- **Laisser le Ministère de l'Intérieur composer le PC FAR** : il aurait fallu lui
  montrer les officiers et les unités, contre la règle de l'ADR 0041.
- **Un signalement comme incident « à confirmer »** : il aurait compté dans les
  chiffres nationaux, ouvert un canal et une carte avant que quiconque l'ait lu.
- **Une clôture à un seul geste avec confirmation** : la même personne aurait jugé son
  propre travail.
