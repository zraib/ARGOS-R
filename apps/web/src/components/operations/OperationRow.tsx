"use client";

// ============================================================================
// IRIS — une opération dans la liste de l'accueil (ADR 0089)
//
// Dans l'ordre d'une prise de poste : quoi et à quel point, où et depuis quand,
// le bilan, l'étape où elle en est, et ce qu'elle attend. Toute la ligne ouvre
// la fiche ; le geste attendu et la carte restent à part.
// ============================================================================

import Link from "next/link";
import { useEffect, useRef } from "react";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { ageLabel, tollFigures } from "@/components/incidents/incidentView";
import { NextAction, NextLine } from "@/components/operations/NextAction";
import { StageLine } from "@/components/operations/StageBar";
import type { OperationState } from "@/components/operations/useOperation";
import { Badge } from "@/components/ui/Badge";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { formatIncidentTime, formatIncidentWhen, getIncidentDate } from "@/lib/derive";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { hazardLabel, sevBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { tollOf } from "@/lib/casualties";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";

export function OperationRow({ state, now, on, onShow }: { state: OperationState; now: number; on: boolean; onShow?: () => void }) {
  const t = useDict();
  const m = useModules();
  const p = m.pilotage;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const { incident: i, units } = state;
  const unitsSaid = state.unseen ? p.list.units_unseen : tpl(state.civil ? p.list.units_seen : p.list.units, { n: f.n(units.total), site: f.n(units.onSite) });
  const ref = useRef<HTMLLIElement>(null);
  // Choisie sur la carte : sa ligne vient sous les yeux, sans bouger la page.
  useEffect(() => {
    const row = ref.current;
    const list = row?.closest<HTMLElement>("[data-liste]");
    if (!on || !row || !list || list.scrollHeight <= list.clientHeight) return;
    const [a, b] = [row.getBoundingClientRect(), list.getBoundingClientRect()];
    if (a.top < b.top || a.bottom > b.bottom) list.scrollBy({ top: a.top - b.top - 8, behavior: "smooth" });
  }, [on]);

  const critical = i.sev === "high";
  const sev = sevBadge(i.sev, t);
  const at = getIncidentDate(i);
  const figures = i.casualties ? tollFigures(i.type, tollOf(i.type, i.casualties), m.wizard).filter((x) => x.value > 0) : [];
  return (
    <li ref={ref} className={`group relative flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-surface-2 ${on ? "bg-sec/[0.07]" : ""}`}>
      {(critical || on) && <span aria-hidden className={`absolute inset-y-0 start-0 w-[3px] ${on ? "bg-sec" : "bg-danger-500"}`} />}
      <div className="flex items-start gap-3">
        <span aria-hidden className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${critical ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}>
          <Icon path={typeIcon(i.type, incidentTypes)} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 dir="auto" className="text-sm font-semibold leading-5 text-fg [text-align:match-parent]">
            {/* Le lien couvre la ligne entière ; les boutons passent par-dessus. */}
            <Link href={incidentHref(i.id)} prefetch={false} className="after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:underline-offset-2">
              {i.titre}
            </Link>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-fg-2">
            <span className="font-mono text-[11px] text-fg-3">{i.id}</span>
            <span aria-hidden className="text-fg-3">·</span>
            <span>{typeLabel(i.type, incidentTypes, lang)}</span>
            <span aria-hidden className="text-fg-3">·</span>
            <span dir="auto">{i.region}</span>
            <span aria-hidden className="text-fg-3">·</span>
            <time dateTime={at?.toISOString()} title={tpl(m.operations.age.declared, { date: formatIncidentTime(i) })} className="tabular-nums">
              {ageLabel(at, now, m.operations.age) ?? formatIncidentWhen(i)}
            </time>
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5">
          {i.nrbc && <HazardIcon kind={FAMILY_PICTOGRAM[i.nrbc.family]} size={18} label={hazardLabel(FAMILY_PICTOGRAM[i.nrbc.family], t)} />}
          <Badge type={sev.type} label={sev.label} />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 ps-12 max-sm:ps-0">
        <StageLine marks={state.marks} stage={state.stage} />
        <span title={unitsSaid} className={`flex items-center gap-1 text-xs tabular-nums ${units.total === 0 ? "text-fg-3" : "text-fg-2"}`}>
          <Icon path={NAV_ICONS.units} size={13} className="text-fg-3" />
          <span aria-hidden>{state.unseen ? "—" : units.onSite > 0 ? `${f.n(units.onSite)} / ${f.n(units.total)}` : f.n(units.total)}</span>
          <span className="sr-only">{unitsSaid}</span>
        </span>
        {figures.length > 0 && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-2">
            {figures.map((x) => (
              <span key={x.key}>
                {x.label} <span className={`font-semibold tabular-nums ${x.key === "dead" ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{f.n(x.value)}</span>
              </span>
            ))}
          </span>
        )}
        <MilitaryLosses losses={i.militaryLosses} dense />
        {i.nature === "mission" && <Pill tone="blue" size="sm" label={m.dispositif.panel.mission} />}
      </div>

      <div className="flex items-center gap-2 ps-12 max-sm:flex-wrap max-sm:ps-0">
        <span className="flex min-w-0 flex-1 items-start gap-1.5 max-sm:basis-full">
          {state.next && state.next.key !== "conduct" && <span aria-hidden className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${state.mine ? "bg-amber-500" : "bg-line-strong"}`} />}
          <NextLine state={state} />
        </span>
        <NextAction state={state} />
        {onShow && (
          <button type="button" onClick={onShow} title={p.list.show} aria-label={tpl(p.list.show_named, { name: i.titre })} aria-pressed={on} className={`cible-tactile relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-surface-3 hover:text-fg max-lg:hidden ${on ? "text-sec" : "text-fg-3"}`}>
            <Icon path={UI_ICONS.target} size={16} />
          </button>
        )}
      </div>
    </li>
  );
}
