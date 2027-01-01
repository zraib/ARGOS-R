// ============================================================================
// IRIS — cas d'usage du registre des engagements et de la recherche du personnel et des moyens
//
// Lire : la recherche du personnel (toutes les personnes de la station, leurs
// engagements), celle des moyens (véhicules et matériel des parcs), la fiche
// d'une personne ou d'un véhicule avec son histoire, le registre des
// engagements. Écrire : engager un lot de ressources sur un incident ouvert,
// libérer des engagements.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Ce que le
// compte peut faire (`canAssign`, `canRelease`) et les incidents qu'il voit
// sont résolus par la route ; un incident hors de sa portée est « inconnu ».
//
// Tout se fait sans attente entre la vérification et l'écriture : deux
// engagements simultanés de la même personne ne passent pas tous les deux, et
// un lot dont une ressource manque ne fait rien.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { maskEngagement, type CardEvent, type HolderFacts, type PersonCard, type VehicleCard } from "@/modules/engagements/domain/cards";
import {
  ENGAGEMENT_LIMITS,
  EngagementConflictError,
  EngagementForbiddenError,
  EngagementNotFoundError,
  closeEngagements,
  compareEngagements,
  decideRelease,
  hoursSince,
  openEngagements,
  readAssignInput,
  readReleaseInput,
  type Engagement,
  type EngagementActor,
  type EngagementHolderKind,
  type EngagementsState,
  type ReleaseDecision,
  type ResolvedItem,
} from "@/modules/engagements/domain/engagements";
import {
  ENGAGEMENTS_CLOCK,
  ENGAGEMENTS_DIRECTORY,
  ENGAGEMENTS_EVENTS,
  ENGAGEMENTS_STORE,
  ENGAGEMENT_CARDS,
  ENGAGEMENT_INCIDENTS,
  ENGAGEMENT_STOCK,
  type CardRef,
  type EngagementCards,
  type EngagementIncidents,
  type EngagementStock,
  type EngagementsClock,
  type EngagementsDirectory,
  type EngagementsEvents,
  type EngagementsStore,
  type IncidentFacts,
  type StockItem,
} from "@/modules/engagements/ports/engagements.ports";

/** Un engagement tel que l'écran le reçoit : avec sa durée et l'alerte de relève. */
export type EngagementView = Omit<Engagement, "seeded"> & {
  /** Heures depuis l'engagement (ouvert) ou durée de l'engagement (clos). */
  hours: number;
  /** Ouvert depuis plus de `reliefHours` : relève à prévoir. */
  relief: boolean;
  /** L'incident est-il encore ouvert ? (Un engagement ouvert sur un incident clos est à libérer.) */
  incidentOpen: boolean;
};

/** Un incident sur lequel le compte peut engager. */
export type IncidentRef = IncidentFacts;

/** Un article de parc avec ce qui en est engagé. */
export interface StockEntry extends StockItem {
  /** Quantité actuellement sortie pour des incidents (engagements ouverts). */
  engaged: number;
}

interface CommonView {
  canAssign: boolean;
  canRelease: boolean;
  /** Seuil de relève, en heures. */
  reliefHours: number;
  /** Les incidents ouverts que le compte voit (destinations d'un engagement). */
  incidents: IncidentRef[];
  /** Les entités de la station (nommer, filtrer). */
  holders: HolderFacts[];
}

/** La recherche du personnel. */
export interface PeopleDirectoryView extends CommonView {
  /** Toutes les personnes que le compte peut lire, par nom. */
  people: PersonCard[];
  /** Les engagements ouverts de personnes. */
  open: EngagementView[];
  /** Le compte ne lit que son entité (Responsable Unité). */
  restricted: boolean;
}

/** La recherche des moyens. */
export interface MeansDirectoryView extends CommonView {
  vehicles: VehicleCard[];
  stock: StockEntry[];
  /** Les engagements ouverts de véhicules et de matériel. */
  open: EngagementView[];
}

/** La fiche d'une personne : elle, son histoire, ses engagements. */
export interface PersonProfileView {
  person: PersonCard & { history: CardEvent[] };
  /** Ses engagements, du plus récent au plus ancien. */
  engagements: EngagementView[];
  canAssign: boolean;
  canRelease: boolean;
  reliefHours: number;
}

/** La fiche d'un véhicule : lui, son histoire, ses engagements. */
export interface VehicleProfileView {
  vehicle: VehicleCard & { history: CardEvent[] };
  engagements: EngagementView[];
  canAssign: boolean;
  canRelease: boolean;
  reliefHours: number;
}

