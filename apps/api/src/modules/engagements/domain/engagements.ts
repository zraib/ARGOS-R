// ============================================================================
// IRIS — engagements de personnes, de véhicules et de matériel sur un incident (domaine pur)
//
// Engager, c'est mettre une ressource nommée au service d'un incident ouvert :
//   - une PERSONNE (fiche `PE-n` d'une unité, d'un hôpital, d'un abri ou d'un
//     site mortuaire) : elle passe « déployée » ;
//   - un VÉHICULE (`VH-n`) : il passe « engagé » ;
//   - du MATÉRIEL d'un parc (`EQ-n`), en quantité : il sort du stock.
// Un engagement (`AF-n`) dit quoi, pour quel incident, pour quelle mission,
// depuis quand et par qui. Libérer, c'est le clore : la personne revient
// disponible ou au repos, le véhicule disponible ou en maintenance, le
// matériel rentre en tout ou partie (le reste est consommé).
//
// RÈGLES :
//   - on n'engage que sur un incident OUVERT ;
//   - une personne ou un véhicule n'a qu'un engagement ouvert à la fois, et
//     ne part que s'il est disponible ;
//   - un lot part entier ou ne part pas : une équipe dont un membre manque
//     n'est pas une équipe ;
//   - on ne rentre pas plus de matériel qu'il n'en est parti.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const ENGAGEMENT_KINDS = ["person", "vehicle", "stock"] as const;
export type EngagementKind = (typeof ENGAGEMENT_KINDS)[number];

export const HOLDER_KINDS = ["unit", "hospital", "field_hospital", "shelter", "morgue"] as const;
export type EngagementHolderKind = (typeof HOLDER_KINDS)[number];

/** Retour d'une personne : disponible, ou au repos. Retour d'un véhicule : disponible, ou en maintenance. */
export const PERSON_BACK = ["available", "rest"] as const;
export const VEHICLE_BACK = ["available", "maintenance"] as const;

export const ENGAGEMENT_LIMITS = {
  /** Ressources dans un même geste d'engagement ou de libération. */
  batch: 40,
  /** Mission confiée, en clair. */
  missionChars: 120,
  /** Observation de libération. */
  noteChars: 200,
  /** Quantité de matériel d'une ligne. */
  qty: 100_000,
  /** Engagements gardés au registre. */
  kept: 20_000,
  /** Engagements clos servis à l'écran, les plus récents. */
  servedReleased: 300,
  /** Au-delà, un engagement ouvert est signalé « relève à prévoir » (heures). */
  reliefHours: 12,
} as const;

/** Un engagement. */
export interface Engagement {
  /** `AF-n`. */
  id: string;
  kind: EngagementKind;
  /** `PE-n`, `VH-n` ou `EQ-n`. */
  resourceId: string;
  /** Nom de la personne, immatriculation, désignation du matériel — tels qu'à l'engagement. */
  label: string;
  /** Fonction et spécialité, modèle, catégorie du matériel. */
  detail: string;
  holderKind: EngagementHolderKind;
  holderId: string;
  holderName: string;
  incidentId: string;
  incidentLabel: string;
  mission: string;
  /** Quantité de matériel ; 1 pour une personne ou un véhicule. */
  qty: number;
  status: "open" | "released";
  assignedAt: string;
  assignedBy: string;
  assignedByName: string;
  releasedAt: string | null;
  releasedBy: string | null;
  releasedByName: string | null;
  /** Disponibilité ou état au retour (personne, véhicule). */
  back: string | null;
  /** Matériel rentré au parc (le reste est consommé). */
  returned: number | null;
  releaseNote: string;
  /** Engagement de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

export interface EngagementsState {
  engagements: Engagement[];
  seq: number;
  /** Le jeu de démonstration a-t-il déjà été inscrit ? */
  demoSown: boolean;
}

export const emptyEngagementsState = (): EngagementsState => ({ engagements: [], seq: 0, demoSown: false });

/** Saisie refusée (400). */
export class EngagementValidationError extends Error {}
/** Incident, ressource ou engagement inconnu (404). */
export class EngagementNotFoundError extends Error {}
/** Incident clos, ressource indisponible ou déjà engagée, stock insuffisant, engagement déjà clos (409). */
/** Ce compte n'engage pas les moyens de cette entité (403). */
export class EngagementForbiddenError extends Error {}
export class EngagementConflictError extends Error {}

// --- relecture de la saisie ---------------------------------------------------

