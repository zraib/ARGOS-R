// ============================================================================
// IRIS — cas d'usage des communiqués : rédiger, vérifier, approuver, diffuser
//
// Le serveur dit à chacun ce qu'il peut faire de chaque communiqué (`may`) :
// l'écran montre ces gestes, et aucun autre.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  ReleaseValidationError,
  approveRelease,
  checkRelease,
  draftRelease,
  dropRelease,
  editRelease,
  findRelease,
  issueRelease,
  pendingReturn,
  recallRelease,
  returnRelease,
  sendRelease,
  speaksOfMilitary,
  type Release,
  type ReleaseActor,
  type ReleaseInput,
  type ReleasesState,
} from "@/modules/releases/domain/releases";
import {
  RELEASE_CLOCK,
  RELEASE_DIRECTORY,
  RELEASE_EVENTS,
  RELEASE_INCIDENTS,
  RELEASES_STORE,
  type ReleaseClock,
  type ReleaseDesk,
  type ReleaseDirectory,
  type ReleaseEvents,
  type ReleaseIncidents,
  type ReleasesStore,
  type ReleaseUser,
} from "@/modules/releases/ports/releases.ports";

export const RELEASE_ACTS = ["edit", "send", "check", "approve", "return", "recall", "issue", "drop", "correct"] as const;
export type ReleaseAct = (typeof RELEASE_ACTS)[number];

/** Un communiqué tel que l'écran le reçoit. */
export interface ReleaseView extends Omit<Release, "seeded"> {
  /** Ce que ce compte peut en faire maintenant. */
  may: ReleaseAct[];
  /** Il attend ce compte, ou ses pairs : le vérifier, l'approuver, le reprendre après un renvoi, le diffuser. */
  awaitsMe: boolean;
  /** Chez qui il est, ou passerait, pour les militaires. */
  desk: ReleaseDesk;
  /** Pour un lecteur militaire : le moyen que ce texte nomme et que les autorités civiles ne voient pas. */
  hiddenName?: string;
}

export interface ReleasesBoardView {
  /** Du plus récent au plus ancien. */
  releases: ReleaseView[];
  /** Les opérations pour lesquelles ce compte rédige. */
  writesFor: string[];
}

/** Ce qu'un compte est dans le circuit d'une opération. */
export interface ReleasesReader {
  user: ReleaseUser;
  civil: boolean;
  reaches(incidentId: string): boolean;
  writes(incidentId: string): boolean;
  checks(incidentId: string, desk: ReleaseDesk): boolean;
  approves(incidentId: string): boolean;
  /** Les opérations de sa portée. */
  incidentIds: string[];
}

export class ReleaseForbiddenError extends Error {}

const WHO: Record<ReleaseAct, string> = {
  edit: "La Cellule communication de la région rédige les communiqués.",
  send: "La Cellule communication de la région envoie les communiqués.",
  recall: "La Cellule communication de la région reprend ses communiqués.",
  issue: "La Cellule communication de la région diffuse les communiqués.",
  drop: "La Cellule communication de la région abandonne ses brouillons.",
  correct: "La Cellule communication de la région rédige les rectificatifs.",
  check: "Le PC FAR de l'opération vérifie les communiqués qui touchent aux militaires ; le COIA, tant qu'aucun PC FAR n'est en place.",
  approve: "Le Wali de la région approuve les communiqués.",
  return: "Ceux qui vérifient et le Wali renvoient un communiqué.",
};

@Injectable()
export class ReleasesService {
  private state: ReleasesState;

  constructor(
    @Inject(RELEASES_STORE) private readonly store: ReleasesStore,
    @Inject(RELEASE_INCIDENTS) private readonly incidents: ReleaseIncidents,
    @Inject(RELEASE_DIRECTORY) private readonly directory: ReleaseDirectory,
    @Inject(RELEASE_EVENTS) private readonly events: ReleaseEvents,
    @Inject(RELEASE_CLOCK) private readonly clock: ReleaseClock,
  ) {
    this.state = store.load();
  }

  view(reader: ReleasesReader): ReleasesBoardView {
    return {
      releases: this.state.items.filter((r) => this.sees(r, reader)).map((r) => this.shown(r, reader)),
      writesFor: reader.incidentIds.filter((id) => reader.writes(id) && this.incidents.isKept(id)),
    };
  }

  draft(input: ReleaseInput & { send?: boolean }, reader: ReleasesReader): ReleaseView {
    if (!reader.reaches(input.incidentId) || !reader.writes(input.incidentId)) throw new ReleaseForbiddenError(WHO.edit);
    if (!this.incidents.isKept(input.incidentId)) throw new ReleaseValidationError(`${input.incidentId} est archivé : on n'y rédige plus de communiqué.`);
    const { state, release } = draftRelease(this.state, input, this.actor(reader), this.now());
    return this.commit(input.send ? this.sent(state, release.id, reader) : state, release.id, reader, input.send);
  }

  edit(id: string, input: Pick<ReleaseInput, "title" | "text" | "askCheck"> & { send?: boolean }, reader: ReleasesReader): ReleaseView {
    this.assertMay("edit", id, reader);
    const state = editRelease(this.state, id, input, this.now());
    return this.commit(input.send ? this.sent(state, id, reader) : state, id, reader, input.send);
  }

