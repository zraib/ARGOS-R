"use client";

import { useMemo } from "react";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import type { TracingKind, TracingRule, TracingState, TracingView } from "@/lib/tracings";
import type { BadgeType } from "@/components/ui/Badge";

export const STATE_BADGE: Record<TracingState, BadgeType> = { planned: "on_hold", active: "active", lifted: "completed" };

/** Ce qu'on dit d'un tracé, partout pareil : sa consigne, sa mesure. */
export function useTracingWords() {
  const m = useModules();
  const f = useFormat();
  return useMemo(() => {
    const c = m.traces;
    const km = (v: number) => tpl(m.carte.val_km, { v: f.n(v, { maximumFractionDigits: v < 100 ? 1 : 0 }) });
    const area = (v: number) => tpl(c.val_km2, { v: f.n(v, { maximumFractionDigits: v < 1 ? 2 : v < 100 ? 1 : 0 }) });
    return {
      rule: (kind: TracingKind, rule: TracingRule) => (c.rules[kind] as Partial<Record<TracingRule, string>>)[rule] ?? rule,
      hint: (kind: TracingKind, rule: TracingRule) => (c.rule_hint[kind] as Partial<Record<TracingRule, string>>)[rule] ?? "",
      km,
      area,
      measure: (t: Pick<TracingView, "km" | "areaKm2">) => (t.km !== undefined ? km(t.km) : t.areaKm2 !== undefined ? area(t.areaKm2) : ""),
      names: (list: readonly Pick<TracingView, "name">[]) => list.map((t) => t.name).join(", "),
    };
  }, [m, f]);
}