function text(input: unknown, max: number, label: string): string {
  if (input === undefined || input === null) return "";
  if (typeof input !== "string") throw new EngagementValidationError(`${label} : texte attendu.`);
  const v = input.trim().replace(/\s+/g, " ");
  if (v.length > max) throw new EngagementValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function count(input: unknown, label: string, min: number): number | undefined {
  if (input === undefined || input === null) return undefined;
  if (typeof input !== "number" || !Number.isInteger(input) || input < min || input > ENGAGEMENT_LIMITS.qty) {
    throw new EngagementValidationError(`${label} : nombre entier de ${min} à ${ENGAGEMENT_LIMITS.qty}.`);
  }
  return input;
}

/** Une ressource à engager. */
export interface AssignItem {
  kind: EngagementKind;
  id: string;
  /** Matériel : la quantité (1 par défaut). */
  qty: number;
}

export interface AssignRequest {
  incidentId: string;
  mission: string;
  items: AssignItem[];
}

export function readAssignInput(input: { incidentId?: unknown; mission?: unknown; items?: unknown }): AssignRequest {
  const incidentId = text(input.incidentId, 40, "Incident");
  if (!incidentId) throw new EngagementValidationError("L'incident est requis.");
  const mission = text(input.mission, ENGAGEMENT_LIMITS.missionChars, "Mission");
  if (!Array.isArray(input.items) || input.items.length === 0) throw new EngagementValidationError("Choisissez au moins une personne, un véhicule ou du matériel.");
  if (input.items.length > ENGAGEMENT_LIMITS.batch) throw new EngagementValidationError(`${ENGAGEMENT_LIMITS.batch} ressources au plus par engagement.`);
  const seen = new Set<string>();
  const items = input.items.map((raw): AssignItem => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const kind = r.kind;
    if (typeof kind !== "string" || !(ENGAGEMENT_KINDS as readonly string[]).includes(kind)) {
      throw new EngagementValidationError(`Nature : ${ENGAGEMENT_KINDS.join(", ")}.`);
    }
    const id = text(r.id, 40, "Ressource");
    if (!id) throw new EngagementValidationError("Ressource : identifiant requis.");
    if (seen.has(id)) throw new EngagementValidationError(`${id} figure deux fois.`);
    seen.add(id);
    const qty = kind === "stock" ? count(r.qty, "Quantité", 1) ?? 1 : 1;
    return { kind: kind as EngagementKind, id, qty };
  });
  return { incidentId, mission, items };
}

/** Une ligne de libération. */
export interface ReleaseItem {
  id: string;
  /** Personne : available | rest ; véhicule : available | maintenance. */
  back?: string;
  /** Matériel : la quantité rentrée (tout, par défaut). */
  returned?: number;
}

export interface ReleaseRequest {
  items: ReleaseItem[];
  note: string;
}

export function readReleaseInput(input: { items?: unknown; note?: unknown }): ReleaseRequest {
  const note = text(input.note, ENGAGEMENT_LIMITS.noteChars, "Observation");
  if (!Array.isArray(input.items) || input.items.length === 0) throw new EngagementValidationError("Choisissez au moins un engagement à libérer.");
  if (input.items.length > ENGAGEMENT_LIMITS.batch) throw new EngagementValidationError(`${ENGAGEMENT_LIMITS.batch} engagements au plus par libération.`);
  const seen = new Set<string>();
  const items = input.items.map((raw): ReleaseItem => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = text(r.id, 40, "Engagement");
    if (!id) throw new EngagementValidationError("Engagement : identifiant requis.");
    if (seen.has(id)) throw new EngagementValidationError(`${id} figure deux fois.`);
    seen.add(id);
    const back = r.back === undefined || r.back === null ? undefined : text(r.back, 20, "Retour");
    const returned = count(r.returned, "Quantité rentrée", 0);
    return { id, ...(back ? { back } : {}), ...(returned !== undefined ? { returned } : {}) };
  });
  return { items, note };
}

// --- gestes -------------------------------------------------------------------

/** L'auteur d'un geste. */
export interface EngagementActor {
  username: string;
  name: string;
}

/** Ce que le cas d'usage a résolu sur une ressource à engager. */
export interface ResolvedItem extends AssignItem {
  label: string;
  detail: string;
  holderKind: EngagementHolderKind;
  holderId: string;
  holderName: string;
}

const engagementId = (n: number) => `AF-${n}`;

/** Inscrit les engagements d'un lot (les vérifications sont faites par le cas d'usage). */
export function openEngagements(
  state: EngagementsState,
  incident: { id: string; label: string },
  mission: string,
  items: readonly ResolvedItem[],
  actor: EngagementActor,
  at: string,
): { state: EngagementsState; opened: Engagement[] } {
  let seq = state.seq;
  const opened = items.map((it): Engagement => {
    seq += 1;
    return {
      id: engagementId(seq),
      kind: it.kind,
      resourceId: it.id,
      label: it.label,
      detail: it.detail,
      holderKind: it.holderKind,
      holderId: it.holderId,
      holderName: it.holderName,
      incidentId: incident.id,
      incidentLabel: incident.label,
      mission,
      qty: it.kind === "stock" ? it.qty : 1,
      status: "open",
      assignedAt: at,
      assignedBy: actor.username,
      assignedByName: actor.name,
      releasedAt: null,
      releasedBy: null,
      releasedByName: null,
      back: null,
      returned: null,
      releaseNote: "",
    };
  });
  return { state: { ...state, engagements: [...state.engagements, ...opened].slice(-ENGAGEMENT_LIMITS.kept), seq }, opened };
}

/** Ce qu'une libération décide pour un engagement : le retour et la quantité rentrée. */
export interface ReleaseDecision {
  back: string | null;
  returned: number | null;
}

