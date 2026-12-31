// ============================================================================
// IRIS — cas d'usage des points d'opération : écrire, lire
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { PointValidationError, publishPoint, readByCivils, type PointInput, type PointsState, type SituationPoint } from "@/modules/points/domain/points";
import {
  POINT_INCIDENTS,
  POINTS_CLOCK,
  POINTS_DIRECTORY,
  POINTS_EVENTS,
  POINTS_STORE,
  type PointActor,
  type PointIncidents,
  type PointsClock,
  type PointsDirectory,
  type PointsEvents,
  type PointsStore,
} from "@/modules/points/ports/points.ports";

/** Un point tel que l'écran le reçoit (sans le marqueur de démonstration). */
export type PointView = Omit<SituationPoint, "seeded">;

export interface PointsBoardView {
  /** Du plus récent au plus ancien. */
  points: PointView[];
  /** Les opérations pour lesquelles ce compte écrit un point. */
  writesFor: string[];
}

export interface PointsReader {
  sees(point: SituationPoint): boolean;
  writesFor: string[];
}

@Injectable()
export class PointsService {
  private state: PointsState;

  constructor(
    @Inject(POINTS_STORE) private readonly store: PointsStore,
    @Inject(POINT_INCIDENTS) private readonly incidents: PointIncidents,
    @Inject(POINTS_DIRECTORY) private readonly directory: PointsDirectory,
    @Inject(POINTS_EVENTS) private readonly events: PointsEvents,
    @Inject(POINTS_CLOCK) private readonly clock: PointsClock,
  ) {
    this.state = store.load();
  }

  view(reader: PointsReader): PointsBoardView {
    return { points: this.state.items.filter((p) => reader.sees(p)).map((p) => this.shown(p)), writesFor: reader.writesFor };
  }

  publish(input: PointInput, by: PointActor): PointView {
    if (!this.incidents.isOpen(input.incidentId)) throw new PointValidationError(`${input.incidentId} n'est pas une opération ouverte.`);
    const audience = input.audience === "civil" ? "civil" : "coia";
    const desk = this.incidents.desk(input.incidentId);
    if (readByCivils({ audience, ...(desk === "pco" ? { desk } : {}) })) {
      const named = this.incidents.hiddenMeansIn(input.incidentId, [input.situation, input.actions, input.asks].filter(Boolean).join("\n"));
      if (named) throw new PointValidationError(`Les autorités civiles liront ce texte, et il nomme « ${named} ». Dites « une unité militaire », ou partagez ce moyen avec elles sur l'incident.`);
    }
    const author = { by: by.username, byName: this.directory.nameOf(by.username) || by.username, byRole: by.role };
    const { state, point } = publishPoint(this.state, input, desk, author, this.incidents.figures(input.incidentId, audience, desk), this.clock.now().toISOString());
    this.state = state;
    this.store.save(state);
    this.incidents.note(point.incidentId, `${point.id} — ${audience === "coia" ? "synthèse au COIA" : "point de situation aux autorités civiles"} (${point.byName})`, audience);
    this.events.published(point);
    return this.shown(point);
  }

  private shown({ seeded: _seeded, ...p }: SituationPoint): PointView {
    return p;
  }
}
