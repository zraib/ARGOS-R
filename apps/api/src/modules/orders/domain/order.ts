// ============================================================================
// ARGOS — cœur de domaine : le bon de travail (Work Order)
//
// COUCHE DOMAINE — la plus interne de l'architecture hexagonale du module.
// Elle n'importe RIEN : ni NestJS, ni Drizzle, ni `node:fs`, ni un DTO HTTP.
// C'est la garantie structurelle du principe d'inversion des dépendances :
// les règles métier ne peuvent pas dépendre d'un détail technique puisqu'elles
// n'ont aucun moyen de le nommer.
//
// L'agrégat `WorkOrder` encapsule son état (champs privés) et n'expose que des
// opérations métier. Toute transition invalide lève une erreur de domaine —
// elle ne renvoie ni `false` ni `null` : un ordre en mémoire est toujours dans
// un état valide (SRP : l'agrégat est seul responsable de ses invariants).
// ============================================================================

import { OrderRightError, OrderTransitionError, OrderValidationError, STATUS_WORDS } from "@/modules/orders/domain/order-errors";

/** Urgence opérationnelle du bon de travail. */
export const ORDER_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

/** Étapes du cycle de vie d'un bon de travail. */
export const ORDER_STATUSES = [
  "requested",
  "approved",
  "assigned",
  "inprogress",
  "done",
  "verified",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Politique de transition : état courant → états atteignables.
 * Table de données plutôt que cascade de `if` — ajouter une étape au cycle de
 * vie se fait ici, sans toucher au service ni aux adaptateurs (principe
 * ouvert/fermé).
 */
const ALLOWED_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  requested: ["approved", "cancelled"],
  approved: ["assigned", "cancelled"],
  assigned: ["inprogress", "cancelled"],
  inprogress: ["done", "cancelled"],
  // Un bon « terminé » peut être renvoyé en exécution si le contrôle échoue.
  done: ["verified", "inprogress"],
  verified: [],
  cancelled: [],
};

/** États terminaux : plus aucune mutation n'est acceptée. */
const TERMINAL: readonly OrderStatus[] = ["verified", "cancelled"];

/** États exigeant qu'un exécutant soit nommé. */
const REQUIRES_ASSIGNEE: readonly OrderStatus[] = ["assigned", "inprogress", "done", "verified"];

const MAX_SUBJECT = 200;

/**
 * Qui agit sur un bon : la cellule logistique, qui le donne et le contrôle, ou
 * le responsable de l'unité, qui l'exécute et peut en demander un (ADR 0066).
 */
export type OrderDesk = "logistics" | "unit";

/** Les pas que fait l'unité ; approuver, vérifier et renvoyer reviennent à la logistique. */
const UNIT_STEPS: readonly OrderStatus[] = ["assigned", "inprogress", "done"];

/** Le travail n'est pas fini : ces bons-là peuvent être en retard. */
const UNFINISHED: readonly OrderStatus[] = ["requested", "approved", "assigned", "inprogress"];

/**
 * Représentation sérialisable d'un bon de travail — le seul format qui
 * traverse les frontières (persistance, HTTP, événements). Les noms de champs
 * reprennent ceux déjà consommés par l'écran « Bons de travail » du frontend
 * pour que le module se branche sans adaptation côté web.
 */
export interface OrderSnapshot {
  id: string;
  subject: string;
  /** Le nom de l'unité qui exécute, tel qu'au jour du bon. */
  unit: string;
  /** L'unité elle-même. Absente des seuls bons écrits avant l'ADR 0066. */
  unitId?: string;
  /** Exécutant nommé, ou chaîne vide tant qu'aucun n'est désigné. */
  assignee: string;
  priority: OrderPriority;
  status: OrderStatus;
  /** L'échéance (ISO 8601). Un bon écrit avant l'ADR 0066 porte encore un texte libre. */
  sla: string;
  /** L'ouverture (ISO 8601) ; même réserve. */
  created: string;
  /** Matricule de celui qui a ouvert le bon. */
  openedBy?: string;
  /** Incident de rattachement, si le bon découle d'une opération. */
  incidentId?: string;
  /** La fiche de dommage que ce travail remet en état (ADR 0095). */
  damageId?: string;
  /** Motif d'annulation, renseigné uniquement à l'annulation. */
  cancelReason?: string;
  /** Ce que la logistique a trouvé à reprendre au contrôle ; tombe quand le travail est rendu de nouveau. */
  returnReason?: string;
  /** Quand le retard a été signalé : une fois par échéance. */
  lateAlertedAt?: string;
  /** Dernière modification (ISO 8601) — utile au tri et à la synchronisation. */
  updatedAt: string;
}

