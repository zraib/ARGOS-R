// ============================================================================
// IRIS — journal des mouvements de stock (domaine pur)
//
// Chaque parc d'équipement (celui d'une unité) tient des articles et leur
// stock. Le stock ne change plus « à la main » sans trace : chaque variation
// est un MOUVEMENT inscrit au journal, avec son auteur et son heure.
//
// Quatre natures :
//   - entrée     (`in`)       : le parc reçoit d'une source extérieure
//                               (base logistique, achat, don) ;
//   - sortie     (`out`)      : le parc envoie vers une destination
//                               (une zone, un poste, un incident) ;
//   - transfert  (`transfer`) : d'un parc à un autre parc de la station ;
//   - correction (`adjust`)   : le stock compté diffère du stock tenu, ou un
//                               article entre au parc ou en sort par sa
//                               gestion (cause `count`, `created`, `removed`).
//
// Une sortie ou un transfert ne peut pas prendre plus que le stock : le
// journal ne fabrique pas de matériel. Le journal est append-only : un
// mouvement inscrit ne se modifie ni ne s'efface ; une erreur se corrige par
// un mouvement inverse ou une correction.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const MOVEMENT_TYPES = ["in", "out", "transfer", "adjust"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** Pourquoi une correction : un comptage, un article mis en service, un article retiré du parc. */
export const ADJUST_CAUSES = ["count", "created", "removed"] as const;
export type AdjustCause = (typeof ADJUST_CAUSES)[number];

export const MOVEMENT_LIMITS = {
  /** Source (entrée) ou destination (sortie), en caractères. */
  placeChars: 120,
  /** Note libre. */
  noteChars: 200,
  /** Quantité d'un mouvement, au plus. */
  qty: 100_000,
  /** Mouvements gardés : au-delà, les plus anciens sortent du journal. */
  kept: 20_000,
  /** Mouvements servis à l'écran (les plus récents). */
  served: 500,
} as const;

/** L'auteur d'un mouvement : son matricule et son nom affiché. */
export interface MovementActor {
  username: string;
  name: string;
}

/** Un mouvement inscrit au journal. */
export interface StockMovement {
  /** `MV-n`, dans l'ordre d'inscription. */
  id: string;
  type: MovementType;
  /** Correction seulement : sa cause. `null` pour les trois autres natures. */
  cause: AdjustCause | null;
  /** L'article dont le stock a varié (celui du parc de départ pour un transfert). */
  itemId: string;
  /** Sa désignation au moment du mouvement (l'article peut changer de nom ou sortir du parc). */
  item: string;
  cat: string;
  /** Le parc dont le stock a varié : celui qui reçoit pour une entrée, celui qui envoie sinon. */
  unitId: string;
  unitName: string;
  /** Quantité déplacée, toujours positive (pour une correction : l'écart). */
  qty: number;
  /** Variation du stock de l'article, signée (+ entrée, − sortie et transfert, ± correction). */
  delta: number;
  /** Stock de l'article après le mouvement. */
  stockAfter: number;
  /** Transfert : le parc qui reçoit. */
  toUnitId: string | null;
  toUnitName: string | null;
  /** Transfert : l'article qui a reçu (créé s'il n'existait pas). */
  toItemId: string | null;
  /** D'où vient le matériel, tel qu'affiché. */
  from: string;
  /** Où il va, tel qu'affiché. */
  to: string;
  /** Sortie : l'incident pour lequel le matériel part, s'il y en a un. */
  incidentId: string | null;
  note: string;
  at: string;
  by: string;
  byName: string;
  /** Ligne de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

export interface InventoryState {
  /** Du plus récent au plus ancien. */
  movements: StockMovement[];
  /** Dernier numéro attribué. */
  seq: number;
}

/** Saisie refusée (400). */
export class MovementValidationError extends Error {}
/** Article, parc ou incident inconnu (404). */
export class MovementNotFoundError extends Error {}
/** Le mouvement ne tient pas : stock insuffisant, rien à corriger (409). */
export class MovementStateError extends Error {}
/** Le compte n'a pas la main sur ce parc (403). */
export class MovementScopeError extends Error {}

