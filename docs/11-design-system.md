# Design system IRIS

Ce document dit **comment un écran d'IRIS doit se présenter** : les couleurs,
les composants, le gabarit d'une page, les règles d'accessibilité. Il sert à
qui écrit un nouvel écran comme à qui en retouche un ancien.

Le code fait foi : `apps/web/src/app/globals.css` (variables),
`apps/web/tailwind.config.ts` (classes), `apps/web/src/components/ui/`
(composants). Les contrastes sont vérifiés par
`src/lib/__tests__/design-tokens.test.ts`.

---

## 1. Principes

1. **Un poste de commandement, pas une vitrine.** L'opérateur lit des états
   sous pression. Tout ce qui n'aide pas à lire ou à agir est retiré.
2. **La couleur a un sens, un seul.** Rouge, ambre, vert et bleu disent un
   **état** (critique, tendu, nominal, information). L'or est l'**accent**
   (action, sélection). La couleur d'une **section** est un **repère** (où
   suis-je), jamais un état.
3. **Des surfaces calmes.** Fonds presque neutres, à peine teintés du vert de
   l'insigne ; le relief vient d'un trait fin et d'un léger écart de ton, pas
   d'ombres appuyées ni de dégradés.
4. **Dense mais respirant.** Corps de texte 13–14 px, chiffres alignés
   (`tabular-nums`), marges régulières. Aucune information utile sous 11 px.
5. **Même geste, même forme.** Un onglet, un bouton, une carte se présentent
   pareil sur tous les écrans : on prend le composant, on ne le recopie pas.
6. **Deux thèmes, trois langues, tous les écrans.** Sombre (par défaut) et
   clair ; français, anglais, arabe (droite à gauche) ; du téléphone au mur
   d'images.

## 2. Couleurs

### Tokens sémantiques — à utiliser dans tout code neuf

Ils changent seuls avec le thème : **pas de variante `dark:` à écrire**.

| Rôle | Classes | Usage |
| --- | --- | --- |
| Fond de l'application | `bg-app` | derrière tout |
| Surfaces | `bg-surface`, `bg-surface-2`, `bg-surface-3` | carte ; zone en retrait (barres, puits) ; survol, puce |
| Traits | `border-line`, `border-line-strong` | séparateurs ; contour d'une carte appuyée |
| Contour de champ | `border-line-field` | bord d'un champ de saisie : garde 3:1 sur chaque surface (`.input-champ` le pose) |
| Texte | `text-fg`, `text-fg-2`, `text-fg-3` | principal ; secondaire ; discret (libellé, unité) |
| Accent (or) | `text-accent`, `bg-accent-fill` + `text-accent-on` | lien, sélection ; aplat d'un bouton |
| Section courante | `text-sec`, `bg-sec/10`, `border-sec/40` | icône, trait d'accent, fil d'Ariane |
| Ombres | `shadow-card`, `shadow-raised`, `shadow-overlay` | carte ; survol ; menu, modale |

La couleur de section vient de l'attribut `data-section` d'un conteneur
(`anticipation`, `capacite`, `operations`, `simulation`, `admin`). La coquille
le pose pour l'écran courant ; une carte d'accueil le pose pour elle-même.

### Couleurs d'état

| État | Texte | Fond de pastille |
| --- | --- | --- |
| Critique, danger | `text-red-700 dark:text-danger-400` | `bg-danger-500/15` |
| Élevé (échelle à quatre niveaux) | `text-orange-800 dark:text-orange-400` | `bg-orange-500/15` |
| Tendu, attention | `text-amber-800 dark:text-amber-400` | `bg-amber-500/15` |
| Nominal, disponible | `text-emerald-700 dark:text-emerald-400` | `bg-emerald-500/10` |
| Information, en cours | `text-blue-700 dark:text-blue-400` | `bg-blue-500/10` |
| Neutre, clôturé | `text-fg-2` | `bg-surface-3` |

Ces paires tiennent 4,5:1 sur blanc comme sur leur propre fond teinté. Les
nuances plus claires (`danger-500/600`, `amber-700`, `orange-700`) n'y
arrivent pas en thème clair : elles ne servent pas au texte. Un compteur blanc
sur aplat rouge prend `bg-danger-600`.

