// ============================================================================
// ARGOS — données de référence / génération (résiduel local)
// Les entités du domaine (incidents, unités, hôpitaux, fil, dispatching, comms,
// provinces, routes carte) viennent désormais de l'API (voir lib/api + store).
// Ce fichier ne garde que FEED_POOL : pool d'événements pour la simulation
// « live » de l'en-tête (désactivée en production). Ce ne sont pas des
// entités métier stockées.
// ============================================================================

import type { FeedItem } from "@/lib/types";

/** Pool d'événements pour la simulation temps réel (fil d'en-tête). */
export const FEED_POOL: FeedItem[] = [
  { time: "", c: "bg-or-500", txt: "Convoi logistique LOG-1 : passage du col du Tichka" },
  { time: "", c: "bg-blue-500", txt: "Hélicoptère EVASAN-1 en rotation vers HMC Amizmiz" },
  { time: "", c: "bg-green-500", txt: "Rétablissement de la piste RP2010 — accès dégagé" },
  { time: "", c: "bg-danger-500", txt: "Montée des eaux signalée — oued Rheraya" },
  { time: "", c: "bg-or-500", txt: "2e Groupe Logistique : 40 t de fret humanitaire chargées" },
];
