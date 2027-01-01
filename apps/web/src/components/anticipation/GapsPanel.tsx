"use client";

// ============================================================================
// IRIS — « À traiter » : ce qui manque aux régions menacées
//
// Une ligne par manque, du plus urgent au moins urgent : ce qui manque, où,
// pour quel aléa et quel jour. Un clic mène à l'écran où l'on y remédie. Une
// liste vide dit pourquoi : rien n'est menacé, ou rien ne manque.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HAZARD_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF, planGapHref, planHref } from "@/lib/nav";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { SPAN } from "@/components/dashboards/DashPanel";
import { GAP_NAV, LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { ACT_LEVEL, regionsFrom, type Gap, type Level, type RegionWatch } from "@/lib/anticipation/vigilance";

const SHOWN = 9;

/** Où se comble un manque : la fiche du plan à déclencher, le plan à écrire, ou l'écran de la capacité. */
const hrefOf = (x: Gap): string =>
  x.kind === "no_plan" ? planGapHref(x.hazard, x.region) : x.kind === "plan_ready" && x.plan ? planHref(x.plan.id) : HREF[GAP_NAV[x.kind].nav];

export function GapsPanel({ gaps, regions, today, className = SPAN.small }: { gaps: readonly Gap[]; regions: readonly RegionWatch[]; today: string; className?: string }) {
  const g = useModules().veille.gaps;
  const w = useVigilance();
  const { n } = useFormat();
  const [all, setAll] = useState(false);

  return (
    <div id="a-traiter" className={`scroll-mt-4 ${className} [&>*]:h-full`}>
      <Panel title={g.title} flush>
        {gaps.length === 0 ? (
          <p className="p-4 text-[13px] leading-snug text-fg-2">{w.calm(regionsFrom(regions, ACT_LEVEL).length > 0 ? g.none : g.calm, regions)}</p>
        ) : (
          <>
            <ul className="divide-y divide-line/70">
              {(all ? gaps : gaps.slice(0, SHOWN)).map((x) => {
                const level = x.level as Level;
                const cls = "flex min-h-[44px] items-start gap-2.5 px-4 py-2.5";
                return (
                  <li key={`${x.kind}-${x.region}-${x.hazard}`}>
                    <ScreenLink href={hrefOf(x)} className={`${cls} hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2`} text={cls}>
                      <Icon path={HAZARD_ICONS[x.hazard]} size={16} className={`mt-0.5 shrink-0 ${SIGNAL_TEXT[LEVEL_SIGNAL[level]]}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] leading-snug text-fg">{tpl(g.kind[x.kind], { plan: x.plan?.name ?? "", f: n(x.free ?? 0), t: n(x.total ?? 0) })}</span>
                        <span className="block text-xs leading-snug text-fg-3">
                          {tpl(g.where, { region: x.region, hazard: w.low(w.hazard(x.hazard)), level: w.low(w.level(level)), day: w.dayLong(x.date, today) })}
                        </span>
                      </span>
                      <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="mt-1 shrink-0 text-fg-3 rtl:rotate-180" />
                    </ScreenLink>
                  </li>
                );
              })}
            </ul>
            {gaps.length > SHOWN && (
              <div className="border-t border-line p-2">
                <button type="button" className="btn-discret w-full justify-center text-[13px] max-lg:min-h-[44px]" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                  {all ? g.fewer : tpl(g.all, { n: n(gaps.length) })}
                </button>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
