# ADR 0107 — L'épreuve des moyens se pose sans fiche

**Statut** : accepté. Tient ce que l'ADR 0100 avait décidé sans le faire
(« l'écran « Et si » et son moteur de notes disparaissent ») et prolonge son
épreuve des moyens. Applique l'ADR 0086 (aucun chiffre que rien ne mesure) et
l'ADR 0041 (un compte civil ne lit pas les moyens militaires).

## Contexte

L'ADR 0100 a donné un registre à ce que la station simule, et à chaque fiche son
épreuve des moyens : le bilan posé face à ce que la région et le pays ont de
libre. Il annonçait la fin de l'écran « Et si ». Trois choses restaient :

- **l'écran « Et si » était toujours là.** Il partait d'un incident réel, huit
  curseurs (aggravation, vent, pluie, magnitude, victimes en plus…), et rendait
  une note sur cent tirée de sept poids choisis à la main, une « probabilité
  d'aggravation » par une sigmoïde, et des actions recommandées par seuil.
  Aucun de ces chiffres n'était mesuré. 2 450 lignes, 170 textes par langue ;
- **poser une question coûtait une fiche.** « Quatre cents blessés de plus à
  Marrakech-Safi, est-ce qu'on tient ? » demandait d'inscrire un scénario : un
  aléa, un point sur la carte, les paramètres d'un modèle. C'est trop pour une
  question posée en réunion, et le registre se serait rempli de fiches que
  personne ne calculerait ;
- **l'épreuve d'une fiche s'arrête au manque.** Elle dit qu'il manque 155
  lits ; elle ne dit ni où sont les lits que la région a, ni qui peut fournir
  ceux qui manquent. C'est pourtant le geste suivant.

## Décision

**Une épreuve se pose sans fiche : une région, et le bilan qui s'y ajouterait.**
Le serveur répond par `GET /scenarios/trial?region=&injured=&urgent=&dead=&sheltered=&units=`
(droit `scenarios:view`). Rien n'est gardé, rien n'est noté.

### Ce que le serveur rend

- **l'épreuve**, par la même fonction que celle d'une fiche (`trialOf`) : pour
  chaque besoin, ce qui est demandé, ce que la région a de libre, ce que le pays
  a, ce qui manque. Les règles ne changent pas : un blessé un lit, une urgence
  absolue une place de réanimation, un décès un emplacement réfrigéré, une
  personne à héberger une place d'abri, une unité à engager une unité prête ;
  ce qui n'a rien déclaré compte pour zéro ;
- **où sont les moyens** : pour chaque besoin demandé, les moyens de la région
  qui ont de quoi y répondre, les mieux pourvus d'abord, cinq au plus, chacun
  avec sa ville (deux hôpitaux peuvent porter le même nom) ;
- **qui peut renforcer** : pour chaque besoin que la région ne couvre pas, les
  trois régions qui en ont le plus de libre.

Le bilan obéit aux bornes d'une fiche (200 000 par nombre, 500 unités, urgences
absolues comprises dans les blessés) ; une région inconnue est refusée.

### Le bilan s'ajoute

Les moyens sont lus dans l'état où ils se déclarent à l'instant de la lecture :
un lit occupé par une opération en cours n'est déjà plus libre. Le bilan posé
est donc ce qui viendrait **en plus**. C'est pour cela que l'écran ne propose
pas de « partir d'un incident » : ses victimes sont déjà dans les lits, les
recompter les compterait deux fois. On peut en revanche reprendre la région et
le bilan d'un scénario du registre.

### Un compte lit ce qu'il voit

L'épreuve ne compte et ne nomme que les moyens que le compte voit (ADR 0041).
Un collaborateur civil n'y lit donc ni un hôpital militaire, ni une unité des
FAR, ni leur part dans un total. Le rapport le dit lui-même (`partial`), et
l'écran change alors de phrase : il n'écrit pas « le pays entier ne couvre pas
ce bilan » à quelqu'un qui ne voit pas tout le pays, il écrit « les moyens que
votre compte lit ne couvrent pas ce bilan », et rappelle que seuls les moyens
civils et ceux que le PC FAR a partagés sont comptés.

### L'écran

`/simulation/epreuve`, à la place de « Et si » dans le menu et sur l'accueil de
la section. Quatre panneaux :

1. **La question** : la région, cinq nombres, et la reprise d'un bilan du
   registre. Elle reste en vue pendant qu'on lit la réponse ;
2. **Ce que la région aurait à fournir** : une phrase qui conclut, puis le
   tableau de l'épreuve (le même composant que dans une fiche). Quatre
   conclusions possibles : aucun bilan posé (le tableau dit ce qui est libre),
   la région tient seule, il faut un renfort que le pays a, le pays ne suffit
   pas. L'heure de lecture des moyens est écrite, avec « Relire » ;
3. **Où sont les moyens de la région** : une jauge par moyen, qui dit la part
   du besoin qu'il couvre à lui seul ; son nom ouvre sa fiche de Capacité quand
   le compte la lit ;
