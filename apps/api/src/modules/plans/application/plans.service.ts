// ============================================================================
// IRIS — cas d'usage du registre des plans
//
// Lire le registre, inscrire un plan, modifier son contenu, le faire changer
// d'état, le déclencher, cocher ses actions, le lever, le retirer. L'auteur de
// chaque geste est le compte de la session (nom relu dans le registre des
// comptes), l'heure est celle du serveur : rien de cela ne vient du corps de la
// requête.
//
// Un plan déclenché agit (ADR 0084) : ceux à qui il confie une action sont
// prévenus, l'opération visée l'apprend par son fil, et la main courante ORSEC
// inscrit le déclenchement, chaque action faite et la levée.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  PLAN_LIMITS,
  PlanStateError,
  PlanValidationError,
  coversRegion,
  createPlan,
  editPlan,
  planLabel,
  planNumber,
  removePlan,
  setActionDone,
  setPlanStatus,
  standPlanDown,
  triggerPlan,
  type NewPlanInput,
  type Plan,
  type PlanAction,
  type PlanActor,
  type PlanInput,
  type PlanStatus,
  type PlansState,
} from "@/modules/plans/domain/plans";
import type { PlanHazard } from "@/modules/plans/domain/coverage";
import {
  PLANS_CLOCK,
  PLANS_DIRECTORY,
  PLANS_EVENTS,
  PLANS_INCIDENTS,
  PLANS_JOURNAL,
  PLANS_STORE,
  type PlanCall,
  type PlansClock,
  type PlansDirectory,
  type PlansEvents,
  type PlansIncidents,
  type PlansJournal,
  type PlansStore,
} from "@/modules/plans/ports/plans.ports";
import type { Role } from "@/shared/permissions";

/** Une action telle que l'écran la reçoit : faite ou non, pour quand, et si le compte peut la cocher. */
export interface PlanActionView extends PlanAction {
  /** Faite, depuis le déclenchement en cours ; null sinon. */
  done: { at: string; by: string; byName: string } | null;
  /** L'heure à tenir ; null tant que le plan n'est pas déclenché. */
  dueAt: string | null;
  /** Le compte tient la fonction qui s'en charge, ou la main courante. */
  mayDo: boolean;
}

/** Le déclenchement tel que l'écran le reçoit. */
export interface PlanTriggerView {
  since: string;
  by: string;
  byName: string;
  /** L'opération visée, quand le compte la voit. */
  incidentId?: string;
  incidentTitle?: string;
  /** Le plan vise une opération que le compte ne voit pas. */
  incidentElsewhere?: boolean;
}

/** Un plan tel que l'écran le reçoit (sans le marqueur de démonstration). */
export interface PlanView extends Omit<Plan, "seeded" | "actions" | "triggered"> {
  actions: PlanActionView[];
  triggered: PlanTriggerView | null;
  /** Le plan se décide au niveau du compte : dans sa région, ou partout pour un compte national. */
  within: boolean;
}

/** Ce que le compte peut faire ici. */
export interface PlansRights {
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

/** Ce que l'écran reçoit. */
export interface PlansRegisterView extends PlansRights {
  /** Les plans : déclenchés d'abord, puis en vigueur, en révision, brouillons, expirés ; par nom. */
  plans: PlanView[];
}

/** Qui lit : ses droits, sa fonction, sa région et les opérations qu'il voit. */
export interface PlansReader extends PlansRights {
  username: string;
  role: Role;
  /** La région du compte (Wali, Place d'Armes, PC opérationnel) ; absente pour un compte national. */
  region?: string;
  /** Le compte tient la main courante (`orsec:create`) : il coche pour tous. */
  canRecord: boolean;
  sees: (incidentId: string) => boolean;
}

/** Ce qu'un plan couvre, pour la veille des aléas. */
export interface PlanCoverFact {
  id: string;
  name: string;
  active: boolean;
  triggered: boolean;
  hazards: PlanHazard[];
  /** Vide : tout le pays. */
  regions: string[];
}

/** Le geste revient à une autre région, ou à une autre fonction. */
export class PlanForbiddenError extends Error {}

const ORDER: Record<PlanStatus, number> = { active: 0, review: 1, draft: 2, expired: 3 };

/** « PL-031 » : trois chiffres au moins, comme les références des plans papier. */
const planId = (n: number) => `PL-${String(n).padStart(3, "0")}`;

/** Un plan national se décide au niveau national ; un plan régional, aussi dans sa région. */
const decidedBy = (plan: Pick<Plan, "national" | "regions">, { region }: PlansReader): boolean => !region || (!plan.national && plan.regions.includes(region));

const rightsOf = ({ canCreate, canEdit, canEnforce, canCommand, canDelete }: PlansRights): PlansRights => ({ canCreate, canEdit, canEnforce, canCommand, canDelete });

@Injectable()
export class PlansService {
  private state: PlansState;

