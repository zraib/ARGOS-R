# ADR 0046 — Un ordre militaire ne se refuse pas

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0007](0007-missions-boucle-fermee.md) et
  [ADR 0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md)

## Contexte

Un responsable d'unité pouvait refuser un ordre, et seul le compte qui l'avait émis pouvait
l'annuler. Une unité pouvait servir deux incidents à la fois, et rien ne disait qui
l'emportait quand le COIA et le PC FAR la voulaient tous les deux.

Le commandement a fixé la règle (réponses 33 et 56 à 59) : une unité militaire ne refuse
pas, elle signale un empêchement et celui qui l'a affectée décide ; la Gendarmerie Royale
reçoit une demande, pas un ordre ; le responsable de l'unité accuse réception, puis le PC
tactique confirme l'arrivée ; si le COIA et le PC FAR veulent la même unité, le COIA
l'emporte, le PC FAR est prévenu et l'unité change d'incident.

## Décision

**L'ordre oblige, ou il demande.** Un ordre donné à une unité des Forces Armées Royales
porte `binding` : le refus rend 403. Une unité civile, ou de la Gendarmerie Royale, garde le
choix d'accepter ou de refuser avec un motif.

**Un empêchement se tranche.** L'unité écrit ce qui l'empêche. L'ordre reste ouvert et
attend une décision : le maintenir avec une consigne, ou relever l'unité. Si l'unité reprend
l'ordre d'elle-même, l'empêchement est levé.

**Un ordre appartient à la fonction, pas à la personne.** Le maintenir, l'annuler ou
reprendre l'unité revient à celui qui l'a donné, à la même fonction, ou au niveau au-dessus.
L'échelle tient dans `missions/domain/chain.ts` : PC tactique, Place d'Armes, PC FAR, puis
COIA et État-major. Le PC opérationnel tient la sienne pour les unités civiles.

**Une unité ne sert qu'un incident.** L'affecter ailleurs annule son ordre en cours, clôt ses
tâches, la retire de la fiche de l'incident qu'elle quitte et prévient celui qui l'avait
affectée. Le geste rend 409, avec l'explication, si l'ordre vient d'un niveau au-dessus ou
si l'autre incident est hors de portée du compte.

**Le PC tactique confirme l'arrivée.** L'unité se dit sur zone, le PC tactique de l'incident
reçoit l'alerte et confirme.

**Le serveur dit ce que chacun peut faire.** Chaque mission arrive avec ses `gestures`.
L'écran montre ces gestes et aucun autre.

## Conséquences

- Une unité lit l'incident où un ordre l'envoie, même hors de sa région : la portée d'un
  responsable suit ses boucles ouvertes (`serving.registrar.ts`).
- Chaque pas a son alerte : ordre reçu, empêchement, ordre maintenu, unité relevée, unité
  reprise, arrivée à confirmer. Les écrans ouverts relisent les missions aussitôt
  (événement `missions`), sans attendre le relevé de 15 secondes.
- Nommer une unité sur la fiche d'un incident lui donne l'ordre, avec les mêmes suites
  ([ADR 0071](0071-cocher-une-unite-c-est-donner-l-ordre.md)).
- Un ordre d'avant cet ADR n'a pas `binding` : il garde l'ancienne règle jusqu'à sa clôture.