/** Ce que l'écran envoie pour inscrire un mouvement. */
export interface MovementInput {
  type?: unknown;
  itemId?: unknown;
  /** Entrée, sortie, transfert : la quantité. */
  qty?: unknown;
  /** Correction : le stock compté. */
  counted?: unknown;
  /** Entrée : la source. Sortie : la destination. */
  place?: unknown;
  /** Transfert : le parc qui reçoit. */
  toUnitId?: unknown;
  /** Sortie : l'incident pour lequel le matériel part (facultatif). */
  incidentId?: unknown;
  note?: unknown;
}

/** La saisie, relue et normalisée. */
export interface MovementRequest {
  type: MovementType;
  itemId: string;
  /** Quantité (entrée, sortie, transfert) ou stock compté (correction). */
  amount: number;
  place: string;
  toUnitId: string;
  incidentId: string;
  note: string;
}

function text(input: unknown, max: number, label: string): string {
  if (input === undefined || input === null) return "";
  if (typeof input !== "string") throw new MovementValidationError(`${label} : texte attendu.`);
  const v = input.trim().replace(/\s+/g, " ");
  if (v.length > max) throw new MovementValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function whole(input: unknown, min: number, label: string): number {
  if (typeof input !== "number" || !Number.isInteger(input) || input < min || input > MOVEMENT_LIMITS.qty) {
    throw new MovementValidationError(`${label} : un nombre entier entre ${min} et ${MOVEMENT_LIMITS.qty}.`);
  }
  return input;
}

/** Relit la saisie : nature connue, quantité entière, source ou destination selon la nature. */
export function readMovementInput(input: MovementInput): MovementRequest {
  const type = input.type;
  if (typeof type !== "string" || !(MOVEMENT_TYPES as readonly string[]).includes(type)) {
    throw new MovementValidationError(`Nature du mouvement : ${MOVEMENT_TYPES.join(", ")}.`);
  }
  const t = type as MovementType;
  const itemId = text(input.itemId, 40, "Article");
  if (!itemId) throw new MovementValidationError("L'article est requis.");
  const amount = t === "adjust" ? whole(input.counted, 0, "Stock compté") : whole(input.qty, 1, "Quantité");
  const place = text(input.place, MOVEMENT_LIMITS.placeChars, t === "in" ? "Source" : "Destination");
  const toUnitId = text(input.toUnitId, 40, "Parc destinataire");
  const incidentId = text(input.incidentId, 40, "Incident");
  const note = text(input.note, MOVEMENT_LIMITS.noteChars, "Note");

  if (t === "in" && !place) throw new MovementValidationError("Une entrée dit d'où vient le matériel.");
  if (t === "out" && !place && !incidentId) throw new MovementValidationError("Une sortie dit où va le matériel, ou pour quel incident.");
  if (t === "transfer" && !toUnitId) throw new MovementValidationError("Un transfert dit quel parc reçoit.");
  if (t === "adjust" && !note) throw new MovementValidationError("Une correction dit pourquoi le stock compté diffère.");
  // Les champs d'une autre nature sont ignorés plutôt que gardés : le journal ne dit que ce qui a servi.
  return {
    type: t,
    itemId,
    amount,
    place: t === "in" || t === "out" ? place : "",
    toUnitId: t === "transfer" ? toUnitId : "",
    incidentId: t === "out" ? incidentId : "",
    note,
  };
}

/** Ce que le journal sait d'un article au moment du mouvement. */
export interface MovementItem {
  id: string;
  desig: string;
  cat: string;
  unitId: string;
  stock: number;
}

/**
 * Le changement de stock qu'un mouvement demande, vérifié : une sortie ou un
 * transfert ne prend pas plus que le stock, une correction change quelque
 * chose, un transfert va vers un autre parc.
 */
export function deltaOf(request: MovementRequest, item: MovementItem): number {
  switch (request.type) {
    case "in":
      return request.amount;
    case "out":
    case "transfer":
      if (request.type === "transfer" && request.toUnitId === item.unitId) {
        throw new MovementValidationError("Un transfert va vers un autre parc.");
      }
      if (request.amount > item.stock) {
        throw new MovementStateError(`Stock insuffisant : ${item.stock} en stock pour ${item.desig}.`);
      }
      return -request.amount;
    case "adjust":
      if (request.amount === item.stock) throw new MovementStateError(`Le stock tenu est déjà ${item.stock} : rien à corriger.`);
      return request.amount - item.stock;
  }
}

/** Les champs d'un mouvement que le cas d'usage a résolus (noms, heure, auteur). */
export interface MovementFacts {
  id: string;
  type: MovementType;
  cause: AdjustCause | null;
  item: MovementItem;
  unitName: string;
  delta: number;
  stockAfter: number;
  toUnitId?: string | null;
  toUnitName?: string | null;
  toItemId?: string | null;
  from: string;
  to: string;
  incidentId?: string | null;
  note: string;
  at: string;
  actor: MovementActor;
}

/** Inscrit un mouvement en tête du journal ; au-delà de la limite, les plus anciens sortent. */
export function recordMovement(state: InventoryState, facts: MovementFacts, seq: number): InventoryState {
  const movement: StockMovement = {
    id: facts.id,
    type: facts.type,
    cause: facts.type === "adjust" ? facts.cause ?? "count" : null,
    itemId: facts.item.id,
    item: facts.item.desig,
    cat: facts.item.cat,
    unitId: facts.item.unitId,
    unitName: facts.unitName,
    qty: Math.abs(facts.delta),
    delta: facts.delta,
    stockAfter: facts.stockAfter,
    toUnitId: facts.toUnitId ?? null,
    toUnitName: facts.toUnitName ?? null,
    toItemId: facts.toItemId ?? null,
    from: facts.from,
    to: facts.to,
    incidentId: facts.incidentId ?? null,
    note: facts.note,
    at: facts.at,
    by: facts.actor.username,
    byName: facts.actor.name,
  };
  return { movements: [movement, ...state.movements].slice(0, MOVEMENT_LIMITS.kept), seq };
}

/** Le numéro d'un identifiant `MV-n` (0 s'il n'en a pas). */
export function movementNumber(id: string): number {
  const m = /^MV-(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
}

/** Du plus récent au plus ancien ; à la même heure, le dernier inscrit d'abord. */
export function compareMovements(a: StockMovement, b: StockMovement): number {
  return b.at.localeCompare(a.at) || movementNumber(b.id) - movementNumber(a.id);
}

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const int = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback);
const orNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** Relit un mouvement enregistré ; une ligne illisible est écartée. */
function restoreMovement(raw: unknown): StockMovement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const type = str(r.type) as MovementType;
  if (!movementNumber(id) || !(MOVEMENT_TYPES as readonly string[]).includes(type)) return null;
  const at = str(r.at);
  if (!at || Number.isNaN(Date.parse(at))) return null;
  const cause = str(r.cause) as AdjustCause;
  return {
    id,
    type,
    cause: type === "adjust" ? ((ADJUST_CAUSES as readonly string[]).includes(cause) ? cause : "count") : null,
    itemId: str(r.itemId),
    item: str(r.item),
    cat: str(r.cat),
    unitId: str(r.unitId),
    unitName: str(r.unitName),
    qty: Math.abs(int(r.qty)),
    delta: int(r.delta),
    stockAfter: Math.max(0, int(r.stockAfter)),
    toUnitId: orNull(r.toUnitId),
    toUnitName: orNull(r.toUnitName),
    toItemId: orNull(r.toItemId),
    from: str(r.from),
    to: str(r.to),
    incidentId: orNull(r.incidentId),
    note: str(r.note),
    at,
    by: str(r.by),
    byName: str(r.byName),
    ...(r.seeded === true ? { seeded: true } : {}),
  };
}

/** Relit l'état enregistré ; rien d'enregistré donne un journal vide. */
export function restoreInventoryState(raw: unknown): InventoryState {
  if (!raw || typeof raw !== "object") return { movements: [], seq: 0 };
  const r = raw as Record<string, unknown>;
  const movements = (Array.isArray(r.movements) ? r.movements : [])
    .map(restoreMovement)
    .filter((m): m is StockMovement => m !== null)
    .sort(compareMovements)
    .slice(0, MOVEMENT_LIMITS.kept);
  const top = Math.max(0, ...movements.map((m) => movementNumber(m.id)));
  return { movements, seq: Math.max(top, int(r.seq)) };
}
