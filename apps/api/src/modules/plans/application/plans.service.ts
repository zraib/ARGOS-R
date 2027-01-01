// ============================================================================
// IRIS — cas d'usage du registre des plans
//
// Lire le registre, inscrire un plan, modifier son contenu, le faire changer
// d'état, le déclencher ou le lever, le retirer. L'auteur de chaque geste est
// le compte de la session (nom relu dans le registre des comptes), l'heure est
// celle du serveur : rien de cela ne vient du corps de la requête.
//
// Un déclenchement ou une levée s'inscrit aussi dans la main courante de
// crise (tableau ORSEC), par le port `PlansJournal`.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  PLAN_LIMITS,
  createPlan,
  editPlan,
  planLabel,
  planNumber,
  removePlan,
  setPlanStatus,
  setPlanTriggered,
  type NewPlanInput,
  type Plan,
  type PlanActor,
  type PlanInput,
  type PlanStatus,
  type PlansState,
} from "@/modules/plans/domain/plans";
import { hazardsInText, regionsInText, type PlanHazard } from "@/modules/plans/domain/coverage";
import { REGIONS } from "@/shared/regions";
import {
  PLANS_CLOCK,
  PLANS_DIRECTORY,
  PLANS_EVENTS,
  PLANS_JOURNAL,
  PLANS_STORE,
  type PlansClock,
  type PlansDirectory,
  type PlansEvents,
  type PlansJournal,
  type PlansStore,
} from "@/modules/plans/ports/plans.ports";

/** Un plan tel que l'écran le reçoit (sans le marqueur de démonstration). */
export type PlanView = Omit<Plan, "seeded">;

/** Ce que l'écran reçoit. */
export interface PlansRegisterView {
  /** Les plans : déclenchés d'abord, puis en vigueur, en révision, brouillons, expirés ; par nom. */
  plans: PlanView[];
  /** Le compte peut inscrire un plan (`plans:create`). */
  canCreate: boolean;
  /** Le compte peut rédiger un plan et le soumettre à révision (`plans:update`). */
  canEdit: boolean;
  /** Le compte peut mettre un plan en vigueur et l'en retirer (`plans:archive`). */
  canEnforce: boolean;
  /** Le compte peut déclencher un plan en vigueur et le lever (`orsec:update`). */
  canCommand: boolean;
  /** Le compte peut retirer un plan (`plans:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Ce qu'un plan couvre : les aléas et les régions (vide : tout le pays). */
export interface PlanCoverFact {
  id: string;
  name: string;
  active: boolean;
  triggered: boolean;
  hazards: PlanHazard[];
  regions: string[];
}

/** Ce que le compte peut faire ici. */
export interface PlansRights {
  canCreate: boolean;
  canEdit: boolean;
  canEnforce: boolean;
  canCommand: boolean;
  canDelete: boolean;
}

const ORDER: Record<PlanStatus, number> = { active: 0, review: 1, draft: 2, expired: 3 };

/** « PL-031 » : trois chiffres au moins, comme les références des plans papier. */
const planId = (n: number) => `PL-${String(n).padStart(3, "0")}`;

@Injectable()
export class PlansService {
  private state: PlansState;

  constructor(
    @Inject(PLANS_STORE) private readonly store: PlansStore,
    @Inject(PLANS_DIRECTORY) private readonly directory: PlansDirectory,
    @Inject(PLANS_EVENTS) private readonly events: PlansEvents,
    @Inject(PLANS_JOURNAL) private readonly journal: PlansJournal,
    @Inject(PLANS_CLOCK) private readonly clock: PlansClock,
  ) {
    this.state = store.load();
  }

  view(rights: PlansRights): PlansRegisterView {
    const plans = this.state.items
      .map(({ seeded: _seeded, ...p }) => ({
        ...p,
        triggered: p.triggered ? { ...p.triggered } : null,
        history: p.history.map((e) => ({ ...e, ...(e.fields ? { fields: [...e.fields] } : {}) })),
      }))
      .sort(
        (a, b) =>
          Number(b.triggered !== null) - Number(a.triggered !== null) ||
          ORDER[a.status] - ORDER[b.status] ||
          a.name.localeCompare(b.name, "fr") ||
          planNumber(a.id) - planNumber(b.id),
      );
    return { plans, ...rights };
  }

  /** Ce que chaque plan couvre, pour la veille des aléas. Une zone que le référentiel ne connaît pas ne couvre aucune région. */
  facts(): PlanCoverFact[] {
    return this.state.items.map((p) => ({
      id: p.id,
      name: p.name,
      active: p.status === "active",
      triggered: p.triggered !== null,
      hazards: hazardsInText(`${p.name} ${p.type}`),
      regions: regionsInText(p.zone, REGIONS) ?? [p.zone],
    }));
  }

  create(input: NewPlanInput, username: string, rights: PlansRights): PlansRegisterView {
    const next = createPlan(this.state, input, this.actor(username), this.at(), planId(this.state.seq + 1));
    this.commit({ ...next, seq: this.state.seq + 1 });
    return this.view(rights);
  }

  edit(id: string, input: PlanInput, username: string, rights: PlansRights): PlansRegisterView {
    const next = editPlan(this.state, id, input, this.actor(username), this.at());
    // Rien n'a changé : rien à inscrire ni à diffuser.
    if (next !== this.state) this.commit(next);
    return this.view(rights);
  }

  /** L'état d'un plan, `undefined` s'il n'existe pas. */
  statusOf(id: string): PlanStatus | undefined {
    return this.state.items.find((p) => p.id === id)?.status;
  }

  setStatus(id: string, status: string, username: string, rights: PlansRights): PlansRegisterView {
    this.commit(setPlanStatus(this.state, id, status, this.actor(username), this.at()));
    return this.view(rights);
  }

  setTriggered(id: string, active: boolean, username: string, rights: PlansRights): PlansRegisterView {
    const next = setPlanTriggered(this.state, id, active, this.actor(username), this.at());
    this.commit(next);
    const plan = next.items.find((p) => p.id === id);
    if (plan) this.journal.note(active, planLabel(plan), username);
    return this.view(rights);
  }

  remove(id: string, rights: PlansRights): PlansRegisterView {
    this.commit(removePlan(this.state, id));
    return this.view(rights);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = PLAN_LIMITS;

  private actor(username: string): PlanActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: PlansState): void {
    this.state = next;
    this.store.save(this.state);
    this.events.changed();
  }
}