/** Le registre des engagements. */
export interface EngagementsBoardView extends CommonView {
  /** Ouverts, les plus anciens d'abord (la relève d'abord). */
  open: EngagementView[];
  /** Clos, les plus récents d'abord (au plus 300). */
  released: EngagementView[];
  /** Le dernier geste : les engagements ouverts ou clos par lui. */
  last: string[];
}

/** Le compte qui lit ou agit. */
export interface EngagementsReader {
  username: string;
  /** `dispatch:create` : engager. */
  canAssign: boolean;
  /** `dispatch:update` : libérer. */
  canRelease: boolean;
  /** Les incidents qu'il voit (doctrine de visibilité). */
  sees(incidentId: string): boolean;
  /** Voit-il les gens et les moyens de cette entité ? (Un civil ne voit pas ceux des militaires.) */
  seesHolder(kind: EngagementHolderKind, id: string): boolean;
  /** La raison pour laquelle il n'engage pas ceux de cette entité : chaque côté engage les siens. */
  mayNotEngage(kind: EngagementHolderKind, id: string): string | null;
  /** Un Responsable Unité ne lit que les personnes de son unité. */
  only?: { kind: EngagementHolderKind; id: string };
}

const ELSEWHERE = "Une autre opération";
const strip = ({ seeded: _seeded, ...e }: Engagement): Omit<Engagement, "seeded"> => e;

/** Tout rentre : les gens et les véhicules disponibles, le matériel au parc. */
const allBack = (targets: readonly Engagement[]): Map<string, ReleaseDecision> =>
  new Map(targets.map((e) => [e.id, e.kind === "stock" ? { back: null, returned: e.qty } : { back: "available", returned: null }]));

/** Ce qu'une requête d'engagement peut porter, avant lecture. */
interface AssignInput {
  incidentId?: unknown;
  mission?: unknown;
  items?: unknown;
}

@Injectable()
export class EngagementsService {
  private state: EngagementsState;

  constructor(
    @Inject(ENGAGEMENTS_STORE) private readonly store: EngagementsStore,
    @Inject(ENGAGEMENTS_DIRECTORY) private readonly directory: EngagementsDirectory,
    @Inject(ENGAGEMENT_CARDS) private readonly cards: EngagementCards,
    @Inject(ENGAGEMENT_STOCK) private readonly stock: EngagementStock,
    @Inject(ENGAGEMENT_INCIDENTS) private readonly incidents: EngagementIncidents,
    @Inject(ENGAGEMENTS_EVENTS) private readonly events: EngagementsEvents,
    @Inject(ENGAGEMENTS_CLOCK) private readonly clock: EngagementsClock,
  ) {
    this.state = store.load();
  }

  // --- lecture ---------------------------------------------------------------------

  people(reader: EngagementsReader): PeopleDirectoryView {
    const people = this.cards.people(reader.only).filter((p) => reader.seesHolder(p.holderKind, p.holderId)).map((p) => maskEngagement(p, reader.sees, ELSEWHERE));
    const ids = new Set(people.map((p) => p.id));
    return {
      ...this.common(reader),
      people,
      open: this.views(this.state.engagements.filter((e) => e.status === "open" && e.kind === "person" && ids.has(e.resourceId)), reader),
      restricted: reader.only !== undefined,
    };
  }

  means(reader: EngagementsReader): MeansDirectoryView {
    const mine = (e: Engagement) => reader.seesHolder(e.holderKind, e.holderId);
    const engaged = new Map<string, number>();
    for (const e of this.state.engagements) if (e.status === "open" && e.kind === "stock") engaged.set(e.resourceId, (engaged.get(e.resourceId) ?? 0) + e.qty);
    return {
      ...this.common(reader),
      vehicles: this.cards.vehicles().filter((v) => reader.seesHolder(v.holderKind, v.holderId)).map((v) => maskEngagement(v, reader.sees, ELSEWHERE)),
      stock: this.stock
        .list()
        .filter((s) => reader.seesHolder("unit", s.unitId))
        .map((s) => ({ ...s, engaged: engaged.get(s.id) ?? 0 }))
        .sort((a, b) => a.desig.localeCompare(b.desig, "fr") || a.unitName.localeCompare(b.unitName, "fr")),
      open: this.views(this.state.engagements.filter((e) => e.status === "open" && e.kind !== "person" && mine(e)), reader),
    };
  }

