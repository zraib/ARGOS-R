// ============================================================================
// IRIS — comptes rendus de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : ce que les
// entités du séisme d'Al Haouz ont rendu avant la synthèse du PC FAR. D'autres
// n'ont rien rendu : le retard se voit aussi. `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import type { Sitrep } from "@/modules/domain/domain.types";

const REPORTS: readonly (Omit<Sitrep, "id" | "number" | "publishedAt"> & { before: number })[] = [
  {
    before: 190, entityKind: "hospital", entityId: "H4", state: "strained", author: "l.bennis",
    needs: "Des lits de réanimation : il en reste deux.",
    nextPoint: "Deux blocs se libèrent, six blessés attendus par la route.",
    snapshot: { lits: 420, occ: 388, rea: 36, reaOcc: 34, staff: 560, amb: 18, heli: 2 },
  },
  {
    before: 150, entityKind: "morgue", entityId: "MM1", state: "nominal", author: "a.sefrioui",
    nextPoint: "Deux identifications en cours avec la police scientifique.",
    snapshot: { capacity: 20, staff: 6, libres: 18 },
  },
  {
    before: 95, entityKind: "shelter", entityId: "AB-01", state: "strained", author: "r.tahiri",
    needs: "Des couvertures et du lait infantile pour la nuit, une équipe sanitaire de plus.",
    nextPoint: "Recherche d'une seconde salle avec la commune.",
    snapshot: { capacity: 800, occupants: 742, staff: 24 },
  },
  {
    before: 70, entityKind: "unit", entityId: "U2", state: "strained", author: "z.lahlou",
    needs: "Un second bulldozer et du carburant.",
    nextPoint: "Déblaiement de la piste d'Aghbar, un éboulement reste à franchir.",
    snapshot: { eff: 365, readiness: 78 },
  },
  {
    before: 50, entityKind: "field_hospital", entityId: "FH-1", state: "strained", author: "n.zerouali",
    needs: "Deux chirurgiens et du sang O négatif.",
    nextPoint: "Quatre blessés graves à évacuer vers Marrakech.",
    snapshot: { lits: 60, occ: 48 },
  },
];

/** Du plus récent au plus ancien, comme le registre. */
export function demoSitreps(now: Date = new Date()): Sitrep[] {
  return REPORTS.map(({ before, ...r }, i) => ({
    ...r,
    id: `SIT-${String(i + 1).padStart(4, "0")}`,
    number: i + 1,
    incidentIds: ["INC-2616"],
    publishedAt: new Date(now.getTime() - before * 60_000).toISOString(),
    seeded: true as const,
  })).reverse();
}
