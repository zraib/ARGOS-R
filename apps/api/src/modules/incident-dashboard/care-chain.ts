import type { Side } from "@/shared/sides";
import type { TriageColor } from "@/modules/triage/domain/triage";
import type { TriagePointView, TriageVictimView } from "@/modules/triage/application/triage.service";

// ============================================================================
// IRIS — la chaîne de prise en charge d'UNE opération, éclatée (ADR 0049)
//
// Le tableau de Capacité dit ce qu'il reste au réseau, maillon par maillon. Ici
// chaque maillon s'ouvre sur ses pièces : les unités qui secourent, les points de
// tri, les établissements qui reçoivent, les morgues et les abris ; et entre
// elles, les victimes réellement parties d'un point vers un lit.
//
// Tout se déduit : fiches de tri, déclarations des établissements, dossiers des
// morgues, ordres. Rien ne se saisit ici.
//
// Fonctions pures.
// ============================================================================

/** Où en est une unité engagée : nommée sur la fiche, prévenue, en route, sur zone, ou empêchée. */
export const CARE_UNIT_STATES = ["named", "ordered", "moving", "on_site", "impeded"] as const;
export type CareUnitState = (typeof CARE_UNIT_STATES)[number];

export interface CareUnit {
  /** « unit:U3 ». */
  key: string;
  id: string;
  nom: string;
  side: Side;
  eff: number;
  state: CareUnitState;
}

export interface CarePoint {
  /** « point:TP-1 », départ des flux. */
  key: string;
  id: string;
  nom: string;
  open: boolean;
  /** L'établissement dont ce point tient l'entrée. */
  entryOf?: string;
  colors: Record<TriageColor, number>;
  /** Encore au point, à soigner ou à évacuer. */
  onSite: number;
  /** Rouges et jaunes encore au point, sans lit demandé ni réservé. */
  waiting: number;
  released: number;
}

export type CareSiteKind = "hospital" | "field_hospital";

export interface CareSite {
  /** « hospital:H4 » ; un établissement tu, ou connu seulement par son nom, a une clé sans numéro. */
  key: string;
  kind: CareSiteKind;
  /** Vide quand le compte n'a que le nom : établissement militaire tu à un civil, ou fiche d'avant l'ADR 0048. */
  id: string;
  nom: string;
  ville: string;
  side?: Side;
  /** Lits armés ; `null` : inconnu de ce compte. */
  beds: number | null;
  /** Libres = armés − occupés − réservés ; `null` tant que l'établissement n'a rien déclaré. */
  free: number | null;
  icuFree: number | null;
  /** Nommé sur la fiche de l'incident, avant même la première victime. */
  named: boolean;
  /** Victimes de CETTE opération : lit demandé, lit réservé, en route, admises. */
  asked: number;
  reserved: number;
  coming: number;
  admitted: number;
}

export interface CareMorgue {
  key: string;
  id: string;
  nom: string;
  ville: string;
  side?: Side;
  mobile: boolean;
  capacity: number | null;
  free: number | null;
  /** Corps de cette opération : reçus, attendus, identifiés. */
  bodies: number;
  expected: number;
  identified: number;
}

export interface CareShelter {
  key: string;
  id: string;
  nom: string;
  ville: string;
  side?: Side;
  capacity: number;
  occupants: number;
  supplies: "ok" | "low" | "critical";
}

/** Des victimes parties, ou sur le point de partir, d'une pièce de la chaîne vers une autre. */
export interface CareFlow {
  from: string;
  to: string;
  asked: number;
  reserved: number;
  coming: number;
  arrived: number;
}

/** Ce qui manque à la chaîne, à l'instant. */
export const CARE_GAPS = [
  "unit_impeded",
  "no_point",
  "waiting_red",
  "late_answer",
  "site_full",
  "bodies_waiting",
  "no_morgue",
  "shelter_full",
  "shelter_supplies",
] as const;
export type CareGapKind = (typeof CARE_GAPS)[number];

export interface CareGap {
  kind: CareGapKind;
  /** `now` : une vie en dépend. `soon` : la chaîne va se bloquer. */
  level: "now" | "soon";
  count: number;
  /** Les pièces en cause : l'écran les montre du doigt. */
  keys: string[];
  /** Le nom de la pièce, quand il n'y en a qu'une. */
  nom?: string;
  minutes?: number;
}

