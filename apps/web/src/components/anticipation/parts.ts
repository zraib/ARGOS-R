// ============================================================================
// IRIS — ce que les écrans d'anticipation partagent sans rien dessiner
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { localeOf, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Signal } from "@/components/console/signal";
import { dayDate, HAZARDS, unreadHazards, type Gap, type HazardKind, type Level, type Peak, type RegionWatch } from "@/lib/anticipation/vigilance";

/** La vigilance dans l'échelle d'états de la plateforme. */
export const LEVEL_SIGNAL: Record<Level, Signal> = { 1: "ok", 2: "warn", 3: "high", 4: "crit" };
export const levelSignal = (l: Level | null): Signal => (l === null ? "idle" : LEVEL_SIGNAL[l]);

/** Une vigilance en marque pleine (colonne, pastille). Le jaune porte un contour : il se détache mal du blanc. */
export const LEVEL_FILL: Record<2 | 3 | 4, string> = { 2: "bg-vigi-2 ring-1 ring-inset ring-fg/30", 3: "bg-vigi-3", 4: "bg-vigi-4" };

/** Où se comble chaque manque : l'écran, et l'onglet où le geste se fait. */
export const GAP_NAV = {
  no_plan: { nav: "plans" },
  plan_ready: { nav: "plans" },
  no_ready_unit: { nav: "opsnet" },
  beds_tight: { nav: "hospitals" },
  no_shelter: { nav: "shelters" },
} as const satisfies Record<Gap["kind"], { nav: string }>;

export interface VigilanceWords {
  /** Un aléa ou un niveau au fil d'une phrase : sans majuscule. */
  low: (word: string) => string;
  hazard: (h: HazardKind) => string;
  level: (l: Level | null) => string;
  /** « 74 mm » ; `null` : la source n'a donné qu'un niveau. */
  value: (p: Pick<Peak, "measure" | "value" | "unit">) => string | null;
  /** « Auj. », puis « sam. 2 ». */
  day: (day: string, index: number) => string;
  /** « aujourd'hui », puis « samedi 2 janvier ». */
  dayLong: (day: string, today: string) => string;
  /** « Rien à signaler » n'est dit que de ce qui a été lu : sinon, la phrase nomme les aléas inconnus. */
  calm: (sentence: string, regions: readonly RegionWatch[]) => string;
}

/** Les mots de la vigilance, dans la langue de l'écran. */
export function useVigilance(): VigilanceWords {
  const v = useModules().veille;
  const lang = useArgos((s) => s.lang);
  const f = useFormat();
  return useMemo(
    () => ({
      low: (word) => word.toLocaleLowerCase(localeOf(lang)),
      hazard: (h) => v.hazard[h],
      level: (l) => (l === null ? v.unknown : v.level[l]),
      value: ({ measure, value, unit }) => {
        if (value === null) return null;
        const shape = measure === "discharge" ? (unit === "m3/s" ? v.value.flow : unit === "m" ? v.value.height : v.value.discharge) : v.value[measure];
        return tpl(shape, { v: f.n(value, { maximumFractionDigits: 1 }) });
      },
      day: (day, index) => (index === 0 ? v.today : f.weekday(dayDate(day))),
      dayLong: (day, today) => (day === today ? v.today_long : f.weekdayLong(dayDate(day))),
      calm: (sentence, regions) => {
        const unread = unreadHazards(regions);
        if (unread.length === HAZARDS.length) return v.unread_all;
        return unread.length === 0 ? sentence : `${sentence} ${tpl(v.unread_some, { list: unread.map((h) => v.hazard[h]).join(", ") })}`;
      },
    }),
    [v, lang, f],
  );
}
