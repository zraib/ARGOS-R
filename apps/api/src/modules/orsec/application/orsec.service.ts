// ============================================================================
// IRIS — cas d'usage du tableau ORSEC
//
// Lire le tableau, déclencher ou lever le plan, tenir l'organigramme et la
// permanence, consigner une décision ; inscrire le déclenchement ou la levée
// d'un plan du registre (appelé par le module `plans`). L'auteur de chaque geste est le compte
// de la session (nom relu dans le registre), l'heure est celle du serveur :
// rien de cela ne vient du corps de la requête.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  ORSEC_LIMITS,
  appendEntry,
  decisionText,
  normalisePosts,
  planEntry,
  setActivation,
  type OrsecActivation,
  type OrsecActor,
  type OrsecEntry,
  type OrsecPlanEntryKind,
  type OrsecPost,
  type OrsecState,
} from "@/modules/orsec/domain/orsec";
import {
  ORSEC_CLOCK,
  ORSEC_DIRECTORY,
  ORSEC_EVENTS,
  ORSEC_STORE,
  type OrsecClock,
  type OrsecDirectory,
  type OrsecEvents,
  type OrsecStore,
} from "@/modules/orsec/ports/orsec.ports";

/** Entrées de la main courante rendues à l'écran (les plus récentes). */
export const JOURNAL_PAGE = 300;

/** Ce que l'écran reçoit. */
export interface OrsecBoardView {
  activation: OrsecActivation;
  organisation: OrsecPost[];
  duty: OrsecPost[];
  /** Main courante, la plus récente d'abord, limitée aux `JOURNAL_PAGE` dernières. */
  journal: OrsecEntry[];
  /** Entrées dans la main courante en tout. */
  journalTotal: number;
  /** Le compte peut consigner une décision (`orsec:create`). */
  canRecord: boolean;
  /** Le compte peut déclencher ou lever le plan (`orsec:update`). */
  canManage: boolean;
  /** Le compte peut tenir l'organigramme et la permanence (`orsec_roster:update`). */
  canOrganise: boolean;
}

/** Une ligne d'organigramme ou de permanence telle que l'écran l'envoie. */
export interface PostInput {
  id?: string;
  role: string;
  name: string;
  /** L'échelon, pour une fonction de l'organigramme. */
  echelon?: string;
}

/** Ce que le compte peut faire ici. */
export interface OrsecRights {
  canRecord: boolean;
  canManage: boolean;
  canOrganise: boolean;
}

@Injectable()
export class OrsecService {
  private state: OrsecState;

  constructor(
    @Inject(ORSEC_STORE) private readonly store: OrsecStore,
    @Inject(ORSEC_DIRECTORY) private readonly directory: OrsecDirectory,
    @Inject(ORSEC_EVENTS) private readonly events: OrsecEvents,
    @Inject(ORSEC_CLOCK) private readonly clock: OrsecClock,
  ) {
    this.state = store.load();
  }

  view(rights: OrsecRights): OrsecBoardView {
    const s = this.state;
    return {
      activation: { ...s.activation },
      organisation: s.organisation.map((p) => ({ ...p })),
      duty: s.duty.map((p) => ({ ...p })),
      journal: s.journal.slice(-JOURNAL_PAGE).reverse().map((e) => ({ ...e })),
      journalTotal: s.journal.length,
      ...rights,
    };
  }

  setActive(active: boolean, username: string, rights: OrsecRights): OrsecBoardView {
    this.commit(setActivation(this.state, active, this.actor(username), this.at(), this.nextId()));
    return this.view(rights);
  }

  setOrganisation(input: readonly PostInput[], rights: OrsecRights): OrsecBoardView {
    const organisation = normalisePosts(input, this.state.organisation, () => this.nextId());
    this.commit({ ...this.state, organisation });
    return this.view(rights);
  }

  setDuty(input: readonly PostInput[], rights: OrsecRights): OrsecBoardView {
    // La permanence n'est pas une chaîne : un échelon n'y veut rien dire.
    const duty = normalisePosts(input.map(({ echelon: _none, ...p }) => p), this.state.duty, () => this.nextId());
    this.commit({ ...this.state, duty });
    return this.view(rights);
  }

  record(text: string, username: string, rights: OrsecRights): OrsecBoardView {
    const body = decisionText(text);
    const actor = this.actor(username);
    const entry: OrsecEntry = { id: this.nextId(), kind: "decision", at: this.at(), author: actor.username, authorName: actor.name, text: body };
    this.commit({ ...this.state, journal: appendEntry(this.state.journal, entry) });
    return this.view(rights);
  }

  /**
   * Le registre des plans a déclenché ou levé un plan : la main courante le
   * dit, sous le nom du compte qui l'a fait. Aucun droit `orsec` n'est exigé
   * ici : le module `plans` a déjà vérifié les siens.
   */
  notePlan(kind: OrsecPlanEntryKind, label: string, username: string): void {
    this.commit(planEntry(this.state, kind, label, this.actor(username), this.at(), this.nextId()));
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = ORSEC_LIMITS;

  private actor(username: string): OrsecActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  /** Identifiant suivant ; le compteur avance dans l'état, qui l'enregistre. */
  private nextId(): string {
    this.state = { ...this.state, seq: this.state.seq + 1 };
    return `O-${this.state.seq}`;
  }

  private commit(next: OrsecState): void {
    // Le compteur a pu avancer pendant la préparation de `next` (nouvelles lignes).
    this.state = { ...next, seq: Math.max(next.seq, this.state.seq) };
    this.store.save(this.state);
    this.events.changed();
  }
}
