// ============================================================================
// IRIS — les mots d'un plan, dans la langue de l'écran
// ============================================================================

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Role } from "@/lib/roles";
import type { Tone } from "@/components/ui/Pill";
import { delayParts, type Plan, type PlanHazard, type PlanStatus } from "@/lib/plans";

/** La teinte d'un état de plan. */
export const STATUS_TONE: Record<PlanStatus, Tone> = { active: "green", review: "amber", draft: "gray", expired: "red" };

export interface PlanWords {
  hazard: (h: PlanHazard) => string;
  /** « Séisme, Crue », ou « Plan de soutien » quand il ne vise aucun aléa. */
  hazards: (list: readonly PlanHazard[]) => string;
  /** « Marrakech-Safi, Haut Atlas », « Tout le pays », « À préciser ». */
  scope: (p: Pick<Plan, "national" | "regions" | "place">) => string;
  delay: (minutes: number) => string;
  role: (r: string) => string;
  status: (s: PlanStatus) => string;
}

export function usePlanWords(): PlanWords {
  const m = useModules();
  const { n } = useFormat();
  return useMemo(() => {
    const a = m.anticipation.plans;
    const hazard = (h: PlanHazard) => (h === "nrbc" || h === "epidemic" ? a.hazard[h] : m.veille.hazard[h]);
    return {
      hazard,
      hazards: (list) => (list.length > 0 ? list.map(hazard).join(a.list_sep) : a.support),
      scope: (p) => [p.national ? a.national : p.regions.length > 0 ? p.regions.join(a.list_sep) : a.scope_unset, p.place].filter(Boolean).join(" · "),
      delay: (minutes) => {
        const d = delayParts(minutes);
        return tpl(a.delay[d.unit], { n: n(d.n) });
      },
      role: (r) => m.roles[r as Role] ?? r,
      status: (s) => a.cycle.step[s],
    };
  }, [m, n]);
}