Règles d'emploi :

- Un état n'est **jamais porté par la couleur seule** : toujours un libellé, un
  chiffre ou une icône avec.
- **L'or n'est jamais un état.** Le ton `gold` de `Pill` signale une mise en
  avant (« Meilleure option »), pas une gravité ni un statut. Une gravité
  moyenne est ambre ; « en cours » est bleu (`Badge` de type `info`).
- **Une échelle, un ordre** : vert, ambre, orange, rouge. Trois niveaux
  sautent l'orange.
- **La disponibilité d'une unité** a un seul vocabulaire et une seule table de
  couleurs, dans `lib/helpers.ts` (`DISPO_TONE`, `DISPO_FILL`, `dispoLabel`,
  `dispoBadge`) : Prête en vert, En alerte en ambre, Déployée en bleu. Aucun
  écran ne garde sa propre table.
- **Graphiques** : les couleurs de série viennent de `components/charts/palette.ts`
  (`SERIE.critique`, `tendu`, `nominal`, `info`, `accent`), qui lit les
  variables `--serie-*` du thème : un trait reste à 3:1 au moins sur blanc
  comme sur fond sombre. Une capacité suivie dans le temps (lits, réanimation,
  abris, morgues) prend sa teinte dans `SERIE_CAPACITE` (`--serie-cat-1` à
  `4`) : elle garde la même sur tous les tableaux de bord, et n'emprunte
  jamais une couleur d'état.
- **Le bouton principal** est or en thème sombre et vert insigne en thème
  clair : un aplat or sur blanc ne détache pas assez son contour.

### Palettes historiques

