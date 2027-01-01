# Workflow opérationnel — la boucle fermée

Ce document décrit **comment le travail circule** dans ARGOS entre l'état-major
et les entités de terrain (unités, hôpitaux, abris, morgue) : qui déclenche
quoi, qui doit répondre, et où la trace se dépose.

- La **décision** et ses alternatives : [ADR 0007](adr/0007-missions-boucle-fermee.md).
- La **méthode hexagonale** appliquée au module : [SOLID et hexagonal](02-solid-hexagonal.md).
- Les **endpoints** : [Référence API](03-api.md).

---

## 1. Le principe : aucune action sans réponse

Avant, tous les gestes opérationnels étaient **à sens unique**. Le répartiteur
engageait une unité — l'unité n'avait aucun moyen de l'accuser. Un hôpital
saturé ne pouvait rien demander. Le triage comptait des évacuations qui ne
réservaient rien à l'hôpital. Chaque module fonctionnait ; c'est **entre** les
modules que la catastrophe tombait dans un vide.

Le constat qui structure tout le reste : **engager une unité, demander un moyen
et transférer une victime sont le même geste** du point de vue du commandement
— une demande qui doit être acceptée, suivie de jalons, et tracée.

D'où un objet unique, la **mission**, et une règle unique :

> Chaque geste opérationnel est une boucle :
> **demande → acceptation → jalons → trace.**

## 2. La machine d'états

```
                 ┌──────────► declined  (motif OBLIGATOIRE)
                 │
   issued ───────┼──────────► accepted ──────► in_progress ──────► completed
                 │                │                  │
                 └──────────► cancelled ◄────────────┘  (motif OBLIGATOIRE)
```

| État | Ce qu'il veut dire | Qui peut en sortir |
| --- | --- | --- |
| `issued` | La demande est partie, personne ne l'a encore prise | le **destinataire** (accuser réception, signaler un empêchement ; refuser si ce n'est qu'une demande), **celui qui l'a donné** ou un niveau au-dessus (annuler) |
| `accepted` | Le destinataire s'en charge | le **destinataire** |
| `in_progress` | Au moins un jalon franchi | le **destinataire** |
| `declined` | Refusée, avec motif : unités civiles et Gendarmerie Royale seulement | terminal |
| `completed` | Boucle close | terminal |
| `cancelled` | Unité relevée ou reprise, avec motif | terminal |

**Jalons** : `en_route`, `on_site`, `handover`. Le premier jalon fait passer la
mission en exécution — l'état découle du terrain, il n'est pas ressaisi à part.

### Pourquoi le motif est obligatoire

Un refus sans motif n'est pas exploitable : il ne dit pas s'il faut réengager
ailleurs, escalader ou attendre. Le domaine le refuse (400).

### Un ordre militaire ne se refuse pas

Une unité des Forces Armées Royales qui ne peut pas exécuter **signale un
empêchement** (ADR 0046). L'ordre reste ouvert : celui qui l'a donné le
**maintient** avec une consigne, ou **relève** l'unité. Si l'unité reprend
l'ordre d'elle-même, l'empêchement est levé. Quand elle se dit sur zone, le PC
tactique **confirme son arrivée**.

Une unité ne sert qu'un incident. L'affecter ailleurs annule l'ordre en cours et
prévient celui qui l'avait donné ; un niveau inférieur ne reprend pas l'unité
qu'un niveau supérieur a placée.

### Cocher une unité sur la fiche, c'est lui donner l'ordre

La fiche d'un incident nomme exactement les unités que l'opération tient
([ADR 0071](adr/0071-cocher-une-unite-c-est-donner-l-ordre.md)). La cocher, à la
déclaration ou en corrigeant la fiche, fait partir son ordre ; la décocher l'annule. Un
ordre donné ailleurs l'y inscrit, un ordre fini l'en retire. L'opération close garde sur sa
fiche celles qui l'ont servie.

## 3. Les trois natures de boucle

Une seule machine d'états, trois contextes portés par `kind` et `payload` :

| `kind` | Sens | Émetteur type | Destinataire type |
| --- | --- | --- | --- |
| `order` | Affectation d'une unité à un incident | COIA, PC FAR | responsable d'unité |
| `task` | Mise en œuvre d'une unité déjà affectée : zone, consigne | PC tactique | responsable d'unité |
| `resource_request` | Ancienne demande de moyen : ne s'ouvre plus, reste lisible. Une demande passe par la file de répartition (ADR 0043) | — | — |

Les modéliser séparément aurait multiplié la machine d'états, les tests et les
écrans — et surtout dispersé la règle « aucune action sans réponse » en trois
endroits où elle aurait divergé.

**L'évacuation d'un blessé n'est pas une mission.** Elle suit sa fiche de tri (§ 8, ADR 0048).

## 4. Les deux gardes — et pourquoi il en faut deux

C'est le point le plus important de ce workflow, et le plus facile à casser
par inadvertance.

| Garde | Question posée | Où elle vit | Refus |
| --- | --- | --- | --- |
| **RBAC** | Ce *rôle* peut-il toucher aux missions ? | `@RequirePermission` (contrôleur) | 403 |
| **Règle d'acteur** | Cet *acteur* peut-il faire *ce* geste sur *cette* mission ? | l'agrégat (domaine) | 403 |

La règle d'acteur dit :

- **seul le destinataire** accuse réception, signale un empêchement et jalonne ;
- **celui qui a donné l'ordre**, la même fonction ou un niveau au-dessus tranche
  sur l'empêchement et annule ;
- **le PC tactique** de l'incident confirme l'arrivée ;
- **quand aucun compte en service ne tient l'unité**, celui qui a donné l'ordre, sa
  fonction, un niveau au-dessus ou le PC tactique note la réponse reçue par radio, pas
  à pas ; le PC tactique ne déclare finie que la tâche qu'il a donnée
  ([ADR 0096](adr/0096-une-unite-sans-compte-repond-a-la-radio.md)).

Chaque mission rendue par l'API porte ses `gestures` : ce que ce compte peut en
faire, à l'instant. L'écran n'en montre pas d'autres.

Sans elle, n'importe quel titulaire de `missions:update` — un chef de PC
parfaitement habilité, par exemple — pourrait accuser réception à la place de
l'unité destinataire. **L'état affiché à l'état-major deviendrait une
fiction** : la poignée de main ne prouverait plus rien.

### Comment le destinataire est reconnu

Depuis la **session**, jamais depuis le corps de la requête :

```
acteur = { userId: session.username,
           role:   session.role,
           entity: portée ABAC du rôle (ex. { hospital: "H1" } → "H1") }
```

Une mission visant `{ role: "resp_hospital", entity: "H1" }` n'apparaît donc
que dans l'inbox du responsable **réellement affecté à H1**. Un client ne peut
pas revendiquer être destinataire d'une boucle.

> **À savoir en développement.** Un jeton de dev pour un compte absent du
> registre IAM n'a **aucune portée** : ses inbox seront vides pour toute
> mission ciblée par entité. C'est le comportement correct, pas un bug —
> vérifier avec un compte réellement affecté.

## 5. Ce que la boucle rend visible

Chaque transition produit trois effets, tous **secondaires** (la mission est
déjà persistée quand ils se produisent) :

1. **Le fil du poste de commandement** — une ligne horodatée, colorée selon la
   gravité de la transition, motif de refus compris ;
2. **Le canal militaire de l'incident** — un message système signé `IRIS` ;
3. **La posture de l'unité** — dérivée des jalons.

```
M-0004 · ORDRE ÉMIS — Renfort feu de forêt
M-0004 · ACCUSÉ RÉCEPTION — Renfort feu de forêt
M-0004 · JALON · en_route — Renfort feu de forêt
```

### La posture ne se saisit plus deux fois

| Transition | Posture de l'unité |
| --- | --- |
| `issued` · `accepted` | `standby` : un ordre reçu met en alerte ([ADR 0074](adr/0074-un-ordre-recu-met-en-alerte.md)) |
| `milestone` (tout jalon) | `deployed` |
| `completed` · `declined` · `cancelled` | `ready` |

Un responsable déclarait « en route » puis passait son unité en « déployée » à
la main : deux saisies pour un seul fait. La posture suit désormais la boucle.
Elle **reste modifiable manuellement** — le terrain prime sur le modèle — mais
un jalon la réaligne.

## 6. Les canaux d'une opération

Personne ne crée les canaux d'une opération : ils se **déduisent** de
l'organisation ([ADR 0052](adr/0052-les-canaux-suivent-l-organisation.md)). On y
entre par sa fonction, on en sort quand on la quitte.

| Quand | Ce qui s'ouvre | Qui y est |
| --- | --- | --- |
| L'incident est déclaré | le **canal commun** | tous ceux qui voient l'opération, militaires et civils |
| | le **canal militaire** | les militaires qui la voient |
| Un PC FAR est activé | le **réseau du PC FAR**, celui de **chaque PC tactique** | les fonctions de ce PC ; le COIA et l'état-major les lisent |
| | **cinq liaisons** : chefs, opérations, logistique, planification, sécurité | la même fonction au PC opérationnel, au PC tactique et au PC FAR |
| L'incident est clos | rien ne se ferme à la lecture | plus personne n'y écrit |

**Tout est militaire par défaut.** Un compte civil ne voit pas qu'un canal
militaire existe : son adresse répond 404. Pour lui dire quelque chose, on écrit
dans le canal commun, ou l'on y **partage** un message du canal militaire.
L'auteur partage les siens ; le COIA, l'état-major, le chef du PC FAR et sa
cellule opérations, tous.

**Hors opération**, des réseaux permanents tiennent la liaison : commandement
militaire, autorités civiles, et, par région, le PC opérationnel, les
responsables militaires et les responsables civils.

