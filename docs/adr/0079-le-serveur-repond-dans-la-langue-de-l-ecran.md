# ADR 0079 — Le serveur répond dans la langue de l'écran

**Statut** : accepté

## Contexte

L'interface existe en français, en anglais et en arabe. Les refus du serveur,
eux, n'existaient qu'en français : un écran en arabe affichait « Un PC FAR
conduit déjà INC-2616. » au milieu de ses propres phrases. Ces refus ne sont
pas des détails techniques : ils disent pourquoi un geste ne passe pas et à qui
le demander. Il y en a environ sept cents.

Deux défauts plus petits allaient avec :

- quelques refus montraient un code interne (« accepted », « repair ») dans une
  phrase française ;
- une saisie que le contrat n'admet pas recevait la phrase anglaise de la
  bibliothèque de validation.

## Décision

- **Le code garde ses phrases en français, là où la règle se lit.** Rien ne
  change pour qui écrit une règle : pas de clé à inventer, pas de fichier à
  ouvrir pour comprendre un refus.
- **L'écran dit sa langue** dans l'en-tête `Accept-Language`. Un filtre
  d'erreur (`common/i18n/language.filter.ts`) retrouve la phrase dans le
  catalogue et l'envoie dans cette langue. Le statut, le code et les autres
  champs ne changent pas. Sans en-tête, ou pour une autre langue : le français.
- **Le catalogue a pour clé la phrase française**, `{0}`, `{1}`… à la place de
  ce qui varie (`common/i18n/catalogue/`). Un nom propre reste tel quel ; un
  rôle, une nature, un état ou un champ se traduit à son tour
  (`common/i18n/values.ts`).
- **Un test relit le code** et refuse une phrase sans anglais ou sans arabe,
  comme une traduction dont la phrase n'existe plus.
- Une saisie refusée se dit en une phrase par champ, dans les trois langues.
- Un refus dit l'état d'une fiche avec ses mots, jamais avec son code.

## Conséquences

- Une nouvelle phrase d'erreur demande deux lignes dans le catalogue ; le test
  donne le fichier et la ligne qui l'écrivent.
- Le fil des événements, l'historique d'une fiche et le journal d'audit restent
  dans la langue où ils ont été écrits : ce sont des traces, les mêmes pour tous.
- Une phrase inconnue du catalogue part en français plutôt que de disparaître.
- L'assistant a déjà sa langue (elle part avec la question) ; il ne passe pas
  par ce catalogue.

## Alternatives écartées

- **Des clés à la place des phrases** : sept cents endroits à changer, et des
  règles illisibles sans leur dictionnaire.
- **Un code d'erreur par refus, traduit par l'interface** : deux listes à tenir
  d'accord entre deux paquets, et un refus muet dès que l'une est en retard.
- **Une phrase générale par statut quand l'écran n'est pas en français** : elle
  aurait caché la seule information utile, la raison.
