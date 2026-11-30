# Références

Matériaux de travail rangés hors des applications. Rien ici n'est compilé ni
déployé : `apps/web` et `apps/api` n'en importent aucun fichier.

| Dossier | Contenu |
| --- | --- |
| `design-handoff/` | Maquette HTML haute fidélité d'ARGOS et son design system « Amin Design / Kanban RDIA » : la spécification visuelle que `apps/web` recrée. Se lit, ne s'exécute pas. |
| `esri-maxar/` | Composant React autonome : fond de carte Esri World Imagery (Maxar) ou OpenStreetMap, sans jeton d'API. Développé par Mohammed Zraib. |
| `esri-maxar-map/` | Composant React autonome extrait de la carte opérationnelle : relief 3D, marqueurs, mesure d'itinéraire. Développé par Mohammed Zraib. |

Ces dossiers se trouvaient à la racine du dépôt (`design_handoff_argos/`,
`ESRI MAXAR/`, `ESRI MAXAR MAP/`) jusqu'au 30 novembre 2026 ; `git log --follow`
retrouve leur historique.
