"use client";

import { useModules } from "@/lib/store";
import type { AiMessage } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { mapFocusLabel, resolveMapFocus, type MapFocusAction } from "../mapFocus";

/** Bouton « Afficher sur la carte » quand la réponse désigne un lieu ou un incident. */
export function MapAction({ msg, incidents, busy, onFocus }: { msg: AiMessage; incidents: Incident[]; busy: boolean; onFocus: (a: MapFocusAction) => void }) {
  const m = useModules();
  const action = resolveMapFocus(msg, incidents);
  if (!action) return null;
  const label = mapFocusLabel(msg);
  return (
    <div className="mt-3 flex items-center gap-2 border-t border-line pt-2.5">
      <button
        type="button"
        onClick={() => onFocus(action)}
        disabled={busy}
        className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent/60 hover:bg-surface-3 disabled:opacity-40 max-lg:min-h-[44px]"
      >
        <Icon path={UI_ICONS.map} size={14} className="shrink-0 text-accent" />
        <span className="shrink-0">{m.copilot.show_on_map}</span>
        {/* « Localiser » est le libellé par défaut du moteur : le répéter après
            « Afficher sur la carte » ne dit rien de plus. */}
        {label && label !== "Localiser" && <span className="min-w-0 truncate text-[11px] font-medium text-fg-2">· {label}</span>}
      </button>
    </div>
  );
}
