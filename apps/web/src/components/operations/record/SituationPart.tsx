"use client";

// ============================================================================
// IRIS — la situation d'une opération (ADR 0090)
//
// Ce qu'il faut savoir en prenant son poste : les chiffres, ce que le PC qui
// conduit en dit, ce qui vient d'être inscrit, ce que le temps annonce. Un
// chiffre ouvre la partie de la fiche qui l'explique.
// ============================================================================

import { useState } from "react";
import { SubIncidentCard } from "@/app/operations/incidents/_parts/SubIncidentCard";
import { SubIncidentWindow } from "@/app/operations/incidents/_parts/SubIncidentWindow";
import { IncidentAhead } from "@/components/anticipation/IncidentAhead";
import { RecentLines } from "@/components/journal/RecentLines";
import { IncidentPoints } from "@/components/points/IncidentPoints";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { StatTile } from "@/components/ui/StatTile";
import type { components } from "@/lib/api-client/openapi";
import { primaryKey } from "@/lib/casualties";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useDict, useModules } from "@/lib/store";
import type { Incident, SubIncident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { useCan } from "@/lib/usePermissions";
import type { OperationState } from "@/components/operations/useOperation";
import { StageCard } from "./StageCard";
import type { RecordView } from "./views";

type Dash = components["schemas"]["IncidentDashboard"];

export function SituationPart({ dash, stored, state, go }: { dash: Dash; stored?: Incident; state: OperationState | null; go: (view: RecordView) => void }) {
  const t = useDict();
  const m = useModules();
  const { n } = useFormat();
  const i = dash.incident;
  const civil = useAccountSide() === "civil";
  const mayAddSub = useCan("subincidents:create");
  /** La fenêtre d'un sous-incident : à ajouter, ou à corriger (`sub`). */
  const [subFor, setSubFor] = useState<{ sub?: SubIncident; remove?: boolean } | null>(null);
  // Blessés, infectés ou contaminés : le chiffre central de ce type d'incident.
  const centrale = primaryKey(i.type);
  const open = (view: RecordView) => ({ type: "button" as const, onClick: () => go(view), className: "text-start transition-shadow hover:shadow-raised focus-visible:outline-offset-2 rounded-2xl" });

  return (
    <div className="flex flex-col gap-4">
      {state && <StageCard state={state} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <button {...open("victimes")}><StatTile label={t.wz_dead} value={n(dash.casualties.dead)} icon={UI_ICONS.alert} tint="danger" /></button>
        {/* Le chiffre central suit la nature de l'incident ; les blessés d'un incident chimique s'ajoutent en complément. */}
        <button {...open("victimes")}>
          <StatTile
            label={m.wizard[centrale]}
            value={n(dash.casualties[centrale])}
            icon={UI_ICONS.hospitals}
            tint="amber"
            sub={centrale !== "injured" && dash.casualties.injured > 0 ? labelValue(t, t.wz_injured, n(dash.casualties.injured)) : undefined}
          />
        </button>
        <button {...open("victimes")}><StatTile label={t.wz_missing} value={n(dash.casualties.missing)} icon={UI_ICONS.users} tint="gray" /></button>
        <button {...open("moyens")}><StatTile label={t.det_personnel} value={n(dash.engagement.personnel)} icon={UI_ICONS.shield} tint="blue" sub={civil ? m.journal.visible : undefined} /></button>
        {/* La cinquième tuile finit sa rangée tant que la grille n'a pas cinq colonnes. */}
        <div className="col-span-2 grid xl:col-span-1">
          <button {...open("moyens")}><StatTile label={t.idash_orders} value={n(dash.missions.total)} icon={UI_ICONS.send} tint="gray" sub={civil ? m.journal.visible : tpl(m.operations.incident.orders_open, { n: n(dash.missions.open) })} /></button>
        </div>
      </div>

      <IncidentPoints incidentId={i.id} />

      <div className={`grid gap-4 ${i.desc ? "lg:grid-cols-2" : ""}`}>
        {i.desc && (
          <Panel title={t.idash_situation}>
            <p dir="auto" className="max-w-[90ch] whitespace-pre-line text-sm leading-relaxed text-fg [text-align:match-parent]">{i.desc}</p>
          </Panel>
        )}
        <RecentLines incident={i} feed={dash.timeline} onAll={() => go("journal")} />
      </div>

      {stored && <IncidentAhead incident={stored} />}

      {stored && (dash.subIncidents.length > 0 || (mayAddSub && i.st !== "closed")) && (
        <Panel
          title={t.si_title}
          actions={
            mayAddSub && i.st !== "closed" ? (
              <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setSubFor({})}>
                <Icon path={UI_ICONS.plus} size={14} />
                {t.si_add}
              </button>
            ) : undefined
          }
        >
          {dash.subIncidents.length === 0 ? (
            <EmptyState label={t.si_none} />
          ) : (
            <ul className="grid gap-1.5 md:grid-cols-2">
              {dash.subIncidents.map((sub) => (
                <li key={sub.id}>
                  <SubIncidentCard incident={stored} sub={sub} onEdit={(s) => setSubFor({ sub: s })} onRemove={(s) => setSubFor({ sub: s, remove: true })} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {subFor && stored && <SubIncidentWindow incident={stored} {...subFor} onClose={() => setSubFor(null)} />}
    </div>
  );
}