export interface CareTotals {
  /** Victimes triées, noires comprises. */
  tagged: number;
  onSite: number;
  asked: number;
  reserved: number;
  coming: number;
  admitted: number;
  released: number;
  /** Catégorie noire, encore au point. */
  dead: number;
}

export interface CareChainView {
  incidentId: string;
  titre: string;
  open: boolean;
  units: CareUnit[];
  points: CarePoint[];
  sites: CareSite[];
  morgues: CareMorgue[];
  shelters: CareShelter[];
  flows: CareFlow[];
  totals: CareTotals;
  gaps: CareGap[];
}

/** Un établissement tel que le réseau le déclare. */
export interface SiteFacts {
  kind: CareSiteKind;
  id: string;
  nom: string;
  ville: string;
  side?: Side;
  beds: number;
  free: number | null;
  icuFree: number | null;
  /** Il a été déployé pour cette opération. */
  serves?: true;
}

export interface MorgueFacts {
  id: string;
  nom: string;
  ville: string;
  side?: Side;
  mobile: boolean;
  capacity: number;
  free: number;
}

export interface BodyFacts {
  mid: string;
  /** Annoncé, pas encore reçu. */
  expected: boolean;
  identified: boolean;
  /** La pièce que le corps a quittée : « hospital:H4 », « field_hospital:FH-1 », « point:TP-1 ». */
  from?: string;
}

export interface CareChainFacts {
  incident: { id: string; titre: string; open: boolean };
  /** Personnes à prendre en charge selon le bilan déclaré, et décès déclarés. */
  toCare: number;
  declaredDead: number;
  now: Date;
  units: CareUnit[];
  points: readonly TriagePointView[];
  victims: readonly TriageVictimView[];
  /** Tout le réseau que ce compte voit. */
  sites: readonly SiteFacts[];
  /** Établissements et morgues nommés sur la fiche. */
  namedSites: readonly string[];
  namedMorgues: readonly string[];
  morgues: readonly MorgueFacts[];
  bodies: readonly BodyFacts[];
  shelters: CareShelter[];
}

/** Au-delà, une demande de lit sans réponse retarde un départ. Même seuil que l'écran. */
const BED_LATE_MIN = 10;

const siteKey = (kind: CareSiteKind, id: string, nom: string): string => (id ? `${kind}:${id}` : `named:${nom}`);
export const pointKey = (id: string): string => `point:${id}`;
export const morgueKey = (id: string, nom = ""): string => (id ? `morgue:${id}` : `named:${nom}`);
export const shelterKey = (id: string): string => `shelter:${id}`;

const sum = <T>(list: readonly T[], of: (x: T) => number): number => list.reduce((n, x) => n + of(x), 0);

/** Où va, ou est allée, une victime. */
type Leg = { to: { kind: CareSiteKind; id: string; nom: string }; state: "asked" | "reserved" | "coming" | "arrived" };

function legsOf(v: TriageVictimView): Leg[] {
  const legs: Leg[] = [];
  const named = (nom: string) => ({ kind: "hospital" as const, id: "", nom });
  if (v.stage === "hospital") {
    const to = v.admitted ?? (v.destination ? named(v.destination) : undefined);
    if (to) legs.push({ to, state: "arrived" });
  }
  if (v.stage === "evacuating") {
    const to = v.bed ?? (v.destination ? named(v.destination) : undefined);
    if (to) legs.push({ to, state: v.bed?.state === "asked" ? "asked" : "coming" });
  } else if (v.bed) legs.push({ to: v.bed, state: v.bed.state });
  return legs;
}

