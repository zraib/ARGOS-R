# ADR 0062 — Chaque pas prévient celui qui fait le suivant

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0046](0046-un-ordre-militaire-ne-se-refuse-pas.md), [ADR 0061](0061-une-operation-se-referme-sans-rien-oublier.md)

## Contexte

En jouant une opération entière, on a relu la cloche de chaque rôle après chaque geste. Cinq silences
arrêtaient le travail :

- l'état-major général et le Ministère de l'Intérieur, qui suivent tout le pays (réponses 1 et 22),
  n'apprenaient pas un incident déclaré par un autre ;
- le PC tactique met les unités en œuvre (réponse 50), et n'était pas prévenu qu'on lui en affectait une, ni
  qu'on la lui retirait ;
- celui qui avait donné un ordre ne savait ni qu'une unité civile le refusait, ni qu'il était accompli ;
- un hôpital de campagne, une morgue mobile ou un abri s'ouvrait sans que le terrain le sache ;
- un moyen militaire partagé avec les civils (réponse 25) n'était annoncé à aucun d'eux.

## Décision

**Une alerte part vers celui qui a quelque chose à faire ensuite, et vers lui seul.**

| Ce qui arrive | Qui l'apprend |
| --- | --- |
| Un incident est déclaré | COIA, état-major général, Ministère de l'Intérieur ; Place d'Armes, Wali, PC opérationnel et responsables de la région |
| Une unité est affectée | son responsable (l'ordre), le PC tactique (à mettre en œuvre), la Place d'Armes dont elle part si l'opération est dans sa région |
| Une unité est relevée ou reprise | son responsable, le PC tactique, et celui qui l'avait affectée si un autre la prend |
| Un ordre est refusé ou accompli | celui qui l'a donné, et ceux qui tiennent la même fonction |
| Un hôpital de campagne, une morgue mobile ou un abri sert l'opération, ou cesse | celui qui tient le site, le PC tactique, le chef et la logistique du PC FAR ; les cellules opérations et logistique du PC opérationnel si le moyen est civil ou partagé |
| Un moyen militaire est partagé | le Wali, le Secrétariat Général et la cellule opérations du PC opérationnel de la région |

- **Jamais celui qui vient de faire le geste**, et jamais deux fois pour le même pas.
- **Une alerte ne révèle rien.** Un compte civil n'apprend pas qu'une morgue mobile militaire s'ouvre ; il
  l'apprend le jour où le PC FAR la partage, et l'alerte disparaît de sa cloche si le partage est repris.
- **Une alerte mène quelque part** : le poste du responsable, ou la fiche de l'opération pour un PC. La Place
  d'Armes n'est donc pas prévenue d'une opération qu'elle ne verrait pas.

## Conséquences

- Un geste nouveau qui laisse la main à quelqu'un doit dire à qui. `MeansNotices` porte les sites et les
  partages, `OrderNotices` les ordres, `DeclarationService` les déclarations.
- Le Ministère de l'Intérieur et l'état-major reçoivent toutes les déclarations du pays, quelle que soit la
  gravité.

## Alternatives écartées

- **Tout envoyer à tous ceux qui voient l'opération** : une cloche qui sonne pour rien ne se lit plus.
- **Un réglage par compte** : le jour où il compte, personne ne l'a relu.
