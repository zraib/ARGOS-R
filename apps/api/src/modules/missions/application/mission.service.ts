// ============================================================================
// ARGOS — service applicatif des missions
//
// COUCHE APPLICATION : elle orchestre le domaine et les ports, sans connaître
// aucun détail technique. Elle n'importe ni Drizzle, ni un DTO HTTP, ni le fil
// d'événements — uniquement le domaine et les cinq ports du module.
//
// Le service ne décide JAMAIS qui a le droit de faire quoi sur une mission :
// cette règle appartient à l'agrégat (`accept` refuse un acteur qui n'est pas
// le destinataire). Le service se contente de lui transmettre l'acteur issu de
// la session. Deux gardes valent mieux qu'une : le RBAC filtre à l'entrée du
// contrôleur, le domaine tranche sur la mission elle-même.
// ============================================================================

import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  Mission,
  type ImpedimentVerdict,
  type MissionActor,
  type MissionGesture,
  type MissionMilestoneKey,
  type MissionSnapshot,
  type NewMissionProps,
  type RadioStep,
} from "@/modules/missions/domain/mission";
import { commands } from "@/modules/missions/domain/chain";
import { MissionActorError, MissionNotFoundError, UnitHeldError } from "@/modules/missions/domain/mission-errors";
import { MISSION_CLOCK, type Clock } from "@/modules/missions/ports/clock.port";
import { MISSION_ID_GENERATOR, type MissionIdGenerator } from "@/modules/missions/ports/mission-id.port";
import {
  MISSION_EVENT_PUBLISHER,
  type MissionEvent,
  type MissionEventPublisher,
} from "@/modules/missions/ports/mission-events.port";
import { UNIT_POSTS, type UnitPosts } from "@/modules/missions/ports/unit-posts.port";
import {
  MISSION_REPOSITORY,
  type MissionQuery,
  type MissionRepository,
} from "@/modules/missions/ports/mission-repository.port";

/** Émission d'une mission — l'identifiant est attribué par le générateur, et l'unité dit si l'ordre l'oblige. */
export type IssueMissionInput = Omit<NewMissionProps, "id" | "binding">;

/** Les incidents que voit celui qui émet : il ne reprend pas une unité qui sert ailleurs, hors de sa portée. */
export type Reach = (incidentId: string) => boolean;

/** Une mission et ce que ce compte peut en faire, à l'instant. */
export interface MissionView extends MissionSnapshot {
  gestures: MissionGesture[];
  /** Ce que l'unité a maintenant à dire, quand ce compte peut le noter pour elle (geste `relay`). */
  nextAnswer?: RadioStep;
}

/** Liste de missions, telle que les routes de lecture la servent. */
export interface MissionList {
  missions: MissionView[];
}

/** Un module qui suit les transitions (la file du répartiteur, par exemple). */
export type MissionObserver = (event: MissionEvent) => void | Promise<void>;

/** L'unité dont parle un ordre ou une tâche. */
const unitOf = (m: MissionSnapshot): string | undefined => (m.payload.kind === "order" || m.payload.kind === "task" ? m.payload.unitId : undefined);

@Injectable()
export class MissionService {
  private readonly logger = new Logger("Missions");
  /** Modules inscrits au démarrage ; le service ne sait pas ce qu'ils font des transitions. */
  private readonly observers: MissionObserver[] = [];

  constructor(
    @Inject(MISSION_REPOSITORY) private readonly repo: MissionRepository,
    @Inject(MISSION_CLOCK) private readonly clock: Clock,
    @Inject(MISSION_ID_GENERATOR) private readonly ids: MissionIdGenerator,
    @Inject(MISSION_EVENT_PUBLISHER) private readonly events: MissionEventPublisher,
    @Inject(UNIT_POSTS) private readonly units: UnitPosts,
  ) {}

  /**
   * Ouvre une boucle : émet une mission vers son destinataire.
   *
   * Affecter une unité qui sert déjà ailleurs la fait CHANGER d'incident
   * (réponse 56), si l'émetteur tranche sur l'ordre qui la tient ; sinon
   * l'émission est refusée, et rien n'a bougé.
   */
  async issue(input: IssueMissionInput, actor?: string, reaches: Reach = () => true): Promise<MissionSnapshot> {
    const unitId = input.payload.kind === "order" || input.payload.kind === "task" ? input.payload.unitId : undefined;
    const binding = unitId !== undefined && this.units.isBound(unitId);
    const id = await this.ids.next();
    const mission = Mission.issue({ ...input, id, binding }, this.clock.now());
    if (input.payload.kind === "order" && unitId) await this.takeOver(unitId, input, reaches, actor);
    return this.persistAndPublish(mission, "mission.issued", undefined, actor);
  }

