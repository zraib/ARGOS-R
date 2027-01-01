import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { typeLabel } from "@/lib/helpers";
import { durationParts } from "@/lib/retex";

/** Les mots du retour d'expérience : une nature, une durée, un mois. */
export function useReviewWords() {
  const lang = useArgos((s) => s.lang);
  const types = useArgos((s) => s.incidentTypes);
  const a = useModules().anticipation.review;
  const { n } = useFormat();
  return useMemo(
    () => ({
      type: (id: string) => typeLabel(id, types, lang),
      lasts: (minutes: number) => {
        const d = durationParts(minutes);
        return tpl(a.lasts[d.unit], { n: n(d.n), m: String(d.m).padStart(2, "0") });
      },
    }),
    [lang, types, a, n],
  );
}
