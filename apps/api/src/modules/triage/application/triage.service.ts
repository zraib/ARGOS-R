// ============================================================================
// IRIS — cas d'usage du triage de masse
//
// Lire le tableau du triage, ouvrir, renommer, fermer ou retirer un point de
// tri, enregistrer une victime, la retrier, la faire avancer dans son
// parcours, retirer une fiche. L'auteur de chaque geste est le compte de la
// session (nom relu dans le registre des comptes), l'heure est celle du
// serveur : rien de cela ne vient du corps de la requête.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  TRIAGE_LIMITS,
  changePoint,
  moveVictim,
  openPoint,
  recordVictim,
  removePoint,
  removeVictim,
  retriageVictim,
  triageNumber,
  type MoveInput,
  type NewVictimInput,
  type PointChange,
  type RetriageInput,
  type TriageActor,
  type TriageColor,
  type TriagePoint,
  type TriageStage,
  type TriageState,
  type TriageVictim,
} from "@/modules/triage/domain/triage";
import {
  TRIAGE_CLOCK,
  TRIAGE_DIRECTORY,
  TRIAGE_EVENTS,
  TRIAGE_STORE,
  type TriageClock,
  type TriageDirectory,
  type TriageEvents,
  type TriageStore,
} from "@/modules/triage/ports/triage.ports";

/** Un point de tri tel que l'écran le reçoit (sans le marqueur de démonstration). */
export type TriagePointView = Omit<TriagePoint, "seeded">;

/** Une fiche telle que l'écran la reçoit (sans le marqueur de démonstration). */
export type TriageVictimView = Omit<TriageVictim, "seeded">;

/** Ce que l'écran reçoit. */
export interface TriageBoardView {
  /** Les points de tri : ouverts d'abord, puis dans l'ordre de leur ouverture. */
  points: TriagePointView[];
  /**
   * Les fiches, dans l'ordre où elles demandent l'attention : sur site, en
   * évacuation, admises, laissées libres ; puis rouge, jaune, vert, noir ;
   * puis la plus anciennement triée d'abord.
   */
  victims: TriageVictimView[];
  /** Le compte peut ouvrir un point et enregistrer une victime (`triage:create`). */
  canRecord: boolean;
  /** Le compte peut retrier, faire avancer une victime, renommer, fermer ou rouvrir un point (`triage:update`). */
  canUpdate: boolean;
  /** Le compte peut retirer une fiche ou un point vide (`triage:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Ce que le compte peut faire ici. */
export interface TriageRights {
  canRecord: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

const STAGE_ORDER: Record<TriageStage, number> = { site: 0, evacuating: 1, hospital: 2, released: 3 };
const COLOR_ORDER: Record<TriageColor, number> = { red: 0, yellow: 1, green: 2, black: 3 };

const pointId = (n: number) => `TP-${n}`;
const victimId = (n: number) => `TV-${n}`;

@Injectable()
export class TriageService {
  private state: TriageState;

  constructor(
    @Inject(TRIAGE_STORE) private readonly store: TriageStore,
    @Inject(TRIAGE_DIRECTORY) private readonly directory: TriageDirectory,
    @Inject(TRIAGE_EVENTS) private readonly events: TriageEvents,
    @Inject(TRIAGE_CLOCK) private readonly clock: TriageClock,
  ) {
    this.state = store.load();
  }

  view(rights: TriageRights): TriageBoardView {
    const points = this.state.points
      .map(({ seeded: _seeded, ...p }) => ({ ...p }))
      .sort((a, b) => Number(b.open) - Number(a.open) || triageNumber(a.id) - triageNumber(b.id));
    const victims = this.state.victims
      .map(({ seeded: _seeded, ...v }) => ({ ...v, history: v.history.map((e) => ({ ...e })) }))
      .sort(
        (a, b) =>
          STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] ||
          COLOR_ORDER[a.color] - COLOR_ORDER[b.color] ||
          a.triagedAt.localeCompare(b.triagedAt) ||
          triageNumber(a.id) - triageNumber(b.id),
      );
    return { points, victims, ...rights };
  }

  openPoint(name: string, username: string, rights: TriageRights): TriageBoardView {
    const next = openPoint(this.state, name, this.actor(username), this.at(), pointId(this.state.pointSeq + 1));
    this.commit({ ...next, pointSeq: this.state.pointSeq + 1 });
    return this.view(rights);
  }

  changePoint(id: string, change: PointChange, rights: TriageRights): TriageBoardView {
    const next = changePoint(this.state, id, change, this.at());
    // Rien n'a changé : rien à inscrire ni à diffuser.
    if (next !== this.state) this.commit(next);
    return this.view(rights);
  }

  removePoint(id: string, rights: TriageRights): TriageBoardView {
    this.commit(removePoint(this.state, id));
    return this.view(rights);
  }

  record(input: NewVictimInput, username: string, rights: TriageRights): TriageBoardView {
    const next = recordVictim(this.state, input, this.actor(username), this.at(), victimId(this.state.victimSeq + 1));
    this.commit({ ...next, victimSeq: this.state.victimSeq + 1 });
    return this.view(rights);
  }

  retriage(id: string, input: RetriageInput, username: string, rights: TriageRights): TriageBoardView {
    this.commit(retriageVictim(this.state, id, input, this.actor(username), this.at()));
    return this.view(rights);
  }

  move(id: string, input: MoveInput, username: string, rights: TriageRights): TriageBoardView {
    this.commit(moveVictim(this.state, id, input, this.actor(username), this.at()));
    return this.view(rights);
  }

  removeVictim(id: string, rights: TriageRights): TriageBoardView {
    this.commit(removeVictim(this.state, id));
    return this.view(rights);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = TRIAGE_LIMITS;

  private actor(username: string): TriageActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: TriageState): void {
    this.state = next;
    this.store.save(this.state);
    this.events.changed();
  }
}
