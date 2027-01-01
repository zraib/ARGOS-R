# ADR 0108 — Un exercice joue un scénario

**Statut** : accepté. Tient ce que l'ADR 0100 avait annoncé sans le faire (« le
mode exercice, qui peut partir d'un scénario ») et complète l'ADR 0060
(l'exercice est un monde à part). Applique l'ADR 0041 (un compte civil ne lit
pas les moyens militaires).

## Contexte

La station a un registre des scénarios (ADR 0100) : une hypothèse, le résultat
d'un modèle, un bilan posé face aux moyens, une leçon. Elle a un mode exercice
(ADR 0060) : les mêmes écrans dans un monde à part. Les deux ne se
connaissaient pas :

- **un exercice s'ouvrait sur un nom et une phrase.** Rien ne disait quelle
  hypothèse on jouait, et ceux qui y entraient ne la trouvaient nulle part ;
- **la fiche d'un scénario reliait un exercice par une référence tapée à la
  main** (« EX-2 », un intitulé). Rien ne vérifiait qu'il existe, le lien ne
  menait nulle part, et il n'était offert qu'après la leçon ;
- **le bilan d'un exercice restait dans le registre des exercices.** La fiche
  du scénario qu'il avait joué n'en savait rien.

Le registre gardait pourtant de quoi le faire depuis l'ADR 0100
(`ScenariosService.find`, `noteExercise`) : personne ne l'appelait.

## Décision

**Un exercice peut s'ouvrir sur un scénario du registre. Il en emporte la
fiche ; la fiche garde la trace de l'exercice.**

### Ouvrir

`POST /exercises` reçoit `scenarioId` (facultatif). Le serveur :

- refuse une référence inconnue, un scénario archivé, ou un compte qui ne lit
  pas le registre des scénarios (« Scénario inconnu. » dans les deux cas où la
  fiche n'est pas à lui montrer : la référence ne lui apprend rien) ;
- garde sur l'exercice `scenario { id, name, hazard }` : la référence, et le
  nom du jour de l'ouverture ;
- pose dans le monde de l'exercice un registre des scénarios qui ne tient que
  cette fiche, telle qu'elle est : hypothèse, résultat, bilan, leçon. Le numéro
  suivant reste celui de la station : une fiche créée dans l'exercice ne prend
  jamais la référence d'une fiche du réel ;
- écrit sur la fiche du scénario, une fois l'exercice réellement ouvert, un
  lien vers lui et une ligne à son journal.

Le scénario n'est pas consommé : son état ne change pas, et il se rejoue
autant de fois qu'on veut. Chaque exercice laisse sa trace.

### Dans l'exercice

Le bandeau jaune nomme le scénario joué et mène à sa fiche. On la trouve au
registre des scénarios de l'exercice : on y lit l'hypothèse et ce que le
modèle a rendu, on la rejoue sur la carte, et son épreuve des moyens se lit
contre les moyens de l'exercice (tous disponibles au départ « avec nos
moyens »).

L'exercice ne déclare aucun incident à la place de ceux qui s'exercent.
Déclencher le dispositif fait partie de ce qu'on éprouve : c'est le ministère
de l'Intérieur ou le COIA qui déclare, comme au réel.

### La fiche du scénario

- **« Jouer en exercice »**, pour qui ouvre des exercices, tant qu'aucun ne
  tourne et que la fiche n'est pas archivée. La fenêtre d'ouverture s'ouvre
  avec ce scénario déjà choisi et son nom proposé pour l'exercice ;
- **« Ce que le scénario a fait écrire ou jouer »** : chaque lien mène à la
  fiche du plan ou de l'exercice quand le registre la tient. Un exercice dit où
  il en est (en cours, fermé) et, fermé, ce qu'on en a retenu ;
- **« Relier un plan ou un exercice »** se choisit dans le registre des plans
  ou des exercices : plus de référence à recopier. La saisie libre reste, pour
  un plan tenu hors de la station, et pour un compte qui ne lit pas le registre
  en question.

### Le registre des exercices

La fenêtre d'ouverture propose les scénarios non archivés à qui lit le
registre. L'exercice ouvert, sa fiche et la liste des exercices fermés nomment
le scénario joué, avec le lien vers sa fiche.

### Un compte lit ce qu'il voit

Le nom d'un scénario est un texte libre : le registre des scénarios y remplace
le nom d'un moyen militaire avant de le montrer à un compte civil (ADR 0041).
Le registre des exercices porte maintenant ce nom. Il tient donc la même
règle : tout ce qu'il rend (nom, objectif, bilan, scénario joué) passe par le
regard du compte. Le jeton d'entrée n'est pas retouché.

## Ce qui a été vérifié

- serveur : le domaine (l'exercice garde son scénario d'une fermeture à
  l'autre, un registre d'avant se relit, une référence illisible est écartée) ;
  le cas d'usage (un compte qui ne lit pas les scénarios n'en joue aucun ; la
  fiche n'est marquée qu'une fois l'exercice ouvert) ; la route (la fiche
  emportée, seule, sans marque de démonstration ; le lien et le journal sur la
  fiche du scénario ; le même scénario rejoué ; inconnu, archivé, mal écrit ;
  sans scénario, rien ne change) ; avec trois rôles civils, un scénario et un
  exercice qui nomment un hôpital militaire ne le montrent pas. Suite complète :
  2 037 essais ;
