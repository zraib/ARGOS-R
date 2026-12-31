// ============================================================================
// IRIS — cas d'usage des tracés : tracer, mettre en place, déplacer, lever
//
// Le serveur dit à chacun ce qu'il peut faire de chaque tracé (`may`) : l'écran
// montre ces gestes, et aucun autre.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  TracingNotFoundError,
  TracingValidationError,
  drawTracing,
  editTracing,
  eraseTracing,
  findTracing,
  liftTracing,
  measureOf,
  placeTracing,
  type Tracing,
  type TracingActor,
  type TracingDesk,
  type TracingEdit,
  type TracingInput,
  type TracingsState,
} from "@/modules/tracings/domain/tracings";
import {
  TRACINGS_STORE,
  TRACING_CLOCK,
  TRACING_DIRECTORY,
  TRACING_EVENTS,
  TRACING_INCIDENTS,
  type TracingClock,
  type TracingDirectory,
  type TracingEvents,
  type TracingIncidents,
  type TracingsStore,
  type TracingUser,
} from "@/modules/tracings/ports/tracings.ports";

export const TRACING_ACTS = ["place", "lift", "edit", "erase"] as const;
export type TracingAct = (typeof TRACING_ACTS)[number];

/** L'unité qui tient le tracé, telle que le lecteur a le droit de la connaître. */
export interface TracingHolder {
  /** Absent quand c'est une unité militaire que ce compte ne voit pas. */
  id?: string;
  name?: string;
  /** L'unité a quitté l'opération : plus personne ne le tient. */
  gone: boolean;
}

/** Un tracé tel que l'écran le reçoit. */
export interface TracingView extends Omit<Tracing, "seeded" | "unitId"> {
  /** La longueur d'un itinéraire. */
  km?: number;
  /** La surface d'un périmètre. */
  areaKm2?: number;
  unit?: TracingHolder;
  /** Ce que ce compte peut en faire maintenant. */
  may: TracingAct[];
}

export interface TracingsBoardView {
  /** Du plus récent au plus ancien. */
  tracings: TracingView[];
  /** Les opérations pour lesquelles ce compte trace. */
  drawsFor: string[];
}

/** Ce qu'un compte est vis-à-vis des tracés. */
export interface TracingsReader {
  user: TracingUser;
  /** Le PC au nom duquel il trace ; absent, il lit. */
  desk?: TracingDesk;
  /** Il agit sur les tracés de tous les PC. */
  all: boolean;
  /** Il conduit ou suit la conduite : il lit aussi ce qui n'est que prévu. */
  plans: boolean;
  reaches(incidentId: string): boolean;
  seesUnit(unitId: string): boolean;
  mask<T>(value: T): T;
  /** Les opérations de sa portée. */
  incidentIds: string[];
}

/** Un tracé avant et après un geste ; `was` absent quand il vient d'être tracé, `now` quand il est effacé. */
export interface TracingChange {
  was?: Tracing;
  now?: Tracing;
  by: { username: string; name: string };
}

export class TracingForbiddenError extends Error {}

const WHO: Record<TracingAct, string> = {
  place: "Ce tracé est mis en place par le PC qui l'a tracé, ou par le PC tactique s'il vient du PC FAR.",
  lift: "Ce tracé est levé par le PC qui l'a tracé.",
  edit: "Ce tracé est modifié par le PC qui l'a tracé.",
  erase: "Ce tracé est effacé par le PC qui l'a tracé.",
};
const DRAWERS = "Tracer revient au PC FAR (chef, planification, opérations), au PC tactique (chef, sécurité, opérations) et à la cellule opérations du PC opérationnel.";

const SAID: Record<Tracing["kind"], { active: string; lifted: string }> = {
  perimeter: { active: "Périmètre en place", lifted: "Périmètre levé" },
  roadblock: { active: "Barrage en place", lifted: "Barrage levé" },
  route: { active: "Itinéraire ouvert", lifted: "Itinéraire fermé" },
};

@Injectable()
export class TracingsService {
  private state: TracingsState;
  private readonly watchers: ((change: TracingChange) => void)[] = [];

