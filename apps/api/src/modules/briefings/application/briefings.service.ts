// ============================================================================
// IRIS — cas d'usage du briefing : lire, signer, donner à l'autre côté, retirer
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  BRIEFING_PARTS,
  BriefingNotFoundError,
  BriefingValidationError,
  findBriefing,
  fixBriefing,
  giveBriefing,
  latestFirst,
  withdrawBriefing,
  type Briefing,
  type BriefingActor,
  type BriefingParts,
  type BriefingSide,
  type BriefingsState,
} from "@/modules/briefings/domain/briefings";
import {
  BRIEFINGS_CLOCK,
  BRIEFINGS_DIRECTORY,
  BRIEFINGS_EVENTS,
  BRIEFINGS_INCIDENTS,
  BRIEFINGS_STORE,
  type BriefingsClock,
  type BriefingsDirectory,
  type BriefingsEvents,
  type BriefingsIncidents,
  type BriefingsStore,
} from "@/modules/briefings/ports/briefings.ports";

/** Ce que l'autre côté lit d'un briefing ; son texte n'est rendu qu'au côté qui l'a donné. */
export interface BriefingGiftView extends BriefingActor {
  at: string;
  parts?: BriefingParts;
}

/** Un briefing retiré ; le motif reste de son côté. */
export interface BriefingWithdrawalView {
  at: string;
  by: string;
  byName: string;
  reason?: string;
}

export interface BriefingView extends BriefingActor {
  id: string;
  n: number;
  incidentId: string;
  side: BriefingSide;
  at: string;
  parts: BriefingParts;
  given?: BriefingGiftView;
  withdrawn?: BriefingWithdrawalView;
  /** Ce compte peut en donner une version à l'autre côté, et le retirer. */
  mayChange: boolean;
}

export interface BriefingsBoardView {
  incidentId: string;
  /** Du plus récent au plus ancien. */
  briefings: BriefingView[];
  /** Ce compte signe le prochain. */
  writes: boolean;
}

/** Le dernier briefing d'une opération, sans son texte. */
export interface BriefingHead {
  id: string;
  n: number;
  incidentId: string;
  side: BriefingSide;
  at: string;
  byName: string;
}

export interface BriefingsIndexView {
  /** Pour chaque opération que ce compte voit, le dernier de son côté ; à défaut, le dernier que l'autre lui a donné. */
  latest: BriefingHead[];
}

export interface BriefingsReader {
  username: string;
  role: string;
  side: BriefingSide;
  /** Il lit les briefings des deux côtés. */
  all: boolean;
  /** Sa fonction signe le briefing de son côté. */
  keeps: boolean;
  reaches(incidentId: string): boolean;
  /** Tait, pour un civil, les moyens militaires que le texte nomme. */
  mask<T>(value: T): T;
}

export class BriefingForbiddenError extends Error {}

/** Au-delà, la phrase de refus ne se lit plus. */
const NAMES_SAID = 5;

@Injectable()
export class BriefingsService {
  private state: BriefingsState;

  constructor(
    @Inject(BRIEFINGS_STORE) private readonly store: BriefingsStore,
    @Inject(BRIEFINGS_INCIDENTS) private readonly incidents: BriefingsIncidents,
    @Inject(BRIEFINGS_DIRECTORY) private readonly directory: BriefingsDirectory,
    @Inject(BRIEFINGS_EVENTS) private readonly events: BriefingsEvents,
    @Inject(BRIEFINGS_CLOCK) private readonly clock: BriefingsClock,
  ) {
    this.state = store.load();
  }

  index(reader: BriefingsReader): BriefingsIndexView {
    const seen = new Set<string>();
    const latest = this.state.briefings
      .filter((b) => !b.withdrawn && this.sees(b, reader) && reader.reaches(b.incidentId))
      .sort((a, b) => Number(b.side === reader.side) - Number(a.side === reader.side) || latestFirst(a, b))
      .filter((b) => !seen.has(b.incidentId) && !!seen.add(b.incidentId));
    return { latest: latest.map(({ id, n, incidentId, side, at, byName }) => reader.mask({ id, n, incidentId, side, at, byName })) };
  }

  board(incidentId: string, reader: BriefingsReader): BriefingsBoardView {
    this.assertReach(incidentId, reader);
    const briefings = this.state.briefings.filter((b) => b.incidentId === incidentId && this.sees(b, reader)).sort(latestFirst);
    return { incidentId, briefings: briefings.map((b) => this.shown(b, reader)), writes: this.writes(incidentId, reader) };
  }

