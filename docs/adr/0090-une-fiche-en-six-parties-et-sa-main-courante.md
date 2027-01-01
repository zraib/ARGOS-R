# ADR 0090 — Une fiche en six parties, et sa main courante

**Statut** : accepté. Complète les ADR 0042 (le dispositif), 0047 (les points), 0049 (la
chaîne de prise en charge) et 0089 (une opération se suit).

## Contexte

La fiche d'une opération empilait treize panneaux sur une seule page. Chaque refonte y avait
ajouté le sien. Pour lire les ordres, il fallait passer le dispositif, la vigilance, les
plans, les moyens de la région, les tracés, les points et les communiqués.

Elle n'avait plus de main courante. Une version précédente tenait un « tableau des actions
entreprises » (heure, événement, action). Il n'en restait qu'un fil écrit par la plateforme :
qui avait appelé, ce qu'on avait décidé, et pourquoi, ne s'écrivait nulle part. Le tableau
ORSEC a la sienne, mais elle est celle du plan, pas celle d'une opération.

## Décision

**La fiche se lit en six parties**, dans l'ordre où l'on en a besoin en prenant son poste :
situation, moyens, victimes, terrain, journal, documents. La partie ouverte est dans
l'adresse. L'en-tête reste au-dessus : ce qu'est l'opération, son étape, ce qu'elle attend et
de qui. Le geste attendu est au bout de la phrase qui le demande. Une partie dont le compte
n'ouvrirait rien ne se propose pas.

**La main courante est écrite par ceux qui conduisent.** Une ligne dit l'heure des faits (pas
celle de la saisie), ce qui s'est passé, ce qui a été fait, et d'où on le tient. L'événement
ou l'action suffit. Une ligne inscrite plus de dix minutes après les faits le dit.

**Une ligne ne s'efface pas.** Elle se corrige, et ce qu'elle disait reste lisible dessous ;
ou elle se raye avec un motif, et reste barrée. Une main courante où une ligne peut
disparaître ne prouve rien. L'opération close, elle est figée.

**Chaque côté tient la sienne.** Les militaires et les civils ont leur numérotation. Une ligne
reste de son côté, sauf si son auteur la montre à l'autre ; ce choix se refait à chaque ligne.
Une ligne montrée aux civils ne peut pas nommer un moyen militaire qu'ils ne voient pas : le
serveur la refuse en disant lequel. Les corrections d'une ligne ne sont lues que de son côté.

| | Inscrit, corrige, raye | Lit |
| --- | --- | --- |
| Militaires | COIA, PC FAR, PC tactique | tous les comptes militaires qui voient l'opération |
| Civils | PC opérationnel : secrétariat, opérations, logistique | tous les comptes civils qui la voient |
| Administration | non | oui |
| Responsables d'entité | non | non : leur compte rendu est leur écrit |

**Le journal réunit deux sources.** La main courante et le fil que la plateforme tient
d'elle-même se lisent ensemble, jour par jour, et se filtrent. Le fil automatique est plus
discret et le dit : il ne se lit pas comme une ligne écrite par quelqu'un.

**Il s'imprime.** La feuille va du premier fait au dernier, en noir, sans rien de l'écran.

**Un civil ne conclut pas à tort.** Quand un PC FAR conduit une opération dont aucune unité ne
lui est montrée, la fiche ne dit plus « aucune unité, affectez-en » : elle dit que les unités
sont menées par le PC FAR.

## Conséquences

- Module `logbook` de l'API, hexagonal ; instantané du même nom ; fonctionnalité `logbook` de
  la matrice ; événement temps réel `logbook`, sans alerte.
- Inscrire se fait depuis la fiche, et depuis la carte sur une opération choisie.
- `components/ui/PrintSheet` sert à toute feuille imprimée ; il n'y en avait aucune.
- La carte d'un écran est `components/operations/MapFragment` : l'accueil et la fiche
  montrent la même, réduite à leurs couches.

## Alternatives écartées

- **Reprendre la main courante du tableau ORSEC.** Elle raconte un plan, parfois sur plusieurs
  opérations, et n'est pas ouverte au PC tactique.
- **Transformer le fil automatique en lignes modifiables.** On ne saurait plus ce que la
  plateforme a constaté et ce que quelqu'un a écrit.
- **Des panneaux repliables sur une seule page.** Chacun en laisse d'autres ouverts : on
  retrouve la même colonne, avec plus de clics.
