"use client";

// ============================================================================
// IRIS — les moyens de la Place d'Armes, à la disposition du PC FAR (ADR 0068)
//
// « Elle met ses unités, ses hôpitaux et son matériel à la disposition du PC
// FAR. » Rien à demander : un PC FAR qui conduit dans la région y puise. La
// fiche de l'opération montre donc ce que la région a, et ce qu'il en reste ;
// la Place d'Armes y lit la même chose, et peut affecter elle-même.
// ============================================================================

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EngageModal } from "@/app/operations/repartition/_parts/EngageModal";
import { useDuration } from "@/app/operations/repartition/_parts/MovementParts";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { drawsOnRegion, regionMeans, type RegionHospital, type RegionUnit } from "@/lib/command-board";
import { farActive, mayTakeFrom } from "@/lib/command";
import { hospitalHref } from "@/lib/hospitals";
import { dispoBadge } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { HREF, dispatchHref } from "@/lib/nav";
import { mayRead } from "@/lib/permissions";
import { needFromIncident, recommend, type Suggestion } from "@/lib/reco";
import { isRequested } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAssigner } from "@/lib/useAssigner";

const SUBHEAD = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";
const ROW = "rounded-lg bg-surface-2 px-3 py-2";
const NAME = "min-w-0 break-words text-sm font-medium leading-snug text-fg [text-align:match-parent]";

export function RegionMeansPanel({ incident }: { incident: Incident }) {
  const role = useArgos((s) => s.role);
  if (!drawsOnRegion(role) || !farActive(incident) || incident.st === "closed" || incident.archived) return null;
  return <RegionMeansBody incident={incident} />;
}

