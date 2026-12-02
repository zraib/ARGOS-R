import { deltaFill } from "@/components/whatif/parts/shared";

/**
 * Jauge d'un score de 0 à 100 : la barre va jusqu'à la valeur d'après, le trait
 * marque celle d'avant — on voit d'un coup d'œil de combien et dans quel sens
 * le scénario a déplacé le score.
 */
export function Gauge({ before, after, delta, height = "h-2" }: { before: number; after: number; delta: number; height?: string }) {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return (
    <div aria-hidden className="relative py-1">
      <div className={`w-full overflow-hidden rounded-full bg-surface-3 ${height}`}>
        <div className={`h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none ${deltaFill(delta)}`} style={{ width: `${Math.max(2, clamp(after))}%` }} />
      </div>
      <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-fg rtl:translate-x-1/2" style={{ insetInlineStart: `${clamp(before)}%` }} />
    </div>
  );
}
