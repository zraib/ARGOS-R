"use client";

import { CareChainPanel } from "@/components/care-chain/CareChainPanel";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { tollFigures } from "@/components/incidents/incidentView";
import { TollButton } from "@/components/incidents/victims/TollButton";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { tollOf } from "@/lib/casualties";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Le bilan, puis le chemin des victimes, du terrain au lit ; le tri et la recherche des proches sont à un geste, sur cette opération. */
export function VictimsPart({ incident: i, mayOpenToll, onToll }: { incident: Incident; mayOpenToll: boolean; onToll: () => void }) {
  const m = useModules();
  const j = m.journal;
  const { n } = useFormat();
  const here = `?incident=${encodeURIComponent(i.id)}`;
  const link = "btn-secondaire cible-tactile whitespace-nowrap text-sm";
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={j.victims_title}
        actions={
          <>
            <ScreenLink href={`${HREF.triage}${here}`} className={link}>
              <Icon path={NAV_ICONS.triage} size={14} />
              {j.links.triage}
            </ScreenLink>
            <ScreenLink href={`${HREF.relatives}${here}`} className={link}>
              <Icon path={UI_ICONS.heart} size={14} />
              {j.links.relatives}
            </ScreenLink>
            {mayOpenToll && <TollButton onClick={onToll} className="btn-primaire cible-tactile whitespace-nowrap text-sm" />}
          </>
        }
      >
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {tollFigures(i.type, tollOf(i.type, i.casualties), m.wizard).map((x) => (
              <div key={x.label} className="flex flex-col-reverse">
                <dt className="text-xs text-fg-2">{x.label}</dt>
                <dd className="text-2xl font-semibold leading-tight tabular-nums text-fg">{n(x.value)}</dd>
              </div>
            ))}
          </dl>
          {/* À part du bilan, et seulement pour un compte militaire (ADR 0050). */}
          <MilitaryLosses losses={i.militaryLosses} />
        </div>
      </Panel>
      <CareChainPanel incidentId={i.id} />
    </div>
  );
}
