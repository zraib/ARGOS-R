# ADR 0091 — Le briefing : établi sur les données, signé, présenté, donné

**Statut** : accepté. Complète les ADR 0017 (l'assistant derrière le serveur), 0041 (les
moyens de chaque côté), 0089 (une opération se suit) et 0090 (la fiche et sa main courante).

## Contexte

Une version précédente avait une fenêtre de briefing posée sur la carte : bilan, anticipation,
renseignement, actions entreprises. Elle a disparu avec les refontes. Elle écrivait ses chiffres
à part, dans une fenêtre que son auteur seul voyait, et rien ne disait ce qui avait été dit, par
qui, ni à quelle heure.

Un officier qui prend la parole devant un état-major a besoin de trois choses : un texte déjà
rempli par ce que la plateforme sait, le droit de l'écrire à sa main, et un écran que toute la
salle lit.

## Décision

**Six parties, toujours les mêmes** : situation, actions entreprises, anticipation, objectifs,
concept d'opération, actions à entreprendre.

**Le texte s'établit sur les données de l'opération** (`lib/briefing.ts`, sans appel réseau ni
état). Une ligne par fait, chacune lue dans un registre : bilan, chaîne de prise en charge, main
courante, dernier point, comptes rendus, vigilance du lieu, plans déclenchés, tracés, demandes.
Ce que la plateforme ne sait pas n'est pas dit, et rien n'est inventé : une province sans donnée
de vigilance n'est pas annoncée calme.

**Un officier le signe.** Il part de ces données ou du dernier briefing signé, corrige, et signe.
Le texte signé est figé, numéroté, avec son heure et son nom. Un nouveau briefing ne remplace pas
l'ancien : il le suit. Un briefing faux se retire avec son motif, et reste au registre, barré.
Entre deux signatures, « Données en direct » montre où en est l'opération à l'instant.

**Chaque côté a le sien, et peut en donner une version à l'autre.** Les militaires et les civils
ont leur numérotation, et chacun garde le sien pour référence. Donner un briefing, c'est écrire ce
que l'autre côté en lira : la plateforme propose le texte sans les pertes militaires, sans les
moyens qu'il ne voit pas et sans les actions qui ne le regardent pas ; l'officier relit et envoie.
Le serveur refuse un texte qui nomme un moyen caché, en disant lequel. L'autre côté ne lit jamais
le texte d'origine ni le motif d'un retrait.

| | Signe, donne, retire | Lit |
| --- | --- | --- |
| Militaires | COIA, PC FAR, PC tactique | tous les comptes militaires qui voient l'opération |
| Civils | PC opérationnel : secrétariat, opérations, logistique | tous les comptes civils qui la voient |
| Administration | non | oui |
| Responsables d'entité | non | non |

Ce sont les droits de la main courante : qui la tient sait ce qu'il y a à dire.

**Il se lit partout où l'on en a besoin.** Une page du menu, avec l'opération suivie ; une fenêtre
qui flotte sur la carte, se déplace, se replie et se redimensionne ; une présentation en plein
écran, une idée par page, qui s'avance au clavier, avec la carte de l'opération à côté de la
situation ; une feuille imprimée ; le registre des briefings signés dans les documents de la fiche.

**L'assistant ne fait que resserrer la rédaction.** Il reçoit le texte, rend les mêmes six
parties, et l'officier relit avant de signer. Une partie dont un chiffre a changé ou disparu est
refusée : celle de l'officier reste.

## Conséquences

- Module `briefings` de l'API, hexagonal ; instantané du même nom ; droits de `logbook`. Événement
  temps réel `briefings` ; un avis dans la cloche à ceux qui lisent, sauf à celui qui a signé.
- Tâche `briefing-draft` de l'assistant.
- Le texte signé reste dans la langue où il a été écrit ; les titres des parties suivent l'écran.
- Le texte est établi dans le navigateur, sur ce que ce compte a le droit de lire : deux comptes
  aux droits différents n'ont pas le même point de départ. Le texte signé, lui, est le même pour
  tous ceux de son côté.
- Le serveur reconnaît un moyen caché à son nom. Une périphrase (« l'hôpital près du col ») passe :
  la relecture par l'officier reste nécessaire.

## Alternatives écartées

- **Un texte écrit entièrement par l'assistant** : un briefing engage celui qui le signe, et un
  modèle peut se tromper de chiffre sans que personne ne le voie dans une salle.
- **Un seul briefing commun aux deux côtés** : il faudrait y taire ce que les civils ne lisent pas,
  et les militaires n'auraient plus le leur.
- **Une version civile produite sans relecture** : le filtre retire ce que la plateforme connaît,
  pas ce que l'officier a ajouté de sa main.
