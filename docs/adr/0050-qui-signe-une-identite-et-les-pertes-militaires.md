# ADR 0050 — Qui signe une identité, et les pertes militaires à part

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0012](0012-service-morgue-chaine-de-garde.md),
  [ADR 0041](0041-moyens-militaires-et-civils.md) et
  [ADR 0044](0044-droits-selon-les-reponses-du-commandement.md)

## Contexte

Toute personne qui tenait un dossier de corps pouvait le déclarer « identifié », et une morgue
mobile proposait les mêmes gestes qu'une morgue fixe. Un hôpital qui annonçait un décès avec un
nom créait un dossier déjà « identifié ». Un militaire tué comptait dans le bilan de tous, y
compris celui que lit le Wali.

Le commandement a tranché :

- réponse 70 : les pertes militaires se comptent à part, « et les civils ne voient pas ce
  chiffre » ;
- réponse 71 : la morgue mobile reçoit, prélève et transfère ; l'identification finale et la
  restitution se font dans une morgue fixe ;
- réponse 72 : le responsable de la morgue fixe valide l'identité, en notant l'autorité qui a
  signé, procureur ou police technique.

## Décision

**Une identité se valide à la morgue fixe, avec une autorité.** Passer un dossier à
« identifié » ou « restitué » demande l'autorité signataire ; sans elle, le serveur refuse. La
référence de l'acte (nom du signataire, numéro du procès-verbal) se note à côté. La date et le
nom de qui valide se posent d'eux-mêmes si l'écran ne les envoie pas.

**Celui qui répond de la morgue valide.** Tant qu'un compte en est responsable, lui seul (et
l'Administration) valide et remet le corps. Un site sans responsable reste tenu par ceux qui le
gèrent déjà et lisent les noms, sinon ses dossiers n'avanceraient plus. `GET /morgues` le dit
site par site (`validates`) : l'écran montre les gestes permis et n'en déduit aucun. Les autres
complètent le dossier sans le valider.

**Le nom d'un hôpital est une préliminaire.** Un décès annoncé avec un nom arrive « en cours » :
la morgue vérifie, comme pour un nom donné sur le terrain.

**Les pertes militaires ne s'additionnent à rien.** Elles ont leur compteur
(`Incident.militaryLosses`), jamais ajouté au bilan ni aux totaux. Une personne nommée porte la
marque « Militaire » ; elle relève ce compteur au lieu de relever le bilan.

**Un civil ne sait pas qu'on les compte.** Son incident n'a pas ce champ, même à zéro. La
personne et son dossier n'apparaissent pas dans ses listes, et la chaîne de prise en charge ne
compte pas ce corps : aucune différence ne laisse deviner le nombre. Une exception, la morgue où
le corps se trouve : son responsable civil lit le dossier qu'il tient, sans la marque. Un compte
civil qui envoie ces champs reçoit un 403.

**La synthèse au COIA les porte, le point aux civils jamais.** Les chiffres
`military_dead`, `military_injured` et `military_missing` n'existent que dans la synthèse.

## Conséquences

- Les fenêtres du bilan, d'une personne, d'une identification, des prélèvements, de la remise à
  la famille, d'un transfert et d'un décès à l'hôpital suivent la fenêtre commune
  (`ComposerModal`). « Suivre le dossier » disparaît : prélever et remettre sont deux gestes
  distincts.
- La morgue se choisit partout sur la même liste : la rattachée ou la régionale d'abord, puis
  les plus proches, sans celles qui sont pleines. Au départ d'une morgue mobile, les fixes
  passent devant.
- Le bilan s'ouvre aussi depuis la page de l'incident, pas seulement depuis le registre.
- Une fiche corrigée n'envoie que ce qui a changé ; un champ vidé s'efface.
- Jeu de démonstration, version 18 : trois dossiers identifiés portent leur autorité, l'incident
  INC-2616 porte des pertes militaires.
- Un corps validé avant cette règle, sans autorité, se remet après l'avoir notée.
