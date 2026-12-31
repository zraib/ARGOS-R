// ============================================================================
// IRIS — tracés de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : le séisme d'Al Haouz
// (zone de recherche, barrage tenu, route des secours, versant à interdire) et
// les crues de l'Ourika (rives à évacuer, piste fermée, déviation).
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { LngLat, Tracing, TracingActor, TracingStep, TracingsState } from "@/modules/tracings/domain/tracings";

const PLAN: TracingActor = { by: "d.rami", byName: DEMO_PEOPLE.farPlanification, byRole: "far_planification" };
const SEC: TracingActor = { by: "h.amrani", byName: DEMO_PEOPLE.pctSecurite, byRole: "pct_securite" };
const PCO: TracingActor = { by: "o.chraibi", byName: "Nabil Chraibi", byRole: "pco_operations" };

/** La route d'Asni à Talat N'Yaaqoub, relevée à la main. */
const RN: LngLat[] = [
  [-7.9822, 31.2493], [-7.9968, 31.2321], [-8.0204, 31.2168], [-8.0451, 31.1996], [-8.0705, 31.1812], [-8.0823, 31.1701],
  [-8.0998, 31.1467], [-8.1121, 31.1202], [-8.1243, 31.0935], [-8.1408, 31.0664], [-8.1522, 31.0391], [-8.1613, 31.0098], [-8.1804, 30.9987], [-8.2097, 30.9951], [-8.2491, 30.9954],
];

export function demoTracingsState(now: Date): TracingsState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const drawn = (who: TracingActor, minutes: number): TracingStep => ({ step: "drawn", ...who, at: at(minutes) });
  const active = (who: TracingActor, minutes: number): TracingStep => ({ step: "active", ...who, at: at(minutes) });
  const items: Omit<Tracing, "id" | "seeded">[] = [
    {
      incidentId: "INC-2616", kind: "perimeter", rule: "rescue", name: "Zone de recherche de Tikht", state: "active", desk: "pct", unitId: "U2",
      points: [[-8.4632, 31.0721], [-8.4391, 31.0784], [-8.4187, 31.0668], [-8.4224, 31.0492], [-8.4473, 31.0441], [-8.4655, 31.0562]],
      note: "Silence radio pendant l'écoute des décombres.", steps: [drawn(SEC, -150), active(SEC, -146)],
    },
    {
      incidentId: "INC-2616", kind: "roadblock", rule: "rescue", name: "Barrage de Ouirgane", state: "active", desk: "pct", unitId: "U3",
      points: [[-8.0823, 31.1701]], note: "Les habitants passent à pied, avec leur pièce d'identité.", steps: [drawn(SEC, -140), active(SEC, -121)],
    },
    {
      incidentId: "INC-2616", kind: "route", rule: "rescue", name: "Accès des secours par Asni", state: "active", desk: "far",
      points: [[-7.9822, 31.2493], [-8.0823, 31.1701], [-8.2491, 30.9954]], line: RN, steps: [drawn(PLAN, -138), active(SEC, -117)],
    },
    {
      incidentId: "INC-2616", kind: "perimeter", rule: "forbidden", name: "Versant instable d'Ighil", state: "planned", desk: "far",
      points: [[-8.4812, 31.0334]], radiusM: 1200, note: "Glissement possible à la prochaine pluie.", steps: [drawn(PLAN, -26)],
    },
    {
      incidentId: "INC-2617", kind: "perimeter", rule: "evacuate", name: "Rives basses de l'Ourika", state: "active", desk: "pco",
      points: [[-7.7981, 31.3382], [-7.7822, 31.3361], [-7.7694, 31.3107], [-7.7583, 31.2914], [-7.7702, 31.2873], [-7.7846, 31.3065]],
      steps: [drawn(PCO, -210), active(PCO, -198)],
    },
    {
      incidentId: "INC-2617", kind: "roadblock", rule: "closed", name: "Pont de Setti Fatma", state: "active", desk: "pco",
      points: [[-7.6764, 31.2262]], note: "Le tablier est submergé.", steps: [drawn(PCO, -204), active(PCO, -190)],
    },
  ];
  return { items: items.map((t, i) => ({ id: `TRC-${i + 1}`, ...t, seeded: true })), nextNumber: items.length + 1 };
}
