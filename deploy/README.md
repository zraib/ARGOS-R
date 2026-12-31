# Déployer IRIS sur une station Windows (Docker Desktop)

Ce dossier contient tout ce qu'il faut pour faire tourner la plateforme
complète — poste de commandement web, API, base de données, tuiles de carte
hors ligne, moteur d'itinéraire — sur **une seule machine** sous Windows, avec
Docker Desktop. Les postes du réseau local s'y connectent avec un navigateur.

```
navigateur ──http://<station>──▶ proxy (Traefik, :80)
                                   ├─ /          → web      (Next.js)
                                   ├─ /api       → api      (NestJS)  ──▶ db (PostgreSQL + PostGIS)
                                   │                                    ──▶ volume /data (copie de secours JSON, pièces jointes)
                                   │                                    ──▶ Ollama sur la station (hors Docker, GPU)
                                   ├─ /tiles     → tiles    (tileserver-gl : sat, plan, lbl, dem)
                                   └─ /routing   → routing  (Valhalla)
```

Le moteur de langage n'est joint **que par l'API** : les navigateurs demandent
une tâche (question au copilote, brouillon, synthèse) à `/api/assistant`, sous
leur session et leurs droits, et ne connaissent ni l'adresse du moteur ni sa clé.

> Première installation, sans expérience de Docker ? Suivez le
> [guide pas à pas pour débutant](GUIDE-DEBUTANT-WINDOWS.md) — il reprend
> chaque étape de ce README avec ce qu'il faut voir avant de continuer.

Une seule origine HTTP : le navigateur ne connaît que l'adresse de la station,
les images Docker ne contiennent aucune adresse, et la politique de sécurité de
contenu du poste web reste fermée (`'self'`).

## 1. Prérequis sur la station

| Quoi | Pourquoi |
| --- | --- |
| Windows 10/11 64 bits, **WSL 2** activé | Docker Desktop tourne sur WSL 2 |
| **Docker Desktop** (moteur Linux, pas les conteneurs Windows) | la pile |
| 16 Go de RAM (32 conseillés), 60 Go de disque libres (+ les tuiles) | Valhalla et planetiler construisent en mémoire |
| **Ollama pour Windows** + un modèle (`ollama pull qwen2.5:14b`) | copilote et brouillon d'incident — facultatif mais attendu |
| Git pour Windows | récupérer le dépôt |

Régler la mémoire de WSL 2 (fichier `%UserProfile%\.wslconfig`, puis
`wsl --shutdown`) :

```ini
[wsl2]
memory=12GB
processors=6
```

Ollama doit écouter sur toutes les interfaces pour être joint depuis le
conteneur de l'API (variable d'environnement système, puis redémarrer Ollama) :

```
OLLAMA_HOST=0.0.0.0
```

Ollama n'a aucune authentification : **n'ouvrez pas le port 11434** dans le
pare-feu Windows. Seule l'API, sur la station même, doit le joindre. Le modèle
et l'adresse se règlent dans `.env` (`LLM_MODEL`, `LLM_URL`, ou
`LLM_PROVIDER=openai` pour vLLM) ; l'administrateur peut ensuite choisir un
autre modèle installé dans *Administration → Paramètres*.

## 2. Secrets

```powershell
cd deploy
copy .env.example .env
```

Puis remplacer les deux `CHANGER-MOI…` par des valeurs **générées**, jamais
choisies :

```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})
```

(une fois pour `POSTGRES_PASSWORD`, une fois pour `AUTH_DEV_SECRET`). Le
fichier `.env` n'est pas versionné.

## 3. Premier démarrage

Deux voies, même résultat. **Depuis le paquet d'installation** (images
préconstruites, aucun Internet ni compilation sur la station — voir § 9) :

```powershell
cd deploy
.\scripts\install.ps1
```

**Depuis le code** (la station a Internet et construit elle-même les images) :

```powershell
cd deploy
docker compose up -d --build
```

Le premier `--build` compile l'API et le poste web dans les images (aucun Node
à installer sur la station) : comptez 5 à 10 minutes. Puis :

- **http://localhost** — le poste de commandement (depuis un autre poste :
  `http://<nom-ou-IP-de-la-station>`).
- Compte fondateur : `m.zraib`, avec le code temporaire affiché par
  `install.ps1` (variable `FOUNDER_INITIAL_CODE` de `.env`), à changer à la
  première connexion. Si `.env` n'en porte pas, l'API en tire un et l'écrit
  dans son journal : `docker compose logs api | Select-String fondateur`. Les
  autres comptes se créent dans *Gestion des utilisateurs* ; aucun compte de
  démonstration n'est semé sur une station (`SEED_DEMO_ACCOUNTS=off`).