function pointsOf(points: readonly TriagePointView[], victims: readonly TriageVictimView[]): CarePoint[] {
  return points.map((p) => {
    const mine = victims.filter((v) => v.pointId === p.id);
    const colors: Record<TriageColor, number> = { red: 0, yellow: 0, green: 0, black: 0 };
    for (const v of mine) colors[v.color] += 1;
    const onSite = mine.filter((v) => v.stage === "site" && v.color !== "black");
    return {
      key: pointKey(p.id),
      id: p.id,
      nom: p.name,
      open: p.open,
      ...(p.fieldHospitalId ? { entryOf: `field_hospital:${p.fieldHospitalId}` } : {}),
      colors,
      onSite: onSite.length,
      waiting: onSite.filter((v) => (v.color === "red" || v.color === "yellow") && !v.bed).length,
      released: mine.filter((v) => v.stage === "released").length,
    };
  });
}

/** Les établissements qui servent l'opération : nommés sur la fiche, visés par une victime, ou d'où un corps est parti. */
function sitesOf(facts: CareChainFacts, legs: readonly (Leg & { from: string })[]): CareSite[] {
  const known = new Map(facts.sites.map((s) => [siteKey(s.kind, s.id, s.nom), s]));
  const named = new Set(facts.namedSites.map((id) => `hospital:${id}`));
  // Un hôpital de campagne dit l'opération qu'il sert.
  for (const s of facts.sites) if (s.serves) named.add(siteKey(s.kind, s.id, s.nom));
  // Un hôpital de campagne dont l'entrée trie pour l'opération la sert déjà.
  const entries = facts.points.flatMap((p) => (p.fieldHospitalId ? [`field_hospital:${p.fieldHospitalId}`] : []));
  const keys = new Set([...named, ...entries, ...legs.map((l) => siteKey(l.to.kind, l.to.id, l.to.nom)), ...facts.bodies.flatMap((b) => b.from ?? [])]);
  return [...keys]
    .flatMap((key): CareSite[] => {
      const s = known.get(key);
      const mine = legs.filter((l) => siteKey(l.to.kind, l.to.id, l.to.nom) === key);
      const to = mine[0]?.to;
      if (!s && !to) return [];
      const count = (state: Leg["state"]) => mine.filter((l) => l.state === state).length;
      return [
        {
          key,
          kind: s?.kind ?? to.kind,
          id: s?.id ?? "",
          nom: s?.nom ?? to.nom,
          ville: s?.ville ?? "",
          ...(s?.side ? { side: s.side } : {}),
          beds: s?.beds ?? null,
          free: s?.free ?? null,
          icuFree: s?.icuFree ?? null,
          named: named.has(key),
          asked: count("asked"),
          reserved: count("reserved"),
          coming: count("coming"),
          admitted: count("arrived"),
        },
      ];
    })
    .sort((a, b) => weight(b) - weight(a) || Number(b.kind === "field_hospital") - Number(a.kind === "field_hospital") || a.nom.localeCompare(b.nom, "fr"));
}

const weight = (s: CareSite): number => 1000 * (s.asked + s.reserved + s.coming) + s.admitted;

function morguesOf(facts: CareChainFacts): CareMorgue[] {
  const ids = new Set([...facts.namedMorgues, ...facts.bodies.map((b) => b.mid)]);
  return facts.morgues
    .filter((m) => ids.has(m.id))
    .map((m) => {
      const mine = facts.bodies.filter((b) => b.mid === m.id);
      return {
        key: morgueKey(m.id),
        id: m.id,
        nom: m.nom,
        ville: m.ville,
        ...(m.side ? { side: m.side } : {}),
        mobile: m.mobile,
        capacity: m.capacity,
        free: m.free,
        bodies: mine.filter((b) => !b.expected).length,
        expected: mine.filter((b) => b.expected).length,
        identified: mine.filter((b) => b.identified).length,
      };
    })
    .sort((a, b) => Number(b.mobile) - Number(a.mobile) || b.bodies + b.expected - (a.bodies + a.expected) || a.nom.localeCompare(b.nom, "fr"));
}

function flowsOf(legs: readonly (Leg & { from: string })[], bodies: readonly BodyFacts[], pieces: ReadonlySet<string>): CareFlow[] {
  const flows = new Map<string, CareFlow>();
  const add = (from: string, to: string, state: "asked" | "reserved" | "coming" | "arrived") => {
    if (from === to || !pieces.has(from) || !pieces.has(to)) return;
    const id = `${from}>${to}`;
    const f = flows.get(id) ?? { from, to, asked: 0, reserved: 0, coming: 0, arrived: 0 };
    f[state] += 1;
    flows.set(id, f);
  };
  for (const l of legs) add(l.from, siteKey(l.to.kind, l.to.id, l.to.nom), l.state);
  for (const b of bodies) if (b.from) add(b.from, morgueKey(b.mid), b.expected ? "coming" : "arrived");
  return [...flows.values()];
}

