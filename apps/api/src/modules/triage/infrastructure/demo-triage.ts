// ============================================================================
// IRIS — triage de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré : les trois
// points de tri du séisme du Haut Atlas (mêmes effectifs que l'ancien écran
// figé) et un point de regroupement déjà fermé. Les fiches sont tirées d'une
// règle fixe, pas du hasard : la même station rejoue la même démonstration.
// Les plus anciennes victimes sont déjà admises ou laissées libres, les plus
// récentes attendent sur site.
//
// Chaque point et chaque fiche porte `seeded: true` : passer à
// `SEED_DEMO_DATA=off` retire ce qui en reste, et garde ce que les opérateurs
// ont enregistré.
// ============================================================================

import type {
  TriageActor,
  TriageColor,
  TriageEvent,
  TriagePoint,
  TriageStage,
  TriageState,
  TriageVictim,
} from "@/modules/triage/domain/triage";

interface DemoPoint {
  id: string;
  name: string;
  /** Ouvert il y a… (minutes). */
  openedAgo: number;
  /** Fermé il y a… (minutes) ; absent s'il est ouvert. */
  closedAgo?: number;
  medic: TriageActor;
  counts: Record<TriageColor, number>;
}

const MEDICS = {
  bennani: { username: "demo-med-1", name: "Méd. Cne. H. Bennani" },
  ouazzani: { username: "demo-med-2", name: "Méd. Lt. K. Ouazzani" },
  idrissi: { username: "demo-inf-3", name: "Inf. Maj. N. Idrissi" },
} satisfies Record<string, TriageActor>;

/** Le régulateur des évacuations : c'est lui qui fait partir et arriver les victimes. */
const REGULATEUR: TriageActor = { username: "demo-regul", name: "Adj. R. Chraibi" };

const POINTS: DemoPoint[] = [
  { id: "TP-1", name: "PMA Amizmiz", openedAgo: 7 * 60, medic: MEDICS.bennani, counts: { red: 6, yellow: 14, green: 31, black: 3 } },
  { id: "TP-2", name: "PMA Talat N'Yaaqoub", openedAgo: 6 * 60 + 40, medic: MEDICS.ouazzani, counts: { red: 4, yellow: 9, green: 18, black: 2 } },
  { id: "TP-3", name: "Point de tri Tizi N'Test", openedAgo: 6 * 60, medic: MEDICS.idrissi, counts: { red: 2, yellow: 6, green: 11, black: 1 } },
  {
    id: "TP-4",
    name: "Point de regroupement Ouirgane",
    openedAgo: 6 * 60 + 50,
    closedAgo: 2 * 60,
    medic: MEDICS.bennani,
    counts: { red: 1, yellow: 2, green: 3, black: 0 },
  },
];

const DESTINATIONS: Record<Exclude<TriageColor, "black">, string[]> = {
  red: ["HM Avicenne", "CHU Mohammed VI", "EVASAN-1"],
  yellow: ["HMC Amizmiz", "CHU Mohammed VI", "HMC Talat N'Yaaqoub"],
  green: ["HMC Amizmiz"],
};

const NOTES: Record<TriageColor, string[]> = {
  red: ["Polytraumatisé, détresse respiratoire.", "Écrasement d'un membre inférieur, garrot posé.", "Traumatisme crânien, Glasgow 9."],
  yellow: ["Fracture fermée de l'avant-bras.", "Plaie profonde du cuir chevelu, pansement compressif."],
  green: ["Contusions, marche seul."],
  black: ["Décès constaté par le médecin du point."],
};

/**
 * Étape d'une victime selon sa catégorie et son rang dans la catégorie : les
 * urgences absolues partent vite, les blessés légers sont souvent laissés
 * libres après soins, les décédés restent au point.
 */
function stageOf(color: TriageColor, i: number, closed: boolean): TriageStage {
  if (color === "black") return "site";
  if (closed) return color === "green" ? "released" : "hospital";
  if (color === "red") return (["hospital", "evacuating", "site"] as const)[i % 3];
  if (color === "yellow") return (["hospital", "hospital", "evacuating", "site"] as const)[i % 4];
  return (["hospital", "released", "released", "site", "site"] as const)[i % 5];
}