  constructor(
    @Inject(TRACINGS_STORE) private readonly store: TracingsStore,
    @Inject(TRACING_INCIDENTS) private readonly incidents: TracingIncidents,
    @Inject(TRACING_DIRECTORY) private readonly directory: TracingDirectory,
    @Inject(TRACING_EVENTS) private readonly events: TracingEvents,
    @Inject(TRACING_CLOCK) private readonly clock: TracingClock,
  ) {
    this.state = store.load();
  }

  view(reader: TracingsReader): TracingsBoardView {
    return {
      tracings: this.state.items.filter((t) => this.sees(t, reader)).map((t) => this.shown(t, reader)).reverse(),
      drawsFor: reader.desk ? reader.incidentIds.filter((id) => this.incidents.isOpen(id)) : [],
    };
  }

  draw(input: TracingInput & { active?: boolean }, reader: TracingsReader): TracingView {
    if (!reader.reaches(input.incidentId)) throw new TracingNotFoundError(`Opération introuvable : ${input.incidentId}`);
    if (!reader.desk) throw new TracingForbiddenError(DRAWERS);
    if (!this.incidents.isOpen(input.incidentId)) throw new TracingValidationError(`${input.incidentId} n'est plus en cours : on n'y trace plus.`);
    this.check(input.incidentId, input, reader);
    const { state, tracing } = drawTracing(this.state, input, reader.desk, this.actor(reader), this.now(), input.active);
    this.commit(state);
    if (tracing.state === "active") this.tell(tracing, "active", reader);
    // Le PC FAR prévoit, le PC tactique met en place : il doit le savoir.
    else if (tracing.desk === "far") this.tell(tracing, "drawn", reader);
    this.changed({ now: tracing }, reader);
    return this.shown(tracing, reader);
  }

  edit(id: string, edit: TracingEdit, reader: TracingsReader): TracingView {
    const was = this.assertMay("edit", id, reader);
    this.check(was.incidentId, edit, reader);
    this.commit(editTracing(this.state, id, edit, this.actor(reader), this.now()));
    const t = findTracing(this.state, id);
    if (t.steps.length > was.steps.length) this.tell(t, "moved", reader);
    this.changed({ was, now: t }, reader);
    return this.shown(t, reader);
  }

  place(id: string, reader: TracingsReader): TracingView {
    const was = this.assertMay("place", id, reader);
    this.commit(placeTracing(this.state, id, this.actor(reader), this.now()));
    const t = findTracing(this.state, id);
    this.tell(t, "active", reader);
    this.changed({ was, now: t }, reader);
    return this.shown(t, reader);
  }

  lift(id: string, note: string | undefined, reader: TracingsReader): TracingView {
    const was = this.assertMay("lift", id, reader);
    this.check(was.incidentId, { note }, reader);
    this.commit(liftTracing(this.state, id, note, this.actor(reader), this.now()));
    const t = findTracing(this.state, id);
    this.tell(t, "lifted", reader);
    this.changed({ was, now: t }, reader);
    return this.shown(t, reader);
  }

  erase(id: string, reader: TracingsReader): void {
    const was = this.assertMay("erase", id, reader);
    this.commit(eraseTracing(this.state, id));
    this.changed({ was }, reader);
  }

  /** Ce qui dépend d'un tracé (les convois qui suivent un itinéraire) s'inscrit ici. */
  onChange(watch: (change: TracingChange) => void): void {
    this.watchers.push(watch);
  }

  /** Un tracé, levé ou non. */
  find(id: string): Tracing | undefined {
    return this.state.items.find((t) => t.id === id);
  }

  /** Les tracés de l'opération qui ne sont pas levés. */
  pending(incidentId: string): readonly Tracing[] {
    return this.state.items.filter((t) => t.incidentId === incidentId && t.state !== "lifted");
  }

  /** L'opération est close : ce qui n'était que prévu ne sera pas mis en place ; ce qui est sur le terrain y reste jusqu'à ce qu'on le lève (ADR 0061). */
  closeIncident(incidentId: string, only: (t: Tracing) => boolean = () => true): number {
    const planned = this.pending(incidentId).filter((t) => t.state === "planned" && only(t));
    if (planned.length > 0) this.commit(planned.reduce((state, t) => eraseTracing(state, t.id), this.state));
    return planned.length;
  }

