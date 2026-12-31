// ============================================================================
// IRIS — registre des plans de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Chaque
// plan porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce qui en
// reste, et garde les plans inscrits par les opérateurs. Le plan séisme est
// déclenché avec le plan ORSEC de démonstration (demo-orsec.ts).
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { Plan, PlanEvent, PlanStatus, PlansState } from "@/modules/plans/domain/plans";

export function demoPlansState(now: Date): PlansState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const days = (n: number) => ago(n * 24 * 60);
  const planif = { by: "demo-planif", byName: DEMO_PEOPLE.farPlanification };
  const dos = { by: "demo-dos", byName: DEMO_PEOPLE.wali };
  const created = (at: string, status: PlanStatus, version: string): PlanEvent => ({ kind: "created", at, ...planif, status, version });
  const status = (at: string, to: PlanStatus): PlanEvent => ({ kind: "status", at, ...planif, status: to });
  const plan = (
    id: string,
    name: string,
    type: string,
    zone: string,
    version: string,
    current: PlanStatus,
    history: PlanEvent[],
    note = "",
    triggered: Plan["triggered"] = null,
  ): Plan => ({
    id,
    name,
    type,
    zone,
    version,
    note,
    status: current,
    triggered,
    updatedAt: history[history.length - 1].at,
    history,
    seeded: true,
  });
  const séisme = ago(2 * 24 * 60 + 30);
  return {
    items: [
      plan(
        "PL-014",
        "ORSEC Séisme — Haut Atlas",
        "ORSEC / Risque",
        "Marrakech-Safi",
        "v4.2",
        "active",
        [
          created(days(400), "active", "v4.1"),
          status(days(20), "review"),
          { kind: "edited", at: days(15), ...planif, fields: ["version", "note"], version: "v4.2" },
          status(days(10), "active"),
          { kind: "triggered", at: séisme, ...dos },
        ],
        "Dispositions spécifiques séisme. Service pilote : Protection civile de Marrakech-Safi.",
        { since: séisme, ...dos },
      ),
      plan("PL-009", "Plan Inondation — Bassin de l'Ourika", "Risque", "Marrakech-Safi", "v3.0", "active", [created(days(30), "active", "v3.0")]),
      plan("PL-021", "Plan Héliportage EVASAN", "Spécialisé", "National", "v2.1", "active", [created(days(12), "active", "v2.1")]),
      plan("PL-018", "Plan NRBC — Zone portuaire", "Risque", "Casablanca-Settat", "v1.4", "review", [
        created(days(500), "active", "v1.3"),
        status(days(90), "review"),
        { kind: "edited", at: days(90), ...planif, fields: ["version"], version: "v1.4" },
      ]),
      plan("PL-025", "Plan Feux de forêt — Rif", "Risque", "Tanger-Tétouan-Al Hoceïma", "v2.0", "active", [created(days(45), "active", "v2.0")]),
      plan("PL-007", "Plan Grand Froid — Moyen Atlas", "Risque", "Béni Mellal-Khénifra", "v1.2", "expired", [
        created(days(600), "active", "v1.2"),
        status(days(210), "expired"),
      ]),
      plan("PL-030", "Contingence Épidémie — Sud", "Contingence", "Drâa-Tafilalet", "v0.9", "draft", [created(days(8), "draft", "v0.9")]),
      plan("PL-012", "Plan Évacuation urbaine — Agadir", "Zone", "Souss-Massa", "v3.3", "active", [created(days(60), "active", "v3.3")]),
    ],
    seq: 30,
  };
}

/** Retire les plans de démonstration ; rend le nombre de plans retirés. */
export function withoutDemo(state: PlansState): { state: PlansState; removed: number } {
  const items = state.items.filter((p) => p.seeded !== true);
  return { state: { ...state, items }, removed: state.items.length - items.length };
}