`rdia-*` (encres et surfaces), `or-*` (or de l'insigne) et `gray-*` existent
toujours pour les écrans antérieurs ; leurs valeurs ont été réaccordées aux
tokens (`gray-*` suit le thème). On ne les emploie plus dans du code neuf, et
on les remplace par les tokens quand on retouche un écran :

| Avant | Maintenant |
| --- | --- |
| `bg-white dark:bg-rdia-700`, `bg-white dark:bg-rdia-800` | `bg-surface` |
| `bg-gray-50 dark:bg-rdia-900/40`, `bg-gray-100 dark:bg-rdia-800` | `bg-surface-2` |
| `hover:bg-gray-100 dark:hover:bg-rdia-600` | `hover:bg-surface-3` |
| `border-gray-100/200 dark:border-rdia-600/700` | `border-line` |
| `text-rdia-600 dark:text-rdia-50`, `text-gray-800 dark:text-rdia-50` | `text-fg` |
| `text-gray-500/600 dark:text-rdia-200/300` | `text-fg-2` |
| `text-gray-400 dark:text-rdia-300/400` | `text-fg-3` |
| `text-or-500`, `text-or-600 dark:text-or-400` | `text-accent` |

**Interdits** : une couleur écrite en dur (`#1b4d2e`, `rgb(…)`) dans un
composant ; `bg-white` ou `bg-black` nus ; une teinte nouvelle hors de ces
tables. Les rares exceptions (marqueurs de la carte, série d'un graphique) sont
regroupées dans un fichier de constantes, pas semées dans le JSX.

## 3. Typographie, espacements, formes

- **Police** : une seule pile, `font-sans` — Inter pour le latin et les
  chiffres, Amiri pour l'arabe (Inter n'en a pas les glyphes ; le fichier
  Amiri n'est téléchargé que si la page contient de l'arabe). `font-mono`
  pour les heures, coordonnées, matricules, codes : elle n'a pas de glyphes
  arabes, on la pose sur le nombre ou le code seul, jamais sur une phrase.
- **Échelle** : surtitre 11 px capitales (`.surtitre`) · méta 12 px · corps
  dense 13 px · corps 14 px · titre de panneau 14 px `font-semibold` · titre de
  section 20–24 px `font-semibold tracking-tight` · chiffre clé 24–28 px
  `font-semibold tabular-nums`.
- **Graisses** : 400 texte, 500 libellés et liens, 600 titres et chiffres.
  `font-bold` reste aux pastilles et aux alertes.
- **Espacements** : 4 px de base. Entre blocs d'une page `gap-4` (16) ou
  `gap-6` (24) ; dans une carte `p-4` ; entre un libellé et sa valeur 4–6 px.
- **Rayons** : carte `rounded-card` (14 px) ; tuile interne `rounded-xl` ;
  bouton, champ, ligne de menu `rounded-lg` ; pastille `rounded-md` ou
  `rounded-full`.
- **Mouvement** : 150–200 ms, `ease-out`, opacité et translation seulement.
  Tout mouvement se coupe sous `prefers-reduced-motion`
  (`motion-reduce:` ou règle CSS).

## 4. Composants

Classes de `globals.css` :

| Classe | Rôle |
| --- | --- |
| `.carte` | surface de base : bord, fond, ombre |
| `.btn-primaire` | l'action principale d'un écran — **une seule par vue** |
| `.btn-secondaire` | action de second rang, contour or |
| `.btn-discret` | action tertiaire, sans contour ; « Annuler » dans une boîte de dialogue |
| `.btn-danger` | supprimer, clôturer — jamais l'action par défaut |
| `.input-champ` | champ de saisie et `select` |
| `.surtitre` | petite ligne en capitales au-dessus d'un bloc |
| `.cible-tactile` | garantit 44 px au doigt sur une commande d'icône |

Boutons, champs et onglets partagent **40 px de haut** : une barre d'outils
s'aligne sans réglage local.

Le **toast** (`components/shell/Toast`, action `showToast` du store) rend compte
d'un geste en une ou deux phrases. Il reste le temps d'être lu (quatre secondes
au moins, davantage pour une phrase longue, douze au plus) et se ferme aussi
par son bouton. Un écran n'annonce un succès qu'après la réponse du serveur ;
sur un refus il dit ce qui s'est passé et ce qu'il reste à faire, et garde la
saisie.

Composants de `components/ui/` :

| Composant | Rôle |
| --- | --- |
| `Panel` | panneau titré (titre, sous-titre, actions, corps ; `flush` pour une table bord à bord) |
| `Segmented` | sélecteur de vue en ligne. Sans `controls` : un choix exclusif (`radiogroup`) ; avec `controls="id-du-panneau"` : de vrais onglets liés à ce panneau (`role="tabpanel"`) |
| `StatTile` | chiffre clé avec icône teintée |
| `ScreenCard` | carte d'accès à un écran (accueils de section) |
| `Table` + `TR`, `TD`, `TD_MUTED`, `TD_MONO`, `TD_STRONG` | table dans une carte ; `caption` la nomme pour les lecteurs d'écran |
| `Modal` | boîte de dialogue (piège à focus, focus rendu au déclencheur, Échap, feuille basse sur téléphone) |
| `Badge`, `Pill`, `Dot` | gravité, statut, étiquette |
| `ProgressBar` | jauge fine ; avec `label` elle porte sa valeur (`role="progressbar"`), sans `label` elle est décorative |
| `EmptyState` | « rien encore » — jamais de donnée d'exemple à la place |
| `SearchBox`, `Avatar`, `Icon`, `HazardIcon` | recherche avec suggestions, portrait, pictogrammes |

Composants de structure : `components/sections/SectionLanding` (page d'accueil
d'une section ; `screens={false}` quand la section présente elle-même ses
écrans, `header={false}` quand l'accueil est un écran de travail, comme la
mosaïque des Opérations), `components/emblems/SectionEmblem` (emblème d'une
section).

### La fenêtre d'ajout et de modification

**Toute fenêtre qui ajoute ou modifie, sur n'importe quel écran, emploie
`ComposerModal`** (`components/console`). Règle du commandement : elles suivent
toutes celles d'une unité, d'un hôpital ou d'un abri
([ADR 0059](adr/0059-une-seule-fenetre-d-ajout-et-de-modification.md)).

| Élément | Rôle |
| --- | --- |
| `eyebrow` | le domaine de la fiche, en petites capitales |
| `ComposerStep` | une étape numérotée ; la pastille devient une coche quand elle est remplie |
| `preview` | ce qu'on enregistre, tel qu'on le relira : `NodeCard` pour une entité, `ComposerSummary` (titre, marques, faits) pour le reste |
| `checks` | ce qui manque ; le bouton reste éteint tant que la liste n'est pas complète |
| `danger` | un geste qui retire ou refuse |
| `error` | le refus du serveur, au-dessus du bouton, saisie gardée |

Un choix parmi deux à six se fait en `ChoiceTiles`, pas dans un menu. Les autres
champs sont `TextField`, `AreaField` et `SelectField` : ils portent l'étiquette,
l'aide et l'erreur. `hideLabel` cache l'étiquette quand l'étape dit déjà la même
chose, et `optional` marque une étape facultative : on ne l'écrit pas dans le texte.

- **Une modification sans changement ne s'enregistre pas** (`changed` dans `checks`) ;
  `Delta` montre l'ancienne valeur à côté de la nouvelle.
- **Lire une fiche** se fait dans `RecordModal` : ce qu'on lit à gauche
  (`RecordSection`), l'essentiel et les gestes (`RecordAction`) à droite.
- **Un geste remplace la fenêtre d'où il part.** Deux fenêtres ne sont jamais
  l'une dans l'autre : la seconde est posée à côté, dans le même parent.
- **`useSave`** tient l'envoi : occupé, refus du serveur, fermeture.
- **`Modal` nue** ne sert qu'aux fenêtres de la liste de
  `components/console/windows.test.ts`.

### Le bandeau « Exercice »

Dans un exercice, un bandeau et un cadre jaunes passent au-dessus de tout, fenêtres comprises
(`shell/ExerciseBand`, [ADR 0060](adr/0060-l-exercice-est-un-monde-a-part.md)). La variable
CSS `--bandeau` donne sa hauteur, nulle dans le réel. **Tout ce qui se pose en haut de
l'écran part de là** : `top-[var(--bandeau)]` plutôt que `top-0`, et une surface plein cadre
soustrait cette hauteur. Ce jaune ne sert à rien d'autre. Un texte ou un fichier qui sort de
la plateforme pendant un exercice (communiqué copié, PDF) porte la mention « EXERCICE ».

### Militaire ou civil

`SideMark` écrit le côté d'un moyen à côté de son état, partout où il est nommé ;
`SidePicker` le fait choisir. Le mot est toujours écrit. La forme le redouble (cadre
plein et bouclier, cadre pointillé et bâtiment) ; aucune couleur d'état n'est
employée, car un côté n'est pas un état. Sur la carte, un moyen militaire est un
carré arrondi, un moyen civil un rond.

### Les repères de la carte

Un seul dessin ([ADR 0087](adr/0087-la-carte-se-lit-comme-un-plan.md)) : pastille de
couleur, signe blanc, liseré blanc, nom dessous. Goutte pour une opération, carré arrondi
pour le militaire, rond pour le civil, étiquette pour un poste, disque blanc à flèche pour
un moyen suivi. La couleur dit la famille (`PIN_COLOR`), jamais un état à elle seule : la
gravité, un abri plein, un retard sont écrits sur la pastille de coin.

- Sur la carte, un repère passe par `PinBoard`, qui lui donne sa place selon son rang
  (`PIN_RANK`) : nom et signe, signe seul, ou point.
- Hors de la carte (légende, recherche, liste, fiche), `PinIcon` rend le même dessin.
- Un nouveau signe s'ajoute dans `GLYPH`, en boîte 24 × 24, plein de préférence : il se
  lit à 16 px.

### Ce qu'on dessine sur la carte

Une consigne et un croquis ne se ressemblent pas ([ADR 0088](adr/0088-dessiner-librement-sur-la-carte.md)) :

| | Zone | Trait | Point |
| --- | --- | --- | --- |
| Consigne en place | trait plein, cerne blanc, couleur de la consigne (`TRACING_COLOR`) | trait épais cerné de blanc | panneau de barrage |
| Consigne prévue | la même, en tirets | en tirets | panneau en contour |
| Croquis | pointillé fin, fond léger, couleur choisie (`SKETCH_COLOR`) | trait plein, pointe pour une flèche | pastille à drapeau |

Le nom se lit toujours à côté, puce de couleur devant. Un texte posé s'écrit dans sa couleur.

### Tableaux de bord et graphiques

Les écrans de Capacité s'ouvrent sur un tableau de bord
([ADR 0037](adr/0037-tableaux-de-bord-de-capacite.md)). Il se compose de
`DashGrid` (douze colonnes, une seule au téléphone) et de `DashPanel` ; les
graphiques sont dans `components/charts/`, leurs calculs dans `lib/charts/`.

| Question posée | Composant |
| --- | --- |
| comment cela évolue | `TrendChart` (dans `TrendPanel`, qui lit les relevés) ; `Sparkline` dans une ligne de tableau |
| qui cumule deux difficultés | `QuadrantChart` : la zone à surveiller est tracée et nommée |
| qui fait quoi, où, combien | `HeatMatrix` : le chiffre est écrit dans chaque case |
| face à un seuil | `BulletRows` : un trait marque le seuil, dit sous la liste |
| comment cela se répartit | `StackBars`, `ColumnChart` |
| qui est parti où | `FlowDiagram` |
| où cela se trouve | `SiteMap` (croquis ; la carte opérationnelle reste l'écran de travail) |

- **Un panneau répond à une question**, son titre la dit, et la phrase
  au-dessous donne le constat calculé sur les données : un chiffre ou un nom,
  jamais un slogan.
- **Une échelle par graphique.** Deux mesures d'unités différentes font deux
  graphiques. Un axe de quantité part de zéro ; seul le nuage de points peut
  commencer plus haut.
- **Tout se lit sans la couleur et sans la souris** : bascule « Tableau », trait
  propre à chaque courbe, dernière valeur écrite, flèches du clavier sur les
  courbes.
- **Des parts sans état** (entrée, sortie, transfert de stock) prennent
  `bg-serie-1` à `bg-serie-4`, dans cet ordre ; « le reste » ou une écriture
  de correction reste neutre (`bg-fg-3`). Deux opacités d'une même teinte ne
  distinguent pas deux natures.
- **Un même compte a une seule règle**, une fonction que le bandeau, les cartes
  et le tableau de bord appellent (`toIdentify` pour un corps à identifier).
  Un besoin calculé dit pour qui : les hébergés du jour ou la pleine capacité.
- **Sur un croquis**, `placeLabels` écrit le nom d'une ville là où les pastilles
  le gênent le moins, relié à son point par un trait s'il s'en éloigne.
- **Rien à montrer se dit** : `empty` remplace le dessin par ce qui manque. Une
  donnée que le rôle ne lit pas retire le panneau, elle n'affiche pas zéro.
- **Un clic mène au geste** : la fiche, ou l'onglet déjà filtré.
- **Le temps et les flux** se lisent de gauche à droite sur les courbes dans
  toutes les langues ; les schémas (chaîne, flux) suivent le sens de lecture.

### Emblèmes des sections

Chaque section a sa maquette posée sur un socle : un radar (Anticipation), un
camp de base (Capacité), une mosaïque d'incidents (Opérations), un bac à sable
de scénario (Simulation). `SectionEmblem` en donne deux rendus du même objet :

- **le dessin fixe** (`EmblemArt`, SVG écrit à la main, couleurs tirées des
  tokens) : partout, sans script, et rendu côté serveur ;
- **la maquette animée** (`live`, dans la fenêtre des sections posée sur le
  globe de l'accueil, seulement) : une scène three.js qui prend la place du
  dessin en fondu une fois sa première image rendue.

`LiveEmblem` ne charge la scène (`import("./scene")`) que si elle a une raison
d'exister : emblème proche de l'écran, WebGL disponible, pas de « mouvement
réduit » demandé. Sinon le dessin reste. Les cotes des quatre maquettes vivent
une seule fois dans `model.ts`, lu par le dessin et par la scène : le fondu ne
déplace rien. La scène tourne sur une seule boucle partagée, se met en pause
hors champ ou onglet masqué, et rend ses ressources au démontage.

Règle : three.js n'est importé **que** sous `components/emblems/scene/` et
`components/abris/maquette/scene/`. Un écran qui veut un emblème passe par
`SectionEmblem`, une maquette d'abri par `ShelterStage`.

### La maquette d'un abri

Le volet « Plan 2D et 3D » d'une fiche d'abri et l'aperçu de la fenêtre d'ajout
([ADR 0038](adr/0038-maquette-3d-des-abris.md)) suivent la même façon de faire
que les emblèmes, avec une exigence de plus : c'est une lecture, pas un décor.

- **Le plan d'abord, la 3D ensuite.** `ShelterStage` montre le plan à plat
  (`PlanSvg`), puis la scène en fondu si le poste sait la rendre. Sans WebGL,
  le plan reste, avec les mêmes chiffres et la même désignation.
- **Les chiffres viennent de `lib/maquette`**, jamais de la scène. Chaque
  ligne de l'inventaire dit sa source (fiche, repère, implantation type).
- **Matières et couleurs** vivent dans `scene/palette.ts` ; les couleurs qui
  portent un sens viennent des tokens, et la légende les nomme.
- **Les étiquettes sont du HTML** posé sur l'image : nettes, traduites, dans
  le sens de la langue. `declutter` ne garde que celles qui ne se recouvrent
  pas, les manques d'abord.
- **Une image par changement**, pas de boucle ; flèches, `+`, `−` et `0` au
  clavier ; « Aller à » pour désigner sans pointer.

### Le plan 2D d'un abri et son configurateur

Le plan ([ADR 0054](adr/0054-abris-hybrides-et-plan-compose.md)) est un SVG en mètres : nord en
haut, cotes, échelle. `PlanSurface` tient la feuille et ses gestes (déplacer, pincer, molette,
clavier), `PlanInk` ses encres, `SitePlanView` la lecture, `ComposerPlan` la composition.

- **Une encre par matière**, tirée des tokens : toile dorée, mur en trait épais, eau et latrines
  bleues, services bleu-vert avec leur pictogramme. Le détail (portes, marches, lits) n'apparaît
  qu'assez près pour se lire.
- **Une erreur se voit à la forme** : contour tireté et croix sur ce qui se chevauche ou dépasse ;
  contour pointillé pour un conseil. La phrase est écrite à côté, et mène au composant.
- **Poignées et repères gardent leur taille à l'écran**, quelle que soit l'échelle ; au doigt, leur
  cible s'élargit à 24 px de rayon.
- **`Modal size="full"`** est réservée à une table de travail comme celle-ci : trois colonnes qui
  défilent chacune pour soi, empilées sous `lg`. La colonne de droite garde la langue de
  `ComposerModal` : aperçu, liste de contrôle, action.

Avant d'écrire un composant, chercher s'il existe. S'il manque et qu'il servira
à plusieurs écrans, il va dans `components/ui/` avec son commentaire d'en-tête.

### L'accueil : le globe et la fenêtre des sections

L'accueil (`/`) est la carte opérationnelle en plein cadre, en projection
globe ([ADR 0016](adr/0016-globe-accueil.md)). La fenêtre des quatre sections
(`components/home/SectionLauncher`) se pose dessus :

- **non modale** : le globe reste manipulable à côté d'elle. Échap (dans la
  fenêtre ou sur le globe) et le bouton de fermeture la referment ; le bouton
  « Sections » en bas de l'écran et le logo la rouvrent. À l'ouverture le
  focus va sur la fenêtre elle-même (annoncée « Sections, boîte de
  dialogue »), à la fermeture il revient au bouton ;
- **ancrée sur le bord de départ de la lecture** sur grand écran (400 px,
  à droite en arabe), **feuille basse** sous 1024 px. Sous 1024 px les
  boutons flottants (conversations, Copilot) se cachent tant qu'elle est
  ouverte (`useHiddenUnderLauncher`) : on ne tabule pas vers un bouton
  recouvert. Sur un écran bas (moins de 560 px de haut) elle défile d'un
  tenant et les emblèmes s'effacent ;
- **une ligne par section** : emblème 3D de 44 px, nom, puis les chiffres,
  libellé d'abord (« Incidents actifs 12 »). Les chiffres sont lus dans
  l'état déjà chargé (`useSectionFigures`) et seulement ceux que le rôle a le
  droit de lire : un chiffre interdit n'apparaît pas, plutôt qu'un « 0 » qui
  passerait pour un calme. Inconnu, il s'affiche « — » (lu « aucune
  donnée ») ; un flux coupé le dit en toutes lettres. Une section fermée au
  rôle reste visible, verrouillée, avec la raison ;
- surface `bg-surface/95` avec un léger flou : la seule transparence admise,
  parce qu'elle est posée sur de l'imagerie ;
- la carte lit la place qu'elle occupe par `launcherInset` (`lib/launcher.ts`)
  et garde le Maroc dans la partie visible : aucune largeur n'est recopiée
  entre le CSS et la caméra ;
- **la vue de l'espace ne sert qu'une fois par session.** Fermer la fenêtre
  (ou partir vers une section) pose `homeLanded` ; ensuite, rouvrir la
  fenêtre garde la vue en cours, et revenir à l'accueil retrouve la dernière
  vue (`homeCamera`).

Tout ce qui est dessiné sur l'imagerie (bouton « Sections », cadre de la
carte) porte un anneau de focus en deux tons, couleur de focus et liseré de
surface : un seul ton se perd sur les terres claires comme sur l'espace.

