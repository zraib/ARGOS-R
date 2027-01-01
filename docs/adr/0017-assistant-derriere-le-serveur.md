# ADR 0017 — L'assistant passe derrière le serveur IRIS

- **Statut :** accepté ; les prévisions calculées en fond sont retirées par
  l'[ADR 0086](0086-une-seule-vigilance-partout.md)
- **Date :** 2026-12-14
- **Portée :** `apps/api` : nouveau module `src/modules/assistant/`, contrat
  (`AssistantStatus`, `AssistantStreamEvent`, `RiskForecast`,
  `SituationForecast`…), `main.ts` (taille des corps JSON), suppression de
  `GET /auth/llm-access`. `apps/web` : `lib/ai/client.ts`, `lib/ai/copilot/`,
  `lib/store/slices/ai.ts`, écran `/administration/parametres`, réglages du
  Copilot ; suppression de `lib/ai/provider.ts`, `lib/ai/llm-auth.ts`, des
  moteurs de prévision du poste. `deploy/` : routeur `/llm` de Traefik retiré,
  variables `LLM_*` passées à l'API, `NEXT_PUBLIC_LLM_URL` retirée.

## Contexte

Jusqu'ici chaque navigateur parlait lui-même au moteur de langage (Ollama)
par le relais `/llm` de Traefik, ouvert à toute session valide. Le poste :

- choisissait l'adresse du moteur, le modèle et la consigne système, réglages
  gardés dans son `localStorage` ; deux postes de la même station pouvaient
  donc répondre avec deux modèles et deux consignes différents ;
- avait accès à **toute** l'API d'Ollama derrière le relais, y compris
  télécharger ou effacer des modèles ;
- calculait lui-même les prévisions de fond (risques par incident,
  conscience situationnelle) : dix postes ouverts, dix fois le même calcul,
  sur un moteur qui ne sert qu'une demande à la fois ;
- tenait seul la priorité « opérateur d'abord » (un drapeau dans le magasin),
  sans effet sur les calculs lancés par les autres postes.

Le droit d'utiliser l'assistant (`assistant:view` dans la matrice) n'était
vérifié nulle part : le relais n'exigeait qu'une session.

## Décision

1. **Un seul chemin vers le modèle : l'API.** Le module `assistant` de l'API
   est le seul à joindre le moteur. Le poste demande une **tâche**, sous sa
   session et ses droits ; il ne connaît ni l'adresse du moteur, ni sa clé,
   ni la consigne système.
2. **Des routes par tâche, chacune sous le droit de son écran.**
   `POST /assistant/copilot` (`assistant:view`, réponse au fil de l'eau en
   NDJSON), `POST /assistant/incident-draft` (`incidents:create`),
   `POST /assistant/hospinet-summary` et `/hospital-justification`
   (`hospinet:view`), `GET /assistant/status` et `/models`, `POST /warm`.
   Les consignes système vivent côté serveur (`domain/prompts.ts`) ; le poste
   n'envoie que la conversation, et une consigne `system` venue du poste est
   refusée.
3. **Le moteur se règle sur la station, pas sur le poste.** `LLM_PROVIDER`
   (`ollama` ou `openai` pour vLLM et les serveurs compatibles), `LLM_URL`
   (`off` désactive), `LLM_MODEL`, `LLM_API_KEY`, `LLM_TIMEOUT_MS`. L'adresse
   n'est **jamais** modifiable depuis l'interface (pas de requête vers une
   adresse choisie par un utilisateur). Le Super Administrateur règle dans
   `/administration/parametres` le modèle (parmi ceux installés), la
   température et la consigne du Copilot, pour toute la station
   (`GET/PUT /assistant/settings`, `settings:view` / `settings:update`),
   gardés dans l'état persistant de l'API.
4. **Garde-fous tenus par le serveur.** Détection d'injection (français,
   anglais, arabe) avant tout appel ; tailles bornées (24 messages, 40 000
   caractères par message, 90 000 au total) ; deux demandes en cours au plus
   par compte (429 au-delà) ; délai maximal ; un compte qui tient
   `assistant:update` peut demander un autre modèle **installé**, les autres
   reçoivent celui de la station.
5. **Priorité aux opérateurs, pour toute la station.** Le moteur sert une
   demande à la fois : un calcul de fond en cours est interrompu dès qu'une
   question d'opérateur arrive, puis relancé quand la voie est libre.
6. **Les prévisions se calculent une fois, sur le serveur.**
   `GET /forecasts/risk` et `/forecasts/situation` (`dashboard:view`) rendent
   le résultat du moteur de règles tout de suite, puis celui du modèle quand
   il est prêt (`pending`), mis en cache par empreinte des données ; un
   événement temps réel `forecasts` prévient les postes. Le poste relit aussi
   à intervalle croissant tant que le calcul est en cours (les rôles sans flux
   temps réel).
7. **Le relais `/llm` disparaît.** Routeur, intergiciels et service Traefik
   retirés ; `GET /auth/llm-access` (sa vérification de session) supprimée ;
   la CSP de production n'admet plus d'origine de moteur.

## Conséquences

Positives :

- l'adresse, la clé et l'API d'administration du moteur ne sont plus
  joignables depuis un navigateur ;
- `assistant:view`, `incidents:create`, `hospinet:view` et `dashboard:view`
  s'appliquent réellement aux usages de l'assistant ;
- tous les postes répondent avec le même modèle et la même consigne ;
- un calcul de fond par station au lieu d'un par poste ; la priorité aux
  opérateurs vaut pour tous ;
- le moteur peut être remplacé par vLLM ou un serveur compatible OpenAI sans
  toucher au poste.

Négatives :

- l'API porte désormais la charge et les délais du modèle : une réponse longue
  tient une connexion HTTP ouverte (jusqu'à `LLM_TIMEOUT_MS`) ;
- la Couche 1 du Copilot (interprétation déterministe des questions sur les
  données) reste dans le navigateur : le message envoyé au modèle est encore
  construit par le poste, dans les limites de taille du serveur (fait depuis
  par l'ADR 0030 : la question est lue par le serveur) ;
- les réglages d'un poste dans son `localStorage` sont perdus (une préférence
  de modèle reste possible pour les comptes autorisés) ;
- le service temps réel ne prévient que les rôles qui ont `comms:view` ; les
  autres relisent les prévisions à intervalle.

## Alternatives écartées

- **Garder le relais `/llm` en le restreignant par route** (seulement
  `/api/chat`) : le poste aurait toujours choisi la consigne, le modèle et le
  délai, et les calculs de fond seraient restés dupliqués.
- **Un service d'assistant séparé** (conteneur à part) : un composant de plus
  à déployer et à sécuriser sur chaque station, pour un module qui a besoin
  des droits et des données de l'API.
- **Déplacer aussi la Couche 1 dans l'API** : souhaitable, mais elle dépend de
  tout le modèle de données du poste et de ses dictionnaires ; reportée à un
  lot dédié pour ne pas mêler deux refontes. Ce lot est l'ADR 0030.
