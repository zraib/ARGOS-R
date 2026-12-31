# ADR 0064 — Le PC qui conduit écrit le point

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0047](0047-le-compte-rendu-monte-le-point-redescend.md), [ADR 0063](0063-avant-et-apres-le-pc-far.md)

## Contexte

Seul le PC FAR écrivait la synthèse au COIA et le point aux autorités civiles. Avant lui et après lui, plus
personne : le COIA décidait d'activer un PC FAR sans rien lire de ceux qui tenaient l'opération, et le Wali ne
recevait plus de point le jour où les militaires se retiraient. Six autres rôles portaient pourtant dans la
matrice le droit d'écrire un rapport, que l'API leur refusait toujours.

## Décision

**Les points d'une opération sont écrits par le PC qui la conduit.**

- **Un PC FAR est actif** : son chef et sa Cellule opérations et synthèse, comme avant.
- **Aucun PC FAR** : le Secrétariat et la Cellule opérations du PC opérationnel de la région. Au COIA, ce
  qu'ils tiennent et ce qui manque ; aux autorités civiles, la situation. Le PC FAR activé, ils lisent sans
  écrire ; le PC FAR parti, ils reprennent.
- **Un point du PC opérationnel porte sa marque** (`desk: "pco"`). Les civils relisent donc aussi celui qu'il
  adresse au COIA : il ne compte que les unités civiles, tait les pertes militaires, et l'API refuse qu'il
  nomme un moyen militaire non partagé, comme pour tout texte lu par des civils.
- **La matrice dit ce qui est vrai** : `reports:create` revient à ces quatre rôles et à l'administration ;
  `reports:update` et `reports:archive` disparaissent, un point publié ne se corrige pas.
- **Un compte rendu tendu ou débordé prévient aussi la cellule logistique** du PC tactique, du PC FAR ou du PC
  opérationnel, selon le côté de l'entité : c'est elle qui ravitaille et renforce.

## Conséquences

- (+) Le COIA lit une opération avant d'y envoyer un PC FAR, et la suit après son départ.
- (+) Les numéros continuent : une seule suite de points par station, quel que soit le PC.
- (−) Le Wali ne rédige pas : il dirige le PC opérationnel, dont le Secrétariat écrit.
- La démonstration a un compte de plus, `o.kadiri` (Cellule opérations, Casablanca-Settat), où trois incidents
  n'ont pas de PC FAR.
