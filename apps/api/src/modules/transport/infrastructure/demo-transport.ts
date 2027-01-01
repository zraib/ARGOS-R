// ============================================================================
// IRIS — mouvements de transport de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : les
// quatre mouvements qu'affichait l'ancien jeu d'exemple, engagés sur le séisme
// d'Al Haouz (INC-2616), et un convoi d'eau prévu,
// qui répond à une demande du PC tactique. Les heures sont comptées
// depuis le premier démarrage : les convois sont partis peu avant, et leurs
// derniers points de situation datent de quelques minutes.
//
// Chaque fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce
// qui en reste, et garde celles des opérateurs.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { TransportEvent, TransportKind, TransportPlace, TransportRecord, TransportState } from "@/modules/transport/domain/movement";

interface Person {
  by: string;
  byName: string;
}

const REPARTITEUR: Person = { by: "demo-repartiteur", byName: DEMO_PEOPLE.farLogistique };
const OPERATIONS: Person = { by: "demo-operations", byName: DEMO_PEOPLE.farOperations };

const RABAT: TransportPlace = { label: "Rabat", ll: [-6.84, 34.02] };
const MARRAKECH: TransportPlace = { label: "Marrakech (A7)", ll: [-8.01, 31.63] };
const AGADIR: TransportPlace = { label: "Agadir", ll: [-9.6, 30.42] };
const AMIZMIZ: TransportPlace = { label: "Amizmiz", ll: [-8.25, 31.22] };
const CHU_MARRAKECH: TransportPlace = { label: "CHU Mohammed VI, Marrakech", ll: [-8.01, 31.63] };
const TALAT: TransportPlace = { label: "Talat N'Yaaqoub", ll: [-8.26, 30.98] };
const FES: TransportPlace = { label: "Fès", ll: [-5.0, 34.03] };
const CASABLANCA: TransportPlace = { label: "Casablanca", ll: [-7.59, 33.57] };

/** « Accès des secours par Asni » (`tracings/infrastructure/demo-tracings.ts`). */
const ACCES_ASNI = "TRC-3";

interface DemoMovement {
  kind: TransportKind;
  label: string;
  means: string;
  vehicleIds: string[];
  origin: TransportPlace;
  destination: TransportPlace;
  /** L'itinéraire tracé qu'il suit. */
  routeId?: string;
  /** La demande à laquelle il répond (`dispatch/infrastructure/demo-dispatch.ts`). */
  needId?: string;
  cargo: string;
  durationMin: number;
  /** Minutes avant maintenant ; `null` : pas encore parti. */
  departedAgo: number | null;
  /** Dernier point de situation : minutes avant maintenant, part du trajet faite, temps restant annoncé. */
  report?: { ago: number; share: number; etaMin: number };
  who: Person;
}

const MOVEMENTS: DemoMovement[] = [
  {
    kind: "logistics",
    label: "Convoi logistique LOG-1",
    means: "6 camions",
    vehicleIds: ["VH-9"],
    origin: RABAT,
    destination: MARRAKECH,
    cargo: "40 t de fret humanitaire",
    durationMin: 330,
    departedAgo: 200,
    report: { ago: 15, share: 0.6, etaMin: 140 },
    who: REPARTITEUR,
  },
  {
    kind: "rescue",
    label: "Détachement de sauvetage SAR-2",
    means: "",
    vehicleIds: ["VH-1", "VH-3"],
    origin: AGADIR,
    destination: AMIZMIZ,
    cargo: "Équipe cynophile et matériel de déblaiement",
    durationMin: 180,
    departedAgo: 150,
    report: { ago: 10, share: 0.78, etaMin: 52 },
    who: OPERATIONS,
  },
  {
    kind: "medevac",
    label: "EVASAN-1",
    means: "Hélicoptère médicalisé",
    vehicleIds: [],
    origin: CHU_MARRAKECH,
    destination: TALAT,
    cargo: "Équipe de réanimation, retour avec 6 blessés graves",
    durationMin: 35,
    departedAgo: 12,
    who: OPERATIONS,
  },
  {
    kind: "supply",
    label: "Ravitaillement des abris LOG-3",
    means: "3 camions",
    vehicleIds: ["VH-10"],
    origin: FES,
    destination: TALAT,
    routeId: ACCES_ASNI,
    cargo: "12 tentes et vivres",
    durationMin: 480,
    departedAgo: 120,
    report: { ago: 30, share: 0.25, etaMin: 414 },
    who: REPARTITEUR,
  },
  {
    kind: "supply",
    label: "Convoi d'eau potable",
    means: "2 citernes",
    vehicleIds: [],
    origin: CASABLANCA,
    destination: AMIZMIZ,
    cargo: "20 000 L d'eau potable",
    needId: "REQ-5010",
    durationMin: 300,
    departedAgo: null,
    who: REPARTITEUR,
  },
];

const lerp = (a: [number, number], b: [number, number], t: number): [number, number] => [
  Math.round((a[0] + (b[0] - a[0]) * t) * 1e4) / 1e4,
  Math.round((a[1] + (b[1] - a[1]) * t) * 1e4) / 1e4,
];

/** L'état de démonstration, daté par rapport à `now`. */
export function demoTransportState(now: Date): TransportState {
  const t = now.getTime();
  const ago = (min: number) => new Date(t - min * 60_000).toISOString();
  const movements: TransportRecord[] = MOVEMENTS.map((d, i) => {
    const createdAt = ago((d.departedAgo ?? 40) + 25);
    const history: TransportEvent[] = [{ kind: "created", at: createdAt, by: d.who.by, byName: d.who.byName }];
    const base: TransportRecord = {
      id: `TR-${i + 1}`,
      incidentId: "INC-2616",
      kind: d.kind,
      label: d.label,
      means: d.means,
      vehicleIds: d.vehicleIds,
      origin: d.origin,
      destination: d.destination,
      ...(d.routeId ? { routeId: d.routeId } : {}),
      ...(d.needId ? { needId: d.needId } : {}),
      cargo: d.cargo,
      note: "",
      durationMin: d.durationMin,
      status: "planned",
      departAt: null,
      plannedEtaAt: null,
      etaAt: null,
      arrivedAt: null,
      cancelledAt: null,
      cancelNote: "",
      lastReport: null,
      createdAt,
      updatedAt: createdAt,
      history,
      seeded: true,
    };
    if (d.departedAgo === null) return base;
    const departAt = ago(d.departedAgo);
    const plannedEtaAt = new Date(Date.parse(departAt) + d.durationMin * 60_000).toISOString();
    history.push({ kind: "departed", at: departAt, by: d.who.by, byName: d.who.byName });
    let etaAt = plannedEtaAt;
    let lastReport: TransportRecord["lastReport"] = null;
    let updatedAt = departAt;
    if (d.report) {
      const at = ago(d.report.ago);
      const ll = lerp(d.origin.ll, d.destination.ll, d.report.share);
      etaAt = new Date(Date.parse(at) + d.report.etaMin * 60_000).toISOString();
      lastReport = { ll, at, byName: d.who.byName };
      updatedAt = at;
      history.push({ kind: "report", at, by: d.who.by, byName: d.who.byName, etaMin: d.report.etaMin, ll });
    }
    return { ...base, status: "en_route", departAt, plannedEtaAt, etaAt, lastReport, updatedAt };
  });
  return { movements, seq: movements.length };
}

/** L'état sans les fiches de démonstration, et combien en sont parties. */
export function withoutDemo(state: TransportState): { state: TransportState; removed: number } {
  const movements = state.movements.filter((m) => m.seeded !== true);
  return { state: { ...state, movements }, removed: state.movements.length - movements.length };
}
