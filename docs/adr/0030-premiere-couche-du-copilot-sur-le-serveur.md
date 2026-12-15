# ADR 0030 — La première couche du Copilot passe sur le serveur : le poste envoie la question, le serveur la lit sur les données du compte

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : `modules/assistant/` (nouveau dossier pur
  `copilot/`, port `COPILOT_DATA` et son adaptateur
  `infrastructure/module-copilot-data.ts`, `application/copilot.service.ts`,
  corps de `POST /assistant/copilot`), `analytics` et `transport` (services
  exportés), contrat (`CopilotLayer1`, `CopilotStreamEvent`, types `Ai*`,
  `CopilotBlocks`). `apps/web` : `lib/ai/client.ts`, `lib/ai/copilot/`
  (`answer.ts`, `history.ts`, `turn.ts`), `components/shell/CopilotBody.tsx`,
  blocs du Copilot ; suppression de `lib/ai/assistant/` et de
  `lib/ai/copilot/blocks.ts`. Complète l'ADR 0017, qui avait reporté ce lot.

## Contexte

Depuis l'ADR 0017, seul le serveur joint le modèle de langage. Mais la
**première couche** du Copilot, celle qui lit la question (« détail de
INC-2616 », « lits de réanimation libres », « potentiel mobilisable »…),
tournait encore dans le navigateur :

- le poste interprétait la question sur les données de **son magasin**, puis
  construisait lui-même le message du modèle, données comprises, et
  l'envoyait à `POST /assistant/copilot` ; le serveur ne recevait qu'un
  texte et ne pouvait pas vérifier que les chiffres cités étaient ceux que le
  compte a le droit de lire ;
- la réponse dépendait de ce que l'écran avait déjà chargé : un poste qui
  n'avait pas encore lu le tableau ORSEC ou les indicateurs répondait « aucune
  donnée » ;
- tout le moteur (routeur d'intentions, dictionnaires, construction de
  l'invite) partait dans le code du navigateur, et un autre client (tablette,
  outil de test) aurait dû le réécrire ;
- « aujourd'hui » et les heures suivaient l'horloge du poste, sans que le
  serveur puisse lire la question à la même heure.

## Décision

1. **Le poste envoie la question, pas le message du modèle.** Corps de
   `POST /assistant/copilot` : `question` (4 000 caractères au plus), `turns`
   (les 15 derniers échanges au plus, 4 000 caractères chacun, avec pour une
   réponse ce que la première couche avait lu et si c'était un refus), `lang`,
   `model` (préférence, prise seulement pour un compte autorisé à choisir),
   `path` (page ouverte), `incidentId` (incident sélectionné sur la carte,
   `INC-n`) et `timeZone` (fuseau IANA du poste). L'ancien champ `messages`
   est refusé (400), comme tout message `system`.
2. **Le serveur lit la question, sur les données du compte.** Le moteur de la
   première couche vit dans `modules/assistant/copilot/`, **pur** (ni Nest, ni
   réseau, ni horloge hors de `clock.ts`), vérifié par le test d'architecture
   du module. Ses données arrivent par un port, `COPILOT_DATA`, dont
   l'adaptateur lit chaque liste dans le module qui la tient et **sous le
   droit de sa route** : incidents (`incidents:view`, doctrine de
   visibilité), unités (`teams:view`), hôpitaux (`hospinet:view`), abris
   (`shelters:view`), mouvements de transport (`dispatch:view`, portée des
   incidents), équipements (section du catalogue ouverte au compte), séismes
   (`seismic:view`), statistiques et prévisions de risque
   (`dashboard:view`), niveau d'alerte (`missions:view`), tableau ORSEC
   (`orsec:view`), indicateurs (`analytics:view`). Une lecture fermée au rôle
   arrive vide, et la réponse dit « aucune donnée ». La matrice ne change pas.
3. **L'ordre du flux.** La garde lit la question d'abord : une tentative de
   détournement reçoit le refus sans rien lire. Puis le serveur envoie
   **tout de suite** la réponse de la première couche, événement `layer1`
   (intention, ce qui a été lu, texte chiffré, suggestions, blocs structurés,
   incident retenu). Si la première couche suffit (salutation, analyse
   croisée, potentiel mobilisable, inventaire), le flux s'arrête là, sans
   appel au modèle. Sinon le serveur construit lui-même l'historique et le
   message du modèle et le fait répondre au fil de l'eau (`start`, `token`,
   `done`, ou `error`).
4. **Le poste garde la réponse chiffrée si le modèle se tait.** Modèle
   arrêté, délai dépassé ou compte déjà occupé : le poste affiche le texte et
   les blocs de `layer1`, avec la raison. Il ne montre les blocs qu'avec le
   texte final, pour ne pas remplacer une réponse sous les yeux de
   l'opérateur.
