// ============================================================================
// IRIS — cas d'usage des croquis : dessiner, partager, reprendre, effacer
//
// Le serveur dit à chacun ce qu'il peut faire de chaque croquis (`may`) :
// l'écran montre ces gestes, et aucun autre.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  SketchNotFoundError,
  SketchValidationError,
  addSketch,
  editSketch,
  eraseSketch,
  findSketch,
  sameAccount,
  type Sketch,
  type SketchActor,
  type SketchEdit,
  type SketchInput,
  type SketchSide,
  type SketchesState,
} from "@/modules/sketches/domain/sketches";
import {
  SKETCHES_STORE,
  SKETCH_CLOCK,
  SKETCH_DIRECTORY,
  SKETCH_EVENTS,
  SKETCH_INCIDENTS,
  type SketchClock,
  type SketchDirectory,
  type SketchEvents,
  type SketchIncidents,
  type SketchesStore,
} from "@/modules/sketches/ports/sketches.ports";

export const SKETCH_ACTS = ["edit", "erase"] as const;
export type SketchAct = (typeof SKETCH_ACTS)[number];

/** Un croquis tel que l'écran le reçoit. */
export interface SketchView extends Omit<Sketch, "seeded"> {
  /** Ce compte l'a dessiné. */
  mine: boolean;
  /** Ce que ce compte peut en faire. */
  may: SketchAct[];
}

export interface SketchesBoardView {
  /** Du plus récent au plus ancien. */
  sketches: SketchView[];
  /** Ce compte dessine. */
  draws: boolean;
}

/** Ce qu'un compte est vis-à-vis des croquis. */
export interface SketchesReader {
  username: string;
  role: string;
  side: SketchSide;
  /** Il lit les deux côtés et reprend tous les croquis partagés. */
  all: boolean;
  /** Il conduit : il nettoie la carte de son opération. */
  leads: boolean;
  /** Il dessine ; sinon, il lit. */
  draws: boolean;
  reaches(incidentId: string): boolean;
  /** Tait, pour un civil, les moyens militaires que le texte nomme. */
  mask<T>(value: T): T;
}

export class SketchForbiddenError extends Error {}

@Injectable()
export class SketchesService {
  private state: SketchesState;

  constructor(
    @Inject(SKETCHES_STORE) private readonly store: SketchesStore,
    @Inject(SKETCH_INCIDENTS) private readonly incidents: SketchIncidents,
    @Inject(SKETCH_DIRECTORY) private readonly directory: SketchDirectory,
    @Inject(SKETCH_EVENTS) private readonly events: SketchEvents,
    @Inject(SKETCH_CLOCK) private readonly clock: SketchClock,
  ) {
    this.state = store.load();
  }

  view(reader: SketchesReader): SketchesBoardView {
    return { sketches: this.state.items.filter((s) => this.sees(s, reader)).map((s) => this.shown(s, reader)).reverse(), draws: reader.draws };
  }

  draw(input: SketchInput, reader: SketchesReader): SketchView {
    this.check(input, reader);
    const { state, sketch } = addSketch(this.state, input, reader.side, this.actor(reader), this.now());
    this.commit(state);
    return this.shown(sketch, reader);
  }

  edit(id: string, edit: SketchEdit, reader: SketchesReader): SketchView {
    const was = this.assertMay("edit", id, reader);
    this.check({ label: was.label, note: was.note, incidentId: was.incidentId, audience: was.audience, ...edit }, { ...reader, side: was.side });
    const { state, sketch } = editSketch(this.state, id, edit, this.actor(reader), this.now());
    this.commit(state);
    return this.shown(sketch, reader);
  }

  erase(id: string, reader: SketchesReader): void {
    this.assertMay("erase", id, reader);
    this.commit(eraseSketch(this.state, id));
  }

  /** L'opération est à sa portée et en cours ; rien de ce qui part vers les civils ne nomme un moyen caché. */
  private check(s: Pick<SketchInput, "label" | "note" | "incidentId" | "audience">, reader: SketchesReader): void {
    if (s.incidentId) {
      if (!reader.reaches(s.incidentId)) throw new SketchNotFoundError(`Opération introuvable : ${s.incidentId}`);
      if (!this.incidents.isOpen(s.incidentId)) throw new SketchValidationError(`${s.incidentId} n'est plus en cours : on n'y dessine plus.`);
    }
    if (s.audience !== "all" || reader.side === "civil") return;
    const hidden = this.incidents.hiddenNameIn(s.incidentId || undefined, `${s.label ?? ""}\n${s.note ?? ""}`);
    if (hidden) throw new SketchValidationError(`Les autorités civiles liront ce texte, et il nomme « ${hidden} ». Écrivez-le autrement, ou gardez ce croquis pour votre côté.`);
  }

  private commit(state: SketchesState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }

  private sees(s: Sketch, reader: SketchesReader): boolean {
    if (s.incidentId && !(reader.reaches(s.incidentId) && this.incidents.isOpen(s.incidentId))) return false;
    if (sameAccount(s.by, reader.username)) return true;
    if (s.audience === "me") return false;
    return s.audience === "all" || reader.all || s.side === reader.side;
  }

  private assertMay(act: SketchAct, id: string, reader: SketchesReader): Sketch {
    const s = findSketch(this.state, id);
    if (!this.sees(s, reader)) throw new SketchNotFoundError(`Croquis introuvable : ${id}`);
    if (!this.may(s, reader).includes(act)) {
      throw new SketchForbiddenError(act === "edit" ? "Ce croquis est repris par celui qui l'a dessiné." : "Ce croquis est effacé par celui qui l'a dessiné, ou par le chef de PC de l'opération.");
    }
    return s;
  }

  /** L'auteur tient son croquis ; celui qui conduit l'opération efface ce qui encombre la carte de son côté. */
  private may(s: Sketch, reader: SketchesReader): SketchAct[] {
    if (!reader.draws) return [];
    if (reader.all || sameAccount(s.by, reader.username)) return ["edit", "erase"];
    return reader.leads && s.incidentId && s.side === reader.side ? ["erase"] : [];
  }

  private shown({ seeded: _seeded, ...s }: Sketch, reader: SketchesReader): SketchView {
    return { ...reader.mask(s), mine: sameAccount(s.by, reader.username), may: this.may(s, reader) };
  }

  private actor({ username, role }: SketchesReader): SketchActor {
    return { by: username, byName: this.directory.nameOf(username) || username, byRole: role };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
