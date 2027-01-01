import { SERIE_VIGILANCE } from "@/components/charts/palette";
import type { Level } from "@/lib/anticipation/vigilance";

/** Sept carrés, un par jour : le temps va de gauche à droite dans toutes les langues. Doublés du texte à côté. */
export function WeekStrip({ days }: { days: readonly (Level | null)[] }) {
  return (
    <span dir="ltr" className="flex gap-0.5" aria-hidden>
      {days.map((l, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-[2px] ${l === null ? "bg-surface-3" : l === 2 ? "ring-1 ring-inset ring-fg/25" : ""}`} style={l === null ? undefined : { backgroundColor: SERIE_VIGILANCE[l] }} />
      ))}
    </span>
  );
}