/** Vérifie une ligne de libération et rend ce qui sera inscrit. */
export function decideRelease(engagement: Engagement, item: ReleaseItem): ReleaseDecision {
  if (engagement.status !== "open") throw new EngagementConflictError(`${engagement.id} est déjà libéré.`);
  if (engagement.kind === "stock") {
    if (item.back !== undefined) throw new EngagementValidationError(`${engagement.id} : le matériel ne prend pas de retour, seulement une quantité rentrée.`);
    const returned = item.returned ?? engagement.qty;
    if (returned > engagement.qty) throw new EngagementConflictError(`${engagement.id} : ${returned} rentrés pour ${engagement.qty} partis.`);
    return { back: null, returned };
  }
  if (item.returned !== undefined) throw new EngagementValidationError(`${engagement.id} : une quantité rentrée ne vaut que pour du matériel.`);
  const allowed: readonly string[] = engagement.kind === "person" ? PERSON_BACK : VEHICLE_BACK;
  const back = item.back ?? "available";
  if (!allowed.includes(back)) throw new EngagementValidationError(`${engagement.id} : retour ${allowed.join(" ou ")}.`);
  return { back, returned: null };
}

/** Clôt des engagements avec leurs décisions. */
export function closeEngagements(
  state: EngagementsState,
  decisions: ReadonlyMap<string, ReleaseDecision>,
  note: string,
  actor: EngagementActor,
  at: string,
): EngagementsState {
  return {
    ...state,
    engagements: state.engagements.map((e) => {
      const d = decisions.get(e.id);
      if (!d || e.status !== "open") return e;
      return { ...e, status: "released", releasedAt: at, releasedBy: actor.username, releasedByName: actor.name, back: d.back, returned: d.returned, releaseNote: note };
    }),
  };
}

// --- lecture --------------------------------------------------------------------

/** Heures écoulées depuis l'engagement (arrondi à l'heure inférieure). */
export function hoursSince(at: string, now: Date): number {
  const t = Date.parse(at);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 3_600_000)) : 0;
}

/** Ouverts d'abord, les plus anciens en tête (la relève d'abord) ; clos ensuite, les plus récents en tête. */
export function compareEngagements(a: Engagement, b: Engagement): number {
  if (a.status !== b.status) return a.status === "open" ? -1 : 1;
  if (a.status === "open") return a.assignedAt.localeCompare(b.assignedAt) || a.id.localeCompare(b.id);
  return (b.releasedAt ?? "").localeCompare(a.releasedAt ?? "") || b.id.localeCompare(a.id);
}

// --- relecture de l'état enregistré ----------------------------------------------

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const nullable = (v: unknown): string | null => (typeof v === "string" ? v : null);
const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
const numberOf = (id: string): number => {
  const m = /^AF-(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
};

function restoreEngagement(raw: unknown): Engagement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const kind = str(r.kind) as EngagementKind;
  const holderKind = str(r.holderKind) as EngagementHolderKind;
  const assignedAt = str(r.assignedAt);
  if (!numberOf(id) || !(ENGAGEMENT_KINDS as readonly string[]).includes(kind) || !(HOLDER_KINDS as readonly string[]).includes(holderKind)) return null;
  if (!str(r.resourceId) || !str(r.incidentId) || !assignedAt) return null;
  const status = r.status === "released" ? "released" : "open";
  return {
    id,
    kind,
    resourceId: str(r.resourceId),
    label: str(r.label, str(r.resourceId)),
    detail: str(r.detail),
    holderKind,
    holderId: str(r.holderId),
    holderName: str(r.holderName),
    incidentId: str(r.incidentId),
    incidentLabel: str(r.incidentLabel, str(r.incidentId)),
    mission: str(r.mission),
    qty: Math.max(1, int(r.qty)),
    status,
    assignedAt,
    assignedBy: str(r.assignedBy),
    assignedByName: str(r.assignedByName),
    releasedAt: status === "released" ? nullable(r.releasedAt) ?? assignedAt : null,
    releasedBy: status === "released" ? nullable(r.releasedBy) : null,
    releasedByName: status === "released" ? nullable(r.releasedByName) : null,
    back: nullable(r.back),
    returned: typeof r.returned === "number" ? int(r.returned) : null,
    releaseNote: str(r.releaseNote),
    ...(r.seeded === true ? { seeded: true } : {}),
  };
}

/** Relit l'état enregistré ; un engagement illisible ou en double est écarté. */
export function restoreEngagementsState(raw: unknown): EngagementsState {
  if (!raw || typeof raw !== "object") return emptyEngagementsState();
  const r = raw as Record<string, unknown>;
  const engagements: Engagement[] = [];
  const ids = new Set<string>();
  for (const e of (Array.isArray(r.engagements) ? r.engagements : []).map(restoreEngagement)) {
    if (!e || ids.has(e.id)) continue;
    ids.add(e.id);
    engagements.push(e);
  }
  return {
    engagements,
    seq: Math.max(int(r.seq), ...engagements.map((e) => numberOf(e.id)), 0),
    demoSown: r.demoSown === true,
  };
}
