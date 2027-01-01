// ============================================================================
// IRIS — qui est prévenu quand un plan se déclenche
// ============================================================================

import { AccountPlansEvents } from "@/modules/plans/infrastructure/adapters";
import type { PlanCall } from "@/modules/plans/ports/plans.ports";

const comptes = [
  { matricule: "c.un", roles: ["coia"] },
  { matricule: "w.marrakech", roles: ["wali"], region: "Marrakech-Safi" },
  { matricule: "w.fes", roles: ["wali"], region: "Fès-Meknès" },
  { matricule: "sec.sur", roles: ["pct_securite", "pct_operations"], on: "INC-1" },
  { matricule: "sec.ailleurs", roles: ["pct_securite"], on: "INC-2" },
];
const call: PlanCall = {
  step: "triggered", planId: "PL-001", name: "Plan Inondation", regions: ["Marrakech-Safi"], incidentId: "INC-1", by: "C.UN", byName: "Gén. Un",
  tasks: [{ owner: "coia", count: 1 }, { owner: "wali", count: 2 }, { owner: "pct_securite", count: 1 }, { owner: "pct_operations", count: 1 }],
};

function notified(over: Partial<PlanCall> = {}) {
  const pushed: [string[], unknown][] = [];
  const users = {
    listByRole: (role: string) => comptes.filter((c) => c.roles.includes(role)),
    listByRegion: (region: string, roles: string[]) => comptes.filter((c) => c.region === region && c.roles.some((r) => roles.includes(r))),
    listDeployedOn: (id: string) => comptes.filter((c) => c.on === id),
  };
  const events = new AccountPlansEvents(
    { findIncident: (id: string) => ({ id, region: "Marrakech-Safi" }) } as never,
    users as never,
    { push: (to: string[], notice: unknown) => void pushed.push([to, notice]) } as never,
  );
  events.called({ ...call, ...over });
  return Object.fromEntries(pushed.flatMap(([to, n]) => to.map((m) => [m, (n as { tasks: number }).tasks])));
}

describe("Plans — les alertes d'un déclenchement", () => {
  it("prévient la fonction de la région, et celles du PC sur l'opération ; celui qui déclenche se sait déjà prévenu", () => {
    expect(notified()).toEqual({ "w.marrakech": 2, "sec.sur": 2 });
  });

  it("à titre préventif, chaque PC est prévenu ; un plan national prévient chaque région", () => {
    expect(notified({ incidentId: undefined, regions: [] })).toEqual({ "w.marrakech": 2, "w.fes": 2, "sec.sur": 2, "sec.ailleurs": 1 });
  });
});
