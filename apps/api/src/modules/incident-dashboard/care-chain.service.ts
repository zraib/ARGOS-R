import { Injectable, NotFoundException } from "@nestjs/common";
import { composeCareChain, pointKey, type CareChainView, type CareUnit, type CareUnitState, type SiteFacts } from "@/modules/incident-dashboard/care-chain";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import { MeansViewService, type MeansReader, type MeansViewer } from "@/modules/domain/means-view.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { civilReads } from "@/modules/missions/application/mission-means";
import { MissionService } from "@/modules/missions/application/mission.service";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import { tollOf } from "@/shared/casualties";
import { TriageService } from "@/modules/triage/application/triage.service";

/**
 * Lit ce que la chaîne d'une opération doit savoir, chez ceux qui le tiennent,
 * et avec les yeux du compte : un civil n'y trouve ni l'unité, ni l'hôpital
 * militaire qu'on ne lui a pas partagés.
 */
@Injectable()
export class CareChainService {
  constructor(
    private readonly domain: DomainService,
    private readonly fields: FieldHospitalsService,
    private readonly triage: TriageService,
    private readonly missions: MissionService,
    private readonly means: MeansViewService,
  ) {}

  async build(incidentId: string, viewer: MeansViewer, now = new Date()): Promise<CareChainView> {
    const fiche = this.domain.listIncidents().find((i) => i.id === incidentId);
    if (!fiche) throw new NotFoundException(`Incident inconnu : ${incidentId}`);
    const reader = this.means.readerOf(viewer);
    const incident = this.means.incident(fiche, reader);
    const toll = tollOf(incident.type, incident.casualties);
    const open = (await this.missions.list({ incidentId, openOnly: true })).filter((m) => !reader.civil || civilReads(m, reader.sees));
    const soldiers = this.domain.militaryRecordIds();
    const triage = this.triage.ofIncident(incidentId, reader);
    // Un corps parti d'un point de tri : sa fiche garde le numéro du dossier.
    const tagged = new Map(triage.victims.flatMap((v) => (v.body?.recordId ? [[v.body.recordId, pointKey(v.pointId)] as const] : [])));
    const deployed = this.domain.listMorgues().filter((m) => m.deployment?.incidentId === incidentId).map((m) => m.id);

    return reader.mask(
      composeCareChain({
        incident: { id: incident.id, titre: incident.titre, open: incident.st !== "closed" && !incident.archived },
        toCare: toll.injured + toll.infected + toll.contaminated,
        declaredDead: toll.dead,
        now,
        units: this.units(unitsNamedOn(incident), open),
        ...triage,
        sites: this.sites(incidentId, reader),
        namedSites: incident.responders?.hospitals ?? [],
        namedMorgues: [...(incident.responders?.morgues ?? []), ...deployed.filter((id) => reader.sees("morgue", id))],
        morgues: this.domain
          .listMorgues()
          .filter((m) => reader.sees("morgue", m.id))
          .map((m) => ({
            id: m.id,
            nom: m.nom,
            ville: m.ville,
            side: this.domain.sideOf("morgue", m.id),
            mobile: m.kind === "mobile",
            capacity: m.capacity,
            free: Math.max(0, m.capacity - this.domain.listMortuaryRecords(m.id).filter((r) => r.status !== "released").length),
          })),
        // Un civil ne compte pas les pertes militaires : le corps d'un militaire ne lui est pas dit.
        bodies: this.domain.listMortuaryRegistry(incidentId).filter((r) => !reader.civil || !soldiers.has(r.id)).map((r) => ({
          mid: r.mid,
          expected: r.pendingReceipt === true,
          identified: r.status === "identified" || r.status === "released",
          ...leaves(r.origin?.id ? `${r.origin.kind}:${r.origin.id}` : tagged.get(r.id)),
        })),
        shelters: this.domain
          .listShelters()
          .filter((s) => s.incidentId === incidentId && reader.sees("shelter", s.id))
          .map((s) => ({
            key: `shelter:${s.id}`,
            id: s.id,
            nom: s.nom,
            ville: s.ville,
            side: this.domain.sideOf("shelter", s.id),
            capacity: s.capacity,
            occupants: s.occupants,
            supplies: s.supplies,
          })),
      }),
    );
  }

  private units(named: readonly string[], open: readonly MissionSnapshot[]): CareUnit[] {
    const of = (id: string) => open.filter((m) => (m.payload.kind === "order" || m.payload.kind === "task") && m.payload.unitId === id);
    const ids = new Set([...named, ...open.flatMap((m) => (m.payload.kind === "order" ? [m.payload.unitId] : []))]);
    return this.domain
      .listUnits()
      .filter((u) => ids.has(u.id))
      .map((u) => ({ key: `unit:${u.id}`, id: u.id, nom: u.nom, side: this.domain.sideOf("unit", u.id) ?? "military", eff: u.eff, state: unitState(of(u.id)) }));
  }

  private sites(incidentId: string, reader: MeansReader): SiteFacts[] {
    const hospitals = this.domain
      .listHospitals()
      .filter((h) => reader.sees("hospital", h.id))
      .map((h) => ({
        kind: "hospital" as const,
        id: h.id,
        nom: h.nom,
        ville: h.ville,
        side: this.domain.sideOf("hospital", h.id),
        beds: h.lits,
        // Sans déclaration, on ne sait pas : ni lit libre, ni saturation.
        free: h.reportedAt ? Math.max(0, h.lits - h.occ - (h.reserved ?? 0)) : null,
        icuFree: h.reportedAt && h.rea > 0 ? Math.max(0, h.rea - h.reaOcc) : null,
      }));
    const fields = this.fields
      .network()
      .filter((f) => reader.sees("field_hospital", f.id))
      .map((f) => ({
        kind: "field_hospital" as const,
        id: f.id,
        nom: f.nom,
        // La ville connue est celle de son hôpital de rattachement, pas la sienne.
        ville: "",
        side: this.domain.sideOf("field_hospital", f.id),
        beds: f.cap,
        free: Math.max(0, f.cap - f.occ - f.reserved),
        icuFree: null,
        ...(f.incidentId === incidentId ? { serves: true as const } : {}),
      }));
    return [...hospitals, ...fields];
  }
}

const leaves = (from: string | undefined): { from?: string } => (from ? { from } : {});

/** L'étape la plus avancée de ses ordres ouverts ; un empêchement sans réponse l'emporte. */
function unitState(missions: readonly MissionSnapshot[]): CareUnitState {
  if (missions.length === 0) return "named";
  if (missions.some((m) => m.impediments?.length && !m.impediments.at(-1)?.decision)) return "impeded";
  if (missions.some((m) => m.arrival || m.milestones.some((s) => s.key === "on_site"))) return "on_site";
  if (missions.some((m) => m.state === "in_progress")) return "moving";
  return "ordered";
}
