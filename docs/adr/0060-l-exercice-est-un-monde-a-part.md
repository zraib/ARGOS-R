# ADR 0060 — L'exercice est un monde à part

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0043](0043-un-poste-par-responsable.md), [ADR 0053](0053-le-message-flash-s-accuse.md), [ADR 0055](0055-le-circuit-d-un-communique.md)
- **Complété par** : [ADR 0108](0108-un-exercice-joue-un-scenario.md) — un exercice peut s'ouvrir sur un scénario du registre, dont il emporte la fiche

## Contexte

Le commandement veut un mode exercice : « les mêmes écrans avec un bandeau Exercice, et rien ne se mélange
au réel » (réponse 83). S'entraîner sur la station, c'est déclarer, activer un PC FAR, donner des ordres,
recevoir des blessés, publier, avec les vrais comptes et les vrais moyens.

Marquer chaque incident « exercice » et filtrer partout ne tient pas cette promesse. Un ordre d'exercice
prendrait une unité au réel, un blessé fictif entrerait au bilan, et il suffirait d'un filtre oublié dans une
des trois cent soixante routes. Chaque service garde en plus son état en mémoire, seul de son espèce : deux
situations dans un même processus finiraient par se toucher.

## Décision

**Un exercice est une seconde instance de la même API, lancée par la station.** Elle n'écoute que la station
(`127.0.0.1`, port libre), écrit ses fichiers dans `/data/exercices/ex-n/` et ne reçoit ni la base, ni le
secret des sessions, ni l'envoi d'e-mails, ni le port des traceurs. La station en tient la porte sous
`/api/exercise-world`.

- **Un jeton par monde.** Entrer (`POST /exercises/{id}/enter`) rend un jeton signé par un secret tiré au
  hasard pour cet exercice. Celui du réel n'ouvre rien dans l'exercice, et l'inverse non plus.
- **Chacun y entre avec son compte, son rôle et l'entité qu'il sert.** Les comptes sont relus à chaque
  entrée, sans mot de passe ni code. Le mot de passe, le profil, les comptes et les réglages ne se changent
  que dans le réel.
- **Le COIA, l'état-major général et l'administration ouvrent, ferment, rouvrent et effacent.** Un seul
  exercice est ouvert à la fois, tous les comptes sont prévenus, personne n'y entre sans le vouloir.
- **Deux départs.** « Avec nos moyens » : les unités, hôpitaux, abris, personnels, stocks et plans du moment,
  tous rendus disponibles, sans incident, sans victime et sans message. Aucun nom de blessé ou de mort ne sort
  du réel. « Situation toute faite » : les incidents et moyens d'exemple.
- **On sait toujours où l'on est.** Un bandeau et un cadre jaunes couvrent chaque écran, fenêtres comprises ;
  l'onglet du navigateur commence par « EXERCICE ». Un communiqué copié ou une réponse de l'assistant exportée
  en PDF portent la mention.
- **Le réel reste en vue.** Le bandeau relit le réel toutes les vingt secondes et sonne quand une vraie alerte
  ou un vrai message Flash arrive. Un geste y ramène, sans nouvelle connexion.
- **Fermer ramène tout le monde au réel** et garde l'exercice avec son bilan. Il peut être rouvert là où il
  s'était arrêté, ou effacé pour de bon.

L'onglet garde sa place dans `sessionStorage` et la page se recharge en entrant comme en sortant : aucune
donnée d'un monde ne reste en mémoire dans l'autre. Deux onglets peuvent être l'un dans le réel, l'autre dans
l'exercice.

## Conséquences

- Une route nouvelle marche dans l'exercice sans rien écrire de plus. Une variable d'environnement qui
  ouvrirait une porte vers le réel doit être ajoutée à la liste coupée (`exercise-env.ts`).
- L'exercice ouvert prend la mémoire d'une seconde API, et reprend avec la station après un redémarrage. Ceux
  qui y étaient y rentrent seuls.
- Le journal d'audit de l'exercice vit en mémoire : il n'entre pas dans celui de la station, et se perd à la
  fermeture. L'ouverture, la fermeture et l'effacement, eux, sont au journal réel.
- La météo, les séismes et les avions restent ceux du réel : ce sont des lectures, rien n'en part.
- Un compte entré dans un exercice paraît hors ligne dans le réel. Le bandeau l'avertit en vingt secondes au
  plus, pas à la seconde.
- Ce qui change au réel pendant l'exercice (une unité ajoutée, un lit pris) n'y entre pas : la photo date de
  l'ouverture.

## Alternatives écartées

- **Une marque « exercice » sur chaque fiche** : une seule lecture oubliée mélange les deux mondes.
- **Deux applications Nest dans un même processus** : l'enregistrement de l'état et une partie des réglages
  sont propres au processus, pas à l'application.
- **Une seconde station Docker** : elle demande quelqu'un pour l'installer et la remplir ; l'exercice doit
  s'ouvrir d'un bouton.
