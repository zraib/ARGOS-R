// ============================================================================
// ARGOS — tableau ORSEC bâti sur les données réelles du poste
//
// Le tableau du catalogue (`/catalog` → `orsec`) était une constante : niveau,
// bilan, moyens et charge hospitalière y étaient écrits à la main. Chaque
// chiffre vient désormais de sa source serveur :
//   - niveau        → `/alert-level`
//   - bilan humain  → `/dashboard/stats` (somme des bilans des incidents non
//                     archivés), ou la même somme sur la liste des incidents
//   - unités        → `/units` (déployées / prêtes)
//   - personnels    → effectifs déclarés des unités (`eff`)
//   - charge hosp.  → `/hospitals` (lits occupés / lits armés)
//   - abris         → `/shelters`
// Sans source, la valeur est `null` et l'écran affiche « — » : secourus et
// véhicules n'ont aujourd'hui aucune source. L'organigramme, les décisions et
// la permanence viennent du catalogue quand il en porte, sinon restent vides.
// ============================================================================

import type { Catalog } from "@/lib/data/modules";
import type { DashStats, Hospital, Incident, Unit } from "@/lib/types";

/** Tableau ORSEC du poste — chaque valeur sans source réelle vaut `null`. */
export interface LiveOrsecBoard {
  /** Niveau d'alerte national (API `/alert-level`). */
  planLevel: 1 | 2 | 3 | 4;
  casualties: { dead: number; injured: number; missing: number; rescued: number | null };
  units: { engaged: number; available: number };
  /** Effectifs déclarés des unités déployées / prêtes. */
  personnel: { engaged: number; available: number };
  vehicles: { engaged: number | null; available: number | null };
  /** Lits occupés / lits armés des établissements déclarés, en %, ou `null` sans déclaration. */
  hospitalLoad: number | null;
  sheltersActive: number;
  org: { role: string; name: string }[];
  decisions: { time: string; author: string; decision: string }[];
  duty: { role: string; name: string }[];
}

/** Ce que le poste sait, tel que le magasin le tient. */
export interface OrsecSources {
  alertLevel: 1 | 2 | 3 | 4;
  dashStats: DashStats | null;
  incidents: Pick<Incident, "archived" | "casualties">[];
  units: Pick<Unit, "dispo" | "eff">[];
  hospitals: Pick<Hospital, "lits" | "occ" | "reportedAt">[];
  shelters: unknown[];
  catalog?: Pick<Catalog, "orsec"> | null;
}

/** Assemble le tableau ORSEC à partir des sources réelles. */
export function buildOrsecBoard(src: OrsecSources): LiveOrsecBoard {
  const fromStats = src.dashStats?.casualties;
  const fromIncidents = src.incidents
    .filter((i) => !i.archived)
    .reduce(
      (a, i) => ({
        dead: a.dead + (i.casualties?.dead ?? 0),
        injured: a.injured + (i.casualties?.injured ?? 0),
        missing: a.missing + (i.casualties?.missing ?? 0),
      }),
      { dead: 0, injured: 0, missing: 0 },
    );
  const cas = fromStats ?? fromIncidents;

  const deployed = src.units.filter((u) => u.dispo === "deployed");
  const ready = src.units.filter((u) => u.dispo === "ready");
  const eff = (list: Pick<Unit, "eff">[]) => list.reduce((n, u) => n + Math.max(0, u.eff ?? 0), 0);

  // Seuls les établissements qui ont déclaré leur occupation comptent : un
  // hôpital « non renseigné » n'est pas un hôpital vide.
  const declared = src.hospitals.filter((h) => h.reportedAt);
  const lits = declared.reduce((n, h) => n + Math.max(0, h.lits), 0);
  const occ = declared.reduce((n, h) => n + Math.max(0, h.occ), 0);

  const o = src.catalog?.orsec;
  return {
    planLevel: src.alertLevel,
    casualties: { dead: cas.dead, injured: cas.injured, missing: cas.missing, rescued: null },
    units: { engaged: deployed.length, available: ready.length },
    personnel: { engaged: eff(deployed), available: eff(ready) },
    vehicles: { engaged: null, available: null },
    hospitalLoad: lits > 0 ? Math.round((100 * occ) / lits) : null,
    sheltersActive: src.shelters.length,
    org: o?.org ?? [],
    decisions: o?.decisions ?? [],
    duty: o?.duty ?? [],
  };
}

/** Une valeur du tableau pour un texte : « — » quand elle n'a pas de source. */
export function orsecValue(v: number | null, suffix = ""): string {
  return v === null ? "—" : `${v}${suffix}`;
}