  send(id: string, reader: ReleasesReader): ReleaseView {
    this.assertMay("send", id, reader);
    return this.commit(this.sent(this.state, id, reader), id, reader, true);
  }

  check(id: string, version: number, reader: ReleasesReader): ReleaseView {
    this.assertMay("check", id, reader);
    return this.commit(checkRelease(this.state, id, version, this.actor(reader), this.now()), id, reader, true);
  }

  approve(id: string, version: number, reader: ReleasesReader): ReleaseView {
    this.assertMay("approve", id, reader);
    return this.commit(approveRelease(this.state, id, version, this.actor(reader), this.now()), id, reader, true);
  }

  sendBack(id: string, note: string, reader: ReleasesReader): ReleaseView {
    this.assertMay("return", id, reader);
    const hidden = reader.civil ? undefined : this.incidents.hiddenNameIn(findRelease(this.state, id).incidentId, note);
    if (hidden) throw new ReleaseValidationError(`Les autorités civiles liront ce motif, et il nomme « ${hidden} ». Dites « une unité militaire ».`);
    return this.commit(returnRelease(this.state, id, note, this.actor(reader), this.now()), id, reader, true);
  }

  recall(id: string, reader: ReleasesReader): ReleaseView {
    this.assertMay("recall", id, reader);
    return this.commit(recallRelease(this.state, id, this.actor(reader), this.now()), id, reader);
  }

  issue(id: string, outlets: readonly string[], reader: ReleasesReader): ReleaseView {
    this.assertMay("issue", id, reader);
    const view = this.commit(issueRelease(this.state, id, outlets, this.actor(reader), this.now()), id, reader, true);
    this.incidents.note(view.incidentId, `${view.id} — communiqué diffusé : ${view.title}`);
    return view;
  }

  drop(id: string, note: string | undefined, reader: ReleasesReader): ReleaseView {
    this.assertMay("drop", id, reader);
    return this.commit(dropRelease(this.state, id, note, this.actor(reader), this.now()), id, reader);
  }

  private sent(state: ReleasesState, id: string, reader: ReleasesReader): ReleasesState {
    const r = findRelease(state, id);
    const said = `${r.title}\n${r.text}`;
    return sendRelease(state, id, speaksOfMilitary(said) || !!this.incidents.militaryNameIn(said), this.actor(reader), this.now());
  }

  private commit(state: ReleasesState, id: string, reader: ReleasesReader, tell = false): ReleaseView {
    this.state = state;
    this.store.save(state);
    const r = findRelease(state, id);
    if (tell) this.events.moved(r);
    else this.events.changed();
    return this.shown(r, reader);
  }

  /** Un brouillon jamais envoyé reste dans la Cellule communication. */
  private sees(r: Release, reader: ReleasesReader): boolean {
    return reader.reaches(r.incidentId) && (reader.writes(r.incidentId) || r.steps.some((s) => s.step === "sent"));
  }

  private assertMay(act: ReleaseAct, id: string, reader: ReleasesReader): void {
    const r = findRelease(this.state, id);
    if (!this.sees(r, reader) || !this.allowed(act, r, reader)) throw new ReleaseForbiddenError(WHO[act]);
  }

  /** Qui ce compte est dans le circuit ; le domaine dit ensuite si c'est le moment. */
  private allowed(act: ReleaseAct, r: Release, reader: ReleasesReader): boolean {
    const checks = () => reader.checks(r.incidentId, this.directory.deskOf(r.incidentId));
    if (act === "check") return checks();
    if (act === "approve") return reader.approves(r.incidentId);
    if (act === "return") return checks() || reader.approves(r.incidentId);
    return reader.writes(r.incidentId);
  }

  private may(r: Release, reader: ReleasesReader): ReleaseAct[] {
    const now: Record<Release["stage"], ReleaseAct[]> = {
      draft: ["send", "edit", "drop"],
      check: ["check", "return", "recall"],
      // Le PC FAR lit tout ce qui part au Wali et peut encore le renvoyer.
      approval: ["approve", "return", "recall"],
      approved: ["issue", "return", "recall"],
      out: ["correct"],
      dropped: [],
    };
    // Une opération archivée ne porte plus de nouveau texte.
    return now[r.stage].filter((act) => this.allowed(act, r, reader) && (act !== "correct" || this.incidents.isKept(r.incidentId)));
  }

  private shown(release: Release, reader: ReleasesReader): ReleaseView {
    const { seeded: _seeded, ...r } = release;
    const may = this.may(release, reader);
    const hiddenName = reader.civil ? undefined : this.incidents.hiddenNameIn(r.incidentId, `${r.title}\n${r.text}`);
    return {
      ...r,
      may,
      awaitsMe: may.includes("check") || may.includes("approve") || may.includes("issue") || (may.includes("send") && !!pendingReturn(release)),
      desk: this.directory.deskOf(r.incidentId),
      ...(hiddenName ? { hiddenName } : {}),
    };
  }

  private actor({ user }: ReleasesReader): ReleaseActor {
    return { by: user.username, byName: this.directory.nameOf(user.username) || user.username, byRole: user.role };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
