"use client";

import { useModules } from "@/lib/store";
import type { AiMessage } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { resolveMapFocus, type MapFocusAction } from "../mapFocus";

/**
 * Puces « Suggérés » sous une réponse. Une puce qui parle de la carte agit
 * comme le bouton « Afficher sur la carte » ; les autres relancent une question.
 */
export function SuggestionChips({
  msg,
  incidents,
  busy,
  onAsk,
  onFocus,
}: {
  msg: AiMessage;
  incidents: Incident[];
  busy: boolean;
  onAsk: (query: string) => void;
  onFocus: (a: MapFocusAction) => void;
}) {
  const m = useModules();
  if (!msg.suggestions || msg.suggestions.length === 0) return null;
  const mapAction = resolveMapFocus(msg, incidents);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
      <span className="pe-1 text-[11px] font-semibold uppercase tracking-wide text-fg-3">{m.copilot.suggested}</span>
      {msg.suggestions.map((s) => {
        const qlabel = typeof s === "string" ? s : s.label;
        const qquery = typeof s === "string" ? s : s.query;
        const prio = typeof s === "string" ? false : s.priority === "primary";
        const hasMapHint = qlabel.startsWith("🗺️") || qlabel.includes("sur la carte");
        const isMapFocus = hasMapHint && mapAction !== null;
        return (
          <button
            key={qlabel}
            type="button"
            onClick={() => (isMapFocus ? onFocus(mapAction) : onAsk(qquery))}
            disabled={busy}
            className={`rounded-full border px-2.5 py-1.5 text-start text-xs transition-colors hover:border-accent/60 hover:text-fg disabled:opacity-40 max-lg:min-h-[44px] ${
              prio || isMapFocus ? "border-accent/50 font-medium text-accent" : "border-line-strong text-fg-2"
            }`}
          >
            {qlabel}
          </button>
        );
      })}
    </div>
  );
}