- écran : ce que le registre propose de relier, où mène un lien, quand
  « Jouer en exercice » se propose, le nom proposé, la place de l'onglet dans
  l'exercice. Suite complète : 1 711 essais ;
- dans un navigateur : de la fiche d'un scénario à l'exercice ouvert sur elle ;
  l'entrée dans l'exercice, le bandeau, la fiche au registre de l'exercice (la
  seule) ; le retour au réel ; la fermeture avec un bilan, lu ensuite depuis la
  fiche du scénario ; la fenêtre qui relie (plan du registre, exercice, saisie
  libre) et le lien jusqu'à la fiche du plan ; Wali en arabe, COIA en anglais à
  la largeur d'un téléphone, responsable d'hôpital (le nom du scénario en
  texte, sans lien).

## Limites

- **ce qu'on écrit sur la fiche dans l'exercice reste dans l'exercice.** Une
  leçon écrite là n'arrive pas au registre du réel. Ce qu'on retient se dit à
  la fermeture, dans le bilan, que la fiche du scénario affiche ;
- **la fiche emportée est celle du jour de l'ouverture.** Une hypothèse
  corrigée ensuite au réel n'y change rien ; rouvrir l'exercice non plus ;
- **l'exercice garde le nom que le scénario portait à l'ouverture** ; la fiche
  du scénario, elle, garde le nom que l'exercice portait ;
- **effacer un exercice n'efface pas sa trace sur la fiche** : le lien reste,
  en texte ;
- **un seul exercice à la fois** (ADR 0060) : « Jouer en exercice » ne se
  propose pas pendant qu'un autre tourne ;
- **la cloche qui annonce l'ouverture d'un exercice** porte son nom et son
  objectif tels que celui qui ouvre les a écrits : ils ne passent pas par le
  regard de chaque destinataire.

## Conséquences

- `ExerciseView` porte `scenario`. Un registre des exercices enregistré avant
  se relit : ses exercices n'en jouent aucun.
- Le module des exercices dépend du module des simulations, par un port
  (`ExerciseScenarios`) ; l'inverse n'existe pas.
- La section « Ce que le scénario a fait écrire » devient « … a fait écrire ou
  jouer » : un exercice s'y inscrit à n'importe quel état de la fiche, un plan
  toujours après la leçon.

## Alternatives écartées

- **Faire déclarer l'incident du scénario par la station à l'ouverture.** Le
  déclenchement est le premier geste qu'un exercice éprouve ; le faire à la
  place des participants leur retire ce qu'ils viennent travailler.
- **Un troisième départ, « depuis un scénario ».** Le départ dit ce que chacun
  trouve en entrant (les moyens, ou une situation toute faite) ; le scénario
  dit ce qu'on joue. Les deux se choisissent séparément.
- **Emporter tout le registre des scénarios.** L'exercice joue une fiche ; les
  autres n'ont rien à y faire, et un brouillon du réel n'a pas à s'y lire.
- **Rapporter au réel la leçon écrite dans l'exercice.** Rien ne sort d'un
  exercice (ADR 0060) ; le bilan de fermeture est la voie prévue.
- **Retirer le lien quand l'exercice est effacé.** Qu'un exercice a joué ce
  scénario reste vrai.