/** Données nécessaires à l'ouverture d'un bon de travail. */
export interface NewOrderProps {
  id: string;
  subject: string;
  unit: string;
  unitId: string;
  priority: OrderPriority;
  sla: string;
  assignee?: string;
  incidentId?: string;
  damageId?: string;
  openedBy: string;
  /** Un bon donné par la logistique est approuvé d'office ; une unité le demande. */
  desk: OrderDesk;
}

/** Ce qui se corrige sur un bon. */
export type OrderPatch = Partial<Pick<NewOrderProps, "subject" | "unit" | "unitId" | "priority" | "sla" | "incidentId">>;

/** Normalise et valide un champ texte obligatoire. */
function requireText(value: string | undefined, field: string, max = 120): string {
  const v = (value ?? "").trim();
  if (v.length === 0) throw new OrderValidationError(`Le champ « ${field} » est obligatoire.`);
  if (v.length > max) throw new OrderValidationError(`Le champ « ${field} » dépasse ${max} caractères.`);
  return v;
}

/** L'instant d'une échéance ; `null` pour les textes libres d'avant l'ADR 0066. */
export function deadlineOf(sla: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(sla)) return null;
  const at = Date.parse(sla);
  return Number.isNaN(at) ? null : at;
}

/** Le travail devait être fini, et il ne l'est pas. */
export function isLate(order: Pick<OrderSnapshot, "sla" | "status">, now: Date): boolean {
  const at = deadlineOf(order.sla);
  return at !== null && at < now.getTime() && UNFINISHED.includes(order.status);
}

/** Une échéance est un moment, et un moment à venir. */
function requireDeadline(value: string, now: Date): string {
  const at = deadlineOf(requireText(value, "échéance"));
  if (at === null) throw new OrderValidationError("L'échéance est une date et une heure.");
  if (at < now.getTime()) throw new OrderValidationError("Cette échéance est déjà passée.");
  return new Date(at).toISOString();
}

/**
 * Agrégat « bon de travail ». L'état est privé : il ne peut évoluer que par
 * les opérations métier ci-dessous, qui refusent toute transition interdite.
 */
export class WorkOrder {
  private constructor(private s: OrderSnapshot) {}

  /** Ouvre un bon : approuvé s'il vient de la logistique, à approuver s'il vient de l'unité. */
  static open(props: NewOrderProps, now: Date): WorkOrder {
    if (!ORDER_PRIORITIES.includes(props.priority)) {
      throw new OrderValidationError(`Priorité inconnue : ${String(props.priority)}.`);
    }
    const assignee = (props.assignee ?? "").trim();
    const incidentId = props.incidentId?.trim();
    return new WorkOrder({
      id: requireText(props.id, "identifiant", 32),
      subject: requireText(props.subject, "objet", MAX_SUBJECT),
      unit: requireText(props.unit, "unité"),
      unitId: requireText(props.unitId, "unité"),
      assignee,
      priority: props.priority,
      status: props.desk === "unit" ? "requested" : approvedStatus(assignee),
      sla: requireDeadline(props.sla, now),
      created: now.toISOString(),
      openedBy: props.openedBy,
      ...(incidentId ? { incidentId } : {}),
      ...(props.damageId ? { damageId: props.damageId } : {}),
      updatedAt: now.toISOString(),
    });
  }

  /**
   * Reconstitue un agrégat depuis sa forme persistée. Les invariants ne sont
   * pas rejoués : la donnée stockée a déjà été validée à l'écriture, et un
   * rejeu rendrait l'historique irrécupérable après une évolution des règles.
   */
  static restore(s: OrderSnapshot): WorkOrder {
    return new WorkOrder({ ...s });
  }

  get status(): OrderStatus {
    return this.s.status;
  }

  /** Désigne — ou remplace — l'exécutant. Un bon approuvé n'attendait que lui : il est assigné. */
  assignTo(assignee: string, now: Date): void {
    this.guardMutable();
    if (this.s.status === "done") throw new OrderTransitionError("done", "assigned", "Le travail est rendu : l'exécutant ne change plus.");
    this.s.assignee = requireText(assignee, "exécutant");
    if (this.s.status === "approved") this.s.status = "assigned";
    this.touch(now);
  }

