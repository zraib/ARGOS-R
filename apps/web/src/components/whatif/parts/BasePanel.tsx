"use client";

import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { sevBadge, typeLabel } from "@/lib/helpers";
import { formatIncidentTime, getIncidentDate } from "@/lib/derive";
import type { Incident } from "@/lib/types";
import type { WhatIfBaseline, WhatIfContext } from "@/lib/ai/whatif/types";
import { fmtDuration } from "@/components/whatif/parts/shared";
import { BaselineStat } from "@/components/whatif/parts/BaselineStat";
import { StepTitle } from "@/components/whatif/parts/StepNav";

/** Bilan humain d'un incident : le parent et tous ses sous-incidents, sommés. */
export function casualtiesOf(incident: Incident): { dead: number; injured: number; missing: number } {
  let dead = incident.casualties?.dead ?? 0;
  let injured = incident.casualties?.injured ?? 0;
  let missing = incident.casualties?.missing ?? 0;
  for (const s of incident.subIncidents || []) {
    dead += s.casualties?.dead ?? 0;
    injured += s.casualties?.injured ?? 0;
    missing += s.casualties?.missing ?? 0;
  }
  return { dead, injured, missing };
}

/** Personnes affectées, quand l'incident les porte. */
export function affectedOf(incident: Incident): number {
  const i = incident as Incident & { affectedPeople?: number; affected?: number };
  return i.affectedPeople ?? i.affected ?? 0;
}

/** Étape 1 : l'incident réel d'où part le scénario, et ses mesures du moment. */
export function BasePanel({
  incident,
  ctx,
  baseline,
  onPick,
}: {
  incident: Incident;
  ctx: WhatIfContext;
  baseline: WhatIfBaseline;
  onPick: () => void;
}) {
  const t = useDict();
  const md = useModules();
  const w = md.whatif;
  const m = md.simu.whatif;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const sev = sevBadge(incident.sev, t);
  const c = casualtiesOf(incident);
  const victims = c.dead + c.injured + c.missing;

  return (
    <Panel
      title={<StepTitle n={1}>{m.step_base}</StepTitle>}
      subtitle={m.base_sub}
      actions={
        <button type="button" onClick={onPick} className="btn-secondaire px-3 py-1.5 text-[13px] max-lg:min-h-[44px]">
          <Icon path={UI_ICONS.shuffle} size={14} />
          {m.choose_incident}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 dir="auto" className="text-base font-semibold text-fg">
              {incident.titre}
            </h3>
            <Badge type={sev.type} label={sev.label} />
          </div>
          <p className="mt-1 text-[13px] text-fg-2">
            <span className="font-mono text-xs tabular-nums">{incident.id}</span>
            {" · "}
            {typeLabel(incident.type, incidentTypes, lang)}
            {incident.region && (
              <>
                {" · "}
                <bdi>{incident.region}</bdi>
              </>
            )}
            {getIncidentDate(incident) && (
              <>
                {" · "}
                {tpl(m.declared_at, { d: formatIncidentTime(incident) })}
              </>
            )}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          <BaselineStat label={w.m_risk} value={tpl(m.score, { n: f.n(Math.round(baseline.score)) })} />
          <BaselineStat
            label={w.m_victims}
            value={victims === 0 ? w.none_f : tpl(m.victims_total, { n: f.n(victims) })}
            sub={tpl(w.casualties_line, { d: c.dead, b: c.injured, m: c.missing })}
          />
          <BaselineStat label={w.m_affected} value={f.n(affectedOf(incident))} />
          <BaselineStat label={w.m_units} value={f.n(ctx.deployedUnits)} />
          <BaselineStat label={w.m_duration} value={fmtDuration(ctx.durationMin, m)} />
          <BaselineStat label={w.m_hosp60} value={f.n(ctx.nearbyHospitals)} />
          <BaselineStat label={w.m_hosp_sat} value={f.pct(Math.round(ctx.hospitalSatPct))} />
          <BaselineStat label={w.m_wind} value={tpl(m.val_kmh, { v: f.n(Math.round(ctx.windKmh)) })} />
          <BaselineStat label={w.m_rain24} value={tpl(m.val_mm, { v: f.n(Math.round(ctx.rain24Mm)) })} />
          <BaselineStat
            label={w.m_quake}
            value={
              ctx.seismicEffectiveMag > 0
                ? tpl(m.val_mag, { v: f.n(ctx.seismicEffectiveMag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
                : "—"
            }
          />
        </dl>
      </div>
    </Panel>
  );
}
