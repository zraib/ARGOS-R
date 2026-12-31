# ADR 0055 — Le circuit d'un communiqué de presse

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0047](0047-le-compte-rendu-monte-le-point-redescend.md)

## Contexte

La Cellule communication du PC opérationnel existait dans IRIS sans rien avoir à y faire. Le
commandement a dit comment sort un communiqué (réponse 80) : « la Cellule communication rédige, le PC
FAR vérifie ce qui touche aux militaires, le Wali approuve ».

Reste à décider qui dit qu'un texte « touche aux militaires », ce qui arrive sans PC FAR, et ce que
devient un texte repris en route.

## Décision

**Un communiqué suit quatre temps** : écrit, vérifié s'il le faut, approuvé, diffusé. Il se rattache à
une opération, porte un numéro (`CP-0004`), et chaque pas garde son auteur et son heure.

- **IRIS décide si les militaires le lisent.** À l'envoi, il cherche dans le titre et le texte des
  mots (« FAR », « armée », « bataillon », « génie », « hélicoptère »… en français, en anglais et en
  arabe) et les noms des moyens militaires du registre. S'il en trouve, le texte passe par le PC FAR.
  La Cellule communication peut aussi le demander quand IRIS n'a rien trouvé. Une lecture de trop se
  règle d'un geste ; une lecture de moins est publique.
- **Le PC FAR de l'opération vérifie** : le chef, la cellule planification et renseignement, la
  cellule opérations et synthèse. **Sans PC FAR en place, c'est le COIA.** Le relecteur est averti si
  le texte nomme un moyen que les autorités civiles ne voient pas dans IRIS ; la Cellule
  communication, elle, n'en est pas avertie, car ce serait confirmer que ce moyen existe.
- **Le Wali de la région approuve**, et lui seul.
- **On renvoie avec un motif** tant que rien n'est diffusé : le PC FAR même quand le texte est allé
  droit au Wali, le Wali même après son accord. Le motif sera lu par des civils : il ne nomme pas non
  plus un moyen militaire caché.
- **Un texte envoyé ne se modifie plus.** La Cellule le reprend d'abord, et il refait tout le chemin.
  Chaque version est numérotée : on approuve celle qu'on a lue, et le serveur refuse si elle a changé.
- **IRIS n'écrit pas à la presse.** La Cellule copie le texte approuvé, l'envoie, puis note par où il
  est sorti. Ceux qui conduisent (le PC FAR, le Wali, le Ministère de l'Intérieur, le Secrétariat
  Général et la cellule opérations du PC opérationnel) sont prévenus de ce qui vient d'être dit.
- **Diffusé, il est figé.** Une erreur se corrige par un rectificatif, un nouveau communiqué qui
  renvoie au premier.

**On écrit à partir de ce que l'opération a publié.** La fenêtre reprend d'un geste le dernier point
de situation destiné aux autorités civiles, et son bilan. La synthèse au COIA n'y paraît pas.

**Chacun voit que c'est son tour** : une alerte, la bande « Attend votre décision » de la mosaïque, et
le registre `/operations/communiques`, où ce qui attend le lecteur est en tête. Le serveur dit, pour
chaque communiqué, les gestes permis à ce compte (`may`) ; l'écran n'en montre pas d'autre.

Un brouillon jamais envoyé n'est lu que par la Cellule communication. Tout le reste est lu par ceux
qui suivent l'opération (`releases:view`).

## Conséquences

- (+) La Cellule communication a un vrai poste, et le point de situation du PC FAR un débouché.
- (+) Rien ne sort sans l'accord du Wali, et IRIS garde qui a dit oui à quel texte.
- (−) La recherche par mots laisse passer une allusion sans mot connu. Le PC FAR lit pourtant tout ce
  qui part au Wali et peut le renvoyer.
- (−) Le Ministère de l'Intérieur lit sans approuver : la réponse 80 ne nomme que le Wali.
- (−) IRIS croit la Cellule communication quand elle dit que le texte est diffusé.

## Alternatives écartées

- **Tout faire passer par le PC FAR.** « Où trouver un abri » n'attend pas un officier.
- **Une case « ce texte parle des militaires » que l'auteur coche.** Un civil ne sait pas toujours ce
  qui est sensible, et une case oubliée publierait.
- **Laisser le PC FAR ou le Wali corriger le texte.** On ne saurait plus qui l'a écrit. Un motif
  suffit, et la Cellule répond de ses mots.