  constructor(
    @Inject(PLANS_STORE) private readonly store: PlansStore,
    @Inject(PLANS_DIRECTORY) private readonly directory: PlansDirectory,
    @Inject(PLANS_EVENTS) private readonly events: PlansEvents,
    @Inject(PLANS_JOURNAL) private readonly journal: PlansJournal,
    @Inject(PLANS_INCIDENTS) private readonly incidents: Pick<PlansIncidents, "open" | "titleOf" | "note">,
    @Inject(PLANS_CLOCK) private readonly clock: PlansClock,
  ) {
    this.state = store.load();
  }

  view(reader: PlansReader): PlansRegisterView {
    const plans = this.state.items
      .map((p) => this.planFor(p, reader))
      .sort(
        (a, b) =>
          Number(b.triggered !== null) - Number(a.triggered !== null) ||
          ORDER[a.status] - ORDER[b.status] ||
          a.name.localeCompare(b.name, "fr") ||
          planNumber(a.id) - planNumber(b.id),
      );
    return { plans, ...rightsOf(reader) };
  }

  /** Ce que chaque plan couvre. Un plan dont le territoire reste à préciser ne couvre rien. */
  facts(): PlanCoverFact[] {
    return this.state.items.map((p) => ({
      id: p.id,
      name: p.name,
      active: p.status === "active",
      triggered: p.triggered !== null,
      hazards: p.national || p.regions.length > 0 ? [...p.hazards] : [],
      regions: [...p.regions],
    }));
  }

  create(input: NewPlanInput, reader: PlansReader): PlansRegisterView {
    const next = createPlan(this.state, input, this.actor(reader), this.at(), planId(this.state.seq + 1));
    const made = next.items[next.items.length - 1];
    if (made.status === "active") this.assertEnforces(made, reader);
    this.commit({ ...next, seq: this.state.seq + 1 });
    return this.view(reader);
  }

  edit(id: string, input: PlanInput, reader: PlansReader): PlansRegisterView {
    const next = editPlan(this.state, id, input, this.actor(reader), this.at());
    // Rien n'a changé : rien à inscrire ni à diffuser.
    if (next !== this.state) this.commit(next);
    return this.view(reader);
  }

  /** Mettre un plan en vigueur, ou l'en sortir, demande plus que le rédiger. */
  setStatus(id: string, status: string, reader: PlansReader): PlansRegisterView {
    const plan = this.find(id);
    if (plan && (status === "active" || plan.status === "active")) this.assertEnforces(plan, reader);
    this.commit(setPlanStatus(this.state, id, status, this.actor(reader), this.at()));
    return this.view(reader);
  }

  trigger(id: string, incidentId: string | undefined, reader: PlansReader): PlansRegisterView {
    const plan = this.find(id);
    if (plan) this.assertWithin(plan, reader);
    const operation = incidentId === undefined ? undefined : this.incidents.open(incidentId);
    if (incidentId !== undefined && (!operation || !reader.sees(incidentId))) throw new PlanValidationError("Cette opération n'est pas ouverte, ou n'est pas la vôtre.");
    if (plan && operation && !coversRegion(plan, operation.region)) throw new PlanStateError("Ce plan ne couvre pas la région de cette opération.");
    const next = triggerPlan(this.state, id, incidentId, this.actor(reader), this.at());
    this.commit(next);
    this.announce("triggered", next.items.find((p) => p.id === id)!, next.items.find((p) => p.id === id)!.actions, incidentId, reader.username);
    return this.view(reader);
  }

  standDown(id: string, reader: PlansReader): PlansRegisterView {
    const plan = this.find(id);
    if (plan) this.assertWithin(plan, reader);
    this.lower(id, plan?.triggered?.incidentId, reader.username);
    return this.view(reader);
  }

  /** Les plans déclenchés pour une opération, et ce qui leur reste à faire. */
  serving(incidentId: string): { id: string; name: string; left: number }[] {
    return this.state.items.filter((p) => p.triggered?.incidentId === incidentId).map((p) => ({ id: p.id, name: p.name, left: p.actions.length - p.triggered!.done.length }));
  }

  /** L'opération est close ou retirée : ses plans sont levés, et plus personne n'attend leurs actions. */
  endFor(incidentId: string, username: string, removed = false): number {
    const served = this.serving(incidentId);
    for (const { id } of served) this.lower(id, removed ? undefined : incidentId, username);
    return served.length;
  }

  /** Un opérateur a déclenché pour cette opération un plan qui n'est pas de démonstration. */
  documents(incidentId: string): boolean {
    return this.state.items.some((p) => p.seeded !== true && p.triggered?.incidentId === incidentId);
  }

