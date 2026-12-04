// ============================================================================
// components/map/layers/base.ts — bascules du fond (satellite / plan) et du
// terrain 3D. Code déplacé verbatim depuis MapCanvas.tsx (R-7).
// ============================================================================

import maplibregl from "maplibre-gl";
import { planGroupOf } from "@/lib/map/plan";
import { RELIEF_PITCH, terrainWanted } from "@/lib/map/globe";

/**
 * Une bascule ne dépend que du STYLE (ses couches), pas des tuiles : elle
 * s'applique dès que le style est analysé, même sous un CDN qui étrangle.
 * Avant, la garde `isStyleLoaded()` — fausse tant qu'une tuile charge —
 * faisait perdre un clic sur « 3D » ou « Plan » sans rien dire (registre R-15).
 * Si le style n'est pas encore analysé (tout premier instant), la bascule est
 * rejouée à `styledata` ; la dernière demande gagne, dans l'ordre des clics.
 */
function whenStyleReady(map: maplibregl.Map, apply: () => void): void {
  if (map.getStyle()) {
    try {
      apply();
      return;
    } catch {
      /* couche pas encore posée : on rejoue au prochain styledata */
    }
  }
  map.once("styledata", apply);
}

// --- bascule terrain 3D ---
/**
 * `incliner` faux : le relief suit la demande mais la caméra ne bouge pas —
 * l'accueil, vu de l'espace sous la fenêtre des sections, ne bascule pas son
 * globe ; il prendra l'inclinaison en descendant sur le pays.
 */
export function apply3d(map: maplibregl.Map | null, on: boolean, incliner = true) {
  if (!map) return;
  whenStyleReady(map, () => apply3dNow(map, on, incliner));
}

function apply3dNow(map: maplibregl.Map, on: boolean, incliner: boolean) {
  // Relief 3D uniquement en mode 3D (l'altitude sous le curseur est lue
  // séparément via un échantillonnage direct du MNT, cf. demElevation).
  // La bascule 2D/3D ne fait qu'INCLINER la vue : le centre, le zoom et le cap
  // sont conservés, on reste donc exactement là où l'opérateur regardait.
  //
  // IDEMPOTENTE : rien n'est refait si l'état demandé est déjà là. Un
  // `setTerrain(null)` sur une carte sans relief déclenche une mise à jour
  // complète du style (et un `styledata`) ; un `easeTo` relancé remet la caméra
  // en mouvement et coupe le déplacement à la souris. Rappelée en boucle, cette
  // fonction gelait la carte (2 images/s) — plus jamais.
  syncTerrainNow(map, on);
  if (!incliner) return;
  if (on) {
    if (map.getPitch() < RELIEF_PITCH - 1) map.easeTo({ pitch: RELIEF_PITCH, duration: 900 });
  } else {
    if (map.getPitch() > 0.5) map.easeTo({ pitch: 0, duration: 700 });
  }
}

/**
 * Le relief suit le zoom : vue « 3D » demandée, il n'est posé qu'au zoom où
 * il se voit (`TERRAIN_MIN_ZOOM`) et retiré en remontant vers l'espace — vu
 * de loin, il ferait charger le modèle de terrain de tout un hémisphère pour
 * rien. Rend la fonction à appeler à chaque `zoom` : tant que le seuil n'est
 * pas franchi, elle ne fait qu'une comparaison — rien n'est lu du style à
 * chaque image d'un zoom. Un style pas encore prêt est retenté au zoom suivant
 * (et la bascule 3D, elle, rejoue au `styledata`).
 */
export function terrainFollower(map: maplibregl.Map): (map3d: boolean) => void {
  let applique: boolean | null = null;
  return (map3d) => {
    const voulu = terrainWanted(map3d, map.getZoom());
    if (voulu === applique) return;
    try {
      syncTerrainNow(map, map3d);
      applique = voulu;
    } catch {
      /* style pas encore prêt */
    }
  };
}

function syncTerrainNow(map: maplibregl.Map, map3d: boolean) {
  const voulu = terrainWanted(map3d, map.getZoom());
  // Sans source d'altitude (mode souverain sans MBTiles `dem`), la vue
  // s'incline mais le relief n'est pas posé — poser un terrain sur une
  // source absente casserait le style.
  if (voulu && !map.getTerrain() && map.getSource("dem")) map.setTerrain({ source: "dem", exaggeration: 1.4 });
  else if (!voulu && map.getTerrain()) map.setTerrain(null);
}

// --- bascule du fond (satellite / plan) ---
export function applyBase(map: maplibregl.Map | null, sat: boolean) {
  if (!map) return;
  whenStyleReady(map, () => applyBaseNow(map, sat));
}

function applyBaseNow(map: maplibregl.Map, sat: boolean) {
  const set = (id: string, on: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  };
  set("sat", sat);
  // Mode souverain : plan et repères sont des couches raster de la station.
  set("plan", !sat);
  set("lbl", sat);
  // Mode externe : le fond vectoriel (`lib/map/plan.ts`) — tout le plan en
  // mode Plan ; frontières et toponymes dans les deux modes.
  for (const layer of map.getStyle()?.layers ?? []) {
    const group = planGroupOf(layer);
    if (group === "plan") set(layer.id, !sat);
    else if (group === "labels") set(layer.id, true);
  }
}
