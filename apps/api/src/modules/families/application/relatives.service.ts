// ============================================================================
// IRIS — cas d'usage : la recherche d'un proche
//
// Les traces se relisent à chaque fois dans les registres : une personne
// reconnue à l'hôpital, puis transférée ou décédée, se lit là où elle est.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { HouseholdsService } from "@/modules/families/application/households.service";
import {
  ask,
  call,
  close,
  conclusive,
  dismiss,
  dropIncident,
  find,
  proposals,
  recognise,
  RelativeConflictError,
  RelativeNotFoundError,
  RelativeValidationError,
  reopen,
  review,
  revise,
  search,
  type Caller,
  type Hit,
  type RelativeRequest,
  type RequestInput,
  type RequestsState,
  type Sought,
  type Trace,
} from "@/modules/families/domain/relatives";
import {
  FAMILIES_CLOCK,
  FAMILIES_DIRECTORY,
  FAMILIES_EVENTS,
  REQUESTS_STORE,
  TRACE_REGISTERS,
  type FamiliesClock,
  type FamiliesDirectory,
  type FamiliesEvents,
  type RequestsStore,
  type TraceRegisters,
} from "@/modules/families/ports/families.ports";

export interface HitView extends Hit {
  /** Apparue après l'inscription de la demande (ISO 8601). */
  newSince?: string;
}

export interface RelativeRequestView extends Omit<RelativeRequest, "known" | "dismissed" | "seeded" | "match"> {
  /** Ce que les registres proposent aujourd'hui, le plus proche d'abord ; vide une fois la demande fermée. */
  hits: HitView[];
  /** La personne reconnue, telle que les registres la connaissent maintenant. */
  match?: RelativeRequest["match"] & {
    /** Sait-on ce qu'elle est devenue ? Non pour une disparue, ni pour un mort dont l'identité n'est pas signée. */
    conclusive: boolean;
    /** Le registre ne la porte plus : ce qu'on lit est ce qui avait été reconnu. */
    lost?: true;
  };
}

export interface RelativesBoardView {
  /** Les demandes ouvertes d'abord, puis les fermées ; la plus récente en tête. */
  requests: RelativeRequestView[];
  /** Les opérations pour lesquelles ce compte inscrit une demande. */
  opensFor: string[];
  canKeep: boolean;
}

export interface RelativesReader {
  username: string;
  canKeep: boolean;
  opensFor: string[];
  reaches(incidentId: string): boolean;
}

@Injectable()
export class RelativesService {
  private state: RequestsState;

  constructor(
    @Inject(REQUESTS_STORE) private readonly store: RequestsStore,
    @Inject(TRACE_REGISTERS) private readonly registers: TraceRegisters,
    private readonly households: HouseholdsService,
    @Inject(FAMILIES_DIRECTORY) private readonly directory: FamiliesDirectory,
    @Inject(FAMILIES_EVENTS) private readonly events: FamiliesEvents,
    @Inject(FAMILIES_CLOCK) private readonly clock: FamiliesClock,
  ) {
    this.state = store.load();
  }

  view(reader: RelativesReader): RelativesBoardView {
    const traces = this.traces();
    const seen = this.state.items.filter((r) => reader.reaches(r.incidentId));
    const rank = (r: RelativeRequest) => (r.stage === "closed" ? 1 : 0);
    return {
      requests: seen.sort((a, b) => rank(a) - rank(b) || b.at.localeCompare(a.at)).map((r) => this.shown(r, traces)),
      opensFor: reader.opensFor,
      canKeep: reader.canKeep,
    };
  }

  /** Cherche sans rien inscrire : ce que l'opérateur lit pendant que la famille parle. */
  preview(sought: Sought): Hit[] {
    return search(sought, this.traces());
  }

  ask(input: RequestInput, reader: RelativesReader): RelativesBoardView {
    if (!reader.opensFor.includes(input.incidentId)) throw new RelativeValidationError(`${input.incidentId} n'est pas une opération ouverte que vous suivez.`);
    return this.apply(ask(this.state, input, this.traces(), this.author(reader), this.now()), reader);
  }

  revise(id: string, input: { caller?: Caller; sought?: Sought }, reader: RelativesReader): RelativesBoardView {
    return this.apply(revise(this.state, this.of(id, reader), input, this.traces(), this.now()), reader);
  }

  recognise(id: string, key: string, reader: RelativesReader): RelativesBoardView {
    const trace = this.traces().find((t) => t.key === key);
    if (!trace) throw new RelativeConflictError("Cette fiche n'est plus dans les registres. Relancez la recherche.");
    return this.apply(recognise(this.state, this.of(id, reader), trace, this.author(reader), this.now()), reader);
  }

  dismiss(id: string, key: string, reader: RelativesReader): RelativesBoardView {
    return this.apply(dismiss(this.state, this.of(id, reader), key, this.now()), reader);
  }

  call(id: string, input: { result: string; note?: string }, reader: RelativesReader): RelativesBoardView {
    const r = this.of(id, reader);
    const current = this.traces().find((t) => t.key === r.match?.trace.key);
    return this.apply(call(this.state, r, current, input, this.author(reader), this.now()), reader);
  }

  close(id: string, input: { how: string; note?: string }, reader: RelativesReader): RelativesBoardView {
    return this.apply(close(this.state, this.of(id, reader), input, this.author(reader), this.now()), reader);
  }

  reopen(id: string, reader: RelativesReader): RelativesBoardView {
    return this.apply(reopen(this.state, this.of(id, reader), this.now()), reader);
  }

  /** Relit les demandes ouvertes et alerte sur ce qui est nouveau ; rend le nombre d'alertes. */
  review(): number {
    if (this.state.items.every((r) => r.stage === "closed")) return 0;
    const { state, news } = review(this.state, this.traces(), this.now());
    if (state === this.state) return 0;
    this.save(state);
    news.forEach((n) => this.events.news(n));
    return news.length;
  }

  dropIncident(incidentId: string): number {
    const { state, removed } = dropIncident(this.state, incidentId);
    if (removed > 0) this.save(state);
    return removed;
  }

  documents(incidentId: string): boolean {
    return this.state.items.some((r) => r.incidentId === incidentId && !r.seeded);
  }

  private traces(): Trace[] {
    return [...this.households.traces(), ...this.registers.traces()];
  }

  /** Hors de portée ou inconnue : la même réponse. */
  private of(id: string, reader: RelativesReader): RelativeRequest {
    const r = find(this.state, id);
    if (!reader.reaches(r.incidentId)) throw new RelativeNotFoundError(`Demande introuvable : ${id}`);
    return r;
  }

  private apply(next: { state: RequestsState }, reader: RelativesReader): RelativesBoardView {
    this.save(next.state);
    return this.view(reader);
  }

  private save(state: RequestsState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }

  private author(reader: RelativesReader) {
    return { by: reader.username, byName: this.directory.nameOf(reader.username) || reader.username };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }

  private shown(r: RelativeRequest, traces: readonly Trace[]): RelativeRequestView {
    const { known, dismissed: _dismissed, seeded: _seeded, match, ...rest } = r;
    const current = match && traces.find((t) => t.key === match.trace.key);
    const trace = current ?? match?.trace;
    return {
      ...rest,
      hits: r.stage === "closed" ? [] : proposals(r, traces).map((h) => (known[h.key] === r.at ? h : { ...h, newSince: known[h.key] ?? this.now() })),
      ...(match && trace ? { match: { ...match, trace, conclusive: conclusive(trace), ...(current ? {} : { lost: true as const }) } } : {}),
    };
  }
}
