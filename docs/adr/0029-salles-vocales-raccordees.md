# ADR 0029 — Les salles vocales sont raccordées : la voix passe d'un poste à l'autre, le serveur tient qui est dans la salle

- **Statut :** accepté ; les salles ne se créent plus à la main, chaque canal a son appel ([ADR 0052](0052-les-canaux-suivent-l-organisation.md))
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/voice/`, contrat
  (`VoiceBoardView`, `VoiceJoined`, `VoiceRoomView`), événements temps réel
  `voice` et `voiceSignal`, identifiant d'onglet sur le flux temps réel
  (`GET /comms/stream?tab=`), salles vocales créées par l'administration
  (`kind` de `POST /comms/channels`) ; participants de démonstration retirés
  du centre de communication. `apps/web` : `lib/voice.ts`, `lib/voice-call.ts`,
  `lib/realtime/tab.ts`, `lib/store/slices/voice.ts`, `components/voice/`
  (panneau de la salle, bandeau d'appel), écran
  `/operations/communication`. `deploy/` : `VOICE_ICE_SERVERS`,
  `VOICE_MAX_PER_ROOM`.

## Contexte

Le centre de communication montrait, avec le jeu de démonstration, une salle
vocale peuplée de quatre participants inventés dont deux « parlaient » en
permanence, et un bouton « Rejoindre » désactivé sous la mention « l'audio
n'est pas encore raccordé sur cette station ». Aucune voix ne passait : une
salle vocale n'existait que pour la démonstration, et l'administration ne
pouvait en créer aucune.

Une station IRIS tourne sur un réseau local, souvent sans Internet. Les
navigateurs savent se parler directement (WebRTC) ; il leur faut seulement
quelqu'un pour se présenter les uns aux autres.

## Décision

1. **La voix passe directement d'un navigateur à l'autre** (WebRTC, maillage
   complet : chaque poste envoie sa voix à chacun des autres). Le serveur ne
   la reçoit pas, ne la mixe pas et ne l'enregistre pas. Pas de serveur média
   à installer, à dimensionner ou à protéger.
2. **Un module `voice` dans l'API**, hexagonal comme `transport` :
   `domain/`, `ports/`, `application/`, `infrastructure/`, `http/`, avec son
   test d'architecture. Il tient **en mémoire** qui est dans chaque salle (nom,
   initiales, micro coupé, heure d'entrée) : une participation est une
   liaison ouverte, pas un document. Un redémarrage de l'API coupe de toute
   façon les liaisons ; garder des participants reliés à rien ferait mentir
   la liste.
3. **Une salle vocale est un canal du centre de communication** de nature
   `voice`. La station en a une dès le départ (« PC Opérations », groupe
   « SALLES VOCALES ») ; l'administration en crée d'autres comme un canal
   texte (`comms_admin:create`), avec le même choix de membres. Une salle
   réservée n'admet que ses membres (403).
4. **Routes**, toutes sous `comms:view` : `GET /comms/voice` (chaque salle et
   qui y est, les serveurs STUN/TURN, la taille des salles),
   `POST /comms/voice/:id/join` (entrer ; rend les présents), `…/leave`,
   `…/mute` (dire qu'on a coupé son micro), `…/signal` (relayer une offre,
   une réponse ou un candidat réseau). Entrer et sortir sont audités ; le
   micro et la mise en relation, trop fréquents, ne le sont pas.
5. **Un compte n'a qu'une place.** Entrer dans une salle fait quitter toute
   autre (autre salle, autre onglet). Chaque entrée tire une **session** au
   sort ; les messages de mise en relation sont adressés à une session, et
   le serveur ne les relaie qu'entre deux sessions présentes **dans la même
   salle** (409 sinon). Il n'en lit que la forme (type, taille), jamais le
   contenu.
6. **La place tient tant que l'onglet garde sa liaison.** Le poste tire au
   sort un identifiant d'onglet à son chargement et le donne en ouvrant son
   flux temps réel (`?tab=`) et en entrant dans une salle. Quand le dernier
   flux de cet onglet se ferme, le participant a **15 secondes** pour se
   relier ; sinon il sort, même si le même compte reste ouvert dans un autre
   onglet. Un onglet fermé ou planté ne laisse donc pas de fantôme. Fermer
   la page envoie aussi une sortie immédiate.
7. **Celui qui entre appelle chacun des présents** ; les présents ne font que
   répondre. Il n'y a jamais deux offres croisées entre deux postes.
8. **Taille d'une salle** : 8 participants par défaut (`VOICE_MAX_PER_ROOM`,
   2 à 16). Au-delà, l'entrée est refusée (409) : en maillage, chaque poste
   envoie sa voix autant de fois qu'il y a d'autres participants.
9. **Réseau** : sur le réseau local, les postes se joignent directement, sans
   aucun serveur tiers ; aucun serveur STUN public n'est configuré par défaut
   (souveraineté, ADR 0006). Des postes sur des réseaux différents ont besoin
   d'un serveur TURN de l'organisme, déclaré dans `VOICE_ICE_SERVERS` et
   servi aux postes par `GET /comms/voice`.
10. **Le micro exige HTTPS** (ou la station elle-même en `localhost`) : c'est
    la règle des navigateurs. Sans elle, l'écran dit pourquoi on ne peut pas
    entrer. Le déploiement HTTPS (`compose.https.yml`, ADR 0031) suffit.
11. **Le poste dit qui parle** en mesurant localement le niveau de chaque voix
    reçue et de la sienne ; rien de cela ne passe par le serveur. Le micro
    coupé, lui, est annoncé aux autres par le serveur.
12. **Rester dans la salle en changeant d'écran** : l'appel appartient à
    l'onglet, pas à l'écran. Un bandeau sous l'en-tête le rappelle partout
    (salle, nombre de présents, couper le micro, raccrocher) et ramène à la
    salle.

## Conséquences

Positives :

- les postes d'une même salle se parlent vraiment, sur le réseau local de la
  station, sans Internet ni serveur supplémentaire ;
- la liste des présents est la même pour tous et suit les entrées, les
  sorties et les coupures ;
- la voix ne quitte pas les postes : rien à conserver, rien à fuir côté
  serveur.

Négatives :

- au-delà de quelques participants, le maillage charge le réseau et le
  processeur de chaque poste (d'où la limite de 8) ; une grande conférence
  demanderait un serveur média (SFU) ;
- entre réseaux différents, il faut un serveur TURN à installer ;
- rien n'est enregistré : une salle vocale n'a pas de journal des échanges ;
- pas encore de « parler pour émettre » (alternat) ni de choix du micro.

## Alternatives écartées

- **Faire passer la voix par l'API** (mixage côté serveur) : un serveur média
  à écrire et à dimensionner, et la voix de tous qui traverse la station.
- **Un serveur média prêt à l'emploi (SFU)** : la bonne réponse pour de
  grandes salles, mais un service de plus à installer, sécuriser et tenir
  pour un besoin qui, au poste de commandement, se compte en quelques
  personnes par salle.
- **Tenir la place tant que le COMPTE est en ligne** : un onglet planté
  laissait un participant fantôme tant que le même compte gardait un autre
  onglet ouvert, et les autres essayaient en vain de le joindre.