function RegionMeansBody({ incident }: { incident: Incident }) {
  const m = useModules();
  const d = m.dispositif.means;
  const c = m.conduite.dispatch;
  const t = useDict();
  const f = useFormat();
  const duree = useDuration();
  const role = useArgos((s) => s.role);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const means = useArgos((s) => s.meansDir);
  const loadMeans = useArgos((s) => s.loadMeans);
  const permissions = useArgos((s) => s.permissions);
  const engageUnit = useArgos((s) => s.engageUnit);
  const showToast = useArgos((s) => s.showToast);
  const { assigns } = useAssigner();
  const [chosen, setChosen] = useState<{ s: Suggestion; leaving: string[] } | null>(null);
  useEffect(() => {
    if (permissions !== null) void loadMeans();
  }, [permissions, loadMeans]);

  const has = useMemo(() => regionMeans(incident.region, { units, incidents, engagements, hospitals, fields, means }), [incident.region, units, incidents, engagements, hospitals, fields, means]);
  // Le même calcul que la répartition : le délai d'arrivée, et l'unité qui part.
  const ranked = useMemo(() => new Map(recommend(needFromIncident(incident), has.units.map((u) => u.unit)).map((s) => [s.unit.id, s])), [incident, has.units]);
  const free = has.units.filter((u) => u.free).length;
  const readUnits = mayRead(permissions, "teams:view");
  const readSites = mayRead(permissions, "hospinet:view");

  const engage = (s: Suggestion, reason: string) => {
    setChosen(null);
    void engageUnit(s.unit.id, incident.id, reason, s.etaMin).then((ok) => {
      if (ok) showToast(isRequested(s.unit) ? tpl(m.moyens.request.asked_toast, { unit: s.unit.nom, incident: incident.id }) : tpl(d.assigned, { unit: s.unit.nom }));
    });
  };

  const unitRow = ({ unit: u, serves, order, free: canGo, vehicles, items }: RegionUnit) => {
    const s = ranked.get(u.id);
    const badge = dispoBadge(u.dispo, t);
    const here = serves.includes(incident.id);
    const elsewhere = serves.filter((id) => id !== incident.id);
    // Prise à une autre opération, elle la quitte : seulement si ce compte tranche sur l'ordre qui la tient.
    const mayGo = !here && s && !s.excluded && assigns(u) && (order ? !!order.mission?.gestures.includes("take") : elsewhere.every((id) => mayTakeFrom(role, incidents.find((i) => i.id === id))));
    const asked = isRequested(u);
    const [word, named] = elsewhere.length > 0 ? [m.ordres.take, tpl(m.ordres.take_named, { unit: u.nom })]
      : asked ? [m.moyens.request.ask, tpl(m.moyens.request.ask_named, { nom: u.nom })]
      : [d.assign, tpl(d.assign_named, { unit: u.nom })];
    return (
      <li key={u.id} className={`${ROW} flex flex-wrap items-center gap-x-3 gap-y-2`}>
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {readUnits ? (
              <Link href={`${HREF.opsnet}?unite=${encodeURIComponent(u.id)}`} dir="auto" className={`${NAME} underline-offset-2 hover:underline`}>{u.nom}</Link>
            ) : (
              <span dir="auto" className={NAME}>{u.nom}</span>
            )}
            {here ? <Pill tone="green" size="sm" label={d.here} /> : elsewhere.length > 0 ? <Pill tone="blue" size="sm" label={tpl(d.elsewhere, { ids: elsewhere.join(", ") })} /> : <Badge type={badge.type} label={badge.label} />}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-fg-2">
            {/* Écartée par la répartition : on dit pourquoi, plutôt que de laisser chercher le bouton. */}
            {!here && s?.exclusion && <span>{s.exclusion === "undeclared" ? c.caps_undeclared : tpl(c.cap_required, { cap: c.caps[s.exclusion] })}</span>}
            {canGo && s && !s.excluded && <span>{tpl(d.eta, { eta: duree(s.etaMin) })}</span>}
            {vehicles && vehicles.total > 0 && <span>{tpl(d.vehicles, { n: f.n(vehicles.free), total: f.n(vehicles.total) })}</span>}
            {items && items.ready + items.low > 0 && (
              <span>
                {tpl(d.items, { n: f.n(items.ready) })}
                {items.low > 0 && <span className="text-amber-800 dark:text-amber-400"> · {tpl(d.items_low, { n: f.n(items.low) })}</span>}
              </span>
            )}
          </p>
        </div>
        {mayGo && (
          <button type="button" className="btn-secondaire cible-tactile shrink-0 whitespace-nowrap px-3 py-1.5 text-xs" aria-label={named} onClick={() => setChosen({ s, leaving: elsewhere })}>
            <Icon path={UI_ICONS.target} size={13} />
            {word}
          </button>
        )}
      </li>
    );
  };

  const siteRow = (h: RegionHospital) => (
    <li key={h.id} className={`${ROW} flex flex-wrap items-center justify-between gap-x-3 gap-y-1`}>
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        {readSites ? <Link href={hospitalHref(h.id)} dir="auto" className={`${NAME} underline-offset-2 hover:underline`}>{h.name}</Link> : <span dir="auto" className={NAME}>{h.name}</span>}
        {h.field && <Pill tone="gray" size="sm" label={d.field} />}
      </span>
      <span className="text-xs tabular-nums text-fg-2">{h.free === null ? d.unreported : tpl(d.beds_free, { n: f.n(h.free), total: f.n(h.beds) })}</span>
    </li>
  );

  return (
    <Panel
      title={d.title}
      subtitle={tpl(role === "place_arme" ? d.subtitle_mine : d.subtitle, { region: incident.region })}
      actions={
        role !== "place_arme" && mayRead(permissions, "dispatch:view") ? (
          <Link href={dispatchHref(incident.id)} className="btn-discret cible-tactile px-2 text-xs">{d.others}</Link>
        ) : undefined
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-2">
          <h3 className={`${SUBHEAD} flex flex-wrap justify-between gap-2`}>
            {d.units}
            {has.units.length > 0 && <span className="font-normal normal-case tracking-normal tabular-nums">{tpl(d.units_free, { n: f.n(free), total: f.n(has.units.length) })}</span>}
          </h3>
          {has.units.length === 0 ? <p className="text-sm text-fg-2">{d.units_none}</p> : <ul className="flex flex-col gap-1.5">{has.units.map(unitRow)}</ul>}
        </section>
        <section className="flex min-w-0 flex-col gap-2">
          <h3 className={SUBHEAD}>{d.hospitals}</h3>
          {has.hospitals.length === 0 ? <p className="text-sm text-fg-2">{d.hospitals_none}</p> : <ul className="flex flex-col gap-1.5">{has.hospitals.map(siteRow)}</ul>}
        </section>
      </div>
      {chosen && <EngageModal suggestion={chosen.s} leaving={chosen.leaving} incidentId={incident.id} defaultReason={d.default_reason} onClose={() => setChosen(null)} onEngage={(reason) => engage(chosen.s, reason)} />}
    </Panel>
  );
}