  /** Fait évoluer le bon vers l'étape suivante du cycle de vie. */
  moveTo(next: OrderStatus, now: Date, desk: OrderDesk = "logistics", note?: string): void {
    this.guardMutable();
    const from = this.s.status;
    if (!ALLOWED_TRANSITIONS[from].includes(next)) throw new OrderTransitionError(from, next);
    const sentBack = from === "done" && next === "inprogress";
    if (desk === "unit" && (sentBack || !UNIT_STEPS.includes(next))) {
      throw new OrderRightError("Approuver, vérifier ou renvoyer un bon revient à la cellule logistique.");
    }
    if (REQUIRES_ASSIGNEE.includes(next) && this.s.assignee.length === 0) {
      throw new OrderValidationError(`Passage à « ${STATUS_WORDS[next]} » impossible : aucun exécutant n'est désigné sur le bon ${this.s.id}.`);
    }
    if (sentBack) this.s.returnReason = requireText(note, "motif du renvoi", MAX_SUBJECT);
    else if (next === "done") delete this.s.returnReason;
    this.s.status = next === "approved" ? approvedStatus(this.s.assignee) : next;
    this.touch(now);
  }

  /** Annule le bon (état terminal) en conservant le motif. L'unité retire sa demande tant qu'elle n'est pas approuvée. */
  cancel(reason: string, now: Date, desk: OrderDesk = "logistics"): void {
    this.guardMutable();
    if (!ALLOWED_TRANSITIONS[this.s.status].includes("cancelled")) throw new OrderTransitionError(this.s.status, "cancelled");
    this.guardGiven(desk);
    this.s.cancelReason = requireText(reason, "motif d'annulation");
    this.s.status = "cancelled";
    this.touch(now);
  }

  /** Corrige l'objet, l'unité, la priorité, l'échéance ou l'incident. */
  amend(patch: OrderPatch, now: Date, desk: OrderDesk = "logistics"): void {
    this.guardMutable();
    this.guardGiven(desk);
    if (patch.priority !== undefined && !ORDER_PRIORITIES.includes(patch.priority)) {
      throw new OrderValidationError(`Priorité inconnue : ${String(patch.priority)}.`);
    }
    const next: OrderSnapshot = { ...this.s };
    if (patch.subject !== undefined) next.subject = requireText(patch.subject, "objet", MAX_SUBJECT);
    if (patch.unitId !== undefined && patch.unitId !== this.s.unitId) {
      if (this.s.status === "inprogress" || this.s.status === "done") {
        throw new OrderTransitionError(this.s.status, this.s.status, "Le travail est commencé : annulez ce bon et donnez-en un autre à la nouvelle unité.");
      }
      next.unitId = requireText(patch.unitId, "unité");
      next.unit = requireText(patch.unit, "unité");
      // L'exécutant était de l'autre unité.
      next.assignee = "";
      if (next.status === "assigned") next.status = "approved";
    }
    if (patch.priority !== undefined) next.priority = patch.priority;
    if (patch.sla !== undefined && deadlineOf(patch.sla) !== deadlineOf(this.s.sla)) {
      next.sla = requireDeadline(patch.sla, now);
      delete next.lateAlertedAt;
    }
    if (patch.incidentId !== undefined) {
      const incidentId = patch.incidentId.trim();
      // Le lieu à remettre en état appartient à l'opération que le bon quitte.
      if (incidentId !== (next.incidentId ?? "")) delete next.damageId;
      if (incidentId) next.incidentId = incidentId;
      else delete next.incidentId;
    }
    this.s = next;
    this.touch(now);
  }

  /** Le retard est dit à ceux qu'il regarde. Le bon n'a pas changé : sa date de modification non plus. */
  noteLate(now: Date): void {
    this.s.lateAlertedAt = now.toISOString();
  }

  /** Forme sérialisable — seul format qui franchit les frontières du domaine. */
  snapshot(): OrderSnapshot {
    return { ...this.s };
  }

  private guardMutable(): void {
    if (TERMINAL.includes(this.s.status)) {
      throw new OrderTransitionError(this.s.status, this.s.status, `Le bon ${this.s.id} est clos ; il n'est plus modifiable.`);
    }
  }

  /** Une fois approuvé, le bon est celui de la logistique : l'unité l'exécute, elle ne le réécrit pas. */
  private guardGiven(desk: OrderDesk): void {
    if (desk === "unit" && this.s.status !== "requested") {
      throw new OrderRightError("Ce bon est donné : seule la cellule logistique le corrige ou l'annule.");
    }
  }

  private touch(now: Date): void {
    this.s.updatedAt = now.toISOString();
  }
}

/** Approuvé, et déjà assigné si l'exécutant est connu. */
function approvedStatus(assignee: string): OrderStatus {
  return assignee ? "assigned" : "approved";
}

/** Garde de type : la valeur est-elle un statut connu ? */
export function isOrderStatus(v: unknown): v is OrderStatus {
  return typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);
}

/** Garde de type : la valeur est-elle une priorité connue ? */
export function isOrderPriority(v: unknown): v is OrderPriority {
  return typeof v === "string" && (ORDER_PRIORITIES as readonly string[]).includes(v);
}
