// ============================================================================
// IRIS — cas d'usage du relevé des dommages
//
// Lire le relevé, ouvrir une fiche, réévaluer, retirer une fiche. L'évaluateur
// est le compte de la session (nom relu dans le registre), l'heure est celle
// du serveur : rien de cela ne vient du corps de la requête.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  DAMAGE_LIMITS,
  openAssessment,
  reassess,
  removeAssessment,
  type DamageActor,
  type DamageAssessment,
  type DamageState,
  type NewAssessmentInput,
  type ReassessmentInput,
} from "@/modules/damage/domain/damage";
import {
  DAMAGE_CLOCK,
  DAMAGE_DIRECTORY,
  DAMAGE_EVENTS,
  DAMAGE_STORE,
  type DamageClock,
  type DamageDirectory,
  type DamageEvents,
  type DamageStore,
} from "@/modules/damage/ports/damage.ports";

/** Une fiche telle que l'écran la reçoit (sans le marqueur de démonstration). */
export type DamageAssessmentView = Omit<DamageAssessment, "seeded">;

/** Ce que l'écran reçoit. */
export interface DamageBoardView {
  /** Les fiches, la dernière évaluée d'abord. */
  assessments: DamageAssessmentView[];
  /** Le compte peut ouvrir une fiche (`damage:create`). */
  canRecord: boolean;
  /** Le compte peut réévaluer une fiche (`damage:update`). */
  canReassess: boolean;
  /** Le compte peut retirer une fiche (`damage:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Ce que le compte peut faire ici. */
export interface DamageRights {
  canRecord: boolean;
  canReassess: boolean;
  canDelete: boolean;
}

@Injectable()
export class DamageService {
  private state: DamageState;

  constructor(
    @Inject(DAMAGE_STORE) private readonly store: DamageStore,
    @Inject(DAMAGE_DIRECTORY) private readonly directory: DamageDirectory,
    @Inject(DAMAGE_EVENTS) private readonly events: DamageEvents,
    @Inject(DAMAGE_CLOCK) private readonly clock: DamageClock,
  ) {
    this.state = store.load();
  }

  view(rights: DamageRights): DamageBoardView {
    const assessments = this.state.items
      .map(({ seeded: _seeded, ...d }) => ({ ...d, history: d.history.map((e) => ({ ...e })) }))
      // La dernière évaluée d'abord ; à heure égale, la fiche la plus récente.
      .sort((a, b) => b.at.localeCompare(a.at) || this.order(b.id) - this.order(a.id));
    return { assessments, ...rights };
  }

  record(input: NewAssessmentInput, username: string, rights: DamageRights): DamageBoardView {
    const actor = this.actor(username);
    const at = this.at();
    const next = openAssessment(this.state, input, actor, at, `EV-${this.state.seq + 1}`);
    this.commit({ ...next, seq: this.state.seq + 1 });
    return this.view(rights);
  }

  reassess(id: string, input: ReassessmentInput, username: string, rights: DamageRights): DamageBoardView {
    this.commit(reassess(this.state, id, input, this.actor(username), this.at()));
    return this.view(rights);
  }

  remove(id: string, rights: DamageRights): DamageBoardView {
    this.commit(removeAssessment(this.state, id));
    return this.view(rights);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = DAMAGE_LIMITS;

  private order(id: string): number {
    return Number(/^EV-(\d+)$/.exec(id)?.[1] ?? 0);
  }

  private actor(username: string): DamageActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: DamageState): void {
    this.state = next;
    this.store.save(this.state);
    this.events.changed();
  }
}
