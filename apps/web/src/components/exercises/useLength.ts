"use client";

import { exerciseMinutes, type ExerciseView } from "@/lib/exercises";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";

/** La durée d'un exercice, telle qu'elle se dit : « 45 min », « 2 h 05 ». */
export function useLength() {
  const x = useModules().exercice;
  const { n } = useFormat();
  return (e: ExerciseView): string => {
    const total = exerciseMinutes(e, Date.now());
    const h = Math.floor(total / 60);
    if (h === 0) return tpl(x.minutes, { m: n(total) });
    return tpl(x.hours, { h: n(h), m: n(total % 60, { minimumIntegerDigits: 2 }) });
  };
}