  person(id: string, reader: EngagementsReader): PersonProfileView {
    const p = this.cards.person(id);
    if (!p || !reader.seesHolder(p.holderKind, p.holderId) || (reader.only && (p.holderKind !== reader.only.kind || p.holderId !== reader.only.id))) throw new EngagementNotFoundError(`Personne ${id} introuvable.`);
    return {
      person: this.maskHistory(maskEngagement(p, reader.sees, ELSEWHERE), reader),
      engagements: this.history("person", id, reader),
      canAssign: reader.canAssign,
      canRelease: reader.canRelease,
      reliefHours: ENGAGEMENT_LIMITS.reliefHours,
    };
  }

  vehicle(id: string, reader: EngagementsReader): VehicleProfileView {
    const v = this.cards.vehicle(id);
    if (!v || !reader.seesHolder(v.holderKind, v.holderId)) throw new EngagementNotFoundError(`Véhicule ${id} introuvable.`);
    return {
      vehicle: this.maskHistory(maskEngagement(v, reader.sees, ELSEWHERE), reader),
      engagements: this.history("vehicle", id, reader),
      canAssign: reader.canAssign,
      canRelease: reader.canRelease,
      reliefHours: ENGAGEMENT_LIMITS.reliefHours,
    };
  }

  board(reader: EngagementsReader, last: string[] = []): EngagementsBoardView {
    const visible = this.state.engagements.filter((e) => reader.seesHolder(e.holderKind, e.holderId)).filter((e) => reader.sees(e.incidentId) || !this.incidents.find(e.incidentId));
    return {
      ...this.common(reader),
      open: this.views(visible.filter((e) => e.status === "open"), reader),
      released: this.views(visible.filter((e) => e.status === "released"), reader).slice(0, ENGAGEMENT_LIMITS.servedReleased),
      last,
    };
  }

  // --- écriture ----------------------------------------------------------------------

  /** Engage un lot de ressources sur un incident ouvert : tout ou rien. */
  assign(input: AssignInput, reader: EngagementsReader): EngagementsBoardView {
    return this.board(reader, this.take(input, reader).map((e) => e.id));
  }

  /** Le même geste, pour un module qui garde ce qu'il a pris : un convoi chargé au parc (ADR 0094). */
  take(input: AssignInput, reader: EngagementsReader): Engagement[] {
    const request = readAssignInput(input);
    const incident = this.incidents.find(request.incidentId);
    // Inconnu ou hors de portée : la même réponse.
    if (!incident || !reader.sees(incident.id)) throw new EngagementNotFoundError(`Incident ${request.incidentId} inconnu.`);
    if (!incident.open) throw new EngagementConflictError(`${incident.label} est clos : on n'y engage plus rien.`);

    // Tout ce qui peut être refusé l'est AVANT de toucher à quoi que ce soit, et tout est dit d'un coup.
    const refusals: string[] = [];
    const resolved: ResolvedItem[] = [];
    for (const item of request.items) {
      if (item.kind === "stock") {
        const s = this.stock.find(item.id);
        if (!s || !reader.seesHolder("unit", s.unitId)) throw new EngagementNotFoundError(`Article ${item.id} introuvable.`);
        this.allow(reader, "unit", s.unitId);
        // Un matériel à réparer ou hors service ne part pas sur le terrain.
        if (s.cond === "repair" || s.cond === "oos") refusals.push(`${s.desig} (${s.unitName}) : ${s.cond === "oos" ? "hors service" : "à réparer"}, il ne part pas.`);
        else if (item.qty > s.stock) refusals.push(`${s.desig} (${s.unitName}) : ${item.qty} demandés, ${s.stock} en stock.`);
        resolved.push({ ...item, label: s.desig, detail: s.cat, holderKind: "unit", holderId: s.unitId, holderName: s.unitName });
        continue;
      }
      const ref: CardRef = { kind: item.kind, id: item.id };
      const d = this.cards.describe(ref);
      if (d) {
        if (!reader.seesHolder(d.holderKind, d.holderId)) throw new EngagementNotFoundError(`Fiche ${item.id} introuvable.`);
        this.allow(reader, d.holderKind, d.holderId);
      }
      const refusal = this.cards.refusal(ref);
      if (refusal?.missing) throw new EngagementNotFoundError(refusal.reason);
      if (refusal) refusals.push(refusal.reason);
      if (d) resolved.push({ ...item, ...d });
    }
    if (refusals.length > 0) throw new EngagementConflictError(refusals.join(" "));

    const at = this.clock.now().toISOString();
    const actor = this.actor(reader.username);
    const { state, opened } = openEngagements(this.state, { id: incident.id, label: incident.label }, request.mission, resolved, actor, at);
    this.cards.engage(
      opened
        .filter((e) => e.kind !== "stock")
        .map((e) => ({
          kind: e.kind as "person" | "vehicle",
          id: e.resourceId,
          engagement: { engagementId: e.id, incidentId: e.incidentId, incidentLabel: e.incidentLabel, mission: e.mission, since: at, by: actor.username, byName: actor.name },
        })),
      reader.username,
    );
    for (const e of opened.filter((x) => x.kind === "stock")) {
      this.stock.out(e.resourceId, e.qty, e.incidentId, [`Engagement ${e.id}`, e.mission].filter(Boolean).join(" · "), reader.username);
    }
    this.commit(state);
    return opened;
  }

