# ADR 0051 — Les familles d'un abri, et la recherche d'un proche

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0036](0036-abris-rattaches-a-un-incident.md),
  [ADR 0043](0043-un-poste-par-responsable.md) et
  [ADR 0050](0050-qui-signe-une-identite-et-les-pertes-militaires.md)

## Contexte

Un abri portait un nombre d'hébergés et une répartition par âge, sans dire qui s'y trouvait. Une
famille qui appelait pour retrouver quelqu'un n'avait pas d'écran : il fallait ouvrir les
hôpitaux, les morgues et les bilans un par un.

Le commandement a tranché :

- réponse 73 : l'inscription se fait « par famille : nom du chef de famille, nombre de personnes,
  besoins particuliers » ;
- réponse 74 : la recherche d'un proche existe, « pour l'équipe chargée des Actions sociales, qui
  rappelle la famille ». Les Actions sociales sont une attribution de l'équipe opérations du PC
  tactique.

## Décision

**Un registre par abri, tenu par celui qui tient l'abri.** Une famille arrive, se corrige, part.
Le nombre d'hébergés de la fiche suit chaque geste ; il ne descend jamais sous le nombre de
personnes inscrites. Un abri inscrit souvent après coup des familles déjà comptées : la fenêtre
pose la question, et le nombre ne bouge pas.

**On sait toujours où une famille est partie.** Le départ demande la destination. Vers un autre
abri, elle y est annoncée et n'y compte qu'une fois reçue par son responsable. Vers un hôpital ou
un autre lieu, l'endroit est exigé.

**Une demande de proche a trois temps** : chercher, reconnaître, rappeler. L'opérateur inscrit
qui appelle et qui est cherché ; IRIS lit d'un coup les abris, les hôpitaux, les disparus et les
morgues, et classe : même nom et prénom, nom voisin, même nom de famille. Les graphies d'un même
nom (Aït Lahcen, Ait Lahssen, N'Aït Lahsen) se valent. L'opérateur décide ; IRIS ne reconnaît
personne seul.

**La recherche continue sans lui.** Les demandes ouvertes se relisent chaque minute. Une fiche
nouvelle qui ressemble alerte l'équipe et celui qui a pris l'appel, une seule fois. Une simple
parenté de nom s'ajoute aux pistes sans alerter, sauf si la famille n'a donné que ce nom.

**On n'annonce que ce qui est établi.** Un mort dont l'identité n'est pas signée et une personne
déclarée disparue ne ferment pas la demande : l'appel se note, l'écran dit quoi répondre, et
l'équipe est alertée quand la situation change. Un décès signé s'annonce de vive voix. Pour un
militaire, le PC FAR est prévenu aussi.

**Les noms suivent `identities:view`.** Qui ne l'a pas lit le nombre de personnes et les besoins,
sans le nom ni la remarque. Celui qui tient l'abri lit les siens. La recherche est un droit à part,
`relatives` : l'équipe opérations du PC tactique la tient, le chef du PC tactique et
l'administration la lisent.

## Conséquences

- Module hexagonal `families` : `domain/households.ts`, `relatives.ts`, `closeness.ts` ;
  instantanés `households` et `relatives`.
- Rien n'est recopié : une trace est relue dans son registre à chaque lecture. Une personne
  reconnue à l'hôpital, puis transférée, se lit là où elle est.
- Fiche d'un abri : volet « Familles ». Opérations : écran « Recherche d'un proche »
  (`/operations/proches`). Les fenêtres suivent la fenêtre commune (`ComposerModal`).
- La fiche de l'abri refuse un nombre d'hébergés ou une capacité sous le nombre de personnes
  inscrites.
- Effacer un incident efface ses demandes ; un abri qui héberge des familles ne s'efface pas.
- Jeu de démonstration : les abris du séisme d'Al Haouz inscrits par famille, trois appels reçus.
- La répartition par âge de la fiche (enfants, adultes, personnes âgées) reste saisie à la main :
  la réponse 73 ne demande pas les âges.
