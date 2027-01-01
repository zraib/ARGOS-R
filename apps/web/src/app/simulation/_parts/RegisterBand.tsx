"use client";

// ============================================================================
// IRIS — l'état du registre des scénarios, sur l'accueil de la section
//
// Une bande, cinq chiffres, un rail : ce que la station a joué, ce qui attend
// le modèle, ce qui attend sa conclusion, les leçons restées sans suite, et
// les régions où la vigilance monte sans qu'aucun scénario ait été joué. Un
// segment du rail ouvre le registre sur cet état (ADR 0100).
// ============================================================================

import Link from "next/link";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { regionsOf } from "@/lib/geo";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ConsoleBand } from "@/components/console";
import { useVigilance } from "@/components/anticipation/parts";
import { useWatch } from "@/components/anticipation/useWatch";
import { useScenarios } from "@/components/scenarios/useScenarios";
import { coverOf, openLessons, played, summarise, toCompute, toConclude } from "@/lib/scenarios";
import { HAZARDS, unreadHazards } from "@/lib/anticipation/vigilance";

/** La bande ne se montre qu'au compte à qui le registre s'ouvre (ADR 0069) : elle n'interroge pas le serveur pour les autres. */
export function RegisterBand() {
  const opens = useOpens();
  return opens(HREF.scenarios) ? <Band /> : null;
}

function Band() {
  const d = useModules().simu.scen;
  const { n } = useFormat();
  const v = useVigilance();
  const router = useRouter();
  const { scenarios, read } = useScenarios();
  const provinces = useArgos((s) => s.provinces);
  const { watch } = useWatch();

  const missing = useMemo(() => coverOf(scenarios, regionsOf(provinces), watch?.regions ?? []).flat().filter((c) => c.state === "missing").length, [scenarios, provinces, watch]);
  if (!read) return null;
  const blind = !watch || unreadHazards(watch.regions).length === HAZARDS.length;

  const sum = summarise(scenarios);
  const compute = toCompute(scenarios).length;
  const conclude = toConclude(scenarios).length;
  const open = openLessons(scenarios).length;

  return (
    <ConsoleBand
      eyebrow={d.register}
      caption={sum.total === 0 ? d.cycle_insight_none : missing > 0 ? tpl(d.cover_insight_missing, { n: n(missing) }) : watch ? v.calm(d.cover_insight_ok, watch.regions) : d.cover_no_watch}
      format={n}
      metrics={[
        { key: "played", label: d.m_played, value: n(scenarios.filter(played).length), sub: tpl(d.count, { n: n(sum.total - sum.archived), total: n(sum.total) }) },
        { key: "compute", label: d.todo_compute, value: n(compute), signal: compute > 0 ? "warn" : undefined },
        { key: "conclude", label: d.todo_conclude, value: n(conclude), signal: conclude > 0 ? "high" : undefined },
        { key: "open", label: d.todo_link, value: n(open), signal: open > 0 ? "info" : undefined },
        // Rien de lu : on ne sait pas quelles régions jouer, on ne dit pas « aucune ».
        { key: "missing", label: d.todo_missing, value: blind ? "—" : n(missing), signal: missing > 0 ? "crit" : undefined },
      ]}
      rail={[
        { key: "draft", label: d.status.draft, value: sum.draft, signal: "warn" },
        { key: "computed", label: d.status.computed, value: sum.computed, signal: "high" },
        { key: "used", label: d.status.used, value: sum.used, signal: "ok" },
      ]}
      railLabel={d.rail}
      onSegment={(key) => key && router.push(`${HREF.scenarios}?etat=${key}`)}
      actions={
        <Link href={HREF.scenarios} className="btn-secondaire min-h-10 text-sm max-lg:min-h-11">
          {d.open}
          <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="rtl:rotate-180" aria-hidden />
        </Link>
      }
    />
  );
}
