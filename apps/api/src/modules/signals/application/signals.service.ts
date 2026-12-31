// ============================================================================
// IRIS — cas d'usage des signalements : envoyer, lire, trancher
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  SignalStateError,
  SignalValidationError,
  decidable,
  decideSignal,
  sendSignal,
  type Signal,
  type SignalInput,
  type SignalSeverity,
  type SignalsState,
} from "@/modules/signals/domain/signals";
import {
  SIGNAL_INCIDENTS,
  SIGNALS_CLOCK,
  SIGNALS_DIRECTORY,
  SIGNALS_EVENTS,
  SIGNALS_STORE,
  type SignalActor,
  type SignalIncidents,
  type SignalsClock,
  type SignalsDirectory,
  type SignalsEvents,
  type SignalsStore,
} from "@/modules/signals/ports/signals.ports";

/** Un signalement tel que l'écran le reçoit (sans le marqueur de démonstration). */
export type SignalView = Omit<Signal, "seeded">;

export interface SignalsBoardView {
  /** Ceux à trancher d'abord, puis les plus récents. */
  signals: SignalView[];
  /** Le compte peut signaler (`signals:create`). */
  canSend: boolean;
  /** Le compte peut confirmer, rattacher ou écarter (`signals:update`). */
  canDecide: boolean;
}

export interface SignalsReader {
  sees(signal: Signal): boolean;
  canSend: boolean;
  canDecide: boolean;
}

/** Ce qu'on retouche en confirmant ; absent, le signalement fait foi. */
export interface Confirmation {
  type?: string;
  title?: string;
  sev?: SignalSeverity;
  note?: string;
}

@Injectable()
export class SignalsService {
  private state: SignalsState;

  constructor(
    @Inject(SIGNALS_STORE) private readonly store: SignalsStore,
    @Inject(SIGNAL_INCIDENTS) private readonly incidents: SignalIncidents,
    @Inject(SIGNALS_DIRECTORY) private readonly directory: SignalsDirectory,
    @Inject(SIGNALS_EVENTS) private readonly events: SignalsEvents,
    @Inject(SIGNALS_CLOCK) private readonly clock: SignalsClock,
  ) {
    this.state = store.load();
  }

  view(reader: SignalsReader): SignalsBoardView {
    const signals = this.state.items
      .filter((s) => reader.sees(s))
      .map(({ seeded: _seeded, ...s }) => s)
      .sort((a, b) => Number(b.state === "pending") - Number(a.state === "pending") || b.at.localeCompare(a.at));
    return { signals, canSend: reader.canSend, canDecide: reader.canDecide };
  }

  /** Un signalement que ce lecteur voit, `undefined` sinon. */
  find(id: string, reader: SignalsReader): Signal | undefined {
    return this.state.items.find((s) => s.id === id && reader.sees(s));
  }

  send(input: SignalInput, by: SignalActor): SignalView {
    this.requireType(input.type);
    const { state, signal } = sendSignal(this.state, input, { by: by.username, byName: this.nameOf(by), byRole: by.role }, this.now());
    this.commit(state);
    this.events.received(signal);
    return this.shown(signal);
  }

  /** Le signalement devient un incident. */
  confirm(id: string, input: Confirmation, by: SignalActor): SignalView {
    const s = decidable(this.state, id, by.username);
    const draft = { type: input.type?.trim() || s.type, title: input.title?.trim() || s.title, sev: input.sev ?? s.sev };
    this.requireType(draft.type);
    const incidentId = this.incidents.open(s, draft, by);
    return this.decide(id, { state: "confirmed", incidentId, note: input.note }, by);
  }

  /** C'est l'incident déjà ouvert, vu d'ailleurs. */
  attach(id: string, incidentId: string, note: string | undefined, by: SignalActor): SignalView {
    const s = decidable(this.state, id, by.username);
    if (!this.incidents.isOpenFor(incidentId, by)) throw new SignalStateError(`${incidentId} n'est pas un incident ouvert.`);
    const view = this.decide(id, { state: "attached", incidentId, note }, by);
    this.incidents.note(incidentId, `${incidentId} — signalement ${id} rattaché : ${s.title} (${s.byName})`);
    return view;
  }

  reject(id: string, note: string | undefined, by: SignalActor): SignalView {
    return this.decide(id, { state: "rejected", note }, by);
  }

  private decide(id: string, outcome: Parameters<typeof decideSignal>[2], by: SignalActor): SignalView {
    const { state, signal } = decideSignal(this.state, id, outcome, { by: by.username, byName: this.nameOf(by) }, this.now());
    this.commit(state);
    this.events.decided(signal);
    return this.shown(signal);
  }

  private requireType(type: string): void {
    if (!this.incidents.knowsType(type)) throw new SignalValidationError(`Type d'incident inconnu : ${type}`);
  }

  private shown({ seeded: _seeded, ...s }: Signal): SignalView {
    return s;
  }

  private nameOf(by: SignalActor): string {
    return this.directory.nameOf(by.username) || by.username;
  }

  private now(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: SignalsState): void {
    this.state = next;
    this.store.save(next);
  }
}
