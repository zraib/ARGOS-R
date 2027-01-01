// ============================================================================
// IRIS — adaptateurs des mouvements de transport vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import { seatedOn } from "@/modules/domain/on-operation";
import type { EngagementsService } from "@/modules/engagements/application/engagements.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { RosterService } from "@/modules/roster/application/roster.service";
import type { TrackingService } from "@/modules/tracking/tracking.service";
import type { TracingsService } from "@/modules/tracings/application/tracings.service";
import { roadOf, stopsConvoy, stretchOf } from "@/modules/tracings/domain/roads";
import type { LngLat, Tracing } from "@/modules/tracings/domain/tracings";
import type { TrackerFix } from "@/modules/transport/domain/movement";
import type {
  FleetVehicle,
  RoadBar,
  RoadWarning,
  TracedRoad,
  TransportClock,
  TransportDirectory,
  TransportEvents,
  TransportFleet,
  TransportIncidents,
  TransportRoads,
  TransportStock,
  TransportTrackers,
} from "@/modules/transport/ports/transport.ports";
import { leadLabel } from "@/shared/leads";
import type { Role } from "@/shared/permissions";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements TransportDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return leadLabel(p);
    } catch {
      // Compte absent du registre (jeton de développement) : le matricule.
      return username;
    }
  }
}

/** Les incidents tenus par le domaine. */
export class DomainIncidents implements TransportIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  titleOf(incidentId: string): string | undefined {
    return this.domain.findIncident(incidentId)?.titre;
  }
}

/** Le parc de véhicules tenu par la liste nominative des unités. */
export class RosterFleet implements TransportFleet {
  constructor(private readonly roster: Pick<RosterService, "fleet" | "findVehicle">) {}

  find(vehicleId: string): FleetVehicle | undefined {
    return this.roster.findVehicle(vehicleId);
  }

  list(): FleetVehicle[] {
    return this.roster.fleet();
  }
}

/** Les traceurs en service posés sur des véhicules. */
export class RegistryTrackers implements TransportTrackers {
  constructor(private readonly tracking: Pick<TrackingService, "list">) {}

  async lastFix(vehicleIds: readonly string[]): Promise<TrackerFix | null> {
    const ids = new Set(vehicleIds);
    let best: { ll: [number, number]; at: number } | null = null;
    for (const t of await this.tracking.list()) {
      if (t.archived || t.target?.kind !== "vehicle" || !ids.has(t.target.id) || !t.last) continue;
      if (!best || t.last.at > best.at) best = { ll: t.last.ll, at: t.last.at };
    }
    return best ? { ll: best.ll, at: new Date(best.at).toISOString() } : null;
  }
}

export const tracedRoad = (t: Tracing): TracedRoad => ({ id: t.id, name: t.name, state: t.state });
/** Un barrage ou une zone, tel qu'un convoi le rencontre ; `undefined` s'il est levé ou si c'est un itinéraire. */
export const roadBar = (t: Tracing): RoadBar | undefined => (t.kind === "route" || t.state === "lifted" ? undefined : { id: t.id, name: t.name, kind: t.kind, state: t.state });

/** Les itinéraires, barrages et zones tracés sur la carte (ADR 0057). */
export class TracedRoads implements TransportRoads {
  constructor(private readonly tracings: Pick<TracingsService, "find" | "pending">) {}

  find(incidentId: string, routeId: string): TracedRoad | undefined {
    const t = this.tracings.find(routeId);
    return t && t.kind === "route" && t.incidentId === incidentId ? tracedRoad(t) : undefined;
  }

  between(routeId: string, from: LngLat, to: LngLat): LngLat[] {
    const t = this.tracings.find(routeId);
    return t ? stretchOf(roadOf(t), from, to) : [];
  }

  barring(incidentId: string, road: readonly LngLat[]): RoadBar[] {
    return this.tracings
      .pending(incidentId)
      .filter((t) => stopsConvoy(t, road))
      .flatMap((t) => roadBar(t) ?? [])
      .sort((a, b) => a.state.localeCompare(b.state));
  }
}

/** Les parcs : ce qu'un convoi annulé emportait y rentre en entier. */
export class EngagedStock implements TransportStock {
  constructor(private readonly engagements: Pick<EngagementsService, "giveBack">) {}

  giveBack(engagementIds: readonly string[], note: string, by: string): void {
    this.engagements.giveBack(engagementIds, note, by);
  }
}

/** Ceux qui conduisent les convois d'une opération, de chaque côté. */
const DRIVES_MILITARY: readonly Role[] = ["pct_operations", "pct_logistique", "far_logistique"];
const DRIVES_CIVIL: readonly Role[] = ["pco_operations", "pco_logistique"];

/**
 * Un événement temps réel : les postes ouverts relisent les mouvements. Le
 * flux ne porte rien d'autre : chaque poste relit ce que sa portée lui donne.
 *
 * Une route qui se ferme devant un convoi, elle, s'adresse à des personnes :
 * celles qui l'ont inscrit, fait partir ou suivi, les responsables de ses
 * véhicules, et les cellules qui conduisent les convois de son côté.
 */
export class RealtimeTransportEvents implements TransportEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRegion" | "listDeployedOn" | "holdersOf">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "transport" });
  }

  roadClosed({ movement: m, holders, road, bar, by }: RoadWarning): void {
    const inc = this.domain.findIncident(m.incidentId);
    if (!inc) return;
    const cells = m.side === "civil" ? this.users.listByRegion(inc.region, DRIVES_CIVIL).map((u) => u.matricule) : seatedOn(this.users, inc, DRIVES_MILITARY);
    const told = [...m.history.map((e) => e.by), ...holders.flatMap((h) => this.users.holdersOf(h.kind, h.id)), ...cells].map((x) => x.toLowerCase());
    const to = [...new Set(told)].filter((x) => x !== by.username.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, {
      kind: "convoy",
      step: bar ? "barred" : "road_closed",
      movementId: m.id,
      label: m.label,
      incidentId: m.incidentId,
      road: road.name,
      tracingId: bar?.id ?? road.id,
      ...(bar ? { bar: bar.name } : {}),
      byName: by.name,
      ...(holders.length > 0 ? { about: [...new Set(holders.map((h) => h.id))] } : {}),
    });
  }
}

export class SystemClock implements TransportClock {
  now(): Date {
    return new Date();
  }
}
