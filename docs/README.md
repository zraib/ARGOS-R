# Documentation ARGOS

Index de la documentation technique. Point d'entrée du dépôt :
[`../README.md`](../README.md).

## Parcours de lecture

| # | Document | Pour qui / quand |
| --- | --- | --- |
| 1 | [Architecture](01-architecture.md) | comprendre les composants, les flux et les frontières |
| 2 | [SOLID et architecture hexagonale](02-solid-hexagonal.md) | **le processus appliqué** au module `orders` + playbook pour les modules suivants |
| 3 | [Référence API](03-api.md) | **générée depuis le code** (`npm run docs:api`) : tous les endpoints et leurs permissions |
| 4 | [Sécurité](04-securite.md) | RBAC, 25 rôles, permissions, ABAC, audit chaîné, couverture des gardes, souveraineté |
| 4b | [Rôles et droits](roles-et-droits.md) | **qui fait quoi** : le dispositif ORSEC, un tableau de droits par poste de commandement |
| 5 | [Application web](05-frontend.md) | écrans, store en tranches, i18n, carte, assistant IA, tests |
| 6 | [Guide de développement](06-developpement.md) | commandes, variables, tests, dépannage |
| 7 | [Performance](07-performance.md) | la campagne d'optimisation : méthode de mesure, leviers, avant/après |
| 8 | [Workflow opérationnel](08-workflow-operationnel.md) | **la boucle fermée** : comment le travail circule entre l'état-major et le terrain |
| 9 | [Carte du code](09-carte-du-code.md) | où se trouve quoi, règles de dépendance, où mettre une nouveauté |
| 10 | [Qualité, gate et registre d'audit](10-qualite-et-audit.md) | **pour l'auditeur** : la gate, ce qui a été nettoyé et refondu, le registre des risques |
| 11 | [Design system](11-design-system.md) | **avant d'écrire ou de retoucher un écran** : couleurs, composants, gabarit de page, accessibilité, textes, navigation |

## Décisions d'architecture

[Index des ADR](adr/README.md) — une décision par fichier, avec contexte,
conséquences et alternatives écartées.

## Documents hors de ce dossier

| Document | Rôle | Fréquence de changement |
| --- | --- | --- |
| [`../MASTER_PLAN.md`](../MASTER_PLAN.md) | vision produit, architecture cible, rôles, modules, phases | rare — c'est la spécification |
| règles de travail de l'équipe (fichier local, hors dépôt) | règles permanentes de travail dans le dépôt | rare |
| [`../CONTEXT.md`](../CONTEXT.md) | journal de session : ce qui a été fait, passe par passe | à chaque session |
| [`../apps/api/README.md`](../apps/api/README.md) | spécificités de l'API | à l'évolution de l'API |
| [`../apps/web/README.md`](../apps/web/README.md) | spécificités du frontend | à l'évolution du web |
| [`../apps/api/src/modules/orders/README.md`](../apps/api/src/modules/orders/README.md) | module `orders` en détail | à l'évolution du module |

## Ressources

- `archive/MATRICE ROLES.xlsx` et `archive/matrice-roles-fonctionnalites.xlsx` :
  les tableurs d'avant l'ADR 0040. Ils ne décrivent plus les droits, voir
  [Rôles et droits](roles-et-droits.md).
- `../references/design-handoff/` — référence de design haute-fidélité, à lire comme
  une spécification (son runtime de prototype n'est pas réutilisé).
- `archive/PERF_AUDIT.md` — journal brut de l'audit de performance d'origine.

## Tenir cette documentation à jour

| Si vous modifiez… | Mettez à jour… |
| --- | --- |
| un endpoint, un DTO | [03-api.md](03-api.md) **et** le client généré |
| une permission, un rôle | `npm run docs:roles`, puis [roles-et-droits.md](roles-et-droits.md) |
| mesurer/optimiser la performance | [07-performance.md](07-performance.md) |
| un écran, une route web | [05-frontend.md](05-frontend.md) |
| une commande, une variable d'environnement | [06-developpement.md](06-developpement.md) |
| une frontière ou un composant | [01-architecture.md](01-architecture.md) |
| une décision qui dévie du MASTER_PLAN | un nouvel [ADR](adr/README.md) |
| n'importe quoi, en fin de session | [`../CONTEXT.md`](../CONTEXT.md) |
