"use client";

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import type { CriticalFactor } from "@/lib/ai/situational/types";
import { saFactorValue, saText } from "@/lib/ai/situational/text";
import { BADGE, IMPACT_TONE, TONE_CLS, TUILE } from "@/components/dashboard/situational/shared";
import { EmptyState } from "@/components/ui/EmptyState";

/** Nombre de crans allumés de l'échelle d'impact. */
const CRANS: Record<CriticalFactor["impact"], number> = { haut: 3, moyen: 2, faible: 1 };

/**
 * Facteurs critiques, du plus lourd au plus léger : rang, libellé (sur deux
 * lignes au besoin — un nom d'établissement ne se tronque pas), valeur, badge
 * d'impact et son échelle à trois crans.
 *
 * L'impact est ORDINAL (fort, moyen, faible) : il se montre par trois crans,
 * pas par une jauge en pourcentage qui laisserait croire à une mesure.
 *
 * Le libellé est une phrase du dictionnaire (moteur de règles) ou un texte
 * libre du modèle : `dir="auto"` le pose dans son propre sens d'écriture.
 */
export function FactorBars({ data }: { data: CriticalFactor[] }) {
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const sorted = useMemo(() => [...data].sort((x, y) => CRANS[y.impact] - CRANS[x.impact]), [data]);
  if (!sorted.length) return <EmptyState label={m.situational.no_factor} />;

  return (
    <ol className="flex w-full min-w-0 flex-col gap-2">
      {sorted.slice(0, 5).map((f, i) => {
        const c = TONE_CLS[IMPACT_TONE[f.impact]];
        const valeur = saFactorValue(f, fmt);
        return (
          <li key={f.id} className={`flex min-w-0 items-start gap-3 ${TUILE}`}>
            <span
              aria-hidden
              className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums ${c.chip}`}
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <span dir="auto" className="min-w-0 break-words text-[13px] font-semibold leading-snug text-fg">{saText(f.label, a.pred.sa, fmt)}</span>
                {valeur !== null && <bdi className="max-w-[50%] shrink-0 break-words text-end text-[13px] font-semibold tabular-nums text-fg">{valeur}</bdi>}
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <span className={`${BADGE} ${c.badge}`}>{a.pred.impact[f.impact]}</span>
                <span aria-hidden className="flex items-center gap-1">
                  {[1, 2, 3].map((n) => (
                    <span key={n} className={`h-1.5 w-5 rounded-full ${n <= CRANS[f.impact] ? c.fill : "bg-surface-3"}`} />
                  ))}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