- Aucune donnée de démonstration non plus (`SEED_DEMO_DATA=off`) : la station
  démarre avec des listes vides et le référentiel hospitalier (noms, positions,
  lits) sans occupation déclarée — « non renseigné » jusqu'à la première
  déclaration de chaque établissement. Le niveau d'alerte national part de 1 ;
  c'est le commandement qui le relève. Une station qui a tourné avec la
  démonstration la perd au démarrage suivant, sauf ce qu'un opérateur a créé
  ou modifié ; le journal de l'API dit ce qui a été retiré
  (`docker compose logs api | Select-String SEED_DEMO_DATA`). `SEED_DEMO_DATA=on`
  ne sert qu'aux présentations et aux exercices.
- `.\scripts\status.ps1` — état des services, santé de l'API, tuiles.

Valhalla (routage) construit ses tuiles de routage au premier démarrage : la
mesure d'itinéraire par la route n'est disponible qu'après (quelques minutes ;
en attendant la mesure retombe sur la distance à vol d'oiseau, et le dit).

## 4. Fond de carte : externe (défaut) ou hors ligne

Le fond de carte est **figé dans l'image web** à la construction
(`MAP_TILES` dans `.env`, [ADR 0014](../docs/adr/0014-fond-de-carte-externe-station.md)) :

| `MAP_TILES` | Ce que la carte montre | Ce qu'il faut |
| --- | --- | --- |
| `external` (défaut) | imagerie **Esri/Maxar**, plan et toponymes **vectoriels OpenFreeMap** (données OpenStreetMap) stylés par l'application — **aucune frontière contestée n'est tracée : le Royaume est entier**, latin et arabe —, relief AWS pour la 3D et les simulateurs | Internet sur chaque poste ; rien à préparer ; `COMPOSE_PROFILES=` vide (pas de serveur de tuiles) |
| `sovereign` | des tuiles servies par la station elle-même, sans aucun appel externe | remplir le volume `iris_argos_tiles` une fois (ci-dessous) ; `COMPOSE_PROFILES=sovereign` |

Changer de mode : modifier les deux lignes dans `.env`, puis
`docker compose up -d --build web` (la station a Internet) ou charger un
paquet construit dans ce mode (`package.sh --map sovereign`). En mode externe,
la politique de sécurité du poste web n'ouvre que trois hôtes
(`server.arcgisonline.com`, `tiles.openfreemap.org`, `s3.amazonaws.com`) ;
tout le reste reste `'self'`. Dans les deux modes, le plan ne trace aucune
frontière contestée (ADR 0014) : la frontière du Maroc court sans rupture
jusqu'à la Mauritanie et à l'Algérie.

### Tuiles hors ligne (mode `sovereign`)

La carte n'appelle alors **aucun fournisseur externe** : tout ce qu'elle
affiche vient du volume `iris_argos_tiles`. Le remplir est une opération à
faire **une fois**, depuis une machine qui a Internet (la station, ou une
autre — le volume se copie). Marche à suivre détaillée et licences :
[`../infra/geo/README.md`](../infra/geo/README.md).

```powershell
cd deploy
docker compose run --rm tiles-fetch pbf          # extrait OSM du Maroc (~250 Mo) — sert aussi à Valhalla
docker compose run --rm tiles-osm                # tuiles vectorielles du Maroc, tous zooms (~10 min)
docker compose run --rm tiles-fetch assets       # polices (latin + arabe) + styles « plan » et « toponymes »
docker compose run --rm tiles-fetch fetch dem    # relief 3D, tout le pays (~200 000 tuiles, ~6 Go)
docker compose run --rm tiles-fetch estimate sat # combien d'imagerie le profil demande
docker compose run --rm tiles-fetch fetch sat    # imagerie, selon infra/geo/zones.json — voir la licence !
docker compose run --rm tiles-fetch status
docker compose restart tiles
```

Sans imagerie (`SAT_TILE_URL` vide dans `.env`), lancer quand même
`tiles-fetch placeholder` pour que le serveur de tuiles démarre : la carte a
alors le fond **plan** et les toponymes, pas la vue satellite.

Vérification : ouvrir la carte, l'onglet Réseau du navigateur ne doit montrer
que des requêtes vers la station (`/tiles/...`), aucune vers `arcgisonline`,
`openfreemap` ou `amazonaws`. (En mode `external`, c'est l'inverse : ces
trois hôtes, et eux seuls.)

