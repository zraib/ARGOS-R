# ADR 0109 — Une substance mène à son panache, et le panache à sa fiche

**Statut** : accepté. Tient ce que l'ADR 0100 avait annoncé sans le faire
(« Substances dangereuses : le référentiel, d'où part un panache »), complète
l'ADR 0105 (le panache d'une hypothèse) et applique l'ADR 0059 (les fenêtres
ont une seule forme) à la fiche d'une substance.

## Contexte

La section Simulation tient un référentiel des substances dangereuses (ADR
0005) : pour chacune, ce qui se lit sur la citerne, les distances de l'ERG 2024
quand le guide en donne, et une fiche de conduite. Elle tient aussi un
simulateur de panache (ADR 0105), dont l'hypothèse nomme une substance de ce
même référentiel. Les deux écrans ne se connaissaient pas :

- **la fiche d'une substance ne menait nulle part.** On y lisait des distances,
  puis il fallait quitter l'écran, ouvrir le simulateur et retrouver la
  substance dans une liste pour voir ce que ces distances couvrent sur une carte ;
- **le simulateur nommait une substance sans pouvoir en ouvrir la fiche.** Au
  moment où l'on trace un périmètre, la densité de vapeur, la protection à
  porter et les premières mesures étaient sur un autre écran ;
- **la fiche d'un scénario de rejet** citait sa substance par son nom, sans lien ;
- **une fiche n'avait pas d'adresse** : on ne pouvait ni y renvoyer, ni la
  retrouver après un rechargement ;
- **la fiche était la dernière fenêtre de la section à ne pas porter l'habit
  commun** (ADR 0059) : une boîte nue, sans la colonne où toutes les autres
  fiches posent l'essentiel et le geste.

## Décision

**La fiche d'une substance et le simulateur de panache renvoient l'un à
l'autre, et la fiche a une adresse.**

