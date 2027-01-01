"use client";

import { Icon } from "@/components/ui/Icon";
import { linesOf, PARTS, type Part, type PartTexts } from "@/lib/briefing";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

/** Le pictogramme de chaque partie : on la retrouve d'un coup d'œil, à l'écran comme en présentation. */
export const PART_ICONS: Record<Part, string> = {
  situation: UI_ICONS.target,
  taken: UI_ICONS.check,
  ahead: UI_ICONS.clock,
  aims: UI_ICONS.flag,
  concept: UI_ICONS.shield,
  next: UI_ICONS.send,
};

/**
 * Les six parties. `dense` : l'une sous l'autre, dans la fenêtre flottante ;
 * sinon, le titre à gauche et les points à droite, comme un ordre se lit.
 */
export function PartsView({ parts, dense = false }: { parts: PartTexts; dense?: boolean }) {
  const b = useModules().briefing;
  return (
    <div className="divide-y divide-line">
      {PARTS.map((k) => {
        const lines = linesOf(parts[k]);
        const List = k === "next" ? "ol" : "ul";
        return (
          <section key={k} aria-label={b.parts[k]} className={dense ? "px-4 py-3" : "grid gap-x-6 gap-y-2 px-4 py-4 sm:px-5 md:grid-cols-[190px_minmax(0,1fr)] md:py-5"}>
            <h3 className={`flex items-center gap-2 font-semibold text-fg ${dense ? "mb-1.5 text-[13px]" : "text-sm md:items-start md:pt-px"}`}>
              <Icon path={PART_ICONS[k]} size={dense ? 14 : 16} className="shrink-0 text-sec md:mt-0.5" />
              {b.parts[k]}
            </h3>
            {lines.length === 0 ? (
              <p className={`text-fg-3 ${dense ? "text-[13px]" : "text-sm"}`}>{b.view.empty_part}</p>
            ) : (
              <List className={`flex max-w-[85ch] flex-col ${dense ? "gap-1 text-[13px] leading-snug" : "gap-1.5 text-sm leading-relaxed"} ${k === "next" ? "list-decimal ps-5 marker:font-semibold marker:tabular-nums marker:text-sec" : "list-disc ps-4 marker:text-fg-3"}`}>
                {lines.map((x, i) => (
                  <li key={i} className="ps-0.5 text-fg"><span dir="auto" className="block break-words [text-align:match-parent]">{x}</span></li>
                ))}
              </List>
            )}
          </section>
        );
      })}
    </div>
  );
}
