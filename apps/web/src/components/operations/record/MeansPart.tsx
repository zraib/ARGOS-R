"use client";

// ============================================================================
// IRIS — les moyens d'une opération (ADR 0090)
//
// Qui conduit, ce qui est engagé et sous quel ordre, ce que les plans prévoient
// et ce que la région offre encore ; puis ce que les civils en voient.
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { OperationWorks } from "@/components/bons/OperationWorks";
import { DispositifPanel } from "@/components/command/DispositifPanel";
import { RegionMeansPanel } from "@/components/command/RegionMeansPanel";
import { UnitChainLine } from "@/components/command/UnitChainLine";
import { SideMark } from "@/components/console";
import { CivilSharing } from "@/components/incidents/CivilSharing";
import { OperationPlans } from "@/components/plans/OperationPlans";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-client/openapi";
import { mayEmploy, unitChains } from "@/lib/command";
import { occBarClass } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS } from "@/lib/icons";
import { HREF, dispatchHref } from "@/lib/nav";
import { mayShareMeans, sideOfHospital, sideOfShelter, sideOfUnit, type Side } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident, Mission } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { useOpens } from "@/lib/useNavContext";
import { useCan } from "@/lib/usePermissions";

type Dash = components["schemas"]["IncidentDashboard"];

/**
 * L'état d'un ordre se lit à sa teinte autant qu'à son libellé : ambre tant
 * qu'une réponse est attendue, bleu quand elle est en main ou en cours, rouge
 * si elle est refusée, neutre une fois close.
 */
const STATE_TONE: Record<string, Tone> = { issued: "amber", accepted: "blue", in_progress: "blue", declined: "red", completed: "gray", cancelled: "gray" };

/** Rangée d'une liste de panneau : même gabarit pour unités, hôpitaux, abris, ordres. */
const ROW = "rounded-lg bg-surface-2 px-3 py-2";
const SUBHEAD = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3";

