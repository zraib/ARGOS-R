// ============================================================================
// IRIS — cas d'usage de la main courante : lire, inscrire, corriger, rayer
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  LogNotFoundError,
  LogValidationError,
  amendEntry,
  findEntry,
  newestFirst,
  recordEntry,
  strikeEntry,
  type LogActor,
  type LogEntry,
  type LogInput,
  type LogSide,
  type LogbookState,
} from "@/modules/logbook/domain/logbook";
import {
  LOGBOOK_CLOCK,
  LOGBOOK_DIRECTORY,
  LOGBOOK_EVENTS,
  LOGBOOK_INCIDENTS,
  LOGBOOK_STORE,
  type LogbookClock,
  type LogbookDirectory,
  type LogbookEvents,
  type LogbookIncidents,
  type LogbookStore,
} from "@/modules/logbook/ports/logbook.ports";

/** Une ligne telle que l'écran la reçoit. */
export interface LogEntryView extends Omit<LogEntry, "seeded"> {
  /** Ce compte peut la corriger et la rayer. */
  mayAmend: boolean;
}

export interface LogbookView {
  incidentId: string;
  /** De la plus récente à la plus ancienne, à l'heure des faits. */
  entries: LogEntryView[];
  /** Ce compte y inscrit une ligne. */
  writes: boolean;
}

export interface LogbookReader {
  username: string;
  role: string;
  side: LogSide;
  /** Il lit les deux mains courantes. */
  all: boolean;
  /** Sa fonction tient la main courante de son côté. */
  keeps: boolean;
  reaches(incidentId: string): boolean;
  /** Tait, pour un civil, les moyens militaires que le texte nomme. */
  mask<T>(value: T): T;
}

export class LogForbiddenError extends Error {}

@Injectable()
export class LogbookService {
  private state: LogbookState;

  constructor(
    @Inject(LOGBOOK_STORE) private readonly store: LogbookStore,
    @Inject(LOGBOOK_INCIDENTS) private readonly incidents: LogbookIncidents,
    @Inject(LOGBOOK_DIRECTORY) private readonly directory: LogbookDirectory,
    @Inject(LOGBOOK_EVENTS) private readonly events: LogbookEvents,
    @Inject(LOGBOOK_CLOCK) private readonly clock: LogbookClock,
  ) {
    this.state = store.load();
  }

  view(incidentId: string, reader: LogbookReader): LogbookView {
    this.assertReach(incidentId, reader);
    const entries = this.state.entries.filter((e) => e.incidentId === incidentId && this.sees(e, reader)).sort(newestFirst);
    return { incidentId, entries: entries.map((e) => this.shown(e, reader)), writes: this.writes(incidentId, reader) };
  }

  record(incidentId: string, input: LogInput, reader: LogbookReader): LogEntryView {
    this.assertReach(incidentId, reader);
    this.assertWrites(incidentId, reader);
    this.checkShared(incidentId, input.audience, input, reader.side);
    const { state, entry } = recordEntry(this.state, incidentId, input, reader.side, this.actor(reader), this.now());
    this.commit(state);
    return this.shown(entry, reader);
  }

  amend(incidentId: string, id: string, input: LogInput, reader: LogbookReader): LogEntryView {
    const was = this.assertMayAmend(incidentId, id, reader);
    this.checkShared(was.incidentId, input.audience ?? was.audience, input, was.side);
    const { state, entry } = amendEntry(this.state, id, input, this.actor(reader), this.now());
    if (state !== this.state) this.commit(state);
    return this.shown(entry, reader);
  }

  strike(incidentId: string, id: string, reason: string, reader: LogbookReader): LogEntryView {
    this.assertMayAmend(incidentId, id, reader);
    const { state, entry } = strikeEntry(this.state, id, reason, this.actor(reader), this.now());
    this.commit(state);
    return this.shown(entry, reader);
  }

  private commit(state: LogbookState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }

  private sees(e: LogEntry, reader: LogbookReader): boolean {
    return reader.all || e.side === reader.side || e.audience === "all";
  }

  private writes(incidentId: string, reader: LogbookReader): boolean {
    return reader.keeps && this.incidents.isOpen(incidentId);
  }

  private mayAmend(e: LogEntry, reader: LogbookReader): boolean {
    return !e.struck && this.writes(e.incidentId, reader) && (reader.all || e.side === reader.side);
  }

  private assertReach(incidentId: string, reader: LogbookReader): void {
    if (!reader.reaches(incidentId)) throw new LogNotFoundError(`Opération introuvable : ${incidentId}`);
  }

  private assertWrites(incidentId: string, reader: LogbookReader): void {
    if (!this.incidents.isOpen(incidentId)) throw new LogValidationError(`${incidentId} n'est plus en cours : sa main courante est close.`);
    if (!reader.keeps) throw new LogForbiddenError("La main courante est tenue par le PC qui conduit l'opération.");
  }

  private assertMayAmend(incidentId: string, id: string, reader: LogbookReader): LogEntry {
    this.assertReach(incidentId, reader);
    const e = findEntry(this.state, id);
    if (e.incidentId !== incidentId || !this.sees(e, reader)) throw new LogNotFoundError(`Ligne introuvable : ${id}`);
    this.assertWrites(incidentId, reader);
    if (!reader.all && e.side !== reader.side) throw new LogForbiddenError("Cette ligne est tenue par l'autre côté.");
    return e;
  }

  /** Ce que les civils liront ne nomme aucun moyen militaire qu'ils ne voient pas. */
  private checkShared(incidentId: string, audience: string | undefined, t: LogInput, side: LogSide): void {
    if (audience !== "all" || side === "civil") return;
    const hidden = this.incidents.hiddenNameIn(incidentId, [t.event, t.action, t.source].filter(Boolean).join("\n"));
    if (hidden) throw new LogValidationError(`Les autorités civiles liront cette ligne, et elle nomme « ${hidden} ». Écrivez-la autrement, ou gardez-la pour votre côté.`);
  }

  /** Partagée, une ligne montre ce qu'elle dit, pas ce qu'elle disait quand son côté la gardait. */
  private shown({ seeded: _seeded, revisions, ...e }: LogEntry, reader: LogbookReader): LogEntryView {
    const own = reader.all || e.side === reader.side;
    return { ...reader.mask({ ...e, ...(own && revisions ? { revisions } : {}) }), mayAmend: this.mayAmend(e, reader) };
  }

  private actor({ username, role }: LogbookReader): LogActor {
    return { by: username, byName: this.directory.nameOf(username) || username, byRole: role };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
