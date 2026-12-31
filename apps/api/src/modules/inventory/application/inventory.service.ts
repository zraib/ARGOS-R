// ============================================================================
// IRIS — cas d'usage du journal des mouvements de stock
//
// Lire le journal, y inscrire un mouvement (entrée, sortie, transfert,
// correction), et inscrire ce que la gestion des parcs change au stock
// (article ajouté avec un stock, stock corrigé, article retiré).
//
// L'auteur est le compte de la session (nom relu dans le registre des
// comptes), l'heure celle du serveur : rien de cela ne vient de la requête.
//
// Un Responsable Équipement n'inscrit que pour SON parc (celui qui envoie, ou
// celui qui reçoit pour une entrée) ; un compte sans parc affecté n'inscrit
// rien (refus par défaut). Les autres comptes qui ont le droit d'écrire
// (l'administration) inscrivent pour tout parc.
//
// Tout se fait sans attente entre la vérification et l'écriture : deux
// sorties simultanées ne peuvent pas prendre deux fois le même stock.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  MOVEMENT_LIMITS,
  MovementNotFoundError,
  MovementScopeError,
  compareMovements,
  deltaOf,
  readMovementInput,
  recordMovement,
  type AdjustCause,
  type InventoryState,
  type MovementActor,
  type MovementFacts,
  type MovementInput,
  type StockMovement,
} from "@/modules/inventory/domain/movements";
import {
  INVENTORY_CLOCK,
  INVENTORY_DIRECTORY,
  INVENTORY_EVENTS,
  INVENTORY_INCIDENTS,
  INVENTORY_PARKS,
  INVENTORY_STORE,
  type InventoryClock,
  type InventoryDirectory,
  type InventoryEvents,
  type InventoryIncidents,
  type InventoryParks,
  type InventoryStore,
  type ParkItem,
  type ParkRef,
} from "@/modules/inventory/ports/inventory.ports";

/** Un mouvement tel que l'écran le reçoit : sans le marqueur de démonstration. */
export type MovementView = Omit<StockMovement, "seeded">;

/** Ce que l'écran reçoit. */
export interface InventoryBoardView {
  /** Les mouvements les plus récents d'abord (au plus 500). */
  movements: MovementView[];
  /** Mouvements gardés au journal. */
  total: number;
  /** Le compte peut inscrire un mouvement. */
  canRecord: boolean;
  /** Le seul parc (identifiant d'unité) où il peut inscrire ; `null` : tous. */
  park: string | null;
  /**
   * Les parcs de la station avec leur nom, triés : de quoi nommer le parc du
   * compte et les destinations d'un transfert, même pour un compte qui ne lit
   * pas le référentiel des unités.
   */
  parks: ParkView[];
}

/** Un parc, et si ce compte y inscrit : celui de l'autre côté se lit, sans se modifier. */
export interface ParkView extends ParkRef {
  held: boolean;
}

/** Le compte qui lit ou inscrit. */
export interface InventoryReader {
  username: string;
  /** Il détient le droit d'écrire sur les parcs (`equipment:create`). */
  canRecord: boolean;
  /** Tient-il les parcs de cette unité ? Chaque côté tient les siens (ADR 0044). */
  tends: (unitId: string) => boolean;
  /** Son écriture est cantonnée à un parc (Responsable Équipement). */
  restricted: boolean;
  /** Ce parc, s'il lui est affecté. */
  park: string | null;
  /** Les incidents qu'il voit (doctrine de visibilité). */
  sees(incidentId: string): boolean;
  /** Les parcs qu'il voit : un civil ne lit pas ceux des unités militaires (ADR 0041). */
  seesPark(unitId: string): boolean;
}

/** Un changement fait par la gestion d'un parc, tel que le domaine le décrit. */
export interface ParkChange {
  kind: "created" | "stock" | "removed";
  item: ParkItem & { unit?: string };
  /** Stock avant le changement (correction seulement). */
  before?: number;
  by: string;
}

const movementId = (n: number) => `MV-${n}`;
/** L'auteur d'un changement sans compte. */
const SYSTEM: MovementActor = { username: "système", name: "Système" };

@Injectable()
export class InventoryService {
  private state: InventoryState;

  constructor(
    @Inject(INVENTORY_STORE) private readonly store: InventoryStore,
    @Inject(INVENTORY_DIRECTORY) private readonly directory: InventoryDirectory,
    @Inject(INVENTORY_PARKS) private readonly parks: InventoryParks,
    @Inject(INVENTORY_INCIDENTS) private readonly incidents: InventoryIncidents,
    @Inject(INVENTORY_EVENTS) private readonly events: InventoryEvents,
    @Inject(INVENTORY_CLOCK) private readonly clock: InventoryClock,
  ) {
    this.state = store.load();
  }