export function MeansPart({ dash, stored }: { dash: Dash; stored?: Incident }) {
  const t = useDict();
  const m = useModules();
  const d = m.operations.incident;
  const f = useFormat();
  const n = f.n;
  const opens = useOpens();
  const role = useArgos((s) => s.role);
  const mayShare = mayShareMeans(role, useCan("unit_assignments:create"));
  const civil = useAccountSide() === "civil";
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const openCommand = useArgos((s) => s.openCommand);
  const commandOpen = useArgos((s) => s.commandWindow !== null);
  const engagements = useArgos((s) => s.engagements);
  const i = dash.incident;

  // La chaîne de chaque unité : l'ordre d'affectation, puis la tâche du PC tactique.
  // Relue avec les missions du poste, que le temps réel tient à jour.
  const [missions, setMissions] = useState<Mission[]>([]);
  useEffect(() => {
    if (commandOpen) return;
    let alive = true;
    void api
      .getMissions(i.id)
      .then((r) => alive && setMissions(r.data?.missions ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [i.id, engagements, commandOpen]);
  const chains = useMemo(() => unitChains(missions), [missions]);

  const stateLabel: Record<string, string> = {
    issued: t.ms_state_issued,
    accepted: t.ms_state_accepted,
    in_progress: t.ms_state_progress,
    declined: t.ms_state_declined,
    completed: t.ms_state_completed,
    cancelled: t.ms_state_cancelled,
  };
  // Les abris rattachés (ADR 0036) : où vont les sinistrés de l'opération.
  const abris = dash.engagement.shelters ?? [];
  // L'agrégat ne dit pas le côté d'un moyen : il se lit sur sa fiche, quand ce compte la lit.
  const mark = (side: Side | undefined) => (side ? <SideMark side={side} size="xs" /> : null);
  const unitSide = (uid: string) => { const u = units.find((x) => x.id === uid); return u && sideOfUnit(u); };
  const hospSide = (hid: string) => { const h = hospitals.find((x) => x.id === hid); return h && sideOfHospital(h); };
  const shelterSide = (sid: string) => { const a = shelters.find((x) => x.id === sid); return a && sideOfShelter(a); };
  const noMeans = dash.engagement.units.length + dash.engagement.hospitals.length + abris.length === 0;

  return (
    <div className="flex flex-col gap-4">
      {stored && <DispositifPanel incident={stored} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* --- moyens engagés ------------------------------------------- */}
        <Panel
          title={t.idash_engagement}
          actions={
            <ScreenLink href={dispatchHref(i.id)} className="btn-secondaire cible-tactile whitespace-nowrap text-sm">
              <Icon path={NAV_ICONS.dispatch} size={14} />
              {m.journal.links.dispatch}
            </ScreenLink>
          }
          subtitle={tpl(civil ? d.vehicles_seen : d.vehicles, { amb: n(dash.engagement.ambulances), heli: n(dash.engagement.helicopteres) })}
        >
          {civil && <p className="mb-3 text-xs leading-snug text-fg-2">{m.moyens.civil_view}</p>}
          {noMeans ? (
            <EmptyState label={opens(HREF.dispatch) ? tpl(civil ? d.means_none_civil : d.means_none, { screen: t.nav_dispatch }) : civil ? d.means_none_read_civil : d.means_none_read} />
          ) : (
            <div className="flex flex-col gap-4">
              {dash.engagement.units.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{t.idash_units}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {dash.engagement.units.map((u) => (
                      <li key={u.id} className={`${ROW} flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5`}>
                        <span className="flex min-w-0 items-center gap-2">
                          <span dir="auto" className="min-w-0 truncate text-sm font-medium text-fg">{u.nom}</span>
                          {mark(unitSide(u.id))}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-fg-2">
                          {tpl(d.unit_line, { eff: n(u.eff), pct: f.pct(u.readiness) })}
                        </span>
                        <UnitChainLine chain={chains.get(u.id)} unitName={u.nom} onEmploy={i.st !== "closed" && mayEmploy(role) ? () => openCommand({ kind: "employ", incidentId: i.id, unitId: u.id }) : undefined} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {dash.engagement.hospitals.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{t.idash_hospitals}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {dash.engagement.hospitals.map((h) => (
                      <li key={h.id} className={ROW}>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                          <span className="flex min-w-0 items-center gap-2">
                            <span dir="auto" className="min-w-0 truncate text-sm font-medium text-fg">{h.nom}</span>
                            {mark(hospSide(h.id))}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-fg-2">
                            {/* Sans déclaration de l'établissement : ni lits libres ni saturation. */}
                            {h.libres === null ? t.hosp_not_reported : tpl(d.beds_free, { n: n(h.libres) })}
                            {/* Les lits réservés par une EVASAN acceptée ne sont
                                pas libres : les taire ferait viser deux
                                transferts sur le même lit. */}
                            {h.reserved > 0 && <span className="text-fg-3"> · {tpl(d.beds_reserved, { n: n(h.reserved) })}</span>}
                          </span>
                        </div>
                        {h.saturation !== null && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <ProgressBar value={h.saturation} fill={occBarClass(h.saturation)} />
                            <span className="shrink-0 text-[11px] tabular-nums text-fg-3">
                              <span className="sr-only">{t.idash_saturation} </span>
                              {f.pct(Math.round(h.saturation))}
                            </span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {abris.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{d.shelters}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {abris.map((a) => {
                      const taux = a.capacity > 0 ? Math.min(100, Math.round((100 * a.occupants) / a.capacity)) : 0;
                      return (
                        <li key={a.id} className={ROW}>
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                            <ScreenLink text="min-w-0 truncate text-sm font-medium text-fg" href={`${HREF.shelters}?abri=${encodeURIComponent(a.id)}`} dir="auto" className="min-w-0 truncate text-sm font-medium text-fg underline-offset-2 hover:underline">
                              {a.nom} <span className="font-normal text-fg-3">· {a.ville}</span>
                            </ScreenLink>
                            {mark(shelterSide(a.id))}
                            <span className="ms-auto shrink-0 text-xs tabular-nums text-fg-2">{tpl(d.shelter_line, { occ: n(a.occupants), cap: n(a.capacity) })}</span>
                          </div>
                          {a.capacity > 0 && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <ProgressBar value={taux} fill={occBarClass(taux)} />
                              <span className="shrink-0 text-[11px] tabular-nums text-fg-3">{f.pct(taux)}</span>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}
        </Panel>

        {/* --- ordres donnés, et travaux ----------------------------- */}
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            title={t.idash_orders}
            actions={dash.missions.total > 0 ? <Pill tone={dash.missions.open > 0 ? "amber" : "gray"} label={tpl(d.orders_open, { n: n(dash.missions.open) })} /> : undefined}
          >
            {dash.missions.latest.length === 0 ? (
              <EmptyState label={civil ? d.orders_none_civil : t.idash_orders_none} />
            ) : (
              <ul className="flex flex-col gap-1.5">
                {dash.missions.latest.map((ms) => (
                  <li key={ms.id} className={`${ROW} flex items-center justify-between gap-3`}>
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-fg-3">{ms.id}</div>
                      <div dir="auto" className="break-words text-sm text-fg [text-align:match-parent]">{ms.label}</div>
                    </div>
                    <Pill tone={STATE_TONE[ms.state] ?? "gray"} label={stateLabel[ms.state] ?? ms.state} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <OperationWorks incident={i} />
        </div>
      </div>
      {stored && <OperationPlans incident={stored} />}
      {stored && <RegionMeansPanel incident={stored} />}
      {mayShare && stored && <CivilSharing incident={stored} />}
    </div>
  );
}