## 5. Sans Internet du tout

La pile fonctionne en réseau isolé en mode `sovereign`, une fois les tuiles
provisionnées (§ 4). Réglages dans `.env` :

- `MAP_TILES=sovereign` et `COMPOSE_PROFILES=sovereign` — le fond de carte
  vient de la station ;
- `VALHALLA_TILE_URLS=` (vide) — Valhalla lit l'extrait OSM déjà déposé par
  `tiles-fetch pbf` au lieu de le télécharger ;
- `AVIATION_FEED=exercise` — le suivi aérien passe en noria simulée (le
  défaut, `opensky`, demande Internet).
- `FLOOD_API_KEY` vide (défaut) — les prévisions de crue (ADR 0010) viennent
  de GloFAS via Open-Meteo, sans clé ; posée, la clé bascule le courtier sur
  Google Flood Hub (jauges, seuils et cartes d'inondation du fournisseur).

Les flux sismique (EMSC), météo et crues (Open-Meteo) ont besoin d'Internet ;
sans lui, leurs modules affichent « flux indisponible » et le reste de la
plateforme n'en dépend pas — le simulateur d'inondation de la carte, lui,
calcule sur les tuiles d'altitude de la station et reste disponible.

## 6. Exploitation

| Geste | Commande |
| --- | --- |
| Mettre à jour après un `git pull` | `docker compose up -d --build` |
| Mettre à jour depuis un nouveau paquet | remplacer `images\` puis `.\scripts\install.ps1` (le `.env` est conservé) |
| Montrer la station à distance, le temps d'une démonstration | `.\scripts\tunnel.ps1` (§ 10, ADR 0013) |
| Joindre la station depuis le réseau ou Internet, en HTTPS | `.env` : `COMPOSE_FILE=…compose.https.yml` et `STATION_NAMES`, ou `…compose.letsencrypt.yml`, puis `docker compose up -d` (§ 11) |
| Ouvrir IRIS en plein écran sur un poste | `.\kiosque\iris-kiosque.ps1 -Adresse http://<station>` pose le raccourci « IRIS » (`-Demarrage` : avec la session ; `-Verrouille` : kiosque strict). macOS et Linux : `./kiosque/iris-kiosque.sh http://<station>` |
| Journaux | `docker compose logs -f api` (ou `web`, `tiles`, `routing`, `proxy`) |
| Sauvegarder (base + instantané + pièces jointes) | `.\scripts\backup.ps1 -Dest D:\sauvegardes\iris` |
| Restaurer | `.\scripts\restore.ps1 -Stamp 20260914-103000 -Source D:\sauvegardes\iris` |
| Arrêter / redémarrer (les données restent) | `docker compose down` / `docker compose up -d` |
| **Tout effacer**, données comprises | `docker compose down -v` |

## 7. Ce qui est persisté, et où

| Donnée | Où | Sauvegardé par |
| --- | --- | --- |
| Comptes, incidents (victimes, postes de la carte), journal d'audit, drapeaux de fonctionnalité, bons de travail | PostgreSQL (`iris_db_data`), une table chacun | `backup.ps1` (pg_dump) |
| Unités, hôpitaux, abris, morgues, matériel, missions, balises, comptes rendus, canaux et messages, alertes, aéronefs suivis, réglages | PostgreSQL (`iris_db_data`), table `state_snapshots` (une ligne par module) | `backup.ps1` (pg_dump) |
| Copie de secours JSON de ces mêmes données (`STATE_SNAPSHOT=on`) | volume `iris_api_data` | `backup.ps1` (archive) |
| Pièces jointes des messages (fichiers) | `iris_api_data/attachments` | `backup.ps1` (archive) |
| Exercices (chacun son dossier : situation, messages, pièces jointes), jamais dans la base | `iris_api_data/exercices/ex-n` | `backup.ps1` (archive) ; effacer l'exercice à l'écran retire son dossier |
| Tuiles, polices, styles | `iris_argos_tiles` | à recopier une fois (`docker run --rm -v iris_argos_tiles:/data -v D:\tuiles:/out alpine tar czf /out/tiles.tgz -C /data .`) |
| Tuiles de routage, extrait OSM | `iris_valhalla_data` | se reconstruit (~3 min depuis l'extrait) |
| Jeux annexes de planetiler (Natural Earth, lacs, polygones d'eau) | `iris_planetiler_cache` | se retélécharge ; inutile une fois `plan-vector.mbtiles` produit |

Tout l'état réel vit dans PostgreSQL. Les comptes et les incidents ont leurs
tables, interrogeables en SQL. Le reste est gardé une ligne par module (son
état complet en JSON) : c'est durable et sauvegardé par `pg_dump`, mais pas
encore découpé en tables ; un module le sera le jour où il faudra l'interroger
finement. Le serveur reste unique : chaque service garde son état en mémoire
et l'écrit après chaque changement, deux serveurs sur la même base ne se
verraient pas.

Au premier démarrage d'une version qui met une donnée en base, ce que les
fichiers JSON de `/data` tenaient y est repris (le journal le dit : « repris des
fichiers JSON : … »). Les fichiers restent en place.

## 8. Dépannage

- **« API injoignable » à la connexion** — `docker compose ps` : `api` doit
  être `healthy`. Sinon `docker compose logs api` ; la cause la plus fréquente
  est un `.env` incomplet (`POSTGRES_PASSWORD`, `AUTH_DEV_SECRET`).
- **Carte sans fond** — les tuiles ne sont pas provisionnées (`tiles-fetch
  status`) ou le service `tiles` a refusé de démarrer faute de fichiers
  (`docker compose logs tiles`) : lancer `tiles-fetch placeholder` puis
  `docker compose restart tiles`.
- **`tiles-osm` ou `tiles-fetch assets` échouent sur `github.com`** — l'hôte
  est filtré sur certains réseaux ; l'outil a des replis (voir
  `infra/geo/README.md`, « Réseaux où github.com est filtré »). Relancer
  `tiles-fetch pbf` d'abord : il dépose ce que planetiler ne pourra pas
  télécharger.
- **Copilote muet** — Ollama n'est pas joignable depuis le conteneur de
  l'API : vérifier `OLLAMA_HOST=0.0.0.0`, puis `http://localhost:11434/api/tags`
  (sur la station) doit lister les modèles. *Administration → Paramètres*
  affiche l'état vu par l'API (« en ligne », modèle employé) ; si le modèle
  réglé n'est pas installé, l'API se rabat sur un modèle présent et le dit.
- **Port 80 déjà pris** (IIS, Skype…) — `HTTP_PORT=8080` dans `.env`, puis
  `http://localhost:8080` ; régler `PUBLIC_URL` en conséquence.
- **Scripts qui échouent avec `\r`** — le dépôt impose LF (`.gitattributes`) ;
  si Git a été configuré en `core.autocrlf=true` avant le clone, refaire
  `git config core.autocrlf false` puis `git checkout -- .`.

## 9. Paquet d'installation (images préconstruites)

La station n'a ni à compiler ni à télécharger : le poste de développement
fabrique un **paquet** qui contient l'arbre du dépôt, toutes les images Docker
pour `linux/amd64` (les nôtres et celles de base : proxy, base de données,
tuiles, routage) et le client tunnel du § 10.

Sur le poste de développement (macOS ou Linux, Docker Desktop) :

```bash
deploy/scripts/package.sh                 # → deploy/dist/iris-station-<version>.zip
deploy/scripts/package.sh --with-tiles-build   # + planetiler, pour bâtir le fond de carte sur la station
deploy/scripts/package.sh --no-base       # images de l'application seules (station avec Internet)
```

La version est `AAAAMMJJ-<commit>` ; sur un Mac Apple Silicon les images sont
construites en émulation `linux/amd64` (Rosetta), ce qui prend une à deux
minutes de plus qu'une construction native. Le zip pèse environ 2 Go, images
comprises ; `MANIFEST.txt` en donne les empreintes SHA-256 et les digests des
images, `LISEZMOI.txt` les trois gestes de la station.

Sur la station : décompresser (par exemple dans `C:\iris`), puis

```powershell
cd C:\iris\deploy
.\scripts\install.ps1            # -HttpPort 8080 si le port 80 est pris ; -NoStart pour ne pas démarrer
```

Le script charge les images (`deploy\images`), les étiquette `latest` (celle
que `docker-compose.yml` attend, variable `IRIS_TAG`), écrit `.env` depuis
`.env.example` avec deux secrets générés s'il n'existe pas, démarre la pile et
attend l'API. Relançable : un `.env` existant n'est jamais touché. Le fond de
carte (§ 4) se prépare ensuite, comme après une construction locale.

## 10. Exposer la station sur Internet le temps d'une démonstration

Pour montrer IRIS à distance sans ouvrir de port ni toucher au pare-feu,
`scripts\tunnel.ps1` ouvre un tunnel [tunnelto.dev](https://tunnelto.dev) vers
le port HTTP de la station : l'application est alors joignable à
`https://<sous-domaine>.tunnelto.dev` depuis n'importe quel navigateur, et tout
fonctionne sans réglage — une seule origine, des chemins relatifs, une CSP en
`'self'` qui suit l'origine de la page.

```powershell
cd C:\iris\deploy
.\scripts\tunnel.ps1 -Key <clé du compte tunnelto.dev>   # la clé est mémorisée : ensuite .\scripts\tunnel.ps1 suffit
.\scripts\tunnel.ps1 -Subdomain iris-demo                # sous-domaine fixe (compte payant), sinon un nom aléatoire
```

Le client est celui du paquet (`deploy\tools\tunnelto-windows.exe`, version
0.1.18) ; absent, le script le télécharge depuis les versions publiées du
projet et **vérifie son empreinte SHA-256** avant de l'exécuter. Un compte
tunnelto.dev (clé API, gratuite pour un sous-domaine aléatoire) est requis.
`Ctrl+C` ferme le tunnel ; il n'y a rien à défaire.

**Ce que cela implique — et pourquoi c'est réservé aux démonstrations
([ADR 0013](../docs/adr/0013-exposition-temporaire-tunnel.md)) :**

- le trafic passe par un **relais tiers** qui termine le TLS public : il voit
  les échanges en clair. Aucune donnée réelle, aucun compte réel pendant la
  démonstration ; des données fictives, des comptes de démonstration ;
- **tout Internet** atteint l'écran de connexion. La connexion reste la seule
  porte (l'API refuse tout sans jeton), les mots de passe doivent être forts,
  et l'API borne les échecs de connexion (dix par compte et par quart d'heure,
  réponse 429 « trop de tentatives ») ; la documentation `/api/docs` est
  lisible, elle ne contient aucune donnée ;
- le tunnel se ferme **dès la fin** ; changer ensuite les mots de passe
  utilisés pendant la démonstration ;
- le client tunnelto contacte `api.github.com` au démarrage pour vérifier s'il
  existe une version plus récente : c'est le seul appel sortant en plus du
  relais.

Ce n'est pas un mode d'exploitation : en service, la station vit sur le réseau
de l'organisme, et un accès distant passe par le VPN de celui-ci.

## 11. Exposer la station sans relais tiers : réseau local, Internet, HTTPS

La station est faite pour être jointe **directement** : par les postes du
réseau, et si l'organisme le décide, depuis Internet par sa propre passerelle
— sans le tunnel du § 10. Trois étapes, la troisième seulement pour Internet.

### 11.1 Le réseau local

La pile écoute déjà sur toutes les interfaces de la station. Il faut :

1. l'adresse de la station (`ipconfig`, ligne « Adresse IPv4 », par exemple
   `192.168.1.20` — demander une adresse fixe ou une réservation DHCP) ;
2. ouvrir le port dans le pare-feu Windows (une fois, PowerShell administrateur) :

   ```powershell
   New-NetFirewallRule -DisplayName "IRIS HTTP"  -Direction Inbound -Protocol TCP -LocalPort 80  -Action Allow
   New-NetFirewallRule -DisplayName "IRIS HTTPS" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow
   ```

3. `PUBLIC_URL` dans `.env` = l'adresse que les postes taperont, puis
   `docker compose up -d`.

Les postes ouvrent alors `http://192.168.1.20` (ou `https://…`, § 11.2).

### 11.2 HTTPS

Deux empilements de compose, activés par **une ligne dans `.env`** — les
scripts (`install.ps1`, `status.ps1`, `backup.ps1`, `restore.ps1`) la lisent :

| Ligne dans `.env` | Certificat | Quand |
| --- | --- | --- |
| `COMPOSE_FILE=docker-compose.yml:compose.https.yml` | signé par l'autorité de la station ([ADR 0031](../docs/adr/0031-autorite-https-de-la-station.md)) | réseau local ; **indispensable au partage de position des téléphones et aux salles vocales** (les navigateurs n'accordent la géolocalisation et le micro qu'en HTTPS). Chaque poste et téléphone installe l'autorité une fois (ci-dessous). |
| `COMPOSE_FILE=docker-compose.yml:compose.letsencrypt.yml` | public (Let's Encrypt), renouvelé seul | Internet avec un **nom de domaine** (`DOMAIN`) qui pointe vers la passerelle de l'organisme et les ports 443 et 80 redirigés vers la station ; `ACME_EMAIL` requis. Aucun avertissement. |

Puis `docker compose up -d` : le port `HTTPS_PORT` (443) est publié, le HTTP
est renvoyé vers le HTTPS, `PUBLIC_URL` passe en `https://…`. Un `.env` neuf
peut être écrit directement dans ce mode : `.\scripts\install.ps1 -Https`, ou
`.\scripts\install.ps1 -Domain iris.exemple.ma -AcmeEmail admin@exemple.ma`.

**Les noms de la station.** Avec `compose.https.yml`, le certificat ne vaut que
pour ce que dit `STATION_NAMES` dans `.env` (plus `localhost` et l'hôte de
`PUBLIC_URL`) : y mettre tout ce que les postes tapent, par exemple
`STATION_NAMES=iris.local,192.168.1.20`. `install.ps1 -Https` y inscrit le nom
de la machine et ses adresses. Quand l'adresse change : corriger la ligne,
`docker compose up -d`, et c'est tout — les postes n'ont rien à refaire.

**Installer l'autorité sur un poste, une fois.** Ouvrir
`https://<station>/api/station/iris-autorite.crt` (accepter l'avertissement
cette fois-là), comparer l'empreinte SHA-256 du fichier avec celle que
`.\scripts\status.ps1` affiche sur la station, puis :

| Poste | Geste |
| --- | --- |
| Windows (Chrome, Edge) | double-clic sur le fichier → *Installer un certificat* → *Utilisateur actuel* → *Placer tous les certificats dans le magasin suivant* → **Autorités de certification racines de confiance**. En une commande : `certutil -user -addstore Root iris-autorite.crt`. Sur un parc : stratégie de groupe. |
| macOS (Safari, Chrome) | double-clic → le *Trousseau d'accès* s'ouvre → double-clic sur « IRIS - autorite de la station » → *Se fier* → **Toujours approuver** |
| iPhone, iPad | ouvrir l'adresse **dans Safari** → *Autoriser* → *Réglages → Profil téléchargé → Installer*, puis *Réglages → Général → Informations → Réglages des certificats* → **activer** l'autorité IRIS |
| Android | *Paramètres → Sécurité → Chiffrement et identifiants → Installer un certificat → Certificat CA*, puis choisir le fichier |
| Firefox (tous systèmes) | s'il avertit encore : *Paramètres → Vie privée et sécurité → Certificats → Afficher les certificats → Autorités → Importer* |

Fermer puis rouvrir le navigateur. L'autorité ne vaut que pour la station et
les réseaux privés : l'installer n'ouvre rien sur Internet. Sans l'installer,
tout fonctionne aussi, micro compris, une fois l'avertissement accepté — mais
le navigateur peut le redemander, et l'opérateur perd l'habitude de s'en méfier.

`docker compose run --rm --no-deps certificats etat` redit les noms couverts,
l'échéance et l'empreinte. Le certificat du serveur dure un peu plus de deux
ans et se renouvelle au démarrage quand l'échéance approche ; `status.ps1`
prévient 60 jours avant.

Rien ne change dans les images : une origine, des chemins relatifs, la CSP
suit l'origine de la page. Le tunnel du § 10 ne s'emploie pas avec ces
empilements (il parle au port HTTP, qui renvoie vers le HTTPS).

### 11.3 Internet, par la passerelle de l'organisme

Sur le routeur / pare-feu d'entrée du réseau (par l'administrateur réseau) :

1. une **redirection de port** (NAT) de l'extérieur vers la station :
   externe 443 → `192.168.1.20:443` (et 80 → 80 pour le renvoi HTTP → HTTPS) ;
2. un **nom de domaine** dont l'enregistrement A pointe vers l'adresse
   publique de la passerelle (ou un service de DNS dynamique si elle change) ;
3. l'empilement `compose.letsencrypt.yml` (§ 11.2) avec ce nom.

L'écran de connexion est alors ouvert à tout Internet : mots de passe forts,
borne des échecs de connexion côté API (10 par compte / 15 min), journal
d'audit. Sans nom de domaine, `compose.https.yml` fonctionne aussi depuis
Internet (par l'adresse publique, à donner dans `STATION_NAMES` dès la première mise en
route) ; les postes qui n'ont pas l'autorité voient l'avertissement.
Un VPN de l'organisme reste la voie la plus sobre pour l'exploitation :
la station n'est alors jointe que par des postes déjà authentifiés au réseau.