  /** L'unité est bien sur l'opération, et rien de ce qu'on écrit n'apprend aux civils un moyen caché. */
  private check(incidentId: string, input: Pick<TracingEdit, "unitId" | "name" | "note">, reader: TracingsReader): void {
    if (input.unitId && !(this.incidents.hasUnit(incidentId, input.unitId) && reader.seesUnit(input.unitId))) {
      throw new TracingValidationError(`${input.unitId} n'est pas engagée sur ${incidentId}.`);
    }
    const hidden = this.incidents.hiddenNameIn(incidentId, `${input.name ?? ""}\n${input.note ?? ""}`);
    if (hidden) throw new TracingValidationError(`Les autorités civiles liront ce texte, et il nomme « ${hidden} ». Choisissez plutôt l'unité dans la liste.`);
  }

  private changed(change: Omit<TracingChange, "by">, reader: TracingsReader): void {
    const { by, byName } = this.actor(reader);
    for (const watch of this.watchers) watch({ ...change, by: { username: by, name: byName } });
  }

  private commit(state: TracingsState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }

  private tell(t: Tracing, step: "drawn" | "active" | "moved" | "lifted", reader: TracingsReader): void {
    const by = this.actor(reader);
    const note = step === "lifted" ? t.steps.at(-1)?.note : t.note;
    this.events.moved(t, step, { username: by.by, name: by.byName }, note);
    if (step === "active" || step === "lifted") this.incidents.note(t.incidentId, `${t.incidentId} — ${SAID[t.kind][step]} : ${t.name}`);
  }

  /** Le responsable d'une entité ne lit que ce qui est vrai sur le terrain, pas ce qui se prépare. */
  private sees(t: Tracing, reader: TracingsReader): boolean {
    return reader.reaches(t.incidentId) && this.incidents.isKept(t.incidentId) && (reader.plans || t.state !== "planned");
  }

  private assertMay(act: TracingAct, id: string, reader: TracingsReader): Tracing {
    const t = findTracing(this.state, id);
    if (!this.sees(t, reader)) throw new TracingNotFoundError(`Tracé introuvable : ${id}`);
    if (!this.allowed(act, t, reader)) throw new TracingForbiddenError(WHO[act]);
    return t;
  }

  /** Un PC tient ses tracés ; le PC FAR tient aussi ceux du PC tactique, qui met en place les siens. */
  private allowed(act: TracingAct, t: Tracing, { desk, all }: TracingsReader): boolean {
    if (all) return true;
    if (!desk) return false;
    return desk === t.desk || (desk === "far" && t.desk === "pct") || (act === "place" && desk === "pct" && t.desk === "far");
  }

  private may(t: Tracing, reader: TracingsReader): TracingAct[] {
    const now: Record<Tracing["state"], TracingAct[]> = {
      planned: this.incidents.isOpen(t.incidentId) ? ["place", "edit", "erase"] : ["erase"],
      active: ["lift", "edit"],
      lifted: [],
    };
    return now[t.state].filter((act) => this.allowed(act, t, reader));
  }

  private shown(tracing: Tracing, reader: TracingsReader): TracingView {
    const { seeded: _seeded, unitId, ...t } = tracing;
    const name = unitId && this.incidents.unitName(unitId);
    const unit: TracingHolder | undefined = unitId
      ? { ...(reader.seesUnit(unitId) ? { id: unitId, ...(name ? { name } : {}) } : {}), gone: t.state !== "lifted" && !this.incidents.hasUnit(t.incidentId, unitId) }
      : undefined;
    return { ...reader.mask(t), ...measureOf(tracing), ...(unit ? { unit } : {}), may: this.may(tracing, reader) };
  }

  private actor({ user }: TracingsReader): TracingActor {
    return { by: user.username, byName: this.directory.nameOf(user.username) || user.username, byRole: user.role };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