  /** Ce qui avait été pris rentre en entier, sauf ce qui a déjà été rendu. */
  giveBack(ids: readonly string[], note: string, by: string): number {
    const targets = this.state.engagements.filter((e) => e.status === "open" && ids.includes(e.id));
    if (targets.length > 0) this.close(targets, allBack(targets), note.slice(0, ENGAGEMENT_LIMITS.noteChars), by);
    return targets.length;
  }

  /** Libère des engagements : tout ou rien. */
  release(input: { items?: unknown; note?: unknown }, reader: EngagementsReader): EngagementsBoardView {
    const request = readReleaseInput(input);
    const decisions = new Map<string, ReleaseDecision>();
    const targets: Engagement[] = [];
    for (const item of request.items) {
      const e = this.state.engagements.find((x) => x.id === item.id);
      // Hors de portée (incident qu'il ne voit pas) : inconnu. Un incident supprimé ne cache rien.
      if (!e || !reader.seesHolder(e.holderKind, e.holderId) || (this.incidents.find(e.incidentId) && !reader.sees(e.incidentId))) throw new EngagementNotFoundError(`Engagement ${item.id} introuvable.`);
      this.allow(reader, e.holderKind, e.holderId);
      decisions.set(e.id, decideRelease(e, item));
      targets.push(e);
    }
    this.close(targets, decisions, request.note, reader.username);
    return this.board(reader, targets.map((e) => e.id));
  }

  /** Un incident supprimé emporte ses engagements : personnes et véhicules rendus disponibles, matériel réintégré. */
  releaseIncident(incidentId: string): number {
    const targets = this.state.engagements.filter((e) => e.status === "open" && e.incidentId === incidentId);
    if (targets.length === 0) return 0;
    this.close(targets, allBack(targets), "Incident supprimé : engagement clos d'office.", "système");
    return targets.length;
  }

  /** Ce que l'opération tient encore, tel qu'à l'engagement. */
  openOn(incidentId: string): readonly Engagement[] {
    return this.state.engagements.filter((e) => e.status === "open" && e.incidentId === incidentId);
  }

  /**
   * L'opération est close : personnes et véhicules redeviennent disponibles. Le
   * matériel attend son responsable, qui seul sait ce qui est rentré et ce qui
   * est consommé (ADR 0061).
   */
  closeIncident(incidentId: string, note: string, by: string, only: (e: Engagement) => boolean = () => true): number {
    const targets = this.openOn(incidentId).filter((e) => e.kind !== "stock" && only(e));
    if (targets.length > 0) this.close(targets, new Map(targets.map((e) => [e.id, { back: "available", returned: null }])), note, by);
    return targets.length;
  }

  /** Les engagements (ouverts ou clos) d'un incident : de quoi le garder en démonstration. */
  documents(incidentId: string): boolean {
    return this.state.engagements.some((e) => e.incidentId === incidentId && e.seeded !== true);
  }

  // --- démonstration -------------------------------------------------------------------