  /** Libère l'unité des incidents où elle sert déjà. Tout est vérifié avant le premier geste. */
  private async takeOver(unitId: string, input: IssueMissionInput, reaches: Reach, actor: string | undefined): Promise<void> {
    const name = this.units.nameOf(unitId);
    const orders = await this.ordersOf(unitId);
    if (orders.some((m) => m.incidentId === input.incidentId)) throw new UnitHeldError(`${name} est déjà affectée à ${input.incidentId}.`);
    const held = await this.heldElsewhere(unitId, input.incidentId, input.from.role, reaches);
    if (held) throw new UnitHeldError(held);
    for (const order of orders) await this.reassign(order, input.incidentId, name, actor);
    for (const id of this.units.namedOn(unitId)) if (id !== input.incidentId) this.units.withdraw(unitId, id);
  }

  /** Ce qui empêche cette fonction de prendre l'unité à un autre incident que celui-ci ; rien si elle peut le suivre. */
  async heldElsewhere(unitId: string, incidentId: string | undefined, role: string, reaches: Reach): Promise<string | undefined> {
    const held = (await this.postsOf(unitId)).find((h) => h.id !== incidentId && (!reaches(h.id) || !commands(role, h.by)));
    if (!held) return undefined;
    const name = this.units.nameOf(unitId);
    return reaches(held.id)
      ? `${name} sert déjà ${held.id}, sur ordre d'un niveau au-dessus du vôtre : c'est à lui de la relever.`
      : `${name} sert déjà un incident hors de votre portée : le COIA peut la faire changer d'incident.`;
  }

  /** Ce qui empêche cette fonction de retirer l'unité de cet incident. */
  async keptOn(unitId: string, incidentId: string, role: string): Promise<string | undefined> {
    const kept = (await this.postsOf(unitId)).some((h) => h.id === incidentId && !commands(role, h.by));
    return kept ? `${this.units.nameOf(unitId)} sert ${incidentId} sur ordre d'un niveau au-dessus du vôtre : c'est à lui de la relever.` : undefined;
  }

  /** L'unité quitte l'incident : son ordre s'annule, et sa fiche cesse de la nommer. */
  async withdraw(unitId: string, incidentId: string, actor: MissionActor, reason: string): Promise<void> {
    for (const order of await this.ordersOf(unitId)) if (order.incidentId === incidentId) await this.cancel(order.id, actor, reason);
    this.units.withdraw(unitId, incidentId);
  }

  private async ordersOf(unitId: string): Promise<MissionSnapshot[]> {
    return (await this.repo.findAll({ kind: "order", openOnly: true })).filter((m) => m.payload.kind === "order" && m.payload.unitId === unitId);
  }

  /** Où sert l'unité, et la fonction qui en dispose là-bas : celle qui a donné l'ordre ; sans ordre, celle que dit la fiche. */
  private async postsOf(unitId: string): Promise<{ id: string; by: string }[]> {
    const orders = (await this.ordersOf(unitId)).map((m) => ({ id: m.incidentId, by: m.from.role }));
    const sheets = this.units.namedOn(unitId).filter((id) => !orders.some((o) => o.id === id));
    return [...orders, ...sheets.map((id) => ({ id, by: this.units.authorityOf(unitId, id) }))];
  }

  /** L'ordre qui tenait l'unité s'efface devant le nouveau, et celui qui l'avait donné le saura. */
  private async reassign(order: MissionSnapshot, incidentId: string, name: string, actor: string | undefined): Promise<void> {
    const mission = Mission.restore(order);
    mission.cancelBySystem(`${name} change d'incident : ${incidentId}.`, this.clock.now());
    await this.persistAndPublish(mission, "mission.cancelled", order.state, actor, { reassignedTo: incidentId });
  }