## 5. Gabarit d'un écran

La coquille fournit déjà la barre du haut, le menu de la section et le
**bandeau de contexte**, qui porte le fil d'Ariane et le **titre de la page
(`h1`)**. Un écran ne répète donc ni son titre ni son icône ; ses titres de
bloc commencent à `h2`.

```tsx
export default function MonEcranPage() {
  return (
    <div className="flex flex-col gap-4">
      {/* 1. Chiffres clés : 2 colonnes au téléphone, 4 au bureau */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">…StatTile…</div>

      {/* 2. Barre d'outils : vue à gauche, recherche et actions à droite */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented … />
        <div className="ms-auto flex items-center gap-2">…recherche, .btn-primaire…</div>
      </div>

      {/* 3. Contenu : panneaux, table, grille de cartes */}
      <Panel title="…">…</Panel>
    </div>
  );
}
```

- **Largeur** : un écran de lecture (formulaire, fiche, accueil) se limite à
  `max-w-[1400px] mx-auto` ; un tableau de bord ou une table prend toute la
  largeur.
- **Plein cadre** : un écran déclaré `bleed` dans `lib/nav.ts` (la carte)
  reçoit toute la surface, sans marge ni défilement de page. Déclaré `hidesMenu`,
  il s'ouvre menu fermé : le bouton ☰ l'ouvre par-dessus.
