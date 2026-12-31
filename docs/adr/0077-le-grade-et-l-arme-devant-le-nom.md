# ADR 0077 — Le grade et l'arme devant le nom

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md)

## Contexte

Le commandement a demandé que le grade **et l'arme** d'un militaire se lisent devant
son nom, partout (réponse 12). Un compte portait un grade, et rien sur l'arme. Le
bandeau, le profil et la liste des comptes montraient le nom sans le grade.

## Décision

**L'arme est un champ du compte**, choisi dans une liste fermée : infanterie,
parachutistes, blindés, artillerie, génie, transmissions, train, matériel, intendance,
santé, Forces Royales Air, Marine Royale, Gendarmerie Royale. Le formulaire ne la
propose qu'à un militaire dont le grade est choisi. Un compte civil n'en porte pas :
le serveur la refuse.

**Le serveur compose ce qui se lit devant le nom**, une seule fois (`rankTitle`) :
« Colonel d'infanterie Tarik Mansouri ». Un « Médecin-Colonel » dit déjà son service :
l'arme ne se répète pas. Tout ce qui signe ou nomme quelqu'un passe par là : canaux,
dispositif, comptes rendus, responsables, annuaire, journal du tableau ORSEC.

**Quand la place manque, c'est le grade qui se coupe**, jamais le nom.

## Conséquences

- Compte : `arme` à la création et à la modification (vide pour la retirer) ; la
  réponse porte aussi `title`. Ailleurs, le champ `grade` d'une identité contient le
  grade et l'arme.
- La session connaît le grade : `POST /api/auth/login` et `GET /api/iam/me`.
- L'aperçu d'un canal ne montre que le nom, pour laisser la place au message.
- Une signature déjà enregistrée garde le grade du jour où elle a été donnée.
- Les comptes de démonstration ont une arme ; celle qu'un administrateur a posée ou
  retirée n'est jamais reprise.