  /** L'unité signale ce qui l'empêche d'exécuter. */
  async impede(id: string, actor: MissionActor, reason: string): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.impede(actor, reason, this.clock.now());
    return this.persistAndPublish(mission, "mission.impeded", before, actor.userId);
  }

  /** Celui qui a affecté l'unité maintient l'ordre, ou la relève. */
  async decide(id: string, actor: MissionActor, verdict: ImpedimentVerdict, note?: string): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.decide(actor, verdict, note, this.clock.now());
    return this.persistAndPublish(mission, verdict === "released" ? "mission.cancelled" : "mission.maintained", before, actor.userId);
  }

  /** Le PC tactique confirme l'arrivée de l'unité. */
  async confirmArrival(id: string, by: string): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.confirmArrival(by, this.clock.now());
    return this.persistAndPublish(mission, "mission.arrived", before, by);
  }

  /** Un poste note la réponse qu'une unité sans compte lui a donnée à la radio. Un compte qui la tient répond lui-même. */
  async relay(id: string, actor: MissionActor, step: RadioStep, employs: boolean): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    const unitId = unitOf(mission.snapshot());
    if (unitId && this.units.answers(unitId)) throw new MissionActorError(`${this.units.nameOf(unitId)} a son responsable dans IRIS : c'est à lui de répondre.`);
    mission.relay(actor, step, employs, this.clock.now());
    const type = step === "accepted" ? "mission.accepted" : step === "completed" ? "mission.completed" : "mission.milestone";
    return this.persistAndPublish(mission, type, before, actor.userId, { radio: true });
  }

  /** La mission telle que cet acteur la lit, avec les gestes qu'elle lui offre. */
  viewFor(snapshot: MissionSnapshot, actor: MissionActor, context: { reaches: boolean; employs: boolean }): MissionView {
    const mission = Mission.restore(snapshot);
    const unitId = unitOf(snapshot);
    const gestures = mission.gesturesFor(actor, { ...context, silent: unitId !== undefined && !this.units.answers(unitId) });
    return { ...snapshot, gestures, ...(gestures.includes("relay") ? { nextAnswer: mission.nextAnswer } : {}) };
  }

  /** Le destinataire accuse réception. */
  async accept(id: string, actor: MissionActor): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.accept(actor, this.clock.now());
    return this.persistAndPublish(mission, "mission.accepted", before, actor.userId);
  }

  /** Le destinataire refuse, motif obligatoire. */
  async decline(id: string, actor: MissionActor, reason: string): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.decline(actor, reason, this.clock.now());
    return this.persistAndPublish(mission, "mission.declined", before, actor.userId);
  }

  /** Le destinataire franchit un jalon d'exécution. */
  async milestone(id: string, actor: MissionActor, key: MissionMilestoneKey): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.reachMilestone(actor, key, this.clock.now());
    return this.persistAndPublish(mission, "mission.milestone", before, actor.userId);
  }

  /** Le destinataire clôt la boucle. */
  async complete(id: string, actor: MissionActor): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.complete(actor, this.clock.now());
    return this.persistAndPublish(mission, "mission.completed", before, actor.userId);
  }

  /** Celui qui l'a émise, ou un niveau au-dessus, annule : motif obligatoire. */
  async cancel(id: string, actor: MissionActor, reason: string): Promise<MissionSnapshot> {
    const { mission, before } = await this.load(id);
    mission.cancel(actor, reason, this.clock.now());
    return this.persistAndPublish(mission, "mission.cancelled", before, actor.userId);
  }

  /**
   * Inscrit un module qui suit les transitions. Même inversion que la cascade
   * des incidents : c'est le module dépendant qui vient s'inscrire, les
   * missions ignorent qui les écoute. Un abonné qui échoue est signalé, jamais
   * propagé : la transition est déjà enregistrée.
   */
  observe(observer: MissionObserver): void {
    this.observers.push(observer);
  }

  /** Missions correspondant aux critères. */
  async list(query: MissionQuery = {}): Promise<MissionSnapshot[]> {
    return this.repo.findAll(query);
  }

  /** Cette boucle attend-elle un geste de cet acteur, ou l'a-t-il émise ? */
  concerns(snapshot: MissionSnapshot, actor: MissionActor): boolean {
    const mission = Mission.restore(snapshot);
    return mission.isFor(actor) || mission.isFrom(actor);
  }

  /** Une mission par son identifiant. Lève si elle n'existe pas. */
  async byId(id: string): Promise<MissionSnapshot> {
    const s = await this.repo.findById(id);
    if (!s) throw new MissionNotFoundError(id);
    return s;
  }

  /**
   * Boucles ouvertes ATTENDANT un geste de cet acteur — ce que l'écran
   * « Ordres reçus » affiche, et ce que compte la pastille de la barre haute.
   */
  async inbox(actor: MissionActor): Promise<MissionSnapshot[]> {
    const open = await this.repo.findAll({ openOnly: true });
    return open.filter((s) => Mission.restore(s).isFor(actor));
  }

  /** Boucles ouvertes ÉMISES par cet acteur — le suivi de ce qu'il a demandé. */
  async outbox(actor: MissionActor): Promise<MissionSnapshot[]> {
    const open = await this.repo.findAll({ openOnly: true });
    return open.filter((s) => Mission.restore(s).isFrom(actor));
  }

  /**
   * Annule en masse les boucles d'un incident (suppression de l'incident par
   * le superadmin — lot G2). Le geste est systémique : il contourne la règle
   * d'acteur mais respecte la machine d'états (une mission close le reste).
   */
  async cancelAllForIncident(incidentId: string, reason: string, actor?: string): Promise<number> {
    const open = await this.repo.findAll({ incidentId, openOnly: true });
    for (const s of open) {
      const mission = Mission.restore(s);
      mission.cancelBySystem(reason, this.clock.now());
      await this.persistAndPublish(mission, "mission.cancelled", s.state, actor);
    }
    return open.length;
  }

  /** L'opération est close : chaque ordre prend fin, les tâches avec lui (ADR 0061). Rend les unités relevées. */
  async closeIncident(incidentId: string, reason: string, actor: string, only: (unitId: string) => boolean = () => true): Promise<string[]> {
    const open = (await this.repo.findAll({ incidentId, openOnly: true })).filter((m) => (m.payload.kind !== "order" && m.payload.kind !== "task") || only(m.payload.unitId));
    const relieved: string[] = [];
    // Les tâches d'abord : celle d'une unité relevée n'est pas « annulée avec son affectation », elle finit avec l'opération.
    for (const s of [...open].sort((a, b) => Number(a.kind === "order") - Number(b.kind === "order"))) {
      const mission = Mission.restore(s);
      const to = mission.relieve(reason, this.clock.now());
      await this.persistAndPublish(mission, `mission.${to}`, s.state, actor, { closing: true });
      if (s.payload.kind === "order") relieved.push(s.payload.unitId);
    }
    return relieved;
  }

  /** Purge définitive des missions d'un incident supprimé (cascade G2). */
  async purgeIncident(incidentId: string): Promise<number> {
    return this.repo.removeByIncident(incidentId);
  }

  /** Une affectation finie emporte les tâches que l'unité tenait sur cet incident : elles n'ont plus personne pour les faire. */
  private async closeTasks(order: MissionSnapshot, actor: string | undefined): Promise<void> {
    if (order.payload.kind !== "order" || !["declined", "completed", "cancelled"].includes(order.state)) return;
    const { unitId } = order.payload;
    const tasks = await this.repo.findAll({ incidentId: order.incidentId, kind: "task", openOnly: true });
    for (const t of tasks) {
      if (t.payload.kind !== "task" || t.payload.unitId !== unitId) continue;
      const task = Mission.restore(t);
      task.cancelBySystem(`Affectation ${order.id} terminée.`, this.clock.now());
      await this.persistAndPublish(task, "mission.cancelled", t.state, actor);
    }
  }

  /** Charge un agrégat et retient son état d'avant, pour l'événement. */
  private async load(id: string): Promise<{ mission: Mission; before: MissionSnapshot["state"] }> {
    const snapshot = await this.repo.findById(id);
    if (!snapshot) throw new MissionNotFoundError(id);
    return { mission: Mission.restore(snapshot), before: snapshot.state };
  }

  /**
   * Persiste PUIS publie : l'ordre compte. Un abonné ne doit jamais observer
   * un événement dont l'effet n'est pas encore enregistré.
   */
  private async persistAndPublish(
    mission: Mission,
    type: MissionEvent["type"],
    from: MissionSnapshot["state"] | undefined,
    actor: string | undefined,
    context: Pick<MissionEvent, "reassignedTo" | "closing" | "radio"> = {},
  ): Promise<MissionSnapshot> {
    const snapshot = mission.snapshot();
    await this.repo.save(snapshot);
    const event: MissionEvent = {
      type,
      mission: snapshot,
      ...(from ? { from } : {}),
      ...context,
      ...(actor ? { actor } : {}),
      at: this.clock.now().toISOString(),
    };
    await this.events.publish(event);
    for (const observer of this.observers) {
      try {
        await observer(event);
      } catch (e) {
        this.logger.warn(`Suivi de ${type} impossible : ${(e as Error).message}`);
      }
    }
    await this.closeTasks(snapshot, actor);
    return snapshot;
  }
}
