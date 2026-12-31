// ============================================================================
// IRIS — ce que le PC FAR partage avec les civils d'un incident (ADR 0041)
//
// Un compte civil ne voit un moyen militaire que s'il est partagé sur un
// incident qu'il voit. Ce fichier dit lesquels proposer : d'abord ceux qui
// servent l'incident, puis ceux déjà partagés qui ne le servent plus, enfin les
// lieux militaires des environs (un hôpital de campagne, une morgue) que le PC
// FAR peut vouloir ouvrir. Module pur : ni magasin ni API.
// ============================================================================

import { unitsOn } from "@/lib/engagements";
import { distKm } from "@/lib/geo";
import { sideOfHospital, sideOfMorgue, sideOfShelter, sideOfUnit, type MeansKind } from "@/lib/sides";
import type { Engagement } from "@/lib/store/shared";
import type { Shelter } from "@/lib/data/modules";
import type { FieldHospital, Hospital, Incident, MorgueSite, Unit } from "@/lib/types";

export interface ShareRow {
  kind: MeansKind;
  id: string;
  nom: string;
  /** La ville, quand la fiche la donne. */
  place?: string;
  /** Vu des civils de l'incident. */
  shared: boolean;
  /** Sert l'incident (affecté, ordonné ou rattaché). */
  serving: boolean;
  /** Distance à l'incident, en kilomètres. */
  km?: number;
}

export interface ShareSources {
  units: readonly Unit[];
  hospitals: readonly Hospital[];
  fieldHosps: readonly FieldHospital[];
  shelters: readonly Shelter[];
  morgues: readonly MorgueSite[];
  engagements: readonly Engagement[];
}

/** Au-delà, un lieu n'est plus « aux environs » : il ne se propose pas. */
export const NEARBY_KM = 150;

export function shareRows(inc: Incident, src: ShareSources): { rows: ShareRow[]; nearby: ShareRow[] } {
  const shared = new Set((inc.shares ?? []).map((s) => `${s.kind}:${s.id}`));
  const units = new Set(unitsOn(inc, src.engagements));
  const hospitals = new Set([...(inc.responders?.hospitals ?? []), ...(inc.subIncidents ?? []).flatMap((s) => s.responders?.hospitals ?? [])]);
  const morgues = new Set(inc.responders?.morgues ?? []);
  const row = (kind: MeansKind, x: { id: string; nom: string; ville?: string; ll?: [number, number] }, serving: boolean): ShareRow => ({
    kind,
    id: x.id,
    nom: x.nom,
    ...(x.ville ? { place: x.ville } : {}),
    shared: shared.has(`${kind}:${x.id}`),
    serving,
    ...(x.ll ? { km: Math.round(distKm(x.ll, inc.ll)) } : {}),
  });
  const military: ShareRow[] = [
    ...src.units.filter((u) => sideOfUnit(u) === "military").map((u) => row("unit", u, units.has(u.id))),
    ...src.hospitals.filter((h) => sideOfHospital(h) === "military").map((h) => row("hospital", h, hospitals.has(h.id))),
    ...src.fieldHosps.filter((h) => sideOfHospital(h) === "military").map((h) => row("field_hospital", h, false)),
    ...src.morgues.filter((m) => sideOfMorgue(m, src.hospitals) === "military").map((m) => row("morgue", m, morgues.has(m.id))),
    ...src.shelters.filter((s) => sideOfShelter(s) === "military").map((s) => row("shelter", s, s.incidentId === inc.id)),
  ];
  return {
    rows: military.filter((r) => r.serving || r.shared).sort((a, b) => Number(b.serving) - Number(a.serving)),
    // Une unité n'a pas d'« environs » : elle sert l'incident ou non.
    nearby: military
      .filter((r) => !r.serving && !r.shared && r.kind !== "unit" && r.km !== undefined && r.km <= NEARBY_KM)
      .sort((a, b) => (a.km ?? 0) - (b.km ?? 0)),
  };
}