  fix(incidentId: string, parts: Partial<BriefingParts>, reader: BriefingsReader): BriefingView {
    this.assertReach(incidentId, reader);
    this.assertWrites(incidentId, reader);
    const { state, briefing } = fixBriefing(this.state, incidentId, parts, reader.side, this.actor(reader), this.now());
    this.commit(state);
    this.events.fixed(briefing);
    return this.shown(briefing, reader);
  }

  give(incidentId: string, id: string, parts: Partial<BriefingParts>, reader: BriefingsReader): BriefingView {
    const was = this.assertMayChange(incidentId, id, reader);
    if (was.side === "military") this.checkGiven(incidentId, parts);
    const { state, briefing } = giveBriefing(this.state, id, parts, this.actor(reader), this.now());
    this.commit(state);
    this.events.given(briefing);
    return this.shown(briefing, reader);
  }

  withdraw(incidentId: string, id: string, reason: string, reader: BriefingsReader): BriefingView {
    this.assertMayChange(incidentId, id, reader);
    const { state, briefing } = withdrawBriefing(this.state, id, reason, this.actor(reader), this.now());
    this.commit(state);
    return this.shown(briefing, reader);
  }

  private commit(state: BriefingsState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }

  private owns(b: Briefing, reader: BriefingsReader): boolean {
    return reader.all || b.side === reader.side;
  }

  private sees(b: Briefing, reader: BriefingsReader): boolean {
    return this.owns(b, reader) || !!b.given;
  }

  private writes(incidentId: string, reader: BriefingsReader): boolean {
    return reader.keeps && this.incidents.isOpen(incidentId);
  }

  private assertReach(incidentId: string, reader: BriefingsReader): void {
    if (!reader.reaches(incidentId)) throw new BriefingNotFoundError(`Opération introuvable : ${incidentId}`);
  }

  private assertWrites(incidentId: string, reader: BriefingsReader): void {
    if (!this.incidents.isOpen(incidentId)) throw new BriefingValidationError(`${incidentId} n'est plus en cours : ses briefings se lisent, aucun ne s'y ajoute.`);
    if (!reader.keeps) throw new BriefingForbiddenError("Le briefing est signé par le PC qui conduit l'opération.");
  }

  private assertMayChange(incidentId: string, id: string, reader: BriefingsReader): Briefing {
    this.assertReach(incidentId, reader);
    const b = findBriefing(this.state, id);
    if (b.incidentId !== incidentId || !this.sees(b, reader)) throw new BriefingNotFoundError(`Briefing introuvable : ${id}`);
    this.assertWrites(incidentId, reader);
    if (!this.owns(b, reader)) throw new BriefingForbiddenError("Ce briefing est celui de l'autre côté.");
    return b;
  }

  /** Ce que les civils liront ne nomme aucun moyen militaire qu'ils ne voient pas. */
  private checkGiven(incidentId: string, parts: Partial<BriefingParts>): void {
    const names = this.incidents.hiddenNamesIn(incidentId, BRIEFING_PARTS.map((k) => parts[k] ?? "").join("\n"));
    if (names.length === 0) return;
    throw new BriefingValidationError(`Les autorités civiles ne voient pas : ${names.slice(0, NAMES_SAID).join(", ")}. Retirez ces noms avant de leur donner le briefing.`);
  }

  private shown(b: Briefing, reader: BriefingsReader): BriefingView {
    const own = this.owns(b, reader);
    const { seeded: _seeded, parts, given, withdrawn, ...rest } = b;
    return {
      ...reader.mask({
        ...rest,
        parts: own || !given ? parts : given.parts,
        ...(given ? { given: own ? given : { at: given.at, by: given.by, byName: given.byName, byRole: given.byRole } } : {}),
        ...(withdrawn ? { withdrawn: own ? withdrawn : { at: withdrawn.at, by: withdrawn.by, byName: withdrawn.byName } } : {}),
      }),
      mayChange: own && !withdrawn && this.writes(b.incidentId, reader),
    };
  }

  private actor({ username, role }: BriefingsReader): BriefingActor {
    return { by: username, byName: this.directory.nameOf(username) || username, byRole: role };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