  view(reader: InventoryReader): InventoryBoardView {
    const readable = this.state.movements.filter((m) => reader.seesPark(m.unitId) && (!m.toUnitId || reader.seesPark(m.toUnitId)));
    const movements = [...readable]
      .sort(compareMovements)
      .slice(0, MOVEMENT_LIMITS.served)
      .map(({ seeded: _seeded, ...m }) => ({ ...m }));
    return {
      movements,
      total: readable.length,
      canRecord: reader.canRecord && (!reader.restricted || !!reader.park),
      park: reader.restricted ? reader.park : null,
      parks: this.parks.list().filter((p) => reader.seesPark(p.unitId)).sort((a, b) => a.name.localeCompare(b.name, "fr")).map((p) => ({ ...p, held: this.holdsPark(p.unitId, reader) })),
    };
  }

  private holdsPark(unitId: string, reader: InventoryReader): boolean {
    return reader.canRecord && reader.tends(unitId) && (!reader.restricted || reader.park === unitId);
  }

  /** Inscrit un mouvement et fait varier le stock du parc (des deux parcs pour un transfert). */
  record(input: MovementInput, reader: InventoryReader): InventoryBoardView {
    const request = readMovementInput(input);
    const item = this.parks.item(request.itemId);
    if (!item || !reader.seesPark(item.unitId)) throw new MovementNotFoundError(`Article ${request.itemId} introuvable.`);
    if (reader.restricted) {
      if (!reader.park) throw new MovementScopeError("Aucun parc d'équipement n'est affecté à ce compte : contactez l'administrateur.");
      if (item.unitId !== reader.park) throw new MovementScopeError("Hors périmètre : cet article n'est pas dans votre parc.");
    }
    if (!reader.tends(item.unitId)) throw new MovementScopeError("Ce parc est tenu par l'autre côté : adressez une demande à sa cellule logistique.");
    const unitName = this.parks.unitName(item.unitId) ?? item.unitId;
    const delta = deltaOf(request, item);

    // Tout ce qui peut être refusé l'est AVANT de toucher au stock.
    let toUnitName: string | null = null;
    if (request.type === "transfer") {
      toUnitName = reader.seesPark(request.toUnitId) ? (this.parks.unitName(request.toUnitId) ?? null) : null;
      if (toUnitName === null) throw new MovementNotFoundError(`Parc ${request.toUnitId} inconnu.`);
    }
    let incidentLabel = "";
    if (request.incidentId) {
      const label = this.incidents.labelOf(request.incidentId);
      // Inconnu ou hors de portée : la même réponse.
      if (label === undefined || !reader.sees(request.incidentId)) throw new MovementNotFoundError(`Incident ${request.incidentId} inconnu.`);
      incidentLabel = label;
    }

    const stockAfter = this.parks.shift(item.id, delta);
    let toItemId: string | null = null;
    if (request.type === "transfer") {
      toItemId = this.parks.receive(request.toUnitId, { desig: item.desig, cat: item.cat, cond: item.cond }, request.amount).itemId;
    }

    const places: Record<typeof request.type, { from: string; to: string }> = {
      in: { from: request.place, to: unitName },
      out: { from: unitName, to: request.place || incidentLabel },
      transfer: { from: unitName, to: toUnitName ?? "" },
      adjust: { from: unitName, to: "" },
    };
    this.write({
      type: request.type,
      cause: request.type === "adjust" ? "count" : null,
      item,
      unitName,
      delta,
      stockAfter,
      toUnitId: request.type === "transfer" ? request.toUnitId : null,
      toUnitName,
      toItemId,
      ...places[request.type],
      incidentId: request.incidentId || null,
      note: request.note,
      actor: this.actor(reader.username),
    });
    return this.view(reader);
  }

  /**
   * La gestion d'un parc a changé un stock : l'article ajouté avec un stock,
   * le stock corrigé à la main, l'article retiré avec ce qu'il restait. Le
   * journal l'inscrit comme une correction ; un changement sans quantité
   * (article ajouté ou retiré à zéro) n'est pas un mouvement.
   */
  parkChanged(change: ParkChange): boolean {
    const { item } = change;
    const before = change.kind === "created" ? 0 : change.kind === "removed" ? item.stock : change.before ?? item.stock;
    const after = change.kind === "removed" ? 0 : item.stock;
    if (after === before) return false;
    const cause: AdjustCause = change.kind === "stock" ? "count" : change.kind;
    const unitName = this.parks.unitName(item.unitId) ?? item.unit ?? item.unitId;
    this.write({
      type: "adjust",
      cause,
      item,
      unitName,
      delta: after - before,
      stockAfter: after,
      from: unitName,
      to: "",
      note: "",
      actor: change.by && change.by !== SYSTEM.username ? this.actor(change.by) : SYSTEM,
    });
    return true;
  }

  /** Des opérateurs ont-ils inscrit des mouvements touchant ce parc ? (Les mouvements d'exemple ne comptent pas.) */
  documentsPark(unitId: string): boolean {
    return this.state.movements.some((m) => m.seeded !== true && (m.unitId === unitId || m.toUnitId === unitId));
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = MOVEMENT_LIMITS;

  private write(facts: Omit<MovementFacts, "id" | "at">): void {
    const seq = this.state.seq + 1;
    this.state = recordMovement(this.state, { ...facts, id: movementId(seq), at: this.clock.now().toISOString() }, seq);
    this.store.save(this.state);
    this.events.changed();
  }

  private actor(username: string): MovementActor {
    return { username, name: this.directory.nameOf(username) || username };
  }
}
