# ADR 0039 — IRIS s'ouvre en plein écran

- **Statut :** accepté
- **Date :** 2026-12-31
- **Portée :** `apps/web` : `lib/kiosque.ts`, `components/shell/FullscreenButton.tsx`,
  `app/manifest.ts`, Profil ; `deploy/kiosque/` (raccourcis de poste) ; sceau
  de la plateforme (`public/iris-logo.png` et icônes).

## Contexte

IRIS est un poste de commandement. Ouverte dans un onglet, elle partage l'écran
avec la barre d'adresse, les autres onglets et la barre du système. La demande
est qu'elle s'ouvre en plein écran, comme une borne.

Un navigateur n'autorise pas une page à prendre l'écran au chargement : il
exige un geste de la personne devant l'écran.

## Décision

1. **Dans un navigateur ordinaire, l'écran est pris au premier geste** : le
   premier clic ou la première frappe, sur l'écran de connexion ou après un
   rechargement. Rien à faire de plus.
2. **Qui sort volontairement n'est pas repris.** Le bouton de la barre du haut,
   ou Échap hors d'une fenêtre, laisse l'onglet fenêtré. Une sortie subie
   (Échap destiné à fermer une fenêtre, sélecteur de fichier, lien ouvert
   ailleurs, rechargement) se répare au geste suivant.
3. **Sans aucun geste, avec un raccourci de poste.** `deploy/kiosque/` pose un
   raccourci « IRIS » qui lance le navigateur directement en plein écran, dans
   son propre profil ; une option le verrouille (kiosque strict), une autre
   l'ouvre avec la session. L'application installée depuis le navigateur
   s'ouvre aussi en plein écran (manifeste).
4. **Le poste garde la main** : Profil → « Ouvrir en plein écran » coupe
   l'ouverture automatique. Les téléphones ne sont pas concernés.

## Conséquences

- Positives : toute la surface sert à la conduite ; aucun réglage à faire.
- Négatives : dans un navigateur ordinaire, Échap sort toujours du plein écran
  (règle du navigateur, non négociable par la page), même quand il devait
  fermer une fenêtre ; il faut alors un clic pour revenir. Le raccourci de
  poste n'a pas ce défaut.
- Un iPhone ne sait pas mettre une page en plein écran : le bouton n'y paraît pas.

## Alternatives écartées

- **Capturer la touche Échap** (`navigator.keyboard.lock`) : les navigateurs
  affichent une demande d'autorisation au premier usage. Une question du
  navigateur à l'ouverture de la plateforme est pire que le défaut qu'elle corrige.
- **Une application de bureau** (Electron) : un second programme à installer, à
  signer et à mettre à jour sur chaque poste, pour le même résultat.
