// ============================================================================
// ARGOS — assistant IA · Projection des entités du domaine en lignes de réponse (tableaux de l'assistant).
//
// Extrait de l'ancien `assistant.ts` (2 782 lignes) lors de la refactorisation :
// même code, découpé par responsabilité pour être lisible, testable et
// modifiable sans relire le tout. Voir `index.ts` pour la surface publique.
// ============================================================================

import { SEV_LABEL, ST_LABEL, sevLabel } from "./labels";
import type { AiContext, AiHospitalRow, AiIncidentRow } from "./types";
import type { Hospital, Incident } from "@/lib/types";
import { etaMinutes, haversineKm } from "@/lib/reco";
import { icuOccupancyPct, occupancyPct } from "@/lib/hospitals";

export function incidentRow(i: Incident): AiIncidentRow {
  return {
    id: i.id,
    titre: i.titre,
    region: i.region,
    type: i.type,
    sev: SEV_LABEL[i.sev] ?? i.sev,
    st: ST_LABEL[i.st] ?? i.st,
    time: i.time,
    casualties: i.casualties ? { ...i.casualties } : undefined,
  };
}


/** Lits libres d'une ligne déclarée ; `null` sans déclaration. */
export function rowFreeBeds(h: AiHospitalRow): number | null {
  return h.occPct === null ? null : Math.max(0, h.lits - Math.round((h.occPct * h.lits) / 100));
}

/** Lits de réanimation libres d'une ligne déclarée ; `null` sans déclaration. */
export function rowFreeIcu(h: AiHospitalRow): number | null {
  return h.icuPct === null ? null : Math.max(0, h.rea - Math.round((h.icuPct * h.rea) / 100));
}

/** Tri : établissements déclarés du plus au moins saturé, puis ceux qui n'ont rien déclaré. */
export function byOccupancyDesc(a: AiHospitalRow, b: AiHospitalRow): number {
  return (b.occPct ?? -1) - (a.occPct ?? -1);
}

/**
 * Occupation d'une ligne, en texte : « occ 72% (28 lits libres sur 100) · REA
 * 50% (5 REA libres sur 10) », ou « occupation non renseignée » — jamais un
 * 0 % inventé pour un établissement qui n'a rien déclaré.
 */
export function occupancyText(h: AiHospitalRow): string {
  if (h.occPct === null) return `occupation non renseignée (${h.lits} lits armés, REA ${h.rea})`;
  return `occ ${h.occPct}% (${rowFreeBeds(h)} lits libres sur ${h.lits}) · REA ${h.icuPct ?? 0}% (${rowFreeIcu(h) ?? 0} REA libres sur ${h.rea})`;
}

export function hospitalRow(h: Hospital, fromLL?: [number, number]): AiHospitalRow {
  // Sans déclaration (`reportedAt`), l'occupation est inconnue : `null`, pas 0 %.
  const occPct = occupancyPct(h);
  const icuPct = icuOccupancyPct(h);
  const row: AiHospitalRow = {
    id: h.id,
    nom: h.nom,
    ville: h.ville,
    kind: h.kind,
    occPct,
    icuPct,
    lits: h.lits,
    rea: h.rea,
  };
  if (fromLL) {
    row.distanceKm = Math.round(haversineKm(h.ll, fromLL) * 10) / 10;
    row.etaMin = etaMinutes(h.ll, fromLL);
  }
  return row;
}


export function toAiRow(i: AiContext["incidents"][number]): AiIncidentRow {
  return {
    id: i.id, titre: i.titre, region: i.region ?? "—",
    type: i.type ?? "—", sev: (sevLabel(i.sev ?? "medium") === "faible" ? "moyenne" : sevLabel(i.sev ?? "medium") === "moyen" ? "moyenne" : sevLabel(i.sev ?? "medium") === "élevé" ? "élevée" : "critique"),
    st: i.st === "prog" ? "en cours" : i.st === "closed" ? "fermé" : "ouvert",
    time: /^\d{4}-/.test(i.time ?? "")
      ? new Date(i.time).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
      : (i.time ?? "—"),
    lieu: i.adresse, coords: i.ll,
    declared: i.time,
  };
}
