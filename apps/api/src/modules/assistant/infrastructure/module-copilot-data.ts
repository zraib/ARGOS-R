// ============================================================================
// IRIS — adaptateur : les données du Copilot, lues dans les modules qui les
// tiennent, sous les droits du compte
//
// Chaque liste suit la règle de la route que le poste lisait :
//   incidents      incidents:view   doctrine de visibilité (portée du compte)
//   unités         teams:view       `/units` (un civil : les civiles et celles qu'on lui partage)
//   hôpitaux       hospinet:view    `/hospitals`
//   abris          shelters:view    `/shelters`
//   mouvements     dispatch:view    `/transport/movements` (incidents visibles)
//   équipements    catalogue        section ouverte par `equipment:view`
//   séismes        seismic:view     `/seismic/events` (M ≥ 2,5, monde)
//   statistiques   dashboard:view   `/dashboard/stats`
//   niveau         missions:view    `/alert-level` (1 sinon)
//   ORSEC          orsec:view       `/orsec`
//   vigilance      seismic:view     `/anticipation/watch`
//   indicateurs    analytics:view   `/analytics`
// Une lecture fermée au rôle arrive vide : la première couche répond alors
// « aucune donnée », comme le poste le faisait.
// ============================================================================

import { Logger } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { DomainService } from "@/modules/domain/domain.service";
import type { MeansReader, MeansViewService } from "@/modules/domain/means-view.service";
import type { VisibilityService } from "@/modules/domain/visibility.service";
import type { CatalogService } from "@/modules/domain/catalog.service";
import type { SeismicEvent, SeismicService } from "@/modules/domain/seismic.service";
import type { TransportService } from "@/modules/transport/application/transport.service";
import type { OrsecService } from "@/modules/orsec/application/orsec.service";
import type { AnalyticsService } from "@/modules/analytics/application/analytics.service";
import type { AnticipationService } from "@/modules/anticipation/application/anticipation.service";
import { watchReader } from "@/modules/anticipation/infrastructure/reader";
import type { CopilotData } from "@/modules/assistant/copilot";
import type { CopilotDataSource, CopilotViewer } from "@/modules/assistant/ports/copilot-data.port";
import type { Permission } from "@/shared/permissions";
import { servingForReader } from "@/modules/domain/incident-reach";

/** Les séismes et la météo viennent de sources externes : on ne les attend pas plus que ça. */
const SOURCE_WAIT_MS = 1_500;

/** Les services lus, tels que la racine de composition les injecte. */
export interface CopilotModules {
  domain: DomainService;
  visibility: VisibilityService;
  means: MeansViewService;
  catalog: CatalogService;
  seismic: SeismicService;
  transport: TransportService;
  orsec: OrsecService;
  analytics: AnalyticsService;
  anticipation: AnticipationService;
}

export class ModuleCopilotData implements CopilotDataSource {
  private readonly log = new Logger("CopilotData");
  /** Derniers séismes reçus : servis quand la source tarde. */
  private lastQuakes: SeismicEvent[] = [];

  constructor(private readonly m: CopilotModules) {}

