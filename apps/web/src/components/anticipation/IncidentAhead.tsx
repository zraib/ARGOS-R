"use client";

// ============================================================================
// IRIS — ce qui s'annonce au lieu d'une opération (ADR 0086)
//
// La vigilance de sa province, aléa par aléa : le niveau, le premier jour où il
// est atteint, la mesure, la semaine en sept carrés. Ce qui complique la nature
// même de l'opération passe d'abord et se dit en toutes lettres. Aucun score :
// ce sont les mêmes niveaux que la section Anticipation, où mène le lien.
// ============================================================================

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HAZARD_ICONS } from "@/lib/icons";
import { forecastHref } from "@/lib/nav";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { levelSignal, useVigilance } from "@/components/anticipation/parts";
import { useWatch } from "@/components/anticipation/useWatch";
import { WeekStrip } from "@/components/anticipation/WeekStrip";
import { aheadOf, worstOf, type Ahead } from "@/lib/anticipation/ahead";
import type { WatchView } from "@/lib/anticipation/vigilance";
import type { Incident } from "@/lib/types";

/** Le panneau de la fiche. Une opération close ou un compte qui ne lit pas la vigilance n'en a pas. */
export function IncidentAhead({ incident: i }: { incident: Incident }) {
  const v = useModules().veille;
  const o = v.ops;
  const { watch, status } = useWatch();
  const { ll, type } = i;
  const ahead = useMemo(() => watch && aheadOf({ ll, type }, watch), [watch, ll, type]);
  if (i.st === "closed" || status === "denied" || status === "idle" || (watch && !ahead)) return null;
  return (
    <Panel
      title={o.here}
      subtitle={ahead ? tpl(o.where, { province: ahead.province, region: ahead.region }) : undefined}
      actions={ahead ? <ScreenLink href={forecastHref(ahead.region)} className="btn-discret cible-tactile text-xs">{o.forecast}</ScreenLink> : undefined}
    >
      {ahead && watch ? <AheadList ahead={ahead} today={watch.days} /> : <p role="status" className="text-[13px] text-fg-3">{status === "error" ? v.error : v.loading}</p>}
    </Panel>
  );
}

function AheadList({ ahead, today }: { ahead: Ahead; today: WatchView["days"] }) {
  const v = useModules().veille;
  const o = v.ops;
  const w = useVigilance();
  if (ahead.hazards.length === 0) return <p className="text-[13px] leading-snug text-fg-2">{ahead.level === null ? o.here_unknown : o.here_calm}</p>;
  return (
    <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
      {ahead.hazards.map((h) => {
        const day = tpl(o.from, { day: w.dayLong(today[h.from], today[0]) });
        const value = h.peak ? w.value(h.peak) : null;
        return (
          <li key={h.hazard} className="flex min-w-0 items-start gap-2.5">
            <Icon path={HAZARD_ICONS[h.hazard]} size={18} className={`mt-0.5 shrink-0 ${SIGNAL_TEXT[levelSignal(h.level)]}`} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-[13px] font-medium text-fg">
                  {w.hazard(h.hazard)} <span className={`font-semibold ${SIGNAL_TEXT[levelSignal(h.level)]}`}>{w.low(w.level(h.level))}</span>
                </span>
                <WeekStrip days={h.days} />
              </span>
              <span className="block text-xs leading-snug text-fg-2">
                {value ? `${day} \u00b7 ${value}${h.peak?.site ? `, ${h.peak.site}` : ""}` : day}
              </span>
              {h.worsens && <span className="block text-xs font-medium leading-snug text-fg">{o.worsens}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** La même lecture en une case de tableau : l'aléa le plus grave et son premier jour. */
export function AheadCell({ ahead, days }: { ahead: Ahead | null; days: readonly string[] }) {
  const o = useModules().veille.ops;
  const w = useVigilance();
  const top = ahead && worstOf(ahead);
  if (!ahead || ahead.level === null) return <span className="text-xs text-fg-3">{o.unknown}</span>;
  if (!top) return <span className="text-xs text-fg-3">{o.nothing}</span>;
  return (
    <span className="flex items-start gap-1.5">
      <Icon path={HAZARD_ICONS[top.hazard]} size={15} className={`mt-px shrink-0 ${SIGNAL_TEXT[levelSignal(top.level)]}`} />
      <span className="min-w-0 text-xs leading-snug text-fg-2">
        <span className="block font-medium text-fg">
          {w.hazard(top.hazard)} <span className={SIGNAL_TEXT[levelSignal(top.level)]}>{w.low(w.level(top.level))}</span>
        </span>
        <span className="block">{w.day(days[top.from], top.from)}</span>
        {top.worsens && <span className="block">{o.worsens_short}</span>}
      </span>
    </span>
  );
}