- **États** : chaque liste a son état vide (`EmptyState`), son état de
  chargement (texte ou squelette discret, pas de contenu factice) et son état
  d'erreur dit en clair.
- **Adaptatif** : penser 390 px d'abord. Une table large défile dans sa carte
  (`overflow-x-auto`) ; une rangée d'outils passe à la ligne (`flex-wrap`) ;
  rien ne déborde horizontalement de la page.

## 6. Accessibilité (WCAG 2.1 AA)

- **Contraste** : 4,5:1 pour le texte, 3:1 pour un repère graphique. Les tokens
  le garantissent ; `text-fg-3` ne s'emploie pas sur `bg-surface-3`.
- **Clavier** : tout ce qui se clique se tabule (`button`, `a`, jamais un
  `div onClick` nu). L'anneau de focus global ne se retire pas.
- **Nom accessible** : un bouton d'icône seule porte `aria-label` ; une icône
  décorative `aria-hidden`.
- **Cibles** : 44 px au doigt sous `lg` (`.cible-tactile`, `max-lg:min-h-[44px]`).
- **Structure** : un seul `h1` (le bandeau), des `h2`/`h3` dans l'ordre, des
  listes en `ul`/`ol`, des tables avec `th` et un `caption`.
- **Menus et panneaux déroulants** : `components/shell/usePopover.ts` donne
  la fermeture au clic extérieur, à Échap (focus rendu au bouton) et à la
  sortie du focus, et les flèches dans un menu.
