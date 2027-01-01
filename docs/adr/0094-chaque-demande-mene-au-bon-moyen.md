# ADR 0094 — Chaque demande mène au bon moyen et finit par une arrivée

**Statut** : accepté. Complète les ADR 0024 (la file du répartiteur), 0028 (les mouvements de
transport), 0041 (moyens militaires et civils), 0045 (le parcours d'une demande) et 0081 (la
recommandation suit le besoin).

## Contexte

La répartition ne connaissait qu'une réponse : engager une unité. De l'eau, des couvertures, un
lit de réanimation ou quarante places d'abri recevaient donc une unité, choisie par une note sur
cent que personne ne savait lire. Le matériel des parcs, les lits des hôpitaux et les places des
abris étaient sur d'autres écrans ; les convois vivaient dans un troisième onglet, sans dire à quoi
ils répondaient. Et une demande était « servie » à l'instant où l'on cliquait : celui qui attendait
l'eau ne savait pas si elle était partie, celui qui l'avait envoyée ne savait pas si elle était
arrivée.

## Décision

**À chaque demande, les moyens qui peuvent y répondre**, le plus direct d'abord :

| Ce qui est demandé | Par quoi on répond |
| --- | --- |
| vivres et matériel | le matériel d'un dépôt, ou une unité |
| évacuation | un hôpital qui a des lits, ou une unité |
| places d'abri | un abri qui a des places, du matériel, ou une unité ; du matériel d'abord si la demande nomme des tentes ou des vivres |
| soins | une unité, ou du matériel médical |
| unités | une unité |

Chaque liste va du plus proche au plus lointain, avec ce que le lieu a vraiment : lits libres,
places libres, articles en stock. Un dépôt qui a ce qui est demandé passe devant un dépôt plus
proche qui ne l'a pas. Un hôpital de campagne évacue vers un hôpital fixe.

**La demande dit elle-même ce qu'il faut.** « Engins du génie pour rouvrir la piste » cherche une
unité du génie, pas une unité médicale parce que l'opération est un séisme. Sans rien de nommé, la
nature du besoin parle, puis celle de l'opération. La note sur cent disparaît : on lit le délai, les
capacités couvertes et la disponibilité, et l'on choisit de classer par l'un ou par l'autre. Une
unité employée ailleurs n'est jamais « la mieux placée » ; on peut la prendre, et l'écran dit de
quelle opération on la retire.

**Un convoi répond à une demande.** Il se compose déjà rempli : départ, destination, durée estimée.
Ce qu'on charge sort du dépôt à l'inscription et y revient si le convoi est annulé. Une demande
servie par un convoi annulé revient dans la file, avec la raison.

**Une demande a quatre temps** : demandée, répondue, en chemin, arrivée. Elle n'est finie qu'à
l'arrivée du moyen. Celui qui l'attendait le dit d'un bouton, « Le convoi est là » ; pour une
évacuation, c'est celui qui conduit le convoi, car le demandeur n'est pas à l'hôpital.

**Chaque côté conduit ses convois** et ouvre ses dépôts. Un civil suit le convoi militaire qui lui
apporte ce qu'il a demandé, et peut le dire arrivé, sans lire d'où il vient ni avec quels véhicules.

**Orienter des personnes vers un abri** revient aussi à ceux qui répondent aux demandes, et plus
seulement à ceux qui relèvent les dommages. Quand tous ont leur place, la demande est réglée et dit
où.

## Conséquences

- `POST /api/dispatch/needs/{id}/convoy` inscrit le convoi et sert la demande d'un geste ;
  `POST /api/dispatch/requests/{id}/received` dit l'arrivée. Un besoin servi porte `served.step`
  (`waiting`, `moving`, `arrived`).
- `POST /api/arrivals` accepte `damage:update` ou `dispatch:update` : `@RequirePermission` prend
  plusieurs permissions, dont une suffit.
- Ce qui répond est calculé dans `lib/answers.ts` ; le classement des unités reste dans
  `lib/reco.ts`.
- La répartition a trois vues : les demandes, les unités engagées, les convois. Les opérations
  qu'on peut renforcer sans demande suivent les demandes, à la même place.
- Les mots de la demande sont cherchés en français, en anglais et en arabe ; un mot inconnu ne
  bloque rien, la nature du besoin prend le relais.

## Ce qui a été écarté

- Choisir le moyen à la place du répartiteur. IRIS classe et explique ; une personne décide.
- Calculer un trajet par la route. Il n'y a pas de moteur d'itinéraire hors ligne : la durée est
  estimée à vol d'oiseau avec un détour, dite comme telle, et se corrige.