  /** Coche une action, ou la décoche : celui qui tient la fonction, ou qui tient la main courante. */
  setDone(id: string, actionId: string, done: boolean, reader: PlansReader): PlansRegisterView {
    const plan = this.find(id);
    const action = plan?.actions.find((a) => a.id === actionId);
    if (plan?.triggered && action && !this.mayDo(plan, action, reader)) throw new PlanForbiddenError("Cette action revient à une autre fonction, ou à une autre région.");
    this.commit(setActionDone(this.state, id, actionId, done, this.actor(reader), this.at()));
    this.journal.note(done ? "plan_action" : "plan_action_undone", `${planLabel(plan!)} : ${action!.text}`, reader.username);
    return this.view(reader);
  }

  remove(id: string, reader: PlansReader): PlansRegisterView {
    this.commit(removePlan(this.state, id));
    return this.view(reader);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = PLAN_LIMITS;

  private find(id: string): Plan | undefined {
    return this.state.items.find((p) => p.id === id);
  }

  private planFor({ seeded: _seeded, triggered: t, ...p }: Plan, reader: PlansReader): PlanView {
    const done = new Map((t?.done ?? []).map((d) => [d.id, d]));
    const seen = (incidentId: string | undefined) => incidentId !== undefined && reader.sees(incidentId);
    return {
      ...p,
      hazards: [...p.hazards],
      regions: [...p.regions],
      within: decidedBy(p, reader),
      actions: p.actions.map((a) => {
        const d = done.get(a.id);
        return {
          ...a,
          done: d ? { at: d.at, by: d.by, byName: d.byName } : null,
          dueAt: t ? new Date(Date.parse(t.since) + a.delay * 60_000).toISOString() : null,
          mayDo: t !== null && this.mayDo({ ...p, triggered: t }, a, reader),
        };
      }),
      triggered: t && {
        since: t.since,
        by: t.by,
        byName: t.byName,
        ...(t.incidentId ? (seen(t.incidentId) ? { incidentId: t.incidentId, incidentTitle: this.incidents.titleOf(t.incidentId) ?? t.incidentId } : { incidentElsewhere: true }) : {}),
      },
      // Une opération que le compte ne voit pas se tait aussi dans l'historique.
      history: p.history.map(({ incidentId, ...e }) => ({ ...e, ...(e.fields ? { fields: [...e.fields] } : {}), ...(seen(incidentId) ? { incidentId } : {}) })),
    };
  }

  /** Un compte de région agit dans la sienne ; un PC d'opération, sur l'opération visée. */
  private mayDo(plan: Pick<Plan, "national" | "regions" | "triggered">, action: PlanAction, reader: PlansReader): boolean {
    if (reader.region && !coversRegion(plan, reader.region)) return false;
    if (plan.triggered?.incidentId && !reader.sees(plan.triggered.incidentId)) return false;
    return reader.canRecord || reader.role === action.owner;
  }

  private assertEnforces(plan: Plan, reader: PlansReader): void {
    // Mettre un plan en vigueur l'arrête comme référence : ce n'est ni le rédiger, ni le déclencher.
    if (!reader.canEnforce) throw new PlanForbiddenError("Mettre un plan en vigueur ou l'en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général.");
    this.assertWithin(plan, reader);
  }

  private assertWithin(plan: Plan, reader: PlansReader): void {
    if (!decidedBy(plan, reader)) throw new PlanForbiddenError("Ce plan vaut pour une autre région que la vôtre, ou pour tout le pays.");
  }

  /** Lève un plan, l'inscrit, et prévient ceux dont une action n'est plus attendue. */
  private lower(id: string, incidentId: string | undefined, username: string): void {
    const plan = this.find(id);
    this.commit(standPlanDown(this.state, id, this.actor({ username }), this.at()));
    const done = new Set(plan!.triggered!.done.map((d) => d.id));
    this.announce("stood_down", plan!, plan!.actions.filter((a) => !done.has(a.id)), incidentId, username);
  }

  private announce(step: PlanCall["step"], plan: Plan, actions: readonly PlanAction[], incidentId: string | undefined, username: string): void {
    this.journal.note(step === "triggered" ? "plan_activation" : "plan_stand_down", planLabel(plan), username);
    if (incidentId) this.incidents.note(incidentId, `${planLabel(plan)} : plan ${step === "triggered" ? "déclenché" : "levé"}`);
    const owners = [...new Set(actions.map((a) => a.owner))];
    this.events.called({
      step,
      planId: plan.id,
      name: plan.name,
      regions: plan.regions,
      ...(incidentId ? { incidentId } : {}),
      tasks: owners.map((owner) => ({ owner, count: actions.filter((a) => a.owner === owner).length })),
      by: username,
      byName: this.actor({ username }).name,
    });
  }

  private actor({ username }: Pick<PlansReader, "username">): PlanActor {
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