- **Texte venu des données** (noms, saisie libre) : `dir="auto"`, pour qu'un
  libellé français reste lisible dans l'interface arabe.
- **Droite à gauche** : propriétés logiques seulement — `ms-`/`me-`,
  `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `border-s`/`border-e` ;
  un chevron directionnel porte `rtl:rotate-180`.
- **Mouvement et son** : rien d'essentiel ne passe par une animation seule.

## 7. Textes

- **Aucune chaîne en dur.** Les libellés vivent dans `src/lib/i18n/` :
  le dictionnaire commun (`translations.*`), les modules (`modules.*`) et,
  pour chaque aire de la plateforme, un jeu de trois fichiers dans
  `i18n/areas/` (`shell`, `anticipation`, `capacite`, `sante`, `operations`,
  `conduite`, `carte`, `simulation`, `admin`), lus par `useModules().<aire>`
  (`useModules().simu` pour la simulation).
  Le type vient du français : une clé absente en anglais ou en arabe est une
  erreur de compilation.
- **Ton** : phrases courtes, verbe d'action sur les boutons (« Déclarer un
  incident », pas « Nouveau »), pas de jargon technique, pas de point
  d'exclamation. Un message d'erreur dit ce qui s'est passé et quoi faire.
- **Rien qui présente ou qui vende.** Pas de surtitre au-dessus d'un titre,
  pas de phrase d'accroche sous un titre pour dire ce qu'est l'écran, pas de
  description sous le libellé d'une carte d'accès, pas de tiret cadratin
  décoratif. Le titre, les libellés et les chiffres suffisent. Restent les
  consignes qui évitent une erreur, les messages d'erreur et les mentions de
  sécurité (exercice, calcul plutôt qu'observation, doctrine).
- **Variables** : `{n}`, `{nom}` remplacés à l'affichage ; jamais de phrase
  assemblée par concaténation. « Libellé : valeur » passe par
  `labelValue(t, libellé, valeur)`.
- **Un compte s'écrit libellé d'abord** : « Événements : 3 », pas
  « 3 événement(s) » — juste à 1 comme à 12, et en arabe aussi.
- **Nombres, pourcentages, dates** : jamais de `toLocaleString` ni de `%`
  écrits à la main. Dans un composant, `useFormat()`
  (`lib/i18n/useFormat.ts`) donne `n`, `pct`, `date`, `dateLong`, `time`,
  `dateTime`, `dayTime` dans la langue de l'écran ; hors React, les fonctions
  `format*` de `lib/i18n/format.ts`.
- **Typographie française** : espace insécable avant `:`, `;`, `?`, `!`, `%`,
  `»`, après `«`, et entre un nombre et son unité.
- **Un bouton et la boîte qu'il ouvre portent le même libellé.** Une chose,
  un mot : « déclarer » un incident, incident « actif », état « Nominal /
  Tendu / Critique », module « désactivé ».

## 8. Navigation

`src/lib/nav.ts` est la seule source : sections, groupes, écrans, adresses,
règles de visibilité. Ajouter un écran, c'est :

1. sa clé dans `NavKey`, son adresse dans `HREF`, son icône dans `ICONS` ;
2. sa place dans un groupe de `AREAS` (avec `roles`, `gate` ou `bleed` au besoin) ;
3. son libellé (`nav_*` dans les trois dictionnaires) et ses mots de
   recherche (`desc` de `i18n/areas/shell.*` : quelques mots-clés que la
   recherche d'écran compare, jamais affichés sous le libellé) ;
4. sa route sous `src/app/<section>/…`.

Aucun lien n'écrit une adresse en dur : `HREF.hospitals`, `incidentHref(id)`.
Une adresse déplacée laisse une redirection dans `apps/web/legacy-routes.mjs`.
