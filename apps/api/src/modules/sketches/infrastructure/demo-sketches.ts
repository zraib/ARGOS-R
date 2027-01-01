// ============================================================================
// IRIS — croquis de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : la manœuvre du PC
// tactique sur le séisme d'Al Haouz, le regroupement des familles sur les crues
// de l'Ourika. `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { Sketch, SketchActor, SketchesState } from "@/modules/sketches/domain/sketches";

const SEC: SketchActor = { by: "h.amrani", byName: DEMO_PEOPLE.pctSecurite, byRole: "pct_securite" };
const PLAN: SketchActor = { by: "d.rami", byName: DEMO_PEOPLE.farPlanification, byRole: "far_planification" };
const PCO: SketchActor = { by: "o.chraibi", byName: "Nabil Chraibi", byRole: "pco_operations" };

export function demoSketchesState(now: Date): SketchesState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const items: Omit<Sketch, "id" | "seeded">[] = [
    {
      kind: "arrow", label: "Effort principal", color: "blue", incidentId: "INC-2616", audience: "side", side: "military", ...PLAN, at: at(-96),
      points: [[-8.2491, 30.9954], [-8.302, 31.0168], [-8.3571, 31.0322], [-8.4102, 31.0539]],
    },
    {
      kind: "circle", label: "Aire de poser possible", note: "Terrain plat et dégagé, à reconnaître avant la nuit.", color: "green", incidentId: "INC-2616", audience: "side", side: "military", ...SEC, at: at(-71),
      points: [[-8.3874, 31.0871]], radiusM: 450,
    },
    { kind: "text", label: "Hameaux sans contact", color: "red", incidentId: "INC-2616", audience: "all", side: "military", ...SEC, at: at(-58), points: [[-8.5011, 31.0882]] },
    {
      kind: "point", label: "Regroupement des familles", note: "Cour de l'école, à l'abri de la montée des eaux.", color: "violet", incidentId: "INC-2617", audience: "all", side: "civil", ...PCO, at: at(-180),
      points: [[-7.8126, 31.3319]],
    },
  ];
  return { items: items.map((s, i) => ({ id: `CRQ-${i + 1}`, ...s, seeded: true })), nextNumber: items.length + 1 };
}