4. **Qui peut renforcer** : une jauge par région, qui dit la part du manque
   qu'elle couvrirait, et ce qui resterait à trouver.

L'adresse porte la question (`?region=Marrakech-Safi&injured=400`) : un lien
copié rouvre la même lecture, sur les moyens du moment. Un compte qui ne tient
qu'une région ouvre l'écran sur la sienne.

### La boucle avec le registre

- depuis l'épreuve, « Inscrire comme scénario » ouvre la fenêtre d'inscription
  avec la région et le bilan déjà posés ; la fiche créée s'ouvre. Seuls ceux
  qui inscrivent des scénarios voient ce bouton ;
- depuis une fiche, « Où sont ces moyens, et qui peut renforcer » ouvre
  l'épreuve sur sa région et son bilan.

### Ce qui part

`components/whatif`, `lib/ai/whatif`, `lib/ai/shared.ts`, leurs essais et
leurs textes. L'entrée du menu garde sa clé (`simulation`) et son interrupteur
dans Paramètres › Modules, qui s'appelle maintenant « Épreuve des moyens » ;
elle s'ouvre à qui lit les scénarios, au lieu d'une liste de rôles. L'ancienne
adresse `/simulation/what-if` mène au nouvel écran.

## Ce qui a été vérifié

- serveur : le rapport (ordre, plafonds de cinq moyens et trois régions, moyen
  plein ou muet jamais nommé, registre non lu jamais nommé) ; la route (401
  sans session, 403 sans le droit, 400 pour une région inconnue, un bilan hors
  bornes, des urgences au-dessus des blessés, un champ inconnu ; rien n'entre
  au registre) ; avec quatre rôles civils, aucun moyen militaire n'est compté
  ni nommé, et le rapport se dit partiel. Suite complète : 2 028 essais ;
- écran : 11 essais de la bibliothèque (adresse relue telle quelle, bornes de
  saisie, conclusions, liens vers les fiches), menu, liens et textes des trois
  langues. Suite complète : 1 704 essais ;
- dans un navigateur, en développement : la boucle épreuve → « Inscrire comme
  scénario » → fiche → « Où sont ces moyens » → épreuve → fiche d'un hôpital
  nommé ; un bilan incohérent ; la reprise d'un bilan du registre ; l'arabe ;
  l'anglais à la largeur d'un téléphone ;
- dans un navigateur, sur la version de production, sous sa politique de
  sécurité du contenu : compte de planification (bouton d'inscription, moyens
  militaires nommés), Wali, Ministère de l'Intérieur et Cellule opérations du
  PC opérationnel (714 lits au lieu de 745 à Marrakech-Safi, aucun nom
  militaire, phrase du compte partiel), responsable d'hôpital (écran fermé,
  absent du menu), ancienne adresse, arabe, anglais. Aucune erreur relevée.

## Limites

- **aucune distance.** Une région qui peut renforcer est nommée par ce qu'elle
  a, pas par le temps qu'il faut pour l'amener. La station n'a pas de réseau
  routier ;
- **aucune durée.** Le bilan s'ajoute d'un coup à l'état du moment : les lits
  qui se libèrent demain ne sont pas comptés ;
- **une unité prête compte pour une**, quels que soient son effectif et sa
  spécialité ;
- **cinq moyens et trois régions par besoin** : le reste de la région est dit
  en une somme (« Autres moyens de la région »), le reste du pays par la
  colonne « Dans le pays » ;
- **rien n'est gardé** : deux lectures de la même question à deux heures
  différentes ne rendent pas les mêmes nombres. L'heure est écrite ; qui veut
  une trace inscrit un scénario ;
- les noms des régions ne sont pas traduits, comme ailleurs dans la station.

## Conséquences

- La section n'a plus aucun chiffre que rien ne mesure.
- La règle des unités, sous le tableau de l'épreuve, devient « Une unité à
  engager demande une unité prête » : elle valait « posées par l'auteur du
  scénario », qui n'a pas de sens hors d'une fiche.
- Un moyen porte sa ville dans ce que le registre des scénarios lit des
  registres de Capacité (`MeansFact.town`).
- Le dictionnaire d'Opérations perd `mosaic.all_types`, que seul le choix
  d'incident de « Et si » affichait.

## Alternatives écartées

- **Garder « Et si » avec des notes mieux fondées.** Il n'existe pas de mesure
  derrière une note sur cent de la gravité d'une situation ; l'ADR 0086 a
  tranché pour toute la station.
- **Partir d'un incident en cours et lui ajouter un écart.** Son bilan est déjà
  porté par les moyens ; l'ajouter à nouveau compterait deux fois.
- **Garder chaque épreuve posée.** Le registre se remplirait de questions d'un
  instant. L'inscription reste un geste, proposé sur l'écran.
- **Renommer la clé `simulation`.** Elle est enregistrée dans les réglages des
  stations ; la renommer ne change rien pour celui qui lit l'écran.
- **Classer les renforts par proximité.** Sans réseau routier, une distance à
  vol d'oiseau entre deux régions ne dit rien d'un délai.