- **De la fiche au panache.** La fiche offre « Tracer un panache » à qui ouvre
  le simulateur. Le simulateur s'ouvre (`/simulation/nrbc?substance=<id>`) sur
  une hypothèse libre qui porte cette substance, et la carte attend le point du
  rejet : il reste un clic à donner. Si un rejet était déjà posé, il garde son
  point et se recalcule avec la substance. Si l'on jouait la fiche d'un
  scénario, on la quitte : venir d'une substance, c'est essayer, pas réécrire
  un scénario. Le référentiel retenu revient à son défaut (l'ERG quand il parle
  de la substance, sinon l'ATP-45). Une fois lue, l'adresse redevient celle de
  l'écran : la recharger ne repose pas la substance par-dessus ce qu'on a réglé
  depuis.
- **Du panache à la fiche.** « Lire la fiche » sous la substance de
  l'hypothèse, sous celle d'un scénario joué, et sous celle d'un incident en
  cours. La fiche s'ouvre par-dessus le simulateur, sans le quitter : le rejet
  reste posé derrière. Ouverte de là, elle n'offre pas « Tracer un panache » :
  on y est.
- **Du scénario à la fiche.** La fiche d'un scénario de rejet qui nomme une
  substance du référentiel offre « Lire la fiche de la substance ».
- **Une adresse.** `/simulation/substances?fiche=<id>` ouvre la fiche ;
  l'ouvrir depuis la liste écrit cette adresse, la fermer la retire. Une
  substance que le référentiel ne connaît pas est dite, et l'écran reste sur la
  liste.
- **L'habit commun.** La fiche passe sur `RecordModal` : à gauche ce qu'on lit
  (synonymes, distances, chiffres clés, conduite), à droite l'essentiel — numéro
  ONU, numéro CAS, guide ERG, classe ADR, état des distances, et ce qu'un
  panache tracera avec elle (« ERG 2024 et ATP-45 » ou « ATP-45 seul ») — puis
  le geste. Sur un écran étroit la colonne de droite passe sous la fiche : les
  numéros de la citerne restent alors en tête, dans la colonne de lecture.
- **Un panache ne porte que la référence de sa substance** (nom, numéro ONU,
  guide). Ouverte de là, la fiche attend d'être lue avant de parler des
  distances, plutôt que de les dire absentes le temps du chargement.

Rien ne change sur le serveur : les routes existaient (`GET /nrbc/substances/:id`,
`GET /nrbc/plume`).

## Ce qui a été vérifié

- Écran : types ; 1 717 essais (138 fichiers), dont les deux adresses, la
  distinction entre une entrée lue et la référence d'un panache, et l'hypothèse
  partie d'une substance (elle quitte la fiche jouée, garde le reste des
  réglages, n'attend un point que s'il n'y en a pas).
- À la main dans un navigateur, en français, en arabe et en anglais : de la
  liste à la fiche (l'adresse suit), « Tracer un panache », le simulateur qui
  attend le point, le panache tracé sous les deux référentiels, « Lire la
  fiche » sans quitter le simulateur, une fiche ouverte par son adresse puis
  fermée, une substance inconnue sur les deux écrans, le lien depuis un
  scénario de rejet. Écran large et téléphone. Aucune erreur de console.
- Sur la version de production, sous la vraie politique de sécurité du
  navigateur, avec cinq comptes : la cellule de planification du PC FAR (toute
  la boucle), un Wali en arabe, le COIA en anglais et le PC opérationnel (la
  fiche, puis le simulateur ouvert sur la substance), un responsable d'hôpital
  (l'écran lui reste fermé). Aucune erreur de console.
- **Un défaut trouvé à l'essai, corrigé ici.** Échap fermait la fiche ouverte
  par-dessus le simulateur et, du même geste, le panneau du simulateur : les
  touches d'une fenêtre remontent par l'arbre React jusqu'au panneau qui l'a
  ouverte, même si elle est rendue ailleurs dans la page. Le panneau
  (`components/map/parts/Panel.tsx`) ne répond plus qu'aux touches frappées en
  lui.

## Limites

- **Le choix d'une substance reste une liste déroulante** sur tout le
  référentiel, dans le simulateur comme dans la fiche d'un scénario ou la
  déclaration d'un incident. Avec les trente et une substances livrées, elle se
  parcourt. Une station qui charge un jeu sous licence de plusieurs milliers
  d'entrées devra la remplacer par une recherche (nom, numéro ONU, numéro CAS),
  comme celle de l'écran des substances. Le lien depuis la fiche ne dépend pas
  de cette liste : il pose la substance par son identifiant.
- **La fiche ne dit pas les scénarios qui emploient la substance.** Le registre
  se cherche par son nom.
- **Un incident en cours** offre « Lire la fiche » dans le simulateur seulement :
  la fiche de l'incident, dans Opérations, n'y renvoie pas encore.

## Conséquences

- `components/substances/SubstanceSheetModal.tsx` quitte la liste des fenêtres
  qui emploient `Modal` nue (`windows.test.ts`) ; elle reçoit `inPlume` quand
  elle est lue depuis le simulateur.
- `lib/nav.ts` : `substanceHref(id)`, `plumeHref(substanceId)`.
- `lib/nrbc/substance.ts` : `SubstanceRef`, `isRead`.
- Magasin : `leakFromSubstance(id, name)`.
- Textes en trois langues : `chem.trace`, `chem.plume_with`, `chem.plume_erg`,
  `chem.plume_atp`, `chem.sheet_unknown`, `plume.read_sheet`,
  `plume.substance_gone`, `plume.from_sheet`, `scen.substance_sheet`,
  `fenetres.eb.substance`.

## Alternatives écartées

- **Mener de la fiche au simulateur sans poser la substance**, comme un simple
  lien de menu : c'est laisser à l'utilisateur le travail que le lien prétend
  faire.
- **Ouvrir la fiche sur l'écran des substances depuis le simulateur** : on
  perdrait la carte et le rejet posé au moment où l'on en a besoin.
- **Un bouton « Tracer » sur chaque ligne de la liste** : la liste sert à
  trouver ; le geste vit sur la fiche, comme partout ailleurs.
- **Remplacer dès maintenant les listes déroulantes par une recherche** : trois
  des quatre endroits où l'on choisit une substance sont de la section
  Opérations, refondue en parallèle ; la limite est dite, le chantier reste à
  faire d'un seul geste.