/** Ce qui manque, le plus grave d'abord. Une opération close ne demande plus rien. */
function gapsOf(facts: CareChainFacts, view: Omit<CareChainView, "gaps">): CareGap[] {
  if (!facts.incident.open) return [];
  const gaps: CareGap[] = [];
  const add = (kind: CareGapKind, level: CareGap["level"], count: number, pieces: readonly { key: string; nom: string }[] = [], more: Partial<CareGap> = {}) => {
    const keys = [...new Set(pieces.map((p) => p.key))];
    if (count > 0) gaps.push({ kind, level, count, keys, ...(keys.length === 1 ? { nom: pieces[0].nom } : {}), ...more });
  };
  const all = (kind: CareGapKind, level: CareGap["level"], pieces: readonly { key: string; nom: string }[]) => add(kind, level, pieces.length, pieces);

  const reds = facts.victims.filter((v) => v.stage === "site" && v.color === "red" && !v.bed);
  add("waiting_red", "now", reds.length, reds.map((v) => ({ key: pointKey(v.pointId), nom: v.pointName })));
  const late = facts.victims.flatMap((v) => {
    if (v.bed?.state !== "asked") return [];
    const min = Math.floor((facts.now.getTime() - Date.parse(v.bed.at)) / 60_000);
    return min >= BED_LATE_MIN ? [{ key: siteKey(v.bed.kind, v.bed.id, v.bed.nom), nom: v.bed.nom, min }] : [];
  });
  add("late_answer", "now", late.length, late, { minutes: Math.max(0, ...late.map((l) => l.min)) });
  all("unit_impeded", "now", view.units.filter((u) => u.state === "impeded"));
  if (!view.points.some((p) => p.open)) add("no_point", "soon", facts.toCare);
  all("site_full", "soon", view.sites.filter((s) => s.free === 0));
  add("bodies_waiting", "soon", view.totals.dead, view.points.filter((p) => facts.victims.some((v) => v.pointId === p.id && v.color === "black" && v.stage === "site")));
  if (view.morgues.length === 0) add("no_morgue", "soon", Math.max(view.totals.dead, facts.declaredDead));
  all("shelter_full", "soon", view.shelters.filter((s) => s.capacity > 0 && s.occupants >= s.capacity));
  all("shelter_supplies", "soon", view.shelters.filter((s) => s.supplies === "critical"));
  return gaps;
}

export function composeCareChain(facts: CareChainFacts): CareChainView {
  const { victims } = facts;
  const legs = victims.flatMap((v) =>
    legsOf(v).map((l) => ({
      ...l,
      // Une victime déjà soignée en hôpital de campagne repart de là, pas du point de tri.
      from: v.admitted && l.state !== "arrived" ? siteKey(v.admitted.kind, v.admitted.id, v.admitted.nom) : pointKey(v.pointId),
    })),
  );
  const points = pointsOf(facts.points, victims);
  const sites = sitesOf(facts, legs);
  const morgues = morguesOf(facts);
  const pieces = new Set([...points, ...sites, ...morgues].map((x) => x.key));
  const view = {
    incidentId: facts.incident.id,
    titre: facts.incident.titre,
    open: facts.incident.open,
    units: facts.units,
    points,
    sites,
    morgues,
    shelters: facts.shelters,
    flows: flowsOf(legs, facts.bodies, pieces),
    totals: {
      tagged: victims.length,
      onSite: sum(points, (p) => p.onSite),
      asked: sum(sites, (s) => s.asked),
      reserved: sum(sites, (s) => s.reserved),
      coming: sum(sites, (s) => s.coming),
      admitted: sum(sites, (s) => s.admitted),
      released: sum(points, (p) => p.released),
      dead: victims.filter((v) => v.color === "black" && v.stage === "site").length,
    },
  };
  return { ...view, gaps: gapsOf(facts, view) };
}
