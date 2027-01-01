"use client";

import { PinIcon } from "@/components/map/PinIcon";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { LAYER_PIN } from "@/components/map/ops/layerPins";
import { mayRead } from "@/lib/permissions";
import { useArgos, useModules, type LayerState } from "@/lib/store";
import { MAP_SURFACE } from "@/lib/map/overlay";

// ============================================================================
// Les pastilles : ce que la carte montre, d'un geste. Les familles qu'on allume
// et éteint sans cesse pendant une opération ; le détail, couche par couche,
// est dans le panneau « Couches ».
// ============================================================================

type ChipKey = "ops" | "units" | "health" | "shelters" | "zoning" | "damage" | "convoys";
const CHIPS: readonly { key: ChipKey; layers: readonly (keyof LayerState)[]; needs?: string }[] = [
  { key: "ops", layers: ["incidents"] },
  { key: "units", layers: ["units"] },
  { key: "zoning", layers: ["tracings", "sketches"], needs: "sketches:view" },
  { key: "damage", layers: ["damage"], needs: "damage:view" },
  { key: "health", layers: ["hospitals", "hospitalsCiv", "field"] },
  { key: "shelters", layers: ["shelters"] },
  { key: "convoys", layers: ["vehicles", "trackers"] },
];

export function LayerChips() {
  const c = useModules().carte;
  const layers = useArgos((s) => s.layers);
  const setLayers = useArgos((s) => s.setLayers);
  const permissions = useArgos((s) => s.permissions);
  return (
    <div role="group" aria-label={c.chips} className="carte-pastilles -mx-2 -my-4 flex min-w-0 gap-1.5 overflow-x-auto px-2 py-4">
      {CHIPS.filter((x) => !x.needs || mayRead(permissions, x.needs)).map((x) => {
        const on = x.layers.some((k) => layers[k]);
        return (
          <button
            key={x.key}
            type="button"
            aria-pressed={on}
            onClick={() => setLayers(x.layers, !on)}
            className={`pointer-events-auto flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors focus-visible:-outline-offset-2 lg:h-9 ${MAP_SURFACE} ${on ? "text-fg hover:bg-surface-3" : "text-fg-3 hover:bg-surface-3 hover:text-fg-2"}`}
          >
            {/* Allumée, la pastille porte le repère qu'elle montre ; éteinte, un œil barré. */}
            {!on ? <Icon path={UI_ICONS.eyeOff} size={15} strokeWidth={2.1} /> : LAYER_PIN[x.layers[0]] ? <PinIcon spec={{ ...LAYER_PIN[x.layers[0]]!, badge: undefined }} size={18} /> : <Icon path={UI_ICONS.outline} size={16} strokeWidth={2.1} className="text-accent" />}
            {c[`chip_${x.key}`]}
          </button>
        );
      })}
    </div>
  );
}
