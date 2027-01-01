// ============================================================================
// IRIS — cas d'usage du relevé des dommages
//
// Lire le relevé, ouvrir une fiche, réévaluer, corriger, retirer une fiche. L'évaluateur
// est le compte de la session (nom relu dans le registre), l'heure est celle
// du serveur : rien de cela ne vient du corps de la requête.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  DAMAGE_LIMITS,
  DamageNotFoundError,
  DamageStateError,
  openAssessment,
  reassess,
  relocate,
  removeAssessment,
  type DamageActor,
  type DamageAssessment,
  type DamageState,
  type NewAssessmentInput,
  type ReassessmentInput,
  type Site,
} from "@/modules/damage/domain/damage";
import {
  DAMAGE_CLOCK,
  DAMAGE_DIRECTORY,
  DAMAGE_EVENTS,
  DAMAGE_HOUSING,
  DAMAGE_INCIDENTS,
  DAMAGE_STORE,
  DAMAGE_WORKS,
  type DamageClock,
  type DamageDirectory,
  type DamageEvents,
  type DamageHousing,
  type DamageIncidents,
  type DamageStore,
  type DamageWork,
  type DamageWorks,
} from "@/modules/damage/ports/damage.ports";

/** Le travail qui remet le lieu en état ; l'unité ne se dit qu'à qui la voit. */
export type DamageRepairView = Omit<DamageWork, "damageId">;

/** Une fiche telle que l'écran la reçoit (sans le marqueur de démonstration). */
export interface DamageAssessmentView extends Omit<DamageAssessment, "seeded"> {
  /** Le dernier travail ouvert pour ce lieu, tant qu'il n'est pas annulé. */
  repair?: DamageRepairView;
}

/** Ce que l'écran reçoit. */
export interface DamageBoardView {
  /** Les fiches des opérations que ce compte voit, la dernière évaluée d'abord. */
  assessments: DamageAssessmentView[];
  /** Le compte peut ouvrir une fiche (`damage:create`). */
  canRecord: boolean;
  /** Le compte peut réévaluer une fiche, et la corriger (`damage:update`). */
  canReassess: boolean;
  /** Le compte peut retirer une fiche (`damage:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Qui lit : ce qu'il peut faire, et les opérations qu'il voit. */
export interface DamageReader {
  username: string;
  canRecord: boolean;
  canReassess: boolean;
  canDelete: boolean;
  reaches(incidentId: string): boolean;
}

@Injectable()
export class DamageService {
  private state: DamageState;

  constructor(
    @Inject(DAMAGE_STORE) private readonly store: DamageStore,
    @Inject(DAMAGE_DIRECTORY) private readonly directory: DamageDirectory,
    @Inject(DAMAGE_INCIDENTS) private readonly incidents: DamageIncidents,
    @Inject(DAMAGE_HOUSING) private readonly housing: DamageHousing,
    @Inject(DAMAGE_WORKS) private readonly works: DamageWorks,
    @Inject(DAMAGE_EVENTS) private readonly events: DamageEvents,
    @Inject(DAMAGE_CLOCK) private readonly clock: DamageClock,
  ) {
    this.state = store.load();
  }

  view(reader: DamageReader): DamageBoardView {
    const { canRecord, canReassess, canDelete } = reader;
    const assessments = this.state.items
      .filter((d) => this.sees(d, reader))
      .map(({ seeded: _seeded, ...d }) => ({ ...d, history: d.history.map((e) => ({ ...e })) }))
      // La dernière évaluée d'abord ; à heure égale, la fiche la plus récente.
      .sort((a, b) => b.at.localeCompare(a.at) || this.order(b.id) - this.order(a.id));
    return { assessments, canRecord, canReassess, canDelete };
  }

