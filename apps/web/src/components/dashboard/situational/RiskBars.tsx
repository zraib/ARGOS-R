"use client";

import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import type { NextRisk } from "@/lib/ai/situational/types";
import { saText } from "@/lib/ai/situational/text";
import { BADGE, NIV_KEY, NIV_TONE, TONE_CLS, TUILE } from "@/components/dashboard/situational/shared";
import { ProgressBar } from "@/components/ui/ProgressBar";

const HORIZONS = ["2h", "6h", "24h"] as const;
const HORIZON_KEY = { "2h": "h2", "6h": "h6", "24h": "h24" } as const;

/**
 * Risques imminents à 2 h, 6 h et 24 h. Une ligne par horizon, y compris quand
 * il n'y a rien à signaler : un horizon absent de la liste est une information,
 * il garde donc sa ligne plutôt que de disparaître.
 */
export function RiskBars({ risks }: { risks: NextRisk[] }) {
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const byHorizon = new Map(risks.map((r) => [r.horizon, r]));
  return (
    <ol className="flex flex-col gap-2">
      {HORIZONS.map((h) => {
        const r = byHorizon.get(h);
        const horizon = (
          <span className="flex h-8 w-14 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-xs font-semibold tabular-nums text-fg-2">
            {a.pred.horizon[HORIZON_KEY[h]]}
          </span>
        );
        if (!r) {
          return (
            <li key={h} className={`flex items-center gap-3 ${TUILE}`}>
              {horizon}
              <span className="text-[13px] text-fg-2">{m.situational.no_risk}</span>
            </li>
          );
        }
        const c = TONE_CLS[NIV_TONE[r.niveau]];
        return (
          <li key={h} className={`flex flex-col gap-2.5 ${TUILE}`}>
            <div className="flex w-full min-w-0 items-start gap-3">
              {horizon}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span dir="auto" className="break-words text-[13px] font-semibold leading-snug text-fg">{saText(r.type, a.pred.sa, fmt)}</span>
                <span dir="auto" className="break-words text-xs leading-snug text-fg-2">{saText(r.zone, a.pred.sa, fmt)}</span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className={`${BADGE} ${c.badge}`}>{m.situational[NIV_KEY[r.niveau]]}</span>
                <span className="text-[13px] font-semibold tabular-nums text-fg">{fmt.pct(r.probabilitePct)}</span>
              </div>
            </div>
            <ProgressBar value={r.probabilitePct} fill={c.fill} />
          </li>
        );
      })}
    </ol>
  );
}
