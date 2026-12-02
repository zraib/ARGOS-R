import type { WhatIfPreset } from "./types";

// Scénarios prédéfinis : des jeux de leviers. Leur nom vient du dictionnaire
// (`preset`), leur résumé se compose à partir des leviers eux-mêmes
// (`presetSummary`) : il ne peut pas en oublier un.
export const WHAT_IF_PRESETS: WhatIfPreset[] = [
  { id: "weather_storm_dbl", deltas: { windMult: 1.8, rainAddMm: 80 } },
  { id: "earthquake_plus_flood", deltas: { seismicAddMag: 0.6, rainAddMm: 120 } },
  { id: "deploy_massive", deltas: { addUnits: 8, addHospitalBeds: 120, aggravationPct: 20 } },
  { id: "hospital_surcharge", deltas: { addCasualties: 120, addAffected: 400 } },
  { id: "violent_wildfire", deltas: { windMult: 2, aggravationPct: -35, addAffected: 80 } },
  { id: "rapid_containment", deltas: { addUnits: 5, addHospitalBeds: 80, aggravationPct: 30 } },
];