  /** Le relevé, avec le travail en cours ou fini de chaque lieu. */
  async withRepairs(board: DamageBoardView, seesUnit: (unitId: string) => boolean): Promise<DamageBoardView> {
    const last = new Map<string, DamageWork>();
    for (const w of await this.works.running()) if (!last.has(w.damageId)) last.set(w.damageId, w);
    return {
      ...board,
      assessments: board.assessments.map((d) => {
        const w = last.get(d.id);
        if (!w) return d;
        const { damageId: _damage, unitId, ...repair } = w;
        return { ...d, repair: { ...repair, ...(unitId && seesUnit(unitId) ? { unitId } : {}) } };
      }),
    };
  }

  /** La fiche qu'un travail va remettre en état : elle appartient à une opération en cours. */
  toRepair(id: string, reader: DamageReader): { incidentId: string } {
    const { incidentId } = this.assertSeen(id, reader);
    if (!incidentId) throw new DamageStateError("Cette fiche n'est rattachée à aucune opération : rattachez-la d'abord.");
    this.assertOpen(incidentId, reader, "L'opération est close : on n'y ouvre plus de travail.");
    return { incidentId };
  }

  record(input: NewAssessmentInput, reader: DamageReader): DamageBoardView {
    this.assertOpen(input.incidentId, reader);
    const next = openAssessment(this.state, input, this.actor(reader.username), this.at(), `EV-${this.state.seq + 1}`);
    this.commit({ ...next, seq: this.state.seq + 1 });
    return this.view(reader);
  }

  reassess(id: string, input: ReassessmentInput, reader: DamageReader): DamageBoardView {
    this.assertSeen(id, reader);
    this.commit(reassess(this.state, id, input, this.actor(reader.username), this.at()));
    return this.view(reader);
  }

  /** Corrige ce qu'est la fiche, son point ou son opération. */
  relocate(id: string, input: Partial<Site>, reader: DamageReader): DamageBoardView {
    const d = this.assertSeen(id, reader);
    if (input.incidentId !== undefined && input.incidentId !== d.incidentId) this.assertOpen(input.incidentId, reader);
    this.commit(relocate(this.state, id, input));
    return this.view(reader);
  }

  remove(id: string, reader: DamageReader): DamageBoardView {
    this.assertSeen(id, reader);
    this.commit(removeAssessment(this.state, id));
    return this.view(reader);
  }

  /** Les bâtiments d'une opération dont des habitants n'ont encore aucun abri. */
  homeless(incidentId: string): { id: string; label: string; people: number }[] {
    return this.state.items
      .filter((d) => d.incidentId === incidentId && d.displaced > 0)
      .map((d) => ({ id: d.id, label: `${d.building}, ${d.zone}`, people: d.displaced - this.housing.housedFrom(d.id, d.at) }))
      .filter((x) => x.people > 0);
  }

  /** Une opération supprimée emporte ses fiches. */
  dropIncident(incidentId: string): number {
    const items = this.state.items.filter((d) => d.incidentId !== incidentId);
    const removed = this.state.items.length - items.length;
    if (removed > 0) this.commit({ ...this.state, items });
    return removed;
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = DAMAGE_LIMITS;

  /** Une fiche se lit avec son opération ; une fiche ancienne, sans opération, reste lisible pour qu'on la rattache. */
  private sees(d: DamageAssessment, reader: DamageReader): boolean {
    return !d.incidentId || reader.reaches(d.incidentId);
  }

  private assertSeen(id: string, reader: DamageReader): DamageAssessment {
    const d = this.state.items.find((x) => x.id === id);
    if (!d || !this.sees(d, reader)) throw new DamageNotFoundError(`Fiche ${id} introuvable.`);
    return d;
  }

  private assertOpen(incidentId: string, reader: DamageReader, closed = "L'opération est close : on n'y ouvre plus de fiche."): void {
    if (!reader.reaches(incidentId)) throw new DamageNotFoundError(`Incident introuvable : ${incidentId}`);
    if (!this.incidents.isOpen(incidentId)) throw new DamageStateError(closed);
  }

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