  /**
   * Inscrit l'engagement des personnes et véhicules de démonstration marqués
   * « en mission » (sur INC-2616, à l'heure du séisme), une fois.
   */
  sowDemo(cards: readonly { ref: CardRef; mission: string }[], incidentId: string, at: string): number {
    if (this.state.demoSown) return 0;
    const incident = this.incidents.find(incidentId);
    let state: EngagementsState = { ...this.state, demoSown: true };
    let n = 0;
    if (incident?.open) {
      const actor: EngagementActor = { username: "demo-pc-operations", name: "PC opérations — Al Haouz" };
      for (const { ref, mission } of cards) {
        const d = this.cards.describe(ref);
        if (!d) continue;
        const r = openEngagements(state, { id: incident.id, label: incident.label }, mission, [{ kind: ref.kind, id: ref.id, qty: 1, ...d }], actor, at);
        const e = { ...r.opened[0], seeded: true };
        state = { ...r.state, engagements: [...r.state.engagements.slice(0, -1), e] };
        this.cards.attach(ref, { engagementId: e.id, incidentId: e.incidentId, incidentLabel: e.incidentLabel, mission, since: at, by: actor.username, byName: actor.name });
        n += 1;
      }
    }
    this.commit(state);
    return n;
  }

  /** Les engagements de démonstration, retirés quand `SEED_DEMO_DATA=off`. */
  dropDemo(): number {
    const kept = this.state.engagements.filter((e) => e.seeded !== true);
    const removed = this.state.engagements.length - kept.length;
    if (removed > 0) this.commit({ ...this.state, engagements: kept });
    return removed;
  }

  // --- interne ---------------------------------------------------------------------------

  private close(targets: readonly Engagement[], decisions: ReadonlyMap<string, ReleaseDecision>, note: string, username: string): void {
    const at = this.clock.now().toISOString();
    const actor = this.actor(username);
    const state = closeEngagements(this.state, decisions, note, actor, at);
    for (const e of targets) {
      const d = decisions.get(e.id)!;
      if (e.kind === "stock") {
        if ((d.returned ?? 0) > 0 && this.stock.find(e.resourceId)) {
          this.stock.back(e.resourceId, d.returned!, e.incidentLabel, [`Retour de l'engagement ${e.id}`, note].filter(Boolean).join(" · "), username);
        }
      } else {
        this.cards.release({ kind: e.kind, id: e.resourceId }, e.id, d.back ?? "available", username);
      }
    }
    this.commit(state);
  }

  private common(reader: EngagementsReader): CommonView {
    return {
      canAssign: reader.canAssign,
      canRelease: reader.canRelease,
      reliefHours: ENGAGEMENT_LIMITS.reliefHours,
      incidents: this.incidents.open().filter((i) => reader.sees(i.id)),
      holders: this.cards.holders().filter((h) => reader.seesHolder(h.kind, h.id)),
    };
  }

  /** Engager ou rendre les gens d'une entité revient à son côté. */
  private allow(reader: EngagementsReader, kind: EngagementHolderKind, id: string): void {
    const refusal = reader.mayNotEngage(kind, id);
    if (refusal) throw new EngagementForbiddenError(refusal);
  }

  private views(rows: readonly Engagement[], reader: EngagementsReader): EngagementView[] {
    const now = this.clock.now();
    return [...rows].sort(compareEngagements).map((e) => {
      const hidden = this.incidents.find(e.incidentId) !== undefined && !reader.sees(e.incidentId);
      const end = e.releasedAt ? new Date(e.releasedAt) : now;
      const hours = hoursSince(e.assignedAt, end);
      return {
        ...strip(e),
        ...(hidden ? { incidentId: "", incidentLabel: ELSEWHERE, mission: "" } : {}),
        hours,
        relief: e.status === "open" && e.kind !== "stock" && hours >= ENGAGEMENT_LIMITS.reliefHours,
        incidentOpen: this.incidents.find(e.incidentId)?.open ?? false,
      };
    });
  }

  private history(kind: "person" | "vehicle", id: string, reader: EngagementsReader): EngagementView[] {
    const mine = this.state.engagements.filter((e) => e.kind === kind && e.resourceId === id);
    const views = this.views(mine, reader);
    return views.sort((a, b) => b.assignedAt.localeCompare(a.assignedAt)).slice(0, 50);
  }

  /** L'historique d'une fiche ne nomme pas un incident que le lecteur ne voit pas. */
  private maskHistory<T extends { history: CardEvent[] }>(card: T, reader: EngagementsReader): T {
    return {
      ...card,
      history: card.history.map((h) => (h.incidentId && this.incidents.find(h.incidentId) && !reader.sees(h.incidentId) ? { ...h, incidentId: "", incidentLabel: ELSEWHERE } : h)),
    };
  }

  private actor(username: string): EngagementActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private commit(state: EngagementsState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }
}
