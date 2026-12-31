import { Injectable, NotFoundException } from "@nestjs/common";
import { DomainService, unitsNamedOn, type FeedItem, type Incident, type SubIncident } from "@/modules/domain/domain.service";
import { DeploymentService, type DeployedPost } from "@/modules/domain/deployment.service";
import { tollOf, type Toll } from "@/shared/casualties";
import { MissionService } from "@/modules/missions/application/mission.service";
import { civilReads } from "@/modules/missions/application/mission-means";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import { MeansViewService, type MeansViewer } from "@/modules/domain/means-view.service";

// ============================================================================
// ARGOS — TABLEAU DE BORD D'UNE OPÉRATION (lot V-3)
//
// Le tableau de bord national répond à « comment va le pays ? ». Sur une
// opération en cours, ce n'est pas la question : on veut savoir ce qui se passe
// ICI, qui est engagé, ce qui est en vol, et ce qui manque.
//
// POURQUOI UN MODULE À PART. Cet agrégat lit le DOMAINE (incident, unités,
// hôpitaux, fil, postes déployés) ET les MISSIONS (les boucles ouvertes). Or
// `MissionsModule` importe déjà `DomainModule` — pour enregistrer sa cascade de
// suppression. Injecter `MissionService` dans le domaine fermerait le cycle.
//
// D'où un module de LECTURE qui dépend des deux et dont personne ne dépend :
// il compose, il n'est composé par rien. C'est aussi ce qui garde l'agrégat
// honnête — il ne peut rien écrire.
//
// CALCULÉ CÔTÉ SERVEUR, comme le tableau de bord national. Deux raisons : les
// chiffres font foi au même endroit pour tout le monde, et surtout la route est
// gardée par `canSeeIncident` — un compte du PC tactique ne doit pas pouvoir ouvrir le tableau
// de bord d'une autre opération en devinant son identifiant. Un agrégat
// reconstruit dans le navigateur n'aurait aucune garde.
// ============================================================================

/** Ce qu'un commandement doit voir en arrivant sur une opération. */
export interface IncidentDashboard {
  incident: Incident;
  /** Bilan lu par `tollOf` : natures disjointes, et leur somme. */
  casualties: Toll;
  engagement: {
    units: { id: string; nom: string; eff: number; dispo: string; readiness: number }[];
    /** `libres` et `saturation` valent `null` tant que l'établissement n'a rien déclaré (`Hospital.reportedAt`). */
    hospitals: { id: string; nom: string; lits: number; occ: number; reserved: number; libres: number | null; saturation: number | null }[];
    /** Les abris rattachés à l'opération (ADR 0036) : où vont ses sinistrés, et ce qu'il reste de place. */
    shelters: { id: string; nom: string; ville: string; capacity: number; occupants: number; supplies: "ok" | "low" | "critical" }[];
    personnel: number;
    ambulances: number;
    helicopteres: number;
  };
  /** Qui conduit l'opération (lot V-2). */
  posts: DeployedPost[];
  missions: {
    total: number;
    open: number;
    byState: Record<string, number>;
    byKind: Record<string, number>;
    latest: { id: string; kind: string; state: string; label: string; issuedAt: string }[];
  };
  subIncidents: SubIncident[];
  /** Le fil de CETTE opération — sur le champ `incidentId`, pas sur le texte. */
  timeline: FeedItem[];
}

const TIMELINE_MAX = 40;
const MISSIONS_LATEST = 6;

@Injectable()
export class IncidentDashboardService {
  constructor(
    private readonly domain: DomainService,
    private readonly deployment: DeploymentService,
    private readonly missions: MissionService,
    private readonly means: MeansViewService,
  ) {}

  /** L'opération telle que CE compte la lit : un civil n'y trouve pas les moyens militaires qu'on ne lui a pas partagés. */
  async build(incidentId: string, viewer: MeansViewer): Promise<IncidentDashboard> {
    const fiche = this.domain.listIncidents().find((i) => i.id === incidentId);
    if (!fiche) throw new NotFoundException(`Incident inconnu : ${incidentId}`);
    const reader = this.means.readerOf(viewer);
    const incident = this.means.incident(fiche, reader);
    const reads = (m: MissionSnapshot) => !reader.civil || civilReads(m, (kind, id) => this.domain.sideOf(kind, id), reader.sees);

    const open = (await this.missions.list({ incidentId, openOnly: true })).filter(reads);
    // Au travail : les unités que la fiche nomme et celles qu'un ordre ouvert
    // envoie ici, chacune une fois (même règle que les écrans).
    const engagedUnits = new Set([...unitsNamedOn(incident), ...open.flatMap((m) => (m.payload.kind === "order" ? [m.payload.unitId] : []))]);
    const engagedHosps = incident.responders?.hospitals ?? [];
    const units = this.domain.listUnits().filter((u) => engagedUnits.has(u.id));
    const hospitals = this.domain.listHospitals().filter((h) => engagedHosps.includes(h.id));

    const all = (await this.missions.list({ incidentId })).filter(reads);
    const byState: Record<string, number> = {};
    const byKind: Record<string, number> = {};
    for (const m of all) {
      byState[m.state] = (byState[m.state] ?? 0) + 1;
      byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;
    }
    return {
      incident,
      casualties: tollOf(incident.type, incident.casualties),
      engagement: {
        units: units.map((u) => ({ id: u.id, nom: u.nom, eff: u.eff, dispo: u.dispo, readiness: u.readiness })),
        hospitals: hospitals.map((h) => {
          // Libres = armés − occupés − RÉSERVÉS. Omettre les réservations
          // ferait apparaître disponible un lit qu'une EVASAN acceptée attend
          // déjà (lot P2-b) — deux transferts viseraient le même.
          // Sans déclaration, l'occupation est inconnue : ni lits libres, ni saturation.
          const reserved = h.reserved ?? 0;
          const declare = Boolean(h.reportedAt);
          return {
            id: h.id,
            nom: h.nom,
            lits: h.lits,
            occ: h.occ,
            reserved,
            libres: declare ? Math.max(0, h.lits - h.occ - reserved) : null,
            saturation: declare ? (h.lits > 0 ? Math.round(((h.occ + reserved) / h.lits) * 100) : 0) : null,
          };
        }),
        shelters: this.domain
          .listShelters()
          .filter((s) => s.incidentId === incident.id && reader.sees("shelter", s.id))
          .map((s) => ({ id: s.id, nom: s.nom, ville: s.ville, capacity: s.capacity, occupants: s.occupants, supplies: s.supplies })),
        personnel: units.reduce((n, u) => n + u.eff, 0),
        ambulances: hospitals.reduce((n, h) => n + h.amb, 0),
        helicopteres: hospitals.reduce((n, h) => n + h.heli, 0),
      },
      posts: this.deployment.listDeployed(incidentId, viewer.role),
      missions: {
        total: all.length,
        open: open.length,
        byState,
        byKind,
        latest: all.slice(0, MISSIONS_LATEST).map((m) => ({
          id: m.id,
          kind: m.kind,
          state: m.state,
          label: m.label,
          issuedAt: m.issuedAt,
        })),
      },
      subIncidents: incident.subIncidents ?? [],
      timeline: this.domain.listIncidentFeed(incidentId, TIMELINE_MAX, (line) => this.means.readsFeed(line, reader)),
    };
  }
}
