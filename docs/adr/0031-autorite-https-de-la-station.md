# ADR 0031 — La station signe son certificat HTTPS avec sa propre autorité

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `deploy/` : service `certificats` (`https/certificats.sh` et ses
  essais), `compose.https.yml`, `traefik/tls.yml`, variable `STATION_NAMES`,
  `scripts/install.ps1`, `scripts/status.ps1` ; `apps/api` : route publique
  `GET /station/iris-autorite.crt` (module `health`), variable
  `STATION_CA_FILE` ; intégration continue : travail « Déploiement ».

## Contexte

Le micro des salles vocales (ADR 0029) et la position des téléphones
(ADR 0008) n'existent, dans un navigateur, que sur une page servie en HTTPS.
Sur un réseau local sans nom de domaine public, aucun certificat reconnu
d'office n'est possible.

`compose.https.yml` employait le certificat par défaut du proxy. Constaté :

- il est **refait à chaque démarrage** du proxy : l'exception acceptée sur un
  poste ne vaut plus au redémarrage suivant, il faut recommencer partout ;
- il ne porte **ni le nom ni l'adresse** de la station : l'installer sur un
  poste ne servirait à rien ;
- il habitue les opérateurs à passer outre un avertissement de sécurité,
  c'est-à-dire à ne plus voir celui qui signalerait une vraie interception.

## Décision

1. **La station a sa propre autorité de certification**, créée à la première
   mise en route (RSA 3072, dix ans). Chaque poste et chaque téléphone
   l'installe une fois ; il n'a plus d'avertissement ensuite.
2. **Le certificat du serveur est signé par elle** pour les noms et adresses de
   `STATION_NAMES`, l'hôte de `PUBLIC_URL` et `localhost`. Il est gardé d'un
   démarrage à l'autre. Il est refait quand les noms changent, ou à moins de
   60 jours de son échéance. Les postes n'ont alors **rien à refaire** :
   l'autorité est la même. Durée : 820 jours (Apple refuse au-delà de 825).
3. **L'autorité ne vaut que pour la station** (contrainte de noms critique) :
   `localhost`, les noms en `.local`, les réseaux privés (10/8, 172.16/12,
   192.168/16) et les noms donnés à sa création. Même volée, sa clé ne
   permettrait pas d'imiter un site d'Internet auprès des postes qui l'ont
   installée. Un nom qu'elle ne couvre pas est refusé au démarrage, avec la
   marche à suivre ; le certificat en service reste en place.
4. **La clé de l'autorité ne quitte pas son volume** (`station_ca`), que seul
   le service `certificats` monte, sans réseau, le temps de s'exécuter. Le
   proxy ne reçoit que le certificat du serveur ; l'API, que le certificat
   public de l'autorité.
5. **Aucune image nouvelle** : le service emploie celle de la base de données,
   qui contient OpenSSL et qui est déjà sur la station, hors ligne comprise.
6. **L'autorité se télécharge depuis la station**, sans compte :
   `GET /api/station/iris-autorite.crt`, avec le type que les téléphones
   reconnaissent. La route ne sert qu'un fichier qui contient un certificat et
   rien d'autre, et répond 404 sur une station qui n'a pas d'autorité propre.
7. **L'empreinte se vérifie** : `status.ps1` l'affiche sur la station, à
   comparer avec celle que montre le poste avant d'installer.

## Conséquences

Positives :

- salles vocales et partage de position utilisables depuis tous les postes du
  réseau, sans Internet ni tiers ;
- un avertissement du navigateur redevient un signal : il dit que quelque
  chose ne va pas ;
- changer l'adresse de la station se fait en une ligne de `.env`.

Négatives :

- une installation par poste, manuelle (ou par stratégie de groupe sur un parc
  Windows) ; sur iPhone, deux gestes (installer, puis activer la confiance) ;
- le premier téléchargement se fait derrière un avertissement : d'où
  l'empreinte à comparer ;
- perdre le volume `station_ca`, ou donner à la station un nom hors de sa
  couverture, oblige à refaire l'autorité et à la réinstaller partout ;
- `backup.ps1` ne sauvegarde pas ce volume : une clé de signature n'a pas sa
  place dans une archive que l'on copie.

## Alternatives écartées

- **Garder le certificat du proxy** : voir le contexte.
- **Un certificat auto-signé mais stable, sans autorité** : il faudrait le
  réinstaller sur chaque poste à chaque changement d'adresse et à chaque
  échéance, et iOS n'offre pas de réglage de confiance pour lui.
- **mkcert** : même principe, mais un outil de plus à embarquer sur une
  station hors ligne, et une autorité sans contrainte de noms.
- **Une autorité ACME interne (step-ca)** : un service permanent à tenir pour
  un seul certificat tous les deux ans.
- **Let's Encrypt partout** : demande un nom de domaine public et Internet ;
  reste disponible (`compose.letsencrypt.yml`).
