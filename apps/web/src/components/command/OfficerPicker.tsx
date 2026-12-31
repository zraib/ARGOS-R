"use client";

// ============================================================================
// IRIS — désigner les officiers d'un poste de commandement (ADR 0042)
//
// Une ligne par fonction. L'opération que sert déjà un officier est écrite DANS
// l'option, puis sous la ligne une fois choisi : le désigner ici le retire de
// celle-là, et c'est le dernier moment où l'on peut y renoncer.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import type { Role } from "@/lib/roles";
import { useModules } from "@/lib/store";
import type { DeployableAccount } from "@/lib/types";

/** Les officiers que ce compte peut désigner ; `null` tant que la liste n'est pas lue. */
export function useOfficers(): DeployableAccount[] | null {
  const [officers, setOfficers] = useState<DeployableAccount[] | null>(null);
  useEffect(() => {
    let alive = true;
    void api
      .getDeployablePosts()
      .then((r) => alive && setOfficers(r.data ?? []))
      .catch(() => alive && setOfficers([]));
    return () => {
      alive = false;
    };
  }, []);
  return officers;
}

/** Les officiers choisis, par fonction (`chef`, `operations`…). */
export type Team = Record<string, string>;

/** L'équipe telle que le serveur l'attend : les fonctions laissées vides n'y figurent pas. */
export function teamBody(team: Team): { chef: string } & Partial<Record<"planification" | "operations" | "logistique" | "securite", string>> {
  return { chef: team.chef ?? "", ...Object.fromEntries(Object.entries(team).filter(([k, v]) => k !== "chef" && v)) };
}

export function OfficerPicker({
  seats,
  team,
  onChange,
  officers,
  incidentId,
  taken = [],
}: {
  seats: readonly { key: string; role: Role }[];
  team: Team;
  onChange: (t: Team) => void;
  officers: DeployableAccount[] | null;
  incidentId: string;
  /** Déjà choisis ailleurs dans la fenêtre : un officier ne tient qu'une fonction. */
  taken?: readonly string[];
}) {
  const m = useModules();
  const o = m.dispositif.officer;
  const prefix = useId();
  const cells = m.organisation.cells as Record<string, string>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {seats.map((seat) => {
        const id = `${prefix}-${seat.key}`;
        const value = team[seat.key] ?? "";
        const elsewhere = new Set([...taken, ...Object.entries(team).filter(([k]) => k !== seat.key).map(([, v]) => v)].filter(Boolean));
        const candidates = (officers ?? []).filter((c) => c.roles.includes(seat.role) && !elsewhere.has(c.matricule));
        const chosen = candidates.find((c) => c.matricule === value);
        const leaves = chosen?.currentIncidentId && chosen.currentIncidentId !== incidentId ? chosen.currentIncidentId : null;
        return (
          <div key={seat.key} className={seat.key === "chef" ? "sm:col-span-2" : ""}>
            <label htmlFor={id} className={COMPOSE_LABEL}>
              {cells[seat.role] ?? m.roles[seat.role]}
              {seat.key === "chef" && <span className="ms-1.5 font-normal text-fg-3">{o.chief}</span>}
            </label>
            <select id={id} className={COMPOSE_INPUT} value={value} disabled={officers === null || candidates.length === 0} onChange={(e) => onChange({ ...team, [seat.key]: e.target.value })}>
              <option value="">{officers !== null && candidates.length === 0 ? o.none : o.choose}</option>
              {candidates.map((c) => (
                <option key={c.matricule} value={c.matricule}>
                  {`${c.nom} · ${c.currentIncidentId && c.currentIncidentId !== incidentId ? tpl(o.busy, { id: c.currentIncidentId }) : o.free}`}
                </option>
              ))}
            </select>
            {chosen && leaves && (
              <p className="mt-1 flex items-start gap-1.5 text-xs leading-snug text-amber-800 dark:text-amber-400">
                <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
                {tpl(o.busy_warn, { name: chosen.nom, id: leaves })}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