**Les messages de la plateforme** (PC FAR activé, jalon d'un ordre) vont au canal
militaire, signés `IRIS` : ils peuvent nommer une unité.

### Un canal privé, une conversation directe

N'importe qui ouvre un canal privé et y invite ; on y entre en **acceptant**. Il
est militaire ou ouvert aux civils, et cela se choisit à la création. Celui qui
l'a ouvert invite, renomme, retire un membre, le ferme ; s'il le quitte, il passe
au plus ancien membre. Une conversation directe s'ouvre sans invitation.

### Un message, un auteur, un identifiant

| Champ | Contenu | Pourquoi |
| --- | --- | --- |
| `who` | nom affiché (« Colonel d'infanterie Tarik Mansouri », [ADR 0077](adr/0077-le-grade-et-l-arme-devant-le-nom.md)) | ce qu'on lit dans le fil ; un matricule ne se lit pas |
| `author` | **matricule** | l'identité ; c'est sur elle, et non sur le nom, que chaque poste décide si le message est le sien |
| `id` | numéro strictement croissant, donné par le serveur | la clé de dédoublonnage du flux temps réel, et la marque « lu jusqu'à » |

Un message part quand le serveur l'a reçu : si l'envoi échoue, le texte reste dans
la saisie et l'écran le dit. Chacun **supprime ses messages** ; la place reste
marquée, et le superadministrateur lit encore le texte.

### Le message Flash

Tous les messages se valent ; un **Flash** est un message que chacun, dans le
canal, doit **accuser** ([ADR 0053](adr/0053-le-message-flash-s-accuse.md)). Il
s'ouvre au milieu de l'écran, où que l'on soit, et ne se ferme que par « Reçu ».
Un absent le trouve à sa prochaine connexion. Dans le fil, tout le canal lit
combien ont accusé, et qui l'on attend encore. L'administration l'envoie sans
jamais avoir à l'accuser.

### L'annuaire des correspondants

`GET /comms/directory`, sous `comms:view` et **non** sous `users:view` : joindre
quelqu'un relève de la participation, pas de l'administration des comptes. Il
rend le matricule, le nom, le grade, la fonction, la région et l'opération, rien
du cycle de vie du compte. Un compte qui n'a encore jamais ouvert de session y
figure et le dit : il lira à sa première connexion. Un civil n'y trouve pas qui
tient une unité ou un hôpital militaire, ni dans la liste des connectés.

### Qui fait quoi

| Geste | Qui |
| --- | --- |
| Lire et écrire | qui y est par sa fonction ; un chef, dans les réseaux de ses cellules |
| Supprimer un message | son auteur |
| Partager vers le canal commun | son auteur ; COIA, état-major, chef et cellule opérations du PC FAR |
| Envoyer un message Flash | COIA, état-major, Place d'Armes, chef et cellule opérations du PC FAR, chef du PC tactique, responsables d'une entité, Ministère de l'Intérieur, Wali, secrétariat du PC opérationnel, administration |
| Tout lire, messages supprimés compris | le superadministrateur ; il n'écrit que dans les canaux commun et militaire des opérations |

## 7. Supprimer un incident — le superadmin, et personne d'autre

La règle du dépôt est **monolithique et sans exception** : personne ne
supprime, sauf le Super Administrateur. `expand()` n'émet jamais `delete` ;
seul le joker `*` du superadmin porte ces permissions. L'archivage reste le
geste par défaut de tous les autres rôles — la suppression est l'exception
outillée, pas le raccourci.

`DELETE /api/incidents/:id` est gardé par `incidents:delete`, que la matrice
n'accorde à personne. **L'administrateur reçoit 403**, par construction et par
test.

### La cascade

| Emporté | Comment |
| --- | --- |
| Les boucles de l'incident | **annulées avec motif** (« Incident supprimé »), *puis* purgées |
| Les canaux de l'incident et leurs messages | supprimés avec l'incident |
| Une ligne de fil | `INC-… — SUPPRIMÉ par …`, couleur danger |

**Annuler avant de purger** n'est pas un détail : l'annulation trace le motif
dans le fil et dans le canal ; une purge sèche ne laisserait rien. On veut
pouvoir savoir *pourquoi* des boucles ont disparu.

> **Limite assumée.** En dépôt mémoire, la suppression n'est **pas atomique** :
> si une cascade échoue, l'incident est déjà retiré. Le passage à PostgreSQL
> apportera la transaction.

### Pourquoi la cascade s'inscrit au lieu d'être appelée

Supprimer un incident doit toucher aux missions — mais le module `missions`
importe déjà `domain`. Un appel direct de `domain` vers `missions` créerait un
**cycle de modules**, et `forwardRef` ne ferait que le masquer.

L'inversion est donc franche : le domaine expose un point d'accroche
(`registerIncidentCascade`), et c'est le module **dépendant** qui vient s'y
inscrire au démarrage (`IncidentCascadeRegistrar`, `OnModuleInit`). Le domaine
continue d'ignorer ce qu'est une mission ; aucun cycle n'est créé.

## 8. La chaîne des personnes

Une victime a une seule fiche, son étiquette, du point de tri à l'admission. Le
point dit quelle opération il sert, ou de quel hôpital de campagne il tient
l'entrée.

### L'évacuation — un lit réservé, puis un départ

| Geste | Qui | Effet sur l'établissement |
| --- | --- | --- |
| Demander un lit | PC tactique, ou l'hôpital de campagne qui évacue | l'établissement est prévenu |
| Réserver | le responsable de l'établissement | **+1 réservé** — l'occupation ne bouge pas |
| Refuser, avec un motif | le responsable de l'établissement | rien ; le demandeur lit le motif et l'établissement suivant |
| Lancer le départ | celui qui a demandé | rien ; l'établissement sait que la victime est en route |
| Confirmer l'arrivée | l'établissement, ou l'équipe de tri | −1 réservé, **+1 occupé** |
| Rendre le lit, annuler le départ | celui qui a demandé | −1 réservé, le lit est rendu |

**Libres = armés − occupés − réservés.** Le nombre de lits réservés est celui des
fiches qui en tiennent un : il ne se saisit nulle part. Hospinet l'affiche à côté
des lits libres.

**Ce qu'IRIS propose.** Les établissements ouverts qui ont un lit libre, du plus
indiqué au moins indiqué : le service nécessaire, un hôpital militaire pour un
militaire, l'hôpital de rattachement pour un départ d'hôpital de campagne, la
réanimation pour un rouge, puis la distance. L'équipe choisit.

**Un établissement sans compte dans IRIS** ne peut pas répondre : le lit est
réservé aussitôt sur sa dernière déclaration, et l'écran demande de confirmer par
téléphone.

**Un hôpital de campagne qui a son responsable est tenu par lui seul** : lits,
tri d'entrée, personnel, véhicules, stock. Les autres lisent.

**Ceux qui en déploient le suivent** (COIA, PC FAR, cellules logistiques, Administration ;
[ADR 0072](adr/0072-qui-deploie-un-hopital-de-campagne-le-suit.md)) : replier, rouvrir,
rattacher à une autre opération, désigner le directeur. Le passer du réseau militaire au
réseau civil revient à l'Administration.

### Le stock d'un hôpital de campagne

Onglet **« Stock »** de la fiche : les articles, leur quantité, leur seuil, et les derniers bons
([ADR 0056](adr/0056-le-stock-d-un-hopital-de-campagne.md)). Ce qui manque est en tête.

| Geste | Qui | Ce qui change |
| --- | --- | --- |
| Noter un mouvement | celui qui tient la fiche | un bon signé : reçu, utilisé, cédé ou compté, pour un ou plusieurs articles |
| Demander | celui qui tient la fiche | la demande part à l'hôpital de rattachement avec l'article et la quantité |
| Noter l'arrivée | celui qui tient la fiche | ce qui est arrivé entre en stock, et la demande se referme |

Une demande accordée attend dans **« À recevoir »** tant que l'arrivée n'est pas notée. Un hôpital
replié ne fait plus que céder ou compter ce qui lui reste.

### La chaîne d'une opération

La fiche d'un incident ouvre sa chaîne de prise en charge en vue éclatée : secours, tri,
évacuation, soins, suites, chaque étape ouverte sur ses pièces, et les trajets des victimes entre
elles ([ADR 0049](adr/0049-chaque-operation-a-sa-chaine-de-prise-en-charge.md)). Choisir une
pièce ne garde que ce qui lui est relié. Les manques viennent en tête : rouges sans lit demandé,
demande sans réponse, établissement plein, corps encore au point de tri. Un hôpital de campagne y
paraît dès qu'on lui donne l'opération qu'il sert.

### Décès — la fiche de morgue

Un décès s'annonce d'où il survient : l'onglet « Morgue » d'un hôpital ou d'un hôpital de
campagne, ou la fiche de tri de la victime. La fenêtre est la même. Le corps part vers la
morgue choisie, qui est prévenue, reçoit la fiche pré-remplie et confirme à l'arrivée ; celui
qui l'avait confié en est prévenu à son tour ([ADR 0012](adr/0012-service-morgue-chaine-de-garde.md),
[ADR 0070](adr/0070-un-mort-a-un-chemin.md)).

Rattaché à une opération, le décès entre dans son bilan. Une personne déjà nommée passe des
blessés aux morts. La fiche de tri se ferme sur « À la morgue » et le lit se libère. Une
opération ne se clôt pas tant qu'un corps attend une morgue à un point de tri.

Une morgue mobile reçoit, prélève et transfère. L'identité se valide dans une morgue
fixe : son responsable note l'autorité qui a signé, procureur ou police technique, puis
remet le corps à la famille ([ADR 0050](adr/0050-qui-signe-une-identite-et-les-pertes-militaires.md)).

### Le bilan, et les pertes militaires à part

Le bilan s'affine depuis la page de l'incident : les nombres, puis les personnes connues.
Un militaire porte sa marque et compte dans les pertes militaires, jamais dans le bilan.
Les comptes civils ne voient ni ce chiffre ni ces personnes. La synthèse au COIA le porte.

### Les familles d'un abri, et la recherche d'un proche

Le responsable d'un abri inscrit chaque famille : nom du chef de famille, nombre de personnes,
besoins particuliers. Le nombre d'hébergés suit. Au départ, il dit où elle va ; vers un autre
abri, elle y est annoncée et le responsable de cet abri la reçoit.

Quand une famille appelle, l'équipe opérations du PC tactique, chargée des Actions sociales,
inscrit la demande : qui est cherché, qui rappeler. IRIS propose les fiches qui ressemblent dans
les abris, les hôpitaux, les disparus et les morgues. L'opérateur reconnaît la personne, rappelle
la famille et note l'appel, ce qui ferme la demande. Sans piste, elle reste ouverte et l'équipe
est alertée dès qu'une fiche ressemble. Un décès ne s'annonce qu'une fois l'identité signée
([ADR 0051](adr/0051-les-familles-d-un-abri-et-la-recherche-d-un-proche.md)).

### Données de santé — le périmètre, arrêté

Une fiche de tri porte l'étiquette, la catégorie, le service nécessaire et une
observation. **Aucune donnée nominative** : le type du domaine n'a pas de champ
pour en recevoir. Un compte civil ne sait ni qu'une victime est militaire, ni quel
hôpital militaire la reçoit.

## 9. Le battement — niveau d'alerte et comptes rendus

### Le niveau d'alerte est un état du serveur

Il vivait dans une **constante du frontend** : chaque poste affichait la même
valeur figée, et rien ne permettait de la changer sans redéployer. C'est
pourtant une décision de commandement — et c'est elle qui **cadence** les
comptes rendus.

`PATCH /api/alert-level` (permission `alert_level:update` : COIA, état-major
général, Ministère de l'Intérieur, Administrateur) le change pour tous les
postes, avec un motif ; le changement s'inscrit dans le fil et dans le journal
d'audit. Le niveau s'affiche dans la barre haute quel que soit le rôle : un clic
dit qui l'a fixé et pourquoi, et permet de le changer à ceux qui le peuvent.

### La cadence attendue

| Niveau | Posture | Compte rendu attendu |
| :---: | --- | --- |
| 1 | routine | toutes les **24 h** |
| 2 | vigilance | toutes les **8 h** |
| 3 | vigilance renforcée | toutes les **4 h** |
| 4 | urgence nationale | toutes les **heures** |

Passer de N3 à N4 resserre la cadence **sans redéploiement** — et fait
mécaniquement apparaître des entités en retard.

### Le compte rendu

Trois champs saisis — état général (*nominal* / *tendu* / *débordé*), besoins,
prochain point — et rien d'autre : les chiffres de l'entité sont déjà connus de
la plateforme, les redemander serait faire ressaisir ce qu'elle sait. **Un
compte rendu long n'est pas rendu.**

Publié = **numéroté et immuable** (`SIT-0001`, `SIT-0002`…). Un compte rendu
qu'on peut réécrire après coup ne prouve rien.

Il ne reste pas dans un registre : il prévient aussitôt ceux qui conduisent
l'opération que l'entité sert (ADR 0047).

| Qui rend compte | Qui est prévenu |
| --- | --- |
| une entité militaire engagée | chef et Équipe opérations du PC tactique, chef et Cellule opérations du PC FAR |
| une entité civile engagée | Secrétariat et Cellule opérations du PC opérationnel de la région |
| une entité engagée, tendue ou débordée | en plus, la cellule logistique des mêmes PC |
| une entité sans opération, tendue ou débordée | Place d'Armes, ou PC opérationnel (secrétariat, opérations, logistique) si l'entité est civile |

### La synthèse et le point de situation

Des comptes rendus, le PC FAR tire deux textes (`POST /api/points`) :

- la **synthèse** pour le COIA : la situation, ce qui est en cours, ce qui manque ;
- le **point de situation** pour le Ministère de l'Intérieur, le Wali et le PC
  opérationnel : la situation, et ce qu'on attend d'eux. S'il nomme un moyen
  militaire que le PC FAR n'a pas partagé, l'API le refuse et dit lequel.

Tant qu'aucun PC FAR ne conduit l'opération, le Secrétariat et la Cellule
opérations du PC opérationnel écrivent les deux
([ADR 0064](adr/0064-le-pc-qui-conduit-ecrit-le-point.md)) : le COIA y lit de quoi
décider d'un PC FAR, et les autorités civiles relisent ce que leur PC lui a dit.

Chacun part numéroté (`PS-0001`), avec les chiffres de l'heure et l'heure du
suivant. On les écrit depuis la fiche de l'incident ou depuis
`/operations/rapports`, en reprenant d'un geste les derniers comptes rendus.

### Le communiqué de presse

La Cellule communication du PC opérationnel rédige, à partir du dernier point de
situation si elle veut ([ADR 0055](adr/0055-le-circuit-d-un-communique.md)). À
l'envoi, IRIS cherche si le texte parle des militaires :

| | Où il va | Qui agit |
|---|---|---|
| Il en parle, ou la Cellule le demande | en vérification | le chef, la planification ou les opérations du PC FAR ; le COIA sans PC FAR en place |
| Rien ne les concerne | droit au Wali | le Wali de la région approuve |
| Approuvé | à diffuser | la Cellule le copie, l'envoie, et note par où il est sorti |

Le PC FAR et le Wali renvoient le texte avec un motif tant qu'il n'est pas
diffusé. La Cellule reprend le sien quand elle veut : il refait alors tout le
chemin. Diffusé, il est figé ; une erreur se corrige par un rectificatif.

### Le silence devient un signal

`GET /api/sitreps/missing` liste les entités **en retard**, et surtout celles
qui **n'ont jamais rendu compte** (`overdueMin: -1`). C'était le manque de
départ : l'état-major lisait des jauges, jamais des comptes rendus — impossible
de savoir si le silence d'un abri voulait dire « rien à signaler » ou
« débordé ».

Le responsable voit son propre retard sur le même écran où il rend compte : le
signal est le même des deux côtés. Ceux qui conduisent lisent qui répond de
l'entité et le relancent d'un geste (`POST /api/sitreps/remind`,
[ADR 0075](adr/0075-relancer-celui-qui-se-tait.md)) ; chacun voit qui l'a déjà
relancé, et la relance s'efface au compte rendu suivant.

> **Rattachement des permissions.** Le SITREP suit la permission des
> **missions**, pas celle des rapports d'incidents : la ligne `reports` de la
> matrice ne comprend aucun responsable d'entité — or ce sont précisément eux
> qui rendent compte. Le compte rendu est le volet « rendre compte » de la
> boucle, pas un rapport d'incident.

## 10. Le panache en lecture — la fumée dans le temps

Le panache montrait une échéance à la fois, choisie au curseur. Deux lots le
mettent en mouvement, **sans aucune dépendance nouvelle**.

### ▶ Lecture (V1)

La caméra passe en **théâtre** — inclinaison 60°, zoom serré sur le point de
rejet — puis les sept échéances H+0 → H+6 défilent en interpolant la géométrie.

L'interpolation est possible sans ruse : les anneaux produits par le moteur ont
un **nombre de sommets constant** par type de zone (64 pour un cercle, 4 pour un
triangle, 5 pour un carré). L'interpolation se fait sommet à sommet, et le
gabarit **pivote continûment** avec le vent au lieu de sauter d'heure en heure.

Les zones sont appariées par `model` + `level`. Si une échéance perd une zone
— le vent tombe sous le seuil ATP-45 de 10 km/h, et le triangle sous le vent
cède la place à un cercle de vigilance — la géométrie de départ est conservée
plutôt qu'une transition inventée.

`prefers-reduced-motion` supprime l'interpolation : le panache avance alors pas
à pas, ce qui reste lisible sans mouvement continu.

### Nappe 3D (V2)

En vue inclinée, les zones prennent du volume (`fill-extrusion`, natif
MapLibre). La **hauteur porte du sens** : le danger immédiat monte plus haut
que la vigilance, si bien que la silhouette se lit avant la couleur. À plat, la
nappe disparaît — elle n'ajouterait rien et masquerait les remplissages.

### Ce que ce n'est pas

> **La lecture anime des GABARITS DE PLANIFICATION, pas une simulation
> physique de dispersion.** Le bandeau « Estimation — pas une mesure » reste
> affiché pendant toute la lecture, et le rendu évite délibérément le
> réalisme : pas de volutes photoréalistes sur une forme géométrique.
>
> La vraie fumée — des particules advectées dans un champ de concentration —
> attend le moteur Gauss (phase 4 de l'ADR 0005). L'ordonner ainsi est un choix
> de doctrine : animer des particules sur un gabarit donnerait l'illusion d'une
> simulation que la plateforme n'a pas encore.

## 11. Le parcours à l'écran

### Côté conduite — répondre à une demande

**Répartition** montre à gauche ce qui est demandé, à droite ce qui peut y répondre
([ADR 0094](adr/0094-chaque-demande-mene-au-bon-moyen.md)).

| Ce qu'on choisit | Ce que cela fait | Quand la demande est finie |
| --- | --- | --- |
| un dépôt | compose un convoi déjà rempli ; le matériel sort du dépôt, et y revient si le convoi est annulé | celui qui attend dit « Le convoi est là » |
| un hôpital | compose le convoi qui y emmène les blessés | celui qui conduit le convoi le dit arrivé |
| un abri | retient les places et prévient l'abri | aussitôt, quand tous ont leur place |
| une unité | lui envoie un ordre, avec son **motif** | l'unité est sur zone |

Engager une unité revient à qui affecte (`unit_assignments:create`) ; prendre dans un dépôt, à qui
tient les moyens de son côté (`assignments:create`). Les autres postes lisent ce qui existe,
envoient ce qu'ils ont déjà, règlent ou transmettent. On peut aussi renforcer une opération sans
qu'une demande ait été faite, ou affecter depuis la fiche d'une opération qu'un PC FAR conduit.

L'affectation ne vit plus seulement dans le navigateur : elle **ouvre une boucle**
côté serveur (`POST /api/missions`, `kind: "order"`). Avant, il n'existait que
dans le store — l'unité n'était jamais prévenue, et rien n'en restait au
rechargement. La mission est désormais la trace qui fait foi.

L'affichage local reste immédiat : le répartiteur voit son geste pris en compte
sans attendre le réseau. Si l'émission échoue (droits, incident inconnu), un
message le dit — plutôt que de laisser croire qu'un ordre est parti.

### Côté terrain — demander

Un responsable demande depuis son poste, onglet **« Demandes »**, ou depuis le
bouton que lui propose « Aujourd'hui » quand une place, un lit ou un stock vient à
manquer. Il choisit l'incident, le moyen, l'urgence et peut préciser. Il ne choisit
pas le destinataire : la demande va d'elle-même au premier poste qui peut y répondre.

| Qui demande | Où la demande arrive | Au-dessus |
| --- | --- | --- |
| hôpital de campagne | hôpital de rattachement | PC tactique, ou PC opérationnel s'il est civil |
| entité militaire | PC tactique | PC FAR, puis COIA |
| entité civile | PC opérationnel | PC FAR (demande de concours), puis COIA |

Chaque niveau **affecte** une unité s'il en a le droit, **règle** avec ses moyens,
**transmet** au-dessus en un clic ou **refuse** avec un motif. Sans réponse après 15
minutes (urgent) ou 60 minutes (le reste), IRIS alerte le niveau au-dessus, sans retirer la
demande à celui qui la tient ([ADR 0045](adr/0045-parcours-d-une-demande.md)).

La demande passe par `POST /api/dispatch/requests` et entre dans la **file de
Répartition**, avec les besoins de la conduite. L'entité vient du compte, jamais de
la requête.

Le catalogue de moyens est celui du **moteur de recommandation** (`lib/reco.ts`) :
demander « eau » signifie la même chose des deux côtés de la file. La nature du
besoin dit les capacités à chercher, et la demande qui nomme elle-même ce qu'il faut
(« engins du génie ») passe avant elle ; une unité déjà sur l'opération n'est pas
conseillée, une tâche lui suffit ([ADR 0081](adr/0081-la-recommandation-suit-le-besoin.md)).

Servir la demande engage une unité, ce qui ouvre un *ordre*, ou fait partir un convoi :
**les boucles s'enchaînent**. Le demandeur suit sa demande dans le même onglet : le poste où
elle attend, puis ses quatre temps (demandée, répondue, en chemin, arrivée), ou le motif du
refus. Il dit lui-même que le convoi est là, et peut retirer une demande qui attend encore.

### Côté terrain — répondre

Le poste d'un responsable s'ouvre sur **« Aujourd'hui »**, où les **« Ordres
reçus »** passent *avant* tout le reste : ce qui attend un geste doit se voir avant
ce qui informe. Ils ne s'affichent que s'il y en a — un panneau vide en permanence
apprend à l'opérateur à ne plus le regarder.

Un responsable qui tient deux entités, un hôpital et son hôpital de campagne par exemple, passe
de l'une à l'autre en tête de page. Il agit pour celle qui est ouverte ; l'autre dit combien
d'alertes l'attendent, et ouvrir une alerte passe d'abord à la bonne entité
([ADR 0058](adr/0058-un-responsable-deux-entites.md)).

Chaque ordre porte sa référence, son incident, son âge (`depuis 4 min` — un
ordre émis qui vieillit est un signal), ses jalons franchis, et les seuls
gestes légitimes dans son état.

Deux règles d'interface qui découlent du domaine :

- **un empêchement ou un refus s'explique.** La fenêtre ne s'enregistre pas tant
  que la phrase est vide : l'API la rejetterait (400), autant le dire avant ;
- **les jalons sont offerts dans l'ordre.** On ne montre pas *Sur zone* à
  quelqu'un qui n'a pas déclaré *En route* — une action visible qui échoue est
  pire qu'une action absente.

### Le rafraîchissement

Chaque transition pousse l'événement `missions` sur le flux temps réel : les
écrans ouverts relisent leurs missions aussitôt, chacun avec ses droits. Un relevé
toutes les **15 s**, lié à la session et non à la simulation, reste le filet de
sécurité si le flux se coupe.

### Sur la carte — voir ce qui se joue

La carte cesse d'être une photographie des positions pour devenir le **théâtre**
de ce qui se joue. La couche **« Ordres en cours »** (panneau *Couches*, groupe
*Conduite*) trace un segment
de l'unité vers son incident, pour chaque ordre ouvert, tant qu'elle n'y est pas.

Une unité **arrivée sur zone** quitte sa garnison sur la carte : son repère se
range sous celui de l'opération, sans trait, et sa fiche dit « Sur zone »
avec l'incident ([ADR 0082](adr/0082-une-unite-sur-zone-se-lit-a-son-operation.md)).
Elle reprend sa place quand l'ordre se termine. Une unité équipée d'un traceur garde en plus sa position mesurée.

| Aspect du trait | État |
| --- | --- |
| tireté, ambre | `issued` — l'appel est parti, personne n'a répondu |
| plein, bleu | `accepted` — pris en charge |
| plein, vert | `in_progress` — en route |

**Le plein/tireté n'est pas décoratif** : il distingue l'engagement réel de
l'appel sans réponse *avant* toute lecture de couleur — utile en vision
nocturne, et pour les opérateurs daltoniens. La couleur confirme, la forme
informe.

Seuls les **ordres** sont tracés : une demande de moyen ou une tâche n'ont
pas de trajet d'unité à montrer. La carte montre tous ceux que le compte lit,
qu'il les ait donnés, reçus, ou qu'il conduise l'opération qu'ils servent.

L'interrupteur du panneau *Couches* éteint les deux traits d'un coup.

### Sur la carte — tracer un périmètre, un barrage, un itinéraire

L'outil **Dessiner** est au bas de la carte ; la fiche de l'incident y mène aussi, et le geste
« Dessiner autour » d'une opération choisie sur la carte
([ADR 0057](adr/0057-perimetres-barrages-et-itineraires.md)). On touche la carte, on dit qui passe,
on nomme, puis on choisit : prévu, ou en place tout de suite.

| Geste | Qui |
| --- | --- |
| Tracer, modifier, déplacer, lever | le PC qui l'a tracé : chef, planification, opérations du PC FAR ; chef, sécurité, opérations du PC tactique ; Cellule opérations du PC opérationnel |
| Faire les mêmes gestes sur un tracé du PC tactique | le PC FAR |
| Mettre en place un tracé prévu par le PC FAR | aussi le PC tactique |
| Effacer | celui qui le tient, tant qu'il n'est que prévu |
| Lire | tous ceux qui lisent l'opération ; les responsables d'entité ne voient pas ce qui n'est que prévu |

Un convoi peut suivre un de ces itinéraires ([ADR 0073](adr/0073-un-convoi-sait-ce-qui-barre-sa-route.md)).
Un barrage fermé ou une zone interdite qui se met en place devant lui, ou son itinéraire levé,
s'annonce à ceux qui tiennent sa fiche, aux responsables de ses véhicules et aux cellules
opérations et logistique de son côté. IRIS prévient ; il ne détourne ni n'arrête le convoi.
Sans itinéraire inscrit, il ne sait pas par où le convoi passe et ne dit rien.

### Sur la carte — un croquis

Sous le zonage, le même outil **Dessiner** propose le croquis libre
([ADR 0088](adr/0088-dessiner-librement-sur-la-carte.md)) : un repère, un texte, une flèche, un
trait, un dessin à main levée, une zone, un cercle. Il montre ou prépare ; il ne prévient personne
et n'interdit rien.

| Geste | Qui |
| --- | --- |
| Dessiner | tous ceux qui lisent la carte, sauf l'Administration |
| Lire | l'auteur seul, son côté, ou tous : c'est l'auteur qui choisit ; sur une opération, seulement ceux qui la voient |
| Modifier | l'auteur |
| Effacer | l'auteur ; sur une opération, le commandement de son côté |
| En faire un périmètre, un itinéraire, un barrage | les fonctions qui tracent, depuis la fiche du croquis |

Un croquis rattaché à une opération quitte la carte quand elle se clôt.

## 12. Les endpoints

| Méthode | Route | Permission | Qui, en pratique |
| --- | --- | --- | --- |
| `GET` | `/api/missions` | `missions:view` | tous les rôles dotés |
| `GET` | `/api/missions/inbox` | `missions:view` | ce qui attend **mon** geste |
| `GET` | `/api/missions/outbox` | `missions:view` | ce que **j'ai** demandé |
| `GET` | `/api/missions/:id` | `missions:view` | |
| `POST` | `/api/missions` | `missions:create` | `order` : COIA et PC FAR · `task` : PC tactique · demandes : tous |
| `POST` | `/api/missions/:id/accept` | `missions:update` | **destinataire** |
| `POST` | `/api/missions/:id/decline` | `missions:update` | **destinataire** d'une demande · motif |
| `POST` | `/api/missions/:id/impediment` | `missions:update` | **destinataire** d'un ordre · ce qui l'empêche |
| `POST` | `/api/missions/:id/impediment/decision` | `missions:update` | **celui qui a donné l'ordre**, ou au-dessus · maintenir ou relever |
| `POST` | `/api/missions/:id/arrival` | `missions:update` | **PC tactique** de l'incident |
| `POST` | `/api/missions/:id/milestone` | `missions:update` | **destinataire** |
| `POST` | `/api/missions/:id/complete` | `missions:update` | **destinataire** |
| `POST` | `/api/missions/:id/cancel` | `missions:update` | **celui qui a donné l'ordre**, ou au-dessus · motif |

Aucun rôle ne détient `missions:delete` — `expand()` n'émet jamais `delete`,
et aucune route ne l'expose.

## 13. Un cycle complet, au curl

```bash
# Le COIA affecte l'unité U3
MID=$(curl -s -X POST localhost:3005/api/missions \
  -H "Authorization: Bearer $COIA" -H 'Content-Type: application/json' \
  -d '{"incidentId":"INC-2614","label":"3e BG — renfort",
       "to":{"role":"resp_unit","entity":"U3"},
       "payload":{"kind":"order","unitId":"U3","etaMin":34}}' \
  | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")

# L'émetteur tente d'accepter à la place du destinataire  → 403
curl -X POST localhost:3005/api/missions/$MID/accept -H "Authorization: Bearer $COIA"

# Le destinataire le voit, l'accepte, jalonne, clôt
curl localhost:3005/api/missions/inbox            -H "Authorization: Bearer $U3"
curl -X POST localhost:3005/api/missions/$MID/accept    -H "Authorization: Bearer $U3"
curl -X POST localhost:3005/api/missions/$MID/milestone -H "Authorization: Bearer $U3" \
     -H 'Content-Type: application/json' -d '{"key":"en_route"}'
curl -X POST localhost:3005/api/missions/$MID/complete  -H "Authorization: Bearer $U3"
```

## 14. Qui voit quoi — la doctrine de visibilité (lot V-1)

Le RBAC répond « ce rôle peut-il lire des incidents ? ». Il ne répond pas
« LESQUELS ». Jusqu'à ce lot, la réponse implicite était « tous, pour tout le
monde » : un wali de Casablanca voyait les crues de Zagora, un chef de PC tactique déployé sur
un séisme voyait un feu de forêt à 300 km. La doctrine ci-dessous répond à la
question manquante, et un seul fichier y répond —
`apps/api/src/modules/domain/visibility.service.ts`. Un filtrage dispersé dans
les contrôleurs finit toujours par diverger d'une route à l'autre.

### 14.1 Les quatre portées

| Portée | Rôles | Ce qu'ils voient |
|---|---|---|
| `global` | superadmin, admin, COIA, état-major général, Ministère de l'Intérieur | Le pays entier. La vue d'ensemble EST leur fonction. |
| `region` | wali, place d'armes, PC opérationnel (cinq cellules) | Les incidents de **leur** région administrative. Unités et réseau hospitalier restent nationaux (voir 14.3). |
| `incident` | PC FAR, PC tactique, resp. abri, resp. équipement | **Un seul** incident : celui sur lequel le compte est déployé. |
| `entity` | resp. hôpital, hôpital de campagne, unité, morgue, morgue mobile | Tous les incidents où **leur** entité est engagée — ils servent plusieurs opérations à la fois. |

Le filtrage est **serveur**. `GET /incidents` passe par le service de
visibilité : la carte, les listes et les compteurs du tableau de bord en
héritent sans une ligne modifiée côté web. C'est ce qui évite qu'un écran
oublié ne devienne une fuite. Les unités et les hôpitaux, fixes ou de campagne
(ADR 0027), sont servis à tous leurs lecteurs : un moyen n'est pas un secret,
un incident si.

### 14.2 Default-deny, jusqu'au bout

Un rôle cantonné **sans affectation ne voit rien**. Un wali sans région, un chef de
PC tactique non déployé : liste vide, jamais la liste entière. Le silence d'une affectation
ne vaut pas permission.

Deux garde-fous complètent la règle à la saisie, pour que l'oubli soit visible
plutôt que dangereux :

- **La région est exigée à la création** du compte (wali, place d'armes, PC opérationnel). Un wali sans région
  serait aveugle, ce qui se lit comme une panne et non comme un oubli
  d'administration — mieux vaut refuser le compte.
- **L'incident ne l'est pas.** On crée un poste du PC FAR ou du PC tactique bien avant de le déployer ; le
  déploiement est un acte distinct et tracé (lot V-2).
- **Une portée orpheline est refusée** : affecter une région à un chef de PC tactique renvoie
  400. Chaque rôle ne porte que le périmètre dont il relève
  (`ROLE_SCOPE_KEY`, `apps/api/src/shared/responsibilities.ts`).

Un responsable d'abri ou d'équipement **cumule** les deux rattachements — son
entité *et* son incident : contrairement à l'hôpital ou à l'unité, il est armé
pour une opération donnée.

### 14.3 Deux décisions à expliciter

**Le wali voit les moyens du pays entier.** Seuls ses *incidents* sont filtrés.
C'est délibéré : un wali doit pouvoir demander des renforts **hors** de sa
région, ce qu'il ne pourrait pas faire s'il ne voyait que ses propres unités.

**La place d'armes lit sa région**, comme le wali. Elle lisait auparavant un
cercle de 40 km autour de sa ville ; les deux autorités et le PC opérationnel
partagent désormais le même territoire, donc les mêmes opérations.

### 14.4 La région comme clé — reprise des données

La région est devenue une **clé de visibilité**, plus un simple libellé. Deux
conséquences :

- `CreateIncidentDto.region` est contraint au référentiel des 12 régions
  (`REGIONS_MA`). Sans cela, « Oriental » et « L'Oriental » coexistaient : le
  filtre en affichait deux entrées, et un wali affecté à l'une ne voyait pas les
  incidents libellés de l'autre.
- Les instantanés disque écrits **avant** ce lot sont canonicalisés à la lecture
  (`LEGACY_REGION_MAP`, `domain.service.ts`), comme `LEGACY_ROLE_MAP` le fait
  pour les rôles renommés. Corriger le seed n'aurait réparé que les
  installations neuves.

### 14.5 Observer, conduire

Le COIA conduit : il voit tout le pays, active un PC FAR et affecte les moyens.
La Place d'Armes signale, met un plan en vigueur et affecte les unités de sa
région ; quand un PC FAR y est actif, ses moyens sont à la disposition de
celui-ci (§ 22). L'État-major général lit tout le pays ; il déclare un incident,
confirme un signalement, affecte une unité et déclenche ou lève l'ORSEC. Les
civils collaborent : le Ministère de l'Intérieur déclare et peut activer le
dispositif, le Wali dirige le PC opérationnel, déclenche l'ORSEC et valide les
rapports de sa région. Aucun n'affecte ni ne met en œuvre un moyen militaire.
Le détail par rôle est dans [Rôles et droits](roles-et-droits.md).

### 14.6 Ce que cette doctrine ne fait pas

**Le tableau de bord national reste fermé aux autorités régionales.**
`GET /dashboard/stats` agrège le pays entier sans paramètre de portée : l'ouvrir
montrerait des chiffres **nationaux** sur une page censée montrer un territoire.
Elles ont le tableau de bord de chaque opération et les vues par région.

### 14.7 Éprouver la doctrine

```bash
# Un wali de Casablanca-Settat
SU=$(curl -s -X POST localhost:3005/api/auth/dev-token -H 'Content-Type: application/json' \
  -d '{"username":"m.zraib","role":"superadmin"}' | python3 -c "import json,sys;print(json.load(sys.stdin)['access_token'])")

curl -s -X POST localhost:3005/api/iam/users -H "Authorization: Bearer $SU" \
  -H 'Content-Type: application/json' \
  -d '{"matricule":"wali.demo","nom":"Bennani","roles":["wali"],
       "assignments":{"region":"Casablanca-Settat"}}'
```

Le code temporaire est renvoyé par la création. Connecté à l'écran, le wali doit
voir **3 incidents** (tous Casablanca-Settat) là où le superadmin en voit 10 —
sur le tableau de bord, dans la liste et sur la carte.

## 15. Armer une opération — le déploiement (lot V-2)

Le lot V-1 a décidé qu'un poste du PC tactique ne voit que l'incident sur lequel il est
déployé. Restait à dire **comment il y est déployé**. Jusqu'ici : un champ parmi
d'autres dans `PATCH /iam/users/:id`, entre le grade et le téléphone.

Or ce champ décide de ce qu'un officier voit. Le poser est un acte de
commandement — il a un auteur, une date, une opération, et il **retire**
l'officier de celle qu'il servait.

Depuis l'[ADR 0042](adr/0042-qui-fait-quoi-dispositif-signalements-cloture.md), on
arme d'abord un **dispositif** : le COIA active un PC FAR (`POST
/incidents/:id/command`), puis lui ou le chef du PC FAR installe un PC tactique
(`POST /incidents/:id/command/tactical`). Les routes ci-dessous désignent ou
retirent une personne dans ce dispositif.

### 15.1 Trois routes, trois contrôles

| Route | Permission | Effet |
|---|---|---|
| `GET /incidents/:id/deployments` | `incidents:view` | Les postes armés sur l'opération |
| `GET /deployable-posts` | `incidents:update` | Les candidats, **avec leur affectation courante** |
| `POST /incidents/:id/deployments` | `incidents:update` | Déploie ; remplace l'affectation précédente |
| `DELETE /incidents/:id/deployments/:matricule` | `incidents:update` | Retire ; avec `?successor=`, remplace du même geste ([ADR 0078](adr/0078-relever-un-officier-et-le-remplacer.md)) |

Le contrôle est **triple** : le RBAC (`incidents:update`), la visibilité de
l'incident, puis **qui désigne qui** (`mayDeploy`) : le COIA compose le PC FAR et
installe le PC tactique avec son chef, le chef du PC tactique complète ses
équipes, aucun civil n'envoie de militaire. Sans le deuxième, un chef de PC tactique déployé sur une
opération pourrait armer celle d'un autre en devinant son identifiant. Avec lui,
la propriété suivante tombe d'elle-même : **un poste non déployé ne voit aucune
opération, donc ne peut s'auto-déployer nulle part.** Le geste vient toujours
d'en haut.

Une opération hors portée répond **404, pas 403** : « interdit » confirmerait son
existence à quelqu'un qui n'a pas à la connaître.

### 15.2 Les règles du métier

- **Un poste, une opération.** Redéployer retire de la précédente. Le retrait
  implicite est *rendu* dans la réponse (`previousIncidentId`) et écrit au fil —
  un retrait subi sans trace est le genre de chose qu'on découvre trop tard. L'opération
  quittée, si elle y perd un chef, l'affiche comme ce qu'elle attend d'abord.
- **On n'arme pas une opération close ou archivée** (409).
- **Seuls les postes déployables** : PC FAR, PC tactique, responsables abri et
  équipement. Le PC opérationnel n'est pas déployé, il tient sa région. Un responsable d'hôpital, d'unité ou de morgue
  est refusé (400) — il sert **plusieurs** opérations à la fois, l'y cantonner
  l'aveuglerait sur les autres.
- **Idempotent** : redéployer sur la même opération renvoie `changed: false` et
  n'écrit rien au fil.
- **La suppression d'un incident libère ses postes** (cascade). Sans elle, les
  comptes resteraient affectés à un identifiant disparu : portée « incident »,
  incident inexistant, plus rien de visible — un compte mort sans message
  d'erreur.

### 15.3 Ce que le journal d'audit dit désormais

`AuditEntry.meta` existait depuis la Phase 0, chaîné dans le hash… et **rien ne
le remplissait**. La route seule suffit pour un `PATCH /incidents/:id` ; elle ne
dit rien pour un déploiement — ni qui, ni d'où.

Le décorateur `@AuditMeta()` (`common/decorators/audit-meta.decorator.ts`) permet
au gestionnaire d'enrichir l'entrée que l'intercepteur écrit déjà. **Une seule
ligne par geste, avec son détail** — écrire une seconde entrée à la main aurait
doublé chaque mutation du journal.

```
seq 3  m.zraib  POST /api/incidents/INC-2606/deployments
       meta={ deployed: "y.tazi", onto: "INC-2606",
              withdrawnFrom: "INC-2607", changed: true }
```

### 15.4 Une divergence supprimée en chemin

`DEPLOYED_ROLES` (visibilité, V-1) recopiait à la main ce que `ROLE_SCOPE_KEY`
encodait déjà. Les deux listes auraient fini par diverger, et la divergence
aurait été silencieuse **et grave** : un rôle déployable absent de la liste de
visibilité aurait été affecté à un incident **sans être cantonné à lui** —
l'inverse exact de ce que le déploiement doit garantir. La liste est désormais
`DEPLOYABLE_ROLES`, dérivée de la table unique.

### 15.5 À l'écran

La fiche d'incident porte le panneau **« Dispositif militaire »** : à gauche le PC
FAR et ses quatre fonctions, à droite les PC tactiques, un par zone. Une fonction
vide se voit et se pourvoit de là, par ceux qui le peuvent. Deux choses sont dites
au moment de choisir :

- **l'affectation courante de chaque candidat** : le seul moment où l'on peut
  encore renoncer sans dégarnir une autre opération ;
- **la conséquence du retrait** : un poste retiré ne voit plus aucune opération.

Le masquage des boutons n'est pas le contrôle d'accès : l'API refuse déjà. Il
évite seulement de proposer un geste voué au refus.

### 15.6 Une conséquence de V-1 remontée jusqu'au web

Contraindre `region` au référentiel a typé le champ en **énumération** dans
l'OpenAPI. L'assistant de création passait une chaîne libre avec un repli
`"—"` — désormais refusé en 400, et l'utilisateur aurait vu « échec » sans
savoir pourquoi. Le champ est maintenant typé depuis le contrat, et la création
s'arrête avec un message si la région n'est pas résolvable. **C'est le contrat
qui a trouvé le défaut**, pas un test.

### 15.7 Éprouver

```bash
# Déployer, puis constater que l'officier ne voit QUE cette opération
curl -X POST localhost:3005/api/incidents/INC-2607/deployments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"matricule":"y.tazi"}'
```

14 tests couvrent le lot (`modules/domain/deployment.spec.ts`), dont la jonction
avec V-1 : déployé, le compte voit exactement une opération ; retiré, plus aucune.

## 16. Le tableau de bord d'une opération (lot V-3)

Le tableau de bord national répond à « comment va le pays ? ». Un chef de PC qui
prend son poste ne pose pas cette question : il veut le bilan, qui est engagé,
ce qui est en vol, et ce qui s'est passé depuis. D'où une page par opération,
`/operations/incidents/[id]`.

### 16.1 La double garde — enfin utilisée

C'est ici que `canSeeIncident`, écrite au lot V-1, sert. `dash_incident:view`
dit « ce rôle peut lire un tableau de bord d'incident » ; elle ne dit pas
**lequel**. Sans la seconde garde, un poste ouvrirait celui d'une autre
opération en devinant son identifiant — et les identifiants sont séquentiels.

```
GET /incidents/:id/dashboard
  → RequirePermission("dash_incident:view")   le rôle
  → canSeeIncident(incident, portée)          l'opération
```

Un incident hors portée répond **404, comme un inconnu**. Distinguer les deux
apprendrait qu'une opération existe.

### 16.2 Calculé côté serveur, et pourquoi

L'agrégat aurait été plus simple à reconstruire dans le navigateur depuis les
listes déjà chargées. Il n'aurait alors **rien gardé** : il aurait suffi d'un
identifiant deviné. Le calcul serveur est ce qui rend la garde effective.

Le module `incident-dashboard` lit le domaine **et** les missions. Or
`MissionsModule` importe déjà `DomainModule` (pour enregistrer sa cascade de
suppression) : injecter `MissionService` dans le domaine aurait fermé le cycle.
D'où un module de **lecture** qui dépend des deux et dont personne ne dépend. Il
n'exporte rien et n'écrit rien — un agrégat de lecture ne doit pas devenir un
point d'écriture par commodité.

### 16.3 Ce que la page montre

| Bloc | Contenu |
|---|---|
| Bandeau | Bilan humain, personnel engagé, ordres donnés (total · en cours) |
| Situation | La description libre — la seule prose de la fiche |
| Moyens engagés | Unités (effectif, disponibilité) et hôpitaux (**lits libres = armés − occupés − réservés**, barre de saturation) |
| Ordres donnés | Les derniers, avec leur état |
| Postes déployés | Le composant V-2, avec le geste d'armement |
| Danger NRBC | La substance, les distances du guide ERG, et les gestes qui en découlent (§ 18.5) |
| Fil de l'opération | Les événements de CET incident |
| Sous-incidents | Les suites de l'incident : en ajouter, en corriger, en retirer selon ses droits |

Les lits **réservés** sont retranchés : une EVASAN acceptée mais pas encore
arrivée immobilise un lit que l'occupation ne montre pas (lot P2-b). Les taire
ferait viser deux transferts sur le même.

### 16.4 Le fil repose sur un lien, pas sur une recherche de texte

`FeedItem` ne portait aucun rattachement. Reconstituer le fil d'une opération
aurait obligé à chercher son identifiant **dans le texte** — une heuristique qui
rate dès qu'une formulation change, et qui rate **en silence**. Sur une
plateforme de commandement, une ligne de journal manquante ne se remarque pas.

`FeedItem.incidentId` a donc été ajouté, et `pushFeed` accepte le rattachement.
Six sites d'appel seulement : le coût était moindre que celui de l'heuristique.

Le même lien dit qui lit la ligne : le fil de la veille ne rend à chaque compte que
les événements des incidents qu'il voit ([ADR 0076](adr/0076-chaque-poste-lit-les-evenements-qui-le-concernent.md)).

### 16.5 Deux défauts corrigés en chemin

**La description était perdue.** L'assistant de création collectait un champ
`desc` depuis toujours — saisi à la main ou proposé par l'assistant — et ne
l'envoyait **jamais**. Le seul récit de l'événement disparaissait à
l'enregistrement, et un commentaire dans le code constatait le fait sans le
corriger. `Incident.desc` est désormais persisté, envoyé à la création, rechargé
à l'édition, et affiché en tête du tableau de bord.

**La modification pouvait écrire une région hors référentiel.** Le lot V-1 avait
contraint `CreateIncidentDto.region` mais pas `UpdateIncidentDto.region` :
modifier un incident pouvait encore y inscrire « Oriental » et le soustraire au
wali de « L'Oriental ». Fermer la porte d'entrée sans fermer celle de service ne
protège rien.

### 16.6 Un élargissement de matrice nécessaire

`resp_hospital` et `resp_unit` étaient **absents** de la ligne `dash_incident`.
Ils voyaient leurs incidents dans la liste (portée `entity`, V-1) et recevaient
403 en ouvrant l'un d'eux — la portée existait, la permission manquait. Les deux
cellules sont ajoutées ; le cantonnement reste appliqué : ils n'ouvrent que les
opérations où **leur** entité sert.

## 17. Le jeu de démonstration (lot V-4)

Un jeu de données de démonstration n'est pas un décor : c'est lui qui décide si
un défaut de portée **se voit** ou passe inaperçu. Une liste vide et un filtre
cassé se ressemblent beaucoup.

### 17.1 Ce que le jeu permet de démontrer

| Portée | Démonstration |
|---|---|
| **région** (wali, place d'armes, PCO) | Casablanca-Settat porte plusieurs opérations, les autres régions le reste |
| **entité** (responsables) | un hôpital sert plusieurs opérations à la fois |
| **incident** (PC FAR, PC tactique) | un poste non déployé ne voit rien ; déployé, une seule opération |

### 17.2 Ce que le jeu contient

**11 opérations** sur 5 régions canoniques, chacune avec description, bilan
humain et intervenants — le jeu précédent n'avait ni l'un ni l'autre, d'où des
tableaux de bord vides. Une opération est **close** (elle éprouve le refus de
déploiement de V-2), une est **NRBC** (elle alimente le panache).

**12 unités.** `U1`..`U6` gardent leur identité : `catalog.data.ts` rattache
douze matériels à ces identifiants, et les renuméroter aurait réaffecté, sans un
mot, le parc du Génie à une unité NRBC. **Un identifiant est une référence : on
l'étend, on ne le réattribue pas.** Les unités de l'axe Casablanca sont `U7`..`U10`.

**Un compte par cellule et par nature de responsable** (`users.service.ts`,
`DEMO_CELLULES` et `DEMO_RESPONSABLES`). Le code provisoire est
`<suffixe>-2026` ; le changement de mot de passe au premier login reste
obligatoire, comme pour tout compte.

| Matricule | Rôle | Portée | Code |
|---|---|---|---|
| `a.berrami` | COIA | tout le pays | `COIA-2026` |
| `s.guerraoui` | Ministère de l'Intérieur | tout le pays | `MI-2026` |
| `w.marrakech` · `w.casa` · `p.casa` | Wali · Wali · Place d'Armes | Marrakech-Safi · Casablanca-Settat · Casablanca-Settat | `WALI-2026` · `WALI-2026` · `ZONE-2026` |
| `a.naciri` · `o.chraibi` · `k.filali` · `l.berrada` · `i.ouazzani` | PC opérationnel : Secrétariat, opérations, logistique, technique, communication | Marrakech-Safi | `SG-2026` · `PCO-2026` · `LOG-2026` · `TECH-2026` · `COM-2026` |
| `o.kadiri` | PC opérationnel : opérations, pour les incidents sans PC FAR | Casablanca-Settat | `PCO-2026` |
| `m.kettani` · `h.amrani` · `z.lahlou` · `y.sabri` | PC tactique : chef, sécurité, opérations, logistique | INC-2616, séisme d'Al Haouz | `PCT-2026` · `SEC-2026` · `OPS-2026` · `SOUTIEN-2026` |
| `t.mansouri` · `d.rami` · `b.haddad` · `f.alaoui` | PC FAR : chef, planification, opérations, logistique | INC-2616, séisme d'Al Haouz | `FAR-2026` · `PLAN-2026` · `SYNTH-2026` · `FARLOG-2026` |
| `r.benjelloun` · `s.lamrani` · `a.ziani` · `h.mernissi` | Équipe en réserve : chef et opérations d'un PC FAR, chef et opérations d'un PC tactique | aucune opération : à désigner depuis le COIA | `FAR-2026` · `SYNTH-2026` · `PCT-2026` · `OPS-2026` |
| `s.moutaouakil` · `n.zerouali` · `r.tahiri` · `j.bouzid` · `e.saidi` | Responsables : hôpital, hôpital de campagne, abri, morgue, parc | leur entité | `HOSP-2026` · `HMC-2026` · `ABRI-2026` · `MORGUE-2026` · `PARC-2026` |

### 17.3 Reprise des installations existantes

Un nouveau jeu de données doit prendre effet là où il en faut un, sans effacer
le travail d'une séance. Trois mécanismes :

- **`seeded: true`** marque les lignes de démonstration. Une montée de
  `DOMAIN_SEED_VERSION` les reconstruit et conserve ce qu'un utilisateur a créé.
- **Reprise ponctuelle** : les lignes déjà sur disque sont antérieures au
  marqueur, d'où `LEGACY_SEED_INCIDENT_IDS` / `LEGACY_SEED_UNIT_IDS`. Les montées
  suivantes s'appuieront sur le marqueur seul.
- **Comptes** : ajout purement **additif**. Le registre disque fait autorité — un
  compte modifié, désactivé ou supprimé le reste ; un compte du seed absent du
  disque est simplement ajouté.

### 17.4 Deux défauts que le jeu a révélés

**La numérotation des incidents reprenait des identifiants existants.** Elle
faisait `2608 + nombre d'incidents` : compter rendait un identifiant déjà pris
dès qu'un incident avait été supprimé — et, avec onze lignes amorcées à partir
de `INC-2612`, dès la **première** création. Deux incidents de même identifiant,
c'est une boucle adressée à la mauvaise opération. La numérotation part
désormais du **rang maximal**.

**Les doublons d'identifiant survivaient à la reprise.** Ils ne sont jamais
valides, mais rien ne les écartait hors d'une reconstruction — donc un
instantané abîmé se restituait tel quel indéfiniment. Le dédoublonnage est
maintenant appliqué à **chaque** lecture.

*(Le second a été trouvé en observant l'application, pas en lisant le code : une
reconstruction interrompue avait laissé quatre incidents en double sur le poste
de développement.)*

### 17.5 Éprouver, en trois connexions

```
w.casa / WALI-2026      → les opérations de Casablanca-Settat, aucune autre
m.kettani / PCT-2026    → la seule opération où il est déployé
n.zerouali / HMC-2026   → son hôpital de campagne, et les opérations qu'il sert
```

`y.tazi` et `s.bennani` restent non déployés : ils montrent ce que voit un poste
à qui l'on n'a encore rien confié.

Depuis la fiche d'une autre opération, déployer `m.kettani` : il voit
immédiatement cette opération, et elle seule.

## 18. Les insignes NRBC (lot N-1)

Sur la carte, **tout incident portait le même triangle « ! »** : une fuite de
chlore ne se distinguait pas d'une crue. C'est l'information la plus coûteuse à
ne pas voir — la nature du danger décide des distances d'isolement, de la tenue
de protection et du sens d'approche.

### 18.1 Ce qui est dessiné, et selon quoi

Les pictogrammes suivent la signalisation **ADR/ONU**, pas une interprétation :

| Famille NRBC | Pictogramme | Référence |
|---|---|---|
| C — chimique | Losange **blanc**, tête de mort et tibias noirs | ADR 6.1 / 2.3 |
| N — nucléaire · R — radiologique | Moitié haute **jaune**, moitié basse blanche, trèfle noir | ADR 7 |
| B — biologique | Losange blanc, symbole de danger biologique | ADR 6.2 |
| — | Fût de matière dangereuse avec flaque | usage interne |

`N` et `R` partagent le trèfle : la signalisation ne distingue pas l'origine du
rayonnement (arme ou source industrielle). Les séparer inventerait un symbole
qui n'existe pas.

**Une réserve, assumée.** La demande décrivait « un losange jaune avec crâne et
deux os ». Ce signal n'existe pas dans l'ADR : le jaune y désigne la
radioactivité (classe 7) et les comburants (5.1) ; la tête de mort se porte sur
fond **blanc**. Sur une plateforme de commandement, un pictogramme faux est pire
qu'un pictogramme générique — il *affirme*. Le repère jaune est donc porté par
l'**anneau du marqueur** cartographique : signal coloré à distance, symbole
exact de près. Basculer le fond en jaune reste une constante à changer.

### 18.2 Une géométrie, deux rendus

Les marqueurs MapLibre sont construits en **chaînes HTML**, l'interface en
**React**. Décrire les formes en données (`lib/hazard/pictograms.ts`) plutôt
qu'en JSX permet aux deux de partager la même source. Deux jeux de tracés
auraient fini par diverger, et c'est précisément le genre de divergence qu'on ne
remarque pas : le pictogramme resterait *plausible*.

### 18.3 La contrainte qui a fait défaut deux fois

À une hauteur `y`, la demi-largeur intérieure du losange vaut `24,5 − |y − 32|`
sur une grille de 64. Le premier dessin employait un rayon de 19 : **les tibias
sortaient du cadre**, et le trèfle touchait les bords au point que ses trois
vides — ce qui le fait reconnaître — cessaient de se lire. Une signalisation qui
déborde de son étiquette n'est plus une signalisation.

La géométrie est désormais bornée à ~15 de rayon, et les tibias croisent
**derrière** le crâne à hauteur de ses tempes (disposition de la planche ADR)
plutôt qu'en dessous : les placer dessous obligeait à les allonger pour qu'ils se
voient, donc à sortir du cadre.

### 18.4 Où ils apparaissent

- **Marqueur cartographique** — le pictogramme dans un anneau teinté par la
  **gravité** : le symbole dit de quoi il s'agit, l'anneau à quel point c'est
  grave. Les deux se lisent d'un coup d'œil sans se gêner.
- **Fiche d'incident**, en-tête du volet NRBC.
- **Tableau de bord de l'opération**, en-tête.
- **Panneau NRBC de la carte**, liste des panaches.

L'`aria-label` est traduit (FR/EN/AR) : c'est le seul contenu du pictogramme pour
qui ne le voit pas.

### 18.5 Dire ce qu'est le danger

On déclare souvent un nuage avant de savoir ce qu'il contient. La fiche d'un incident NRBC a
donc sa case « Danger NRBC », où l'on dit, puis corrige, la famille, la substance, l'ampleur et
le rejet ([ADR 0065](adr/0065-aucun-droit-sans-geste.md)).

| Geste | Qui |
| --- | --- |
| Identifier ou corriger le danger | COIA ; chef, planification et opérations du PC FAR ; chef, sécurité et opérations du PC tactique ; opérations et technique du PC opérationnel |
| Tracer l'isolement, au rayon du guide ERG | ceux qui tracent sur cette opération (§ 11) |
| Lire la substance, les distances et la fiche de conduite | tous ceux qui lisent l'incident, hôpitaux et unités engagés compris ([ADR 0098](adr/0098-qui-sert-l-operation-lit-sa-substance.md)) |
| Voir le panache | les PC et les autorités ; les responsables d'une entité n'ouvrent ni le simulateur ni le référentiel |

Le danger identifié, le COIA, les PC de l'opération et les responsables de ce qui y est engagé
sont prévenus, avec le nom de la substance dans leur langue et la distance à tenir. Redire la
même chose ne prévient personne.

## 19. La bibliothèque de substances dangereuses (lot N-3)

### 19.1 Ce que c'est, et ce que ce n'est pas

CAMEO Chemicals (NOAA) publie environ six mille fiches. **ARGOS ne peut pas les
interroger** : aucun appel sortant vers un tiers n'est admis à l'exécution
(ADR 0006, MASTER_PLAN §4.3). Ce module n'est donc pas une copie de CAMEO. C'est
**la forme de ses données**, remplie de ce qu'on peut honnêtement affirmer, avec
un chemin explicite pour y verser les fiches réelles.

Trente et une substances toxiques par inhalation — industrie, ports,
agriculture — chacune avec sa fiche opérationnelle : aspect et odeur, densité de
vapeur, comportement du nuage, effets sur la santé, incendie, réactivité,
protection.

### 19.2 Deux jeux de données, deux provenances, jamais fondues

| Donnée | Source | Drapeau |
|---|---|---|
| Fiche — comportement, effets, réactivité | CAMEO Chemicals (NOAA) | `sheetVerified` |
| Distances d'isolement et de protection | Table 1 de l'ERG 2024 | `ergVerified` |

Les confondre ferait croire qu'une fiche juste vaut distance juste. Ce sont deux
documents et deux autorités. L'écran affiche les deux **séparément**, et en
tête — une bibliothèque dont on ignore ce qui a été vérifié se lit comme si tout
l'était.

État à la livraison : **31/31 fiches, 0 confrontée à CAMEO · 11/31 jeux de
distances, 2 relevés sur l'ERG 2024.** Ce n'est pas satisfaisant ; c'est exact,
et le dire est la seule façon que ça le devienne.

### 19.3 Pourquoi vingt substances n'ont PAS de distances

Leurs valeurs n'ont pas été relevées sur la table 1. **Une distance d'isolement
plausible mais fausse est le genre d'erreur qui ne se découvre qu'une fois le
périmètre posé trop court.** Le gabarit ERG du panache leur est donc
indisponible, et l'interface le dit ; le gabarit ATP-45, qui ne dépend que du
vent, reste utilisable.

Le service en tire la conséquence : `hasErgDistances` accompagne chaque réponse
de panache, pour que le client distingue « gabarit non demandé » de « gabarit
demandé, distances inconnues ». Sans ce drapeau, une carte sans cercle
laisserait croire à une panne.

### 19.4 La recherche cherche des NUMÉROS

Sur intervention, ce qui est lu sur une citerne est une étiquette orange — un
numéro, pas un nom français. La recherche porte donc sur le numéro ONU (avec ou
sans le préfixe « UN »), le numéro CAS, les synonymes et les trois langues.
`1017`, `UN 1017` et `gaz des égouts` trouvent tous ce qu'il faut.

### 19.5 Compléter la bibliothèque (procédure d'état-major)

1. ouvrir la fiche CAMEO Chemicals de la substance (numéro CAS dans le fichier) ;
2. confronter `sheet`, corriger, passer `sheetVerified: true` ;
3. relever la table 1 de l'ERG 2024 (petit et grand déversement), renseigner
   `small`/`large`, passer `ergVerified: true`.

Tout est dans `apps/api/src/modules/nrbc/infrastructure/substances.data.ts`. Le
port `SubstanceCatalog` permettra d'y substituer une table PostgreSQL alimentée
par l'état-major sans qu'une ligne du service ne bouge.

**« Grand déversement »** : retenir le PIRE CAS de la ligne (wagon /
semi-remorque), pas la citerne moyenne — un état-major planifie sur l'enveloppe.

### 19.6 Ce que les tests protègent

Pas le contenu des fiches, qui évoluera à chaque vérification, mais les
propriétés dont dépend la sûreté : unicité des identifiants ONU et CAS (un
doublon ferait remonter la mauvaise fiche à la recherche par étiquette),
distances renseignées **par paire**, aucune substance marquée vérifiée sans
porter de distances, et surtout : une substance sans distances ne fait dessiner
**aucune** zone.

### 19.7 Verser un référentiel complet — et pourquoi il n'est pas livré

**La limite n'est pas technique, elle est juridique.** Les conditions
d'utilisation de CAMEO Chemicals disent, mot pour mot :

> « Data from the above organizations shall not be duplicated by the recipient,
> without written permission from those organizations. »

Et plusieurs composants appartiennent à des tiers : informations de protection
DuPont, **numéros et synonymes CAS** (Chemical Abstracts Service), cotations
NFPA, seuils AEGL et ERPG. Une autorisation valable doit émaner de **ces
organisations-là** — un service utilisateur de CAMEO, fût-il d'un État,
ne peut pas concéder ce qu'il ne détient pas. Il n'existe par ailleurs aucun
export en masse ni API publiés.

La voie ouverte est l'**ERG 2024** : diffusé gratuitement aux services de
secours par le PHMSA, Transports Canada et le SCT, avec les fichiers de
production (`.xlsx`, `.docx`) fournis sur demande à `ERGComments@dot.gov`. C'est
le jeu qui porte les distances d'isolement pour environ 3 500 numéros ONU.

*(Décision tracée : les 31 numéros CAS de la bibliothèque livrée sont conservés
sur arbitrage de l'état-major — identifiants publiés dans d'innombrables sources
ouvertes, et indispensables à la recherche par étiquette.)*

**La chaîne d'import (lot N-3b).** Quel que soit le jeu obtenu — ERG, export
CAMEO autorisé, référentiel national marocain — il se charge sans toucher au
code :

```bash
npm run nrbc:import -- chemin/vers/erg2024.json   # depuis apps/api
```

Le format, `argos.substances.v1` :

```json
{
  "format": "argos.substances.v1",
  "source": "ERG 2024, table 1 — PHMSA / Transports Canada / SCT",
  "retrievedAt": "2026-09-15",
  "authorization": "diffusion libre aux services de secours (PHMSA)",
  "substances": [ { "id": "…", "un": "…", "ergGuide": "…", "labels": {…}, "state": "gas", "small": {…}, "large": {…} } ]
}
```

`authorization` est **obligatoire** et volontairement libre : il force celui qui
verse la donnée à écrire sous quel droit il le fait. C'est la seule trace qui
restera d'une question juridique avant d'être technique. Un champ vide est un
refus.

**Trois garanties :**

- **La donnée sous licence n'entre pas dans git.** Elle est déposée dans
  `apps/api/data/` (ignoré), pour qu'un dépôt cloné ailleurs ne devienne pas le
  vecteur d'une redistribution non autorisée.
- **Le fichier est refusé EN ENTIER** s'il cloche : format inconnu, numéro ONU
  en double, un seul déversement renseigné, `ergVerified` sans distances, ou
  distances hors de tout ordre de grandeur — le défaut le plus probable d'un
  tableur converti à la main étant des colonnes mètres/kilomètres permutées.
  Charger la moitié d'un référentiel de sécurité est pire que n'en charger
  aucun : on croit consulter la base complète.
- **La provenance voyage avec la donnée** et s'affiche : source, date de relevé,
  titre de détention. Une bibliothèque enrichie dont on ignore d'où vient
  l'enrichissement aurait l'air complète.

Le jeu versé **prime** sur la bibliothèque livrée, par identifiant : l'ordre
inverse rendrait l'import sans effet sur les 31 substances d'origine —
précisément celles qu'on veut voir vérifiées en premier.

*(Un défaut trouvé en éprouvant la chaîne : le répertoire était résolu depuis
`process.cwd()`, qui diffère entre la commande d'import et le serveur. Un jeu
« installé » restait invisible, sans le moindre message. Il est désormais ancré
sur la racine du paquet.)*

### 19.8 Extraire les distances ERG de l'application CAMEO de bureau

L'application CAMEO Chemicals de bureau embarque sa base : un fichier SQLite de
32 Mo, `Resources/server/CAMEOChemicalsServer/_internal/cameo.sqlite`. Elle
mélange **des jeux de statuts juridiques différents** :

| Tables | Origine | Statut |
|---|---|---|
| `unna_actiondistances`, `unna_table3`, `unnas`, `erg_guides`, `unna_cfr49s` | ERG 2024, 49 CFR | Publication gouvernementale, **diffusion libre aux secours** |
| `lol`, `cfats` | EPA, CISA | Publications gouvernementales |
| `dupont` | DuPont | **Propriété tierce, nommée dans les conditions** |
| `chemical_cas` | Chemical Abstracts Service | **Propriété tierce, nommée** |
| `aegls`, `erpgs` | NACA, AIHA | **Propriété tierce, nommées** |
| `chemicals` (5 094 fiches) | Compilation NOAA + contributeurs | **Interdiction de duplication** |

**Posséder l'application ne donne pas le droit d'en verser la base dans une
autre.** Le script `nrbc:extract-erg` ne lit donc QUE les tables ERG :

```bash
npm run nrbc:extract-erg -- "/chemin/vers/CAMEO CHEMICALS"   # depuis apps/api
npm run nrbc:import -- data/erg2024-extrait.json
```

Résultat : **272 matières avec distances complètes** — 30 qui complètent les
fiches françaises existantes, 242 nouvelles. La bibliothèque passe de 11 jeux de
distances (2 relevés) à 272 sur 273, tous relevés.

**Le pire cas est retenu.** La table 3 ventile le grand déversement par
CONTENANT — wagon-citerne, camion, bouteilles : un facteur 6 entre les extrêmes —
et par force de vent. ARGOS ne portant qu'une valeur, on prend le wagon-citerne
par vent faible. Un état-major planifie sur l'enveloppe.

**La fusion est champ par champ.** Un extrait de la table 1 apporte des
DISTANCES, pas des fiches : remplacer l'enregistrement entier effacerait la fiche
opérationnelle française contre rien. Les 30 substances complétées gardent leur
libellé, leurs synonymes, leur fiche — et gagnent des distances vérifiées.

#### Ce que l'extraction a corrigé

La confrontation à la base a révélé une **erreur dans une donnée que j'avais
marquée « relevée sur l'ERG »** : la distance de protection de jour de
l'ammoniac (grand déversement) valait 4,18 km, recopie de la valeur de NUIT. La
table 3 donne 1,0 mille de jour, soit **1,61 km**. Corrigée à la source.

C'est l'argument du lot en une ligne : *une saisie manuelle relue reste fausse ;
seule la confrontation à la source la corrige.* Les 272 distances ne sont plus
saisies, elles sont extraites.

#### Ce qui reste en anglais

Les noms des 242 nouvelles matières viennent de la base en anglais. Ils sont
recopiés tels quels dans les trois langues : une traduction automatique de nom
chimique serait une invention. Le français reste à faire par l'état-major.

### 19.9 Les fiches complètes — 5 336 substances (lot N-3d)

Les 5 094 fiches de la base de bureau sont désormais dans ARGOS. Ce qui a été
repris, et ce qui ne l'a pas été :

| Repris | Écarté, et pourquoi |
|---|---|
| Description, dangers santé, **premiers secours**, incendie, **lutte contre l'incendie**, **intervention hors incendie**, réactivité, profil, dangers particuliers, consignes d'isolement, protection | `chemical_cas` — **Chemical Abstracts Service** |
| Propriétés physiques de source NTP, USCG, EPA, NIOSH, ICSC | `dupont` — **DuPont** |
| Seuil **IDLH** (NIOSH), point d'éclair | `aegls` — **NACA** · `erpgs` — **AIHA** |
| Synonymes, formules | Toute propriété de source **NFPA**, et les colonnes `nfpa_*` |

Le script ne SÉLECTIONNE jamais les tables écartées. Garder trente et un numéros
CAS comme identifiants isolés est une chose ; recopier un registre de cinq mille
en est une autre. `prot_clothing` est repris après vérification : aucune de ses
4 951 valeurs ne mentionne DuPont — ces données vivent dans la table séparée.

```bash
npm run nrbc:extract-sheets -- "/chemin/vers/CAMEO CHEMICALS"
npm run nrbc:import -- data/staging/cameo-fiches.json
```

#### Une seule règle de fusion

**La valeur versée l'emporte, SAUF une rubrique de fiche déjà rédigée.**

Elle sert les deux cas sans qu'on ait à déclarer lequel. Un relevé de l'ERG doit
**corriger** une saisie fausse — c'est ainsi que la distance de jour de
l'ammoniac a été rectifiée. Une fiche CAMEO arrive en anglais : elle doit
**compléter** une rubrique française déjà écrite, pas la remplacer, tout en
apportant celles qui manquaient.

Résultat pour le chlore : prose française conservée, distances ERG vérifiées,
**et** premiers secours, lutte contre l'incendie et IDLH (10 ppm) en plus.

*(Une première version déclarait l'intention fichier par fichier. Complication
inutile, et avec un effet de bord : en mode « compléter », les DRAPEAUX de
l'existant l'emportaient aussi, si bien que des distances extraites de la source
ressortaient marquées non vérifiées. Ce qu'on veut préserver, c'est la prose.)*

#### Deux conséquences d'échelle

**La liste ne transporte plus les fiches.** 22 Mo de texte : la réponse aurait
dépassé les vingt méga-octets sur une liaison de campagne. `GET /nrbc/library`
renvoie des résumés avec un drapeau `hasSheet` ; la fiche se demande à
l'ouverture (`GET /nrbc/substances/:id`) et reste en mémoire ensuite.

**L'écran plafonne à 60 fiches rendues.** Personne ne fait défiler cinq mille
entrées, on cherche. Le compte total reste affiché, et **la recherche porte sur
la bibliothèque entière**, pas sur la tranche visible.

#### Ce qui reste imparfait

- **1 361 produits n'ont pas de numéro ONU** — ils ne voyagent pas sous régime
  ADR mais restent dangereux. `Substance.un` est devenu optionnel plutôt que de
  les taire.
- Un numéro ONU couvre parfois plusieurs produits (« liquide inflammable
  n.s.a. ») ; un seul le porte, les autres sont consultables par nom.
- **Les 5 063 nouvelles fiches sont en anglais.** Traduire automatiquement des
  noms et des consignes de sécurité serait une invention ; le français reste un
  travail d'état-major.
- **272 jeux de distances sur 5 336.** C'est la table 1 de l'ERG, qui ne couvre
  que les matières toxiques par inhalation. Le reste du référentiel n'en a pas,
  et n'est pas censé en avoir.

## 20. La fumée fluide (lot N-4)

Le panache était rendu par des formes géométriques : cercles, triangle sous le
vent, carré ERG. Elles disent exactement ce que disent l'ATP-45 et l'ERG — c'est
leur mérite — mais elles ne ressemblent pas à ce qu'un chef de secteur voit
arriver. Un nuage ne se propage pas en polygone.

### 20.1 La contrainte qui gouverne tout

**La fumée ne déborde JAMAIS du gabarit.** Une animation qui dépasserait le
périmètre doctrinal affirmerait une précision que le modèle n'a pas — et le
périmètre est ce sur quoi on pose une évacuation.

Le confinement n'est pas obtenu en réglant des paramètres, mais **par
construction** : le polygone est rastérisé en masque (256 × 256 sur sa propre
emprise), et **toute particule sortie du masque est réémise à la source**, à
chaque image. Le masque est calculé une fois par changement de géométrie —
tester l'appartenance polygone par polygone, pour 2 600 particules à 60 images
par seconde, coûterait deux cent mille lancers de rayon par image ; ici c'est
une lecture de tableau.

### 20.2 Ce que la fumée remplace, et ce qu'elle ne remplace pas

Elle remplace le **remplissage**. Elle ne remplace jamais le **contour** : le
tracé du gabarit reste visible sous elle. *Le nuage se regarde, la ligne se
mesure.* Le remplissage plat s'efface (opacité 0,28 → 0,06) car superposé à la
fumée il donne une teinte plate sur laquelle le mouvement ne se voit plus.

Une bascule **Fumée** dans le panneau NRBC rend les formes pleines : la lecture
géométrique reste disponible pour qui la préfère.

### 20.3 Comment elle se comporte

- **Dérive** dans le sens du vent — direction météorologique inversée, le nuage
  part à l'opposé d'où vient le vent. La traversée du gabarit prend ~7 s quelle
  que soit son étendue : la lecture est la même sur 300 m et sur 10 km.
- **Sans prévision de vent**, la nappe respire sur place au lieu de dériver dans
  une direction inventée — même parti que les gabarits, qui omettent leurs zones
  directionnelles quand le vent est inconnu.
- **Les bouffées grossissent en vieillissant** : c'est ce qui fait lire une
  dilution plutôt qu'un objet qui s'éloigne.
- **Mélange classique, non additif** : l'additif vire au blanc lumineux et ferait
  lire un incendie là où il s'agit d'un nuage toxique.
- Le bandeau **« ESTIMATION — PAS UNE MESURE »** reste affiché. Une belle
  animation rend la tentation d'y croire plus forte, pas moins.

### 20.4 Sans dépendance nouvelle

WebGL brut dans une `CustomLayerInterface` MapLibre : deux nuanceurs d'une
vingtaine de lignes, 2 600 particules, un tampon réécrit par image
(`lib/map/smoke.ts`). Aucune bibliothèque de particules — MASTER_PLAN §4.3.

### 20.5 Une conséquence à traiter, venue du lot précédent

L'import des 25 Mo de fiches CAMEO (N-3d) a fait passer la suite de tests de
quelques secondes à plus d'une minute par fichier, jusqu'à la faire échouer sur
délai : chaque fichier de test instancie l'application, donc relisait ces
mégaoctets. Plus grave que la lenteur, **le verdict dépendait de ce qu'un
opérateur avait versé sur sa machine.**

`jest.setup.js` pointe désormais un répertoire vide pour toute la suite : les
tests s'exécutent contre la bibliothèque **livrée avec le code**, la seule que le
dépôt garantisse. 257 tests, 66 s.

### 20.6 Reprise du lot (N-4b) — la géométrie et la matière

#### La zone sous le vent NE PART PAS d'un point

Le **GMU 2024** (« Mode d'emploi du tableau 1 », p. 284-285) décrit deux zones
distinctes : on **isole d'abord** « dans TOUTES les directions » — un cercle
autour du déversement — puis on **protège** sous le vent.

Le triangle employé jusqu'ici avait son sommet **sur le rejet** : à cinquante
mètres du déversement, la zone de danger avait une largeur nulle. Or le rejet
n'est pas un point : il occupe déjà le cercle d'isolement.

La nappe ATP-45 est donc reconstruite :
- ses deux flancs partent du **bord du cercle d'isolement**, pas du centre ;
- son fond est un **arc à portée constante**, non une corde — une corde
  sous-estimerait la portée en son milieu de près de 15 % à un demi-angle de 30° ;
- l'amont est fermé en suivant le cercle : la zone **englobe** le rejet.

`kind` passe de `triangle` à `wedge`. Deux tests épinglent la propriété :
aucun sommet ne coïncide avec la source, et le fond est bien à portée constante.

*(Le carré ERG, lui, était déjà conforme : côté = distance sous le vent,
déversement au milieu du bord amont, demi-distance de chaque côté — exactement
la figure de la page 285.)*

#### La fumée ne remplit QUE le polygone de diffusion

La nappe sous le vent, ou le cercle de vigilance par vent faible. Le cercle
d'**isolement** reste vide : c'est un rayon qu'on POSE autour du rejet, pas un
nuage qu'on observe. Les remplir tous ferait de la fumée une décoration.

Ce choix simplifie le confinement : plus de masque rastérisé, un test direct
contre l'anneau. Pendant la lecture, la géométrie change à **chaque image** —
rebâtir 65 000 cellules par image aurait été ruineux, là où tester 3 200
particules contre une trentaine de sommets ne coûte rien.

#### Vitesse proportionnelle au vent

La dérive est calculée depuis la vitesse **réelle** du vent, convertie en
mercator à la latitude du rejet. Une durée de traversée fixe donnait la même
lecture par brise et par tempête.

Le temps est accéléré d'un facteur **×120**, déclaré dans le code : à l'échelle
réelle, un nuage à 13 km/h met quarante-six minutes à traverser une nappe de
10 km, et l'animation serait immobile. À ×120 la même traversée prend vingt-trois
secondes, une brise à 4 km/h en prend soixante-quinze. **Le rapport entre les
deux est conservé** ; seule l'horloge est accélérée.

La **durée de vie** des bouffées est calée sur ce temps de traversée. Une durée
fixe les faisait mourir avant le fond du gabarit : le nuage restait massé sur le
rejet et la nappe paraissait vide, alors qu'elle est ce que l'opérateur doit
voir se remplir.

#### Pourquoi la première version ressemblait à un jet d'eau

Trois causes, toutes corrigées :

- **Turbulence en phase.** Toutes les particules partageaient la même sinusoïde
  et ondulaient ensemble — un filet, pas un gaz. Chacune a désormais deux
  fréquences décalées par sa graine, appliquées à des axes différents.
- **Taille constante.** Une bouffée qui ne grossit pas se lit comme un objet qui
  s'éloigne. Le rayon **quadruple** maintenant sur la vie de la particule : un
  gaz se dilate.
- **Bord trop net.** L'exposant de l'atténuation radiale est passé de 1,9 à 2,6,
  et l'opacité par bouffée a baissé — la densité vient de la **superposition**,
  et c'est elle qui donne le grain d'un nuage.

#### Couleurs principales et dérivées

Le nuanceur interpole du **cœur** vers la **traîne** selon l'âge : le cœur porte
la gravité de la zone, la traîne dit la dilution.

| Zone | Principale | Dérivée |
|---|---|---|
| Protection (sous le vent) | orange `#F97316` | crème `#FED7AA` |
| Vigilance (vent faible) | jaune `#EAB308` | ivoire `#FEF3C7` |
| Enveloppe prudente | rouge `#DC2626` | rose `#FCA5A5` |

C'est la même information que la teinte du gabarit, rendue **continue**.

#### Opacités réduites

Le remplissage plat passe à 0,05 sous la fumée (0,18 sans), et la **nappe
volumique 3D de 0,45 à 0,14** : à sa valeur d'origine elle dominait l'image dès
que la caméra s'inclinait. C'est la fumée qui doit porter le volume — par la
superposition des bouffées, pas par un aplat.

### 20.7 Le nuage disparaissait pendant la lecture (N-4c)

Trois défauts, dont deux de ma part.

#### La taille des bouffées ne suivait pas l'échelle

La taille était calée sur une courbe de zoom arbitraire : environ 10 px à zoom
11,5. Or la caméra de lecture **zoome à 11,5 et incline à 60°** ; le gabarit
occupait alors tout l'écran, et trois mille grains de 10 px éparpillés sur une
nappe de 400 px ne se voyaient pas. **Le nuage semblait éteint alors qu'il
tournait.**

La taille suit désormais l'**emprise du gabarit à l'écran** : une unité mercator
vaut 512 × 2^zoom pixels, la bouffée en fait un dixième. La nappe se couvre à
toute échelle — d'un périmètre de 300 m à un panache de 10 km.

#### Les bouffées débordaient du périmètre

Leur CENTRE était confiné, pas leur DISQUE — large de plusieurs dizaines de
pixels, et **quadruplant avec l'âge**. La promesse du lot était qu'elles ne
sortent jamais.

Quatre sondes par bouffée, au rayon RÉEL du disque (même formule d'âge que le
nuanceur), fixent son opacité : chaque sonde hors gabarit en retire un quart.
La bouffée **s'éteint** en approchant du bord au lieu de le franchir à moitié.
Une première version employait un rayon fixe — elle laissait déborder les
vieilles bouffées, c'est-à-dire les plus grandes, donc les plus visibles.

#### La nappe volumique était trop effacée

Ramenée de 0,45 à 0,14 au lot précédent, elle ne se voyait plus. Elle porte
pourtant une information que des bouffées à plat ne rendent pas : la **hauteur**
du nuage — un gaz dense rampe, un gaz léger monte. Rétablie à 0,32 sous la
fumée : retenue pour ne pas l'écraser, pas effacée.

### 20.8 Pourquoi le cône n'est pas là au début de l'animation

**Ce n'est pas un défaut, c'est la doctrine.** L'ATP-45 ne trace de zone
directionnelle qu'au-dessus de **10 km/h** : en deçà, le vent est jugé trop
faible ou trop variable pour désigner un secteur, et le gabarit devient un
**cercle de vigilance** omnidirectionnel.

Sur l'incident de démonstration, le vent monte de 4 à 15 km/h sur les six
échéances : la lecture commence donc en cercle et le cône apparaît à H+4. Le
changement de forme en cours d'animation est le modèle qui parle.

Ce que ce lot corrige, c'est l'**incohérence** qui l'accompagnait : la fumée
partait sous le vent même dans le cercle de vigilance, n'en occupant qu'une
moitié — une lecture qui contredisait le gabarit qu'elle habite. Elle s'y étend
désormais **radialement**, et remplit le cercle. C'est bien ce que « dérive
possible dans toutes les directions » veut dire.

*(Pour une forme directionnelle continue sur les six échéances, le gabarit
**ERG** convient : son carré sous le vent existe à chaque pas, quel que soit le
vent. Il suffit de le passer en référentiel primaire.)*

### 20.6 Le cône par vent faible (lot N-4e)

**La demande.** Garder le cône de diffusion même sous 15 km/h.

**Ce qui s'y opposait.** L'ATP-45 refuse de désigner un secteur en dessous de
10 km/h : la direction y est trop instable, et la zone doctrinale devient un
cercle omnidirectionnel de 10 km. Déplacer le seuil à 15 aurait été réécrire la
doctrine dans le code — et un état-major pourrait poser une évacuation du
mauvais côté sur la foi d'un cône que la norme ne garantit pas.

**Ce qui a été fait à la place.** Le cône est émis à TOUTE vitesse, **en plus**
du cercle et jamais à sa place :

| Vent | Zones émises |
|---|---|
| Direction inconnue | cercle de danger seul |
| ≤ 10 km/h | danger + **vigilance (cercle)** + **nappe d'axe**, marquée `lowWind` |
| > 10 km/h | danger + nappe ATP-45 |

**L'ouverture porte l'incertitude** : 30° de demi-angle au seuil, jusqu'à 75° par
vent quasi nul. C'est la façon honnête de dire *« voici l'axe, et voici combien
j'en doute »* — une nappe étroite par vent nul affirmerait une direction que le
modèle refuse d'affirmer.

**Le rendu la distingue** : contour tireté, aucun remplissage propre. Elle dit la
direction la plus probable, elle n'est pas un périmètre à poser. La bascule
« Zone de vigilance » (N-4d) permet de retirer le cercle pour travailler sur le
seul axe — c'est un acte explicite de l'opérateur, pas un défaut du modèle.

La question du seuil 10 contre 15 devient sans objet : le cône est là à toute
vitesse, et c'est le cercle qui reste ou s'en va.

## 21. S'exercer sans toucher au réel

Le COIA ou l'état-major général ouvre un exercice depuis Simulation : un nom, un départ
(« Avec nos moyens » ou « Situation toute faite »), un objectif s'il y en a un. Tous les
comptes sont prévenus et y entrent depuis cette page, la cloche ou le menu du compte.
Personne n'y est entraîné sans le vouloir.

Dedans, tout marche comme dans le réel : on déclare, on active, on affecte, on évacue, on
publie, chacun avec son rôle et son entité. Rien n'en sort. Un bandeau jaune le rappelle sur
chaque écran et prévient si une vraie alerte arrive ; « Revenir au réel » suffit pour y
répondre. Les comptes, les mots de passe et les réglages ne se changent que dans le réel.

Fermer l'exercice ramène chacun au réel. Le bilan qu'on y écrit se lit ensuite dans le
registre, avec la durée et ceux qui ont participé. Un exercice fermé se rouvre là où il
s'était arrêté, ou s'efface pour de bon
([ADR 0060](adr/0060-l-exercice-est-un-monde-a-part.md)).

## 22. Fermer une opération

L'un propose, l'autre valide. Avant l'un et l'autre, la fenêtre montre ce que l'opération
tient encore, en trois parts : ce qui **empêche de clore** (un blessé qui attend, un blessé en
route), ce qui **prend fin avec la clôture** (unités relevées, personnes et véhicules rendus,
demandes retirées, convois et tracés prévus annulés, points de tri fermés, bons de travail
inachevés annulés, plans levés, traceurs détachés) et ce qui **reste après elle** (abris, hôpitaux de campagne, morgues
mobiles, convois en route, matériel à rendre, tracés en place, travaux rendus à contrôler).

| Après la clôture | Qui |
| --- | --- |
| Chaque responsable qui servait l'opération est averti une fois, avec le mot de celui qui a clos | tous |
| Lever les périmètres, barrages et itinéraires encore en place | le PC qui les a tracés |
| Proposer la fin du PC FAR, puis la prononcer (ci-dessous) | le chef du PC FAR, puis le COIA ; l'étape reste affichée sur son accueil tant que le PC FAR est debout |
| Fermer l'abri ou le rattacher à une autre opération, replier l'hôpital de campagne et la morgue mobile une fois vides | leurs responsables, ou ceux qui les ont déployés |
| Archiver, quand la fiche ne montre plus rien d'ouvert | une autorité |

Rouvrir l'opération ne rappelle personne : on réaffecte
([ADR 0061](adr/0061-une-operation-se-referme-sans-rien-oublier.md)).

### Avant et après le PC FAR

Un seul côté conduit une opération à la fois : les militaires quand un PC FAR est actif, le PC
opérationnel sinon ([ADR 0063](adr/0063-avant-et-apres-le-pc-far.md)).

| | Sans PC FAR | PC FAR actif |
| --- | --- | --- |
| Tenir les points de tri et les fiches | Cellule opérations du PC opérationnel | Équipe opérations du PC tactique, Cellule opérations du PC FAR |
| Répondre à une demande faite aux militaires | COIA | PC tactique, PC FAR, puis COIA |
| Commander les unités militaires | il n'y en a plus | PC tactique |

Quand le COIA met fin au PC FAR, l'opération peut continuer. La fenêtre montre d'abord ce qui
doit être levé (les tracés militaires en place), ce qui se retire avec lui (ses unités, leurs
demandes, ses convois et tracés prévus) et ce qui reste (les blessés, les demandes des civils,
les sites ouverts). La Place d'Armes, le Wali, le PC opérationnel et le Ministère de
l'Intérieur sont avertis que le PC opérationnel reprend ; chaque responsable d'unité, que la
sienne est relevée.

### Le dispositif, vu du COIA et de la Place d'Armes

Le COIA active un PC FAR par région et les coordonne lui-même. L'onglet **Dispositif**
de l'accueil d'Opérations le lui montre région par région : une ligne par opération ouverte, avec le chef du
PC FAR, les zones tenues, les unités au travail, ce qui attend sa décision et l'heure du
dernier point. Ce qui l'attend passe devant ; le reste se déplie. Le PC FAR s'active depuis
la ligne ([ADR 0068](adr/0068-le-coia-coordonne-la-place-d-armes-offre.md)).

Dès qu'un PC FAR conduit, la fiche de l'opération montre les **Moyens de la Place d'Armes** :
unités militaires de la région, véhicules et matériel libres, hôpitaux militaires et de
campagne avec leurs lits libres. Aucun geste de mise à disposition : elle suit l'activation.
Qui affecte le fait de là ; une unité écartée dit pourquoi.

| Une unité nommée sans ordre (données d'avant l'ADR 0071, démonstration) | Qui peut la prendre pour une autre opération |
| --- | --- |
| civile | Cellule opérations du PC opérationnel, et au-dessus |
| militaire, un PC FAR conduit | chef du PC FAR, et au-dessus |
| militaire, aucun PC FAR | Place d'Armes, et au-dessus |

## 23. Le bon de travail

Réparer, installer, acheminer : ce qui n'engage pas l'unité sur le terrain passe par un bon,
pas par un ordre ([ADR 0066](adr/0066-un-bon-de-travail-va-a-l-unite-qui-l-execute.md)).

```
demandé ──▶ approuvé ──▶ assigné ──▶ en cours ──▶ terminé ──▶ vérifié
(l'unité)  (la logistique) (un exécutant) └── à reprendre ◀──┘   (la logistique)
```

| Geste | Qui | Qui l'apprend |
| --- | --- | --- |
| Donner un bon : il est approuvé d'office, assigné si l'exécutant est nommé | Cellule logistique du PC FAR, Équipe logistique du PC tactique ; Cellule logistique du PC opérationnel pour les unités civiles | le responsable de l'unité, celui de son parc |
| Demander un travail | le responsable de l'unité ou du parc | la logistique de son côté |
| Désigner, commencer, rendre | l'unité | la logistique, quand le travail est rendu |
| Vérifier, ou renvoyer avec un motif | la logistique | l'unité |
| Laisser passer l'échéance | personne | l'unité et la logistique, une fois |

Les chefs du PC FAR et du PC tactique lisent les bons des unités militaires. La Gendarmerie
Royale ne reçoit pas de bon : elle demande les siens.

## 24. Suivre un moyen au sol

Un boîtier posé sur un véhicule, ou un téléphone, et le moyen paraît sur la carte à sa dernière
position ([ADR 0067](adr/0067-un-moyen-suivi-se-voit-sur-la-carte.md)).

| Pour suivre | Il faut | Qui le fait |
| --- | --- | --- |
| Un véhicule, une unité, un matériel | relever l'IMEI du boîtier, le déclarer, choisir le moyen dans la liste | COIA, PC FAR (opérations, logistique), chef du PC tactique ; PC opérationnel (opérations, logistique) pour les moyens civils |
| Une équipe à pied | ouvrir IRIS sur son téléphone et choisir « Partager ma position » dans le menu du compte | la personne elle-même |

Une flèche dorée est un moyen militaire, une flèche claire un moyen civil, une flèche grise une
position de plus de 15 minutes. Les civils ne voient que les moyens civils. Un partage arrêté
quitte la carte aussitôt.

## 25. Se servir d'un plan

Un plan couvre des aléas et des régions, et confie des actions à des fonctions, chacune sous un
délai ([ADR 0084](adr/0084-un-plan-declenche-fait-agir.md)).

| Geste | Qui | Ce qui suit |
| --- | --- | --- |
| Rédiger, soumettre | planification et opérations du PC FAR, Secrétariat Général, cellule technique du PC opérationnel | le plan attend d'être mis en vigueur |
| Mettre en vigueur | COIA, État-major, Place d'Armes, chefs du PC FAR et du PC tactique, Wali, Secrétariat Général ; un compte de région, pour sa région seulement | la version est figée ; il lui faut un territoire et une action |
| Déclencher, pour une opération ou à titre préventif | COIA, État-major, Ministère de l'Intérieur, Wali | chaque fonction qui a une action reçoit un avis ; l'opération et la main courante l'inscrivent |
| Cocher une action | la fonction à qui elle revient, ou ceux qui tiennent la main courante | la main courante inscrit qui l'a faite et quand |
| Lever | ceux qui déclenchent ; la clôture de l'opération le fait d'elle-même | ceux dont une action restait à faire sont prévenus |

La fiche d'une opération montre ses plans déclenchés, ceux qui sont prêts pour son aléa dans sa
région, ou qu'il n'y en a aucun.

## 26. Relire ce qui s'est passé

Le retour d'expérience relit treize mois d'opérations
([ADR 0085](adr/0085-treize-mois-pour-preparer-la-suite.md)). Il ne demande aucune saisie : les
délais viennent des ordres et du triage, les enseignements de la clôture et de la fin d'un exercice.

| Ce qu'on y lit | Ce qu'on en fait |
| --- | --- |
| L'étape la plus longue entre l'ordre et la zone | la raccourcir : alerte plus tôt, unité placée d'avance |
| Un aléa revenu deux fois dans une région sans plan en vigueur | rédiger le plan (section 25) |
| Le mois qui vient, l'an dernier ; les jours et heures de l'alerte | caler les permanences |
| Les natures d'opération qui durent plus d'un jour | prévoir la relève dès le départ |
| Ce que l'officier qui a clos a écrit | le relire avant une opération du même genre |

## 27. Savoir ce qui vient sur une opération

La vigilance de la section Anticipation se lit aussi là où l'on conduit
([ADR 0086](adr/0086-une-seule-vigilance-partout.md)).

| Où | Ce qu'on y lit | Ce qu'on en fait |
| --- | --- | --- |
| Registre des incidents | l'aléa le plus grave annoncé chez chaque opération, et son jour | repérer celle qui va se compliquer |
| Fiche de l'opération, « Ce qui s'annonce ici » | tous les aléas de sa province sur sept jours ; « complique cette opération » quand la nature s'y prête | abriter, replier, demander un renfort avant ce jour |
| Accueil d'Opérations, « Ce qui vient » | toutes les opérations face à la semaine, et ce qui manque dans leurs régions | rédiger ou déclencher le plan, prépositionner une unité |
| Copilot | « Ce qui s'annonce ? », « Quel risque à Chefchaouen ? » | avoir la mesure, le lieu et le jour en une phrase |

Ces niveaux viennent de mesures et de seuils publiés. Aucun écran ne donne de note ni de
probabilité.

## 28. Suivre une opération d'un bout à l'autre

L'accueil d'Opérations montre la carte et la liste des opérations en cours. Chaque ligne dit
l'étape (alerte, dispositif, engagement, conduite, clôture), la chose attendue et de qui. Le
bouton n'apparaît qu'à celui qui peut la faire ; ce qui l'attend passe en tête.

| Étape | Elle est faite quand | Ce qu'elle attend sinon |
| --- | --- | --- |
| Alerte | l'incident est déclaré, ou le signalement confirmé | trancher le signalement |
| Dispositif | un PC FAR conduit et un PC tactique est installé, ou le PC opérationnel a engagé des unités sur une opération qui n'est pas critique | activer le PC FAR, lui donner un chef, installer le PC tactique, lui donner un chef ([ADR 0097](adr/0097-un-pc-sans-chef-se-dit.md)) |
| Engagement | des unités sont sur zone et chaque ordre a sa réponse | affecter des unités, obtenir leur réponse |
| Conduite | la clôture est proposée | le point du PC FAR à l'heure dite |
| Clôture | elle est validée, et le PC FAR a pris fin | la validation par une autre personne, puis la fin du PC FAR par le COIA |

Un compte civil ne reçoit pas les moyens militaires qu'on ne lui partage pas. Là où il ne voit
aucune unité, la ligne dit « Dispositif, suite non visible » et « Aucune unité civile engagée » :
elle ne prétend ni que l'opération attend des unités, ni qu'elle en a
([ADR 0099](adr/0099-un-civil-lit-ce-qu-il-voit-et-rien-de-faux.md)).

Choisir une opération dans le bandeau borne à elle la répartition, le triage, les proches, les
comptes rendus, les formulaires ICS et les communiqués, et ouvre la carte sur elle
([ADR 0089](adr/0089-une-operation-se-suit-d-un-bout-a-l-autre.md)).

## 29. Tenir la main courante d'une opération

La partie « Journal » de la fiche réunit la main courante et ce que la plateforme inscrit
d'elle-même ([ADR 0090](adr/0090-une-fiche-en-six-parties-et-sa-main-courante.md)).

| Geste | Qui | Ce qui se passe |
| --- | --- | --- |
| Inscrire un événement, une action | COIA, PC FAR, PC tactique ; PC opérationnel (secrétariat, opérations, logistique) | la ligne se range à l'heure des faits, avec son numéro ; son côté la lit aussitôt |
| La montrer à l'autre côté | celui qui l'inscrit | elle porte « Lue aussi par les civils » ; un moyen militaire qu'ils ne voient pas y est refusé |
| Corriger | ceux qui tiennent la main courante de ce côté | l'ancien texte reste lisible dessous, avec l'heure et le nom |
| Rayer | les mêmes | la ligne reste, barrée, avec son motif |
| Imprimer | tous ceux qui la lisent | une feuille dans l'ordre des faits, du premier au dernier |

L'opération close, la main courante se lit et s'imprime ; plus rien ne s'y inscrit.

## 30. Briefer

Menu « Briefing », ou le bouton du même nom sur la fiche, sur la carte et dans l'encadré d'une
opération ([ADR 0091](adr/0091-le-briefing-etabli-signe-presente-donne.md)).

| Geste | Qui | Ce qui se passe |
| --- | --- | --- |
| Lire les données en direct | tous ceux qui lisent la main courante | les six parties, établies à l'instant sur les registres |
| Signer un briefing | COIA, PC FAR, PC tactique ; PC opérationnel (secrétariat, opérations, logistique) | le texte relu est figé, avec son numéro, l'heure et le nom ; son côté reçoit un avis |
| Resserrer la rédaction | les mêmes, pendant la relecture | l'assistant propose ; une partie dont un chiffre a changé est refusée |
| Présenter | tous ceux qui le lisent | plein écran, une idée par page ; flèches pour avancer, Échap pour sortir |
| Donner aux civils, aux militaires | ceux qui signent de ce côté | la version proposée tait ce que l'autre côté ne voit pas ; relue, elle part avec un avis |
| Retirer | les mêmes | il reste au registre, barré, avec son motif ; l'autre côté le voit retiré sans le motif |
| Imprimer | tous ceux qui le lisent | une feuille aux six parties, signée |

L'opération close, ses briefings se lisent et s'impriment ; on n'en signe plus.

## 31. Relever un dommage et reloger

Menu « Évaluation des dommages », la partie « Terrain » de la fiche, ou un point choisi sur la
carte ([ADR 0092](adr/0092-un-dommage-est-un-lieu-et-appelle-une-suite.md)).

| Geste | Qui | Ce qui se passe |
| --- | --- | --- |
| Relever un dommage | responsable d'une unité, PC tactique (opérations), PC FAR (opérations), PC opérationnel (technique) | une fiche à son point : nature, grade, état, personnes sans abri ; elle paraît sur la carte |
| Réévaluer | les mêmes | le nouveau constat prend la place, l'ancien reste lisible dessous ; les sans-abri sont recomptés |
| Corriger la fiche | les mêmes | l'opération, le nom ou le point changent, pas le constat |
| Orienter vers un abri | les mêmes | l'abri est prévenu, ses places sont retenues |
| Inscrire les familles | le responsable de l'abri, et ceux qui tiennent les abris de ce côté | l'annonce baisse d'autant ; l'expéditeur voit combien sont arrivées |
| « Ne viennent plus » | l'abri, ou ceux qui orientent | les places se libèrent, ces personnes redeviennent sans abri |
| Tracer un périmètre, poser un barrage | ceux qui tracent pour cette opération | la carte s'ouvre, le tracé déjà posé au bon endroit |
| Ouvrir un bon de travail | la logistique de ce côté ; le responsable d'une unité, pour la sienne | le bon part déjà rempli ; la fiche dit à tous où en est le travail ([ADR 0095](adr/0095-une-route-coupee-mene-a-un-travail.md)) |
| Refaire le constat, le travail contrôlé | ceux qui relèvent | le lieu est rouvert, ou un autre travail est à donner |

Une opération ne se clôt pas tant que des personnes sont sans abri.

## 32. Établir et approuver le plan d'action d'une opération

Opérations → Formulaires ICS, ou la partie « Documents » de la fiche
([ADR 0093](adr/0093-un-formulaire-part-des-donnees-et-s-approuve-a-deux.md)).

1. La cellule planification du PC FAR, ou le chef et les opérations du PC tactique, préparent un
   formulaire : la nature, la zone ou le poste quand il en faut un, la période. Les rubriques sont
   déjà écrites avec ce que la plateforme sait ; on relit, on corrige, on complète.
2. On enregistre le brouillon, puis on le soumet. Ceux qui peuvent l'approuver sont avertis.
3. Un autre officier l'approuve, ou le renvoie en disant ce qu'il faut corriger. Celui qui a
   écrit reçoit la phrase.
4. « Imprimer le plan » sort d'un bloc ce qui est approuvé, du 202 au 206.
5. À la relève, « Nouvelle version » reprend le dernier formulaire ou repart des données du moment.

Un formulaire approuvé est figé. Le corriger, c'est le rouvrir, et refaire approuver.

## 33. Limite connue

Le dépôt en mémoire ne connaît pas les transactions : la
cascade de suppression d'incident (annulation des ordres puis purge) n'est pas
atomique tant que PostgreSQL n'est pas branché.
