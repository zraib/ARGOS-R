"use client";

import { Icon } from "@/components/ui/Icon";
import type { Losses } from "@/lib/casualties";
import { UI_ICONS } from "@/lib/icons";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";

/**
 * Les pertes militaires, à côté du bilan et jamais dedans. Le serveur ne les
 * envoie qu'aux comptes militaires : sans elles, rien ne s'affiche, pas même
 * un zéro (réponse 70, ADR 0050).
 */
export function MilitaryLosses({ losses, dense = false, className = "" }: { losses: Losses | null | undefined; dense?: boolean; className?: string }) {
  const m = useModules();
  const f = useFormat();
  // Sur une carte de la mosaïque, trois zéros n'apprennent rien.
  if (!losses || (dense && losses.dead + losses.injured + losses.missing === 0)) return null;
  return (
    <div title={m.pertes.military.hint} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line-strong px-2.5 py-1.5 leading-tight ${dense ? "text-[11px]" : "text-xs"} ${className}`}>
      <div className="flex items-center gap-1.5 font-medium text-fg-2">
        <Icon path={UI_ICONS.shield} size={dense ? 11 : 13} className="text-sec" />
        {m.pertes.military.title}
      </div>
      <dl aria-label={m.pertes.military.title} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {(["dead", "injured", "missing"] as const).map((k) => (
          <div key={k} className="flex items-baseline gap-1">
            <dt className="text-fg-3">{m.wizard[k]}</dt>
            <dd className={`font-semibold tabular-nums ${losses[k] > 0 ? "text-fg" : "text-fg-3"}`}>{f.n(losses[k])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