/** Rang de départ : les victimes déjà parties ont été triées les premières. */
const AGE_RANK: Record<TriageStage, number> = { hospital: 0, released: 1, evacuating: 2, site: 3 };

export function demoTriageState(now: Date): TriageState {
  const t = now.getTime();
  const ago = (minutes: number) => new Date(t - minutes * 60_000).toISOString();
  const event = (kind: TriageEvent["kind"], minutes: number, who: TriageActor, extra: Partial<TriageEvent> = {}): TriageEvent => ({
    kind,
    at: ago(minutes),
    by: who.username,
    byName: who.name,
    ...extra,
  });

  const points: TriagePoint[] = POINTS.map((p) => ({
    id: p.id,
    name: p.name,
    open: p.closedAgo === undefined,
    createdAt: ago(p.openedAgo),
    by: p.medic.username,
    byName: p.medic.name,
    updatedAt: ago(p.closedAgo ?? p.openedAgo),
    seeded: true,
  }));

  // Les fiches à créer, avant de leur donner une heure.
  const drafts: { point: DemoPoint; color: TriageColor; stage: TriageStage; i: number; order: number }[] = [];
  for (const point of POINTS) {
    for (const color of ["red", "yellow", "green", "black"] as const) {
      for (let i = 0; i < point.counts[color]; i++) {
        const stage = stageOf(color, i, point.closedAgo !== undefined);
        drafts.push({ point, color, stage, i, order: drafts.length });
      }
    }
  }
  // Les plus anciennes d'abord (déjà parties), en mêlant points et catégories.
  drafts.sort((a, b) => AGE_RANK[a.stage] - AGE_RANK[b.stage] || ((a.order * 37) % 101) - ((b.order * 37) % 101));

  const victims: TriageVictim[] = drafts.map((d, k) => {
    // De 6 h 20 à 12 min avant maintenant, à intervalle régulier.
    const span = 380 - 12;
    const taggedAgo = Math.round(380 - (k * span) / Math.max(1, drafts.length - 1));
    const destinations = d.color === "black" ? [] : DESTINATIONS[d.color];
    const destination = d.stage === "evacuating" || d.stage === "hospital" ? destinations[d.i % destinations.length] : "";
    // Une urgence absolue sur quatre avait d'abord été classée en urgence relative.
    const upgraded = d.color === "red" && d.i % 4 === 3;
    const history: TriageEvent[] = [event("tagged", taggedAgo, d.point.medic, { color: upgraded ? "yellow" : d.color })];
    if (upgraded) history.push(event("retriaged", taggedAgo - 6, d.point.medic, { color: "red" }));
    if (d.stage === "evacuating" || d.stage === "hospital") {
      history.push(event("moved", Math.max(8, taggedAgo - 25), REGULATEUR, { stage: "evacuating", destination }));
    }
    if (d.stage === "hospital") history.push(event("moved", Math.max(4, taggedAgo - 70), REGULATEUR, { stage: "hospital", destination }));
    if (d.stage === "released") history.push(event("moved", Math.max(4, taggedAgo - 40), d.point.medic, { stage: "released" }));
    const notes = NOTES[d.color];
    return {
      id: `TV-${k + 1}`,
      tag: `T-${1001 + k}`,
      color: d.color,
      pointId: d.point.id,
      stage: d.stage,
      destination,
      note: d.i % 4 === 0 ? notes[(d.i / 4) % notes.length] : "",
      triagedAt: history[0].at,
      updatedAt: history[history.length - 1].at,
      history,
      seeded: true,
    };
  });

  return { points, victims, pointSeq: POINTS.length, victimSeq: victims.length };
}

/**
 * Retire la démonstration ; rend le nombre de points et de fiches retirés.
 * Un point de démonstration où un opérateur a enregistré une victime reste :
 * il devient un point comme les autres.
 */
export function withoutDemo(state: TriageState): { state: TriageState; points: number; victims: number } {
  const victims = state.victims.filter((v) => v.seeded !== true);
  const used = new Set(victims.map((v) => v.pointId));
  const points = state.points
    .filter((p) => p.seeded !== true || used.has(p.id))
    .map(({ seeded: _seeded, ...p }) => p);
  return {
    state: { ...state, points, victims },
    points: state.points.length - points.length,
    victims: state.victims.length - victims.length,
  };
}
