// ============================================================================
// IRIS — signalements de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Deux attendent un second regard, un s'est révélé être la suite du séisme
// déjà ouvert, un a été écarté. Chacun porte `seeded: true` : passer à
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { Signal, SignalsState } from "@/modules/signals/domain/signals";

export function demoSignalsState(now: Date): SignalsState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const items: Signal[] = [
    {
      id: "SIG-004", state: "pending", type: "landslide", title: "Route coupée par un éboulement à Ijoukak",
      desc: "La route provinciale est coupée sur une trentaine de mètres. Une camionnette est bloquée en amont, pas de blessé visible.",
      sev: "medium", source: "seen", region: "Marrakech-Safi", place: "Ijoukak, piste vers Aghbar", ll: [-8.16, 30.99],
      by: "z.lahlou", byName: DEMO_PEOPLE.pctOperations, byRole: "pct_operations", at: ago(18), seeded: true,
    },
    {
      id: "SIG-003", state: "pending", type: "epidemic", title: "Cas groupés de fièvre au camp d'Asni",
      desc: "Neuf personnes fiévreuses depuis hier soir, dont quatre enfants. Le médecin de l'abri demande un avis.",
      sev: "medium", source: "told", region: "Marrakech-Safi", place: "Asni, camp de toile", ll: [-7.98, 31.25],
      by: "r.tahiri", byName: DEMO_PEOPLE.abri, byRole: "resp_shelter", at: ago(47), seeded: true,
    },
    {
      id: "SIG-002", state: "attached", type: "building_collapse", title: "Minaret effondré à Talat N'Yaaqoub",
      desc: "Le minaret est tombé sur deux maisons, appels entendus sous les décombres.",
      sev: "high", source: "told", region: "Marrakech-Safi", place: "Talat N'Yaaqoub", ll: [-8.18, 30.99],
      by: "a.naciri", byName: "Administratrice générale Amina Naciri", byRole: "pco_secretariat", at: ago(210), seeded: true,
      incidentId: "INC-2616",
      decision: { by: "o.chraibi", byName: "Commissaire divisionnaire Nabil Chraibi", at: ago(201), note: "C'est une suite du séisme : le PC tactique est prévenu." },
    },
    {
      id: "SIG-001", state: "rejected", type: "wildfire", title: "Fumée au-dessus de la forêt de Bouskoura",
      desc: "", sev: "low", source: "seen", region: "Casablanca-Settat", place: "Bouskoura", ll: [-7.64, 33.45],
      by: "p.casa", byName: DEMO_PEOPLE.placeArmes, byRole: "place_arme", at: ago(380), seeded: true,
      decision: { by: "r.idrissi", byName: "Capitaine R. Idrissi", at: ago(362), note: "Brûlage agricole déclaré à la commune, éteint à 11 h." },
    },
  ];
  return { items, seq: 4 };
}