  async read(viewer: CopilotViewer): Promise<CopilotData> {
    const holds = (p: Permission) => viewer.permissions === "*" || viewer.permissions.includes(p);
    const { domain, visibility } = this.m;
    // La session porte un rôle et des affectations du registre : ceux de `AuthUser`.
    const user = viewer as unknown as Pick<AuthUser, "role" | "scope">;
    const scope = visibility.scopeOfUser(user.role, user.scope, (kind, id) => domain.regionOfEntity(kind, id));
    const entitiesOn = (id: string) => domain.entitiesOnIncident(id);

    const seen = holds("incidents:view") ? visibility.filterIncidents(domain.listIncidents(), scope, entitiesOn) : [];
    // Un compte civil n'apprend rien des moyens militaires par la conversation non plus (ADR 0041).
    const means = this.m.means.readerOf(user);
    const incidents = seen.map((i) => this.m.means.incident(i, means));
    const units = holds("teams:view") ? domain.listUnits().filter((u) => means.sees("unit", u.id)) : [];
    const hospitals = holds("hospinet:view") ? domain.listHospitals().filter((h) => means.sees("hospital", h.id)) : [];
    // L'incident d'un abri rattaché hors de portée se tait, comme à l'écran (ADR 0036).
    const reach = (id: string) => {
      const inc = domain.findIncident(id);
      return inc !== undefined && visibility.canSeeIncident(inc, scope, entitiesOn);
    };
    const shelters = holds("shelters:view") ? domain.listShelters().filter((s) => means.sees("shelter", s.id)).map((s) => servingForReader(s, reach)) : [];
    const equipment = this.m.catalog.forReader(holds, reach, means.sees).equipment;
    const dashStats = holds("dashboard:view") ? domain.stats() : null;
    const alertLevel = holds("missions:view") ? domain.getAlertLevel() : 1;
    const orsecBoard = holds("orsec:view") ? this.m.orsec.view({ canRecord: holds("orsec:create"), canManage: holds("orsec:update"), canOrganise: holds("orsec_roster:update") }) : null;

    const [movements, quakes, analytics, watch] = await Promise.all([
      holds("dispatch:view") ? this.movements(viewer, scope, means) : Promise.resolve([]),
      holds("seismic:view") ? this.quakes() : Promise.resolve([]),
      holds("analytics:view") ? this.m.analytics.indicators(means.sees).catch(() => null) : Promise.resolve(null),
      holds("seismic:view") ? this.watch(viewer) : Promise.resolve(null),
    ]);

    return { incidents, units, hospitals, shelters, movements, equipment, quakes, dashStats, alertLevel, orsecBoard, watch, analytics };
  }

  /** Les mouvements des incidents que le compte voit (même lecteur que `/transport/movements`). */
  private async movements(viewer: CopilotViewer, scope: ReturnType<VisibilityService["scopeOfUser"]>, means: MeansReader): Promise<CopilotData["movements"]> {
    const { domain, visibility } = this.m;
    const holds = (p: Permission) => viewer.permissions === "*" || viewer.permissions.includes(p);
    const seen = new Map<string, boolean>();
    const board = await this.m.transport.view({
      username: viewer.username,
      canCreate: holds("dispatch:create"),
      canEdit: holds("dispatch:update"),
      seesFleet: holds("equipment:view"),
      side: means.civil ? "civil" : "military",
      seesHolder: means.sees,
      sees: (incidentId) => {
        let ok = seen.get(incidentId);
        if (ok === undefined) {
          const inc = domain.findIncident(incidentId);
          ok = inc !== undefined && visibility.canSeeIncident(inc, scope, (x) => domain.entitiesOnIncident(x));
          seen.set(incidentId, ok);
        }
        return ok;
      },
    });
    return board.movements;
  }

  /** Le tableau de vigilance, sous les droits du compte ; `null` si ses sources tardent à leur toute première lecture. */
  private async watch(viewer: CopilotViewer): Promise<CopilotData["watch"]> {
    const user = viewer as unknown as AuthUser;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), SOURCE_WAIT_MS);
    });
    try {
      return await Promise.race([this.m.anticipation.watch(watchReader(user, this.m)), late]);
    } catch (e) {
      this.log.warn(`vigilance indisponible : ${(e as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Séismes récents ; si la source tarde, les derniers reçus (elle les rafraîchira au passage suivant). */
  private async quakes(): Promise<SeismicEvent[]> {
    const fresh = this.m.seismic
      .recent(2.5, "world")
      .then((q) => {
        this.lastQuakes = q;
        return q;
      })
      .catch((e: unknown) => {
        this.log.warn(`séismes indisponibles : ${(e as Error).message}`);
        return this.lastQuakes;
      });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<SeismicEvent[]>((resolve) => {
      timer = setTimeout(() => resolve(this.lastQuakes), SOURCE_WAIT_MS);
    });
    try {
      return await Promise.race([fresh, late]);
    } finally {
      clearTimeout(timer);
    }
  }
}