5. **La conversation suit l'incident dont on parle.** La question est
   rattachée aux échanges précédents (« et le bilan humain ? » après
   « détail de INC-2616 »), sinon à l'incident de la page ouverte, sinon à
   l'incident sélectionné sur la carte. Les refus ne sont jamais rejoués au
   modèle.
6. **Le serveur lit l'heure dans le fuseau du poste** : « aujourd'hui », les
   heures citées et les dates sont calculées dans `timeZone`, ou dans
   `Africa/Casablanca` si le fuseau est absent ou inconnu.
7. **Le séisme ne retarde pas la réponse** : le flux sismique vient d'une
   source extérieure ; le serveur ne l'attend pas plus d'une seconde et
   demie et sert sinon les derniers séismes reçus.
8. **Le navigateur n'embarque plus le moteur** : `lib/ai/assistant/` et la
   sélection des blocs sont retirés du poste. Le poste garde l'affichage, la
   salutation immédiate, la garde locale (qui évite un aller-retour inutile)
   et la purge de son propre fil.

## Conséquences

Positives :

- les chiffres d'une réponse du Copilot sont ceux que le compte peut lire,
  vérifiés par le serveur : un compte qui ne lit pas Hospinet n'obtient pas
  les lits d'un hôpital en demandant au Copilot ;
- la réponse ne dépend plus de ce que l'écran a chargé ;
- la première réponse chiffrée arrive avant le premier mot du modèle, et
  reste si le modèle ne répond pas ;
- les questions servies par la première couche seule ne coûtent plus aucun
  appel au modèle ;
- un autre client n'a qu'une question à envoyer ;
- le code du navigateur perd le moteur et ses dictionnaires.

Négatives :

- quelques règles existent désormais deux fois, sur le serveur et sur le
  poste, qui s'en sert pour ses écrans : recommandations, assemblage du
  tableau ORSEC, bilan des victimes, taux d'occupation. Une correction devra
  être faite des deux côtés, jusqu'à un paquet partagé ;
- les blocs des hôpitaux portent les fiches complètes des établissements
  cités : la réponse est plus lourde qu'il ne faudrait ;
- le serveur relit toutes les listes à chaque question ; sans gêne aux tailles
  d'une station, à surveiller si les registres grossissent ;
- l'interrupteur `riskModuleOn` du magasin du poste (qu'aucun écran ne
  montre) n'agit plus sur le Copilot : le serveur lit toujours les
  prévisions de risque pour un compte qui les a ;
- les textes de la première couche restent en français, comme avant ; seul
  le modèle répond dans la langue de l'opérateur.

## Alternatives écartées

- **Laisser la première couche au poste et vérifier côté serveur les
  chiffres du message** : il aurait fallu relire et recouper un texte libre ;
  le serveur n'aurait toujours pas su ce qui avait été demandé.
- **Envoyer au serveur les données du poste avec la question** : c'était
  garder des données choisies par le navigateur et en multiplier la taille.
- **Un paquet partagé entre l'API et le poste dès ce lot** : demande de
  passer le dépôt en espaces de travail npm et de revoir les deux
  constructions Docker ; reporté avec le moteur de risque partagé.

## Complément du 15 décembre 2026 : les chiffres du Copilot sont ceux des écrans

- **Lits libres** : chaque ligne d'hôpital porte `litsLibres` et `reaLibres`,
  comptés par le serveur (armés − occupés − réservés, la règle d'Hospinet). Ils
  étaient déduits du taux arrondi, ce qui décalait les totaux de quelques lits.
- **Incidents critiques** : l'instantané donne `critiques_en_cours`, compté sur
  les seuls incidents actifs, et le même compte région par région (zéro compris),
  que le modèle inventait sinon. La vue globale ne compte plus les clôturés.
- **Listes raccourcies** : le message du modèle n'annonce plus leur nombre de
  lignes comme un total (« 6 incidents au total » pour 11 en cours).
- **Hôpitaux par niveau d'occupation** : l'instantané donne des nombres
  d'établissements, nommés comme tels (le modèle les écrivait « 58 % »), avec
  les non renseignés à part, et les totaux de lits libres.
- **Unités** : disponibles (prêtes), en alerte et déployées sont lues sur le
  statut tenu par le serveur, comme au tableau ORSEC. L'écran Répartition compte
  désormais sur ce même statut (`lib/units.ts`) ; il retranchait ses seuls ordres
  ouverts du total et affichait disponibles des unités déployées.
- **Stock** : un article est en alerte sous son seuil, pas au seuil exact, comme
  dans Moyens.
