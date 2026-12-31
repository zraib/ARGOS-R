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
//   - convois       → `/transport/movements` (en route / prévus)
//   - plan, organigramme, permanence, décisions → `/orsec` (ADR 0018)
// Ce que le compte ne lit pas vaut `null` : l'écran le tait. Un compte qui ne
// lit pas `/orsec` a un plan inconnu (`null`) et des listes vides.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { sumTolls, type Toll } from "@/lib/casualties";
import { formatDayTime } from "@/lib/i18n/format";
import type { TransportMovement } from "@/lib/transport";
import type { DashStats, Hospital, Incident, Unit } from "@/lib/types";

type Schemas = components["schemas"];
/** Le tableau tel que `/orsec` le sert : plan, organigramme, permanence, main courante. */
export type OrsecBoardView = Schemas["OrsecBoardView"];
export type OrsecPost = Schemas["OrsecPost"];
export type OrsecEntry = Schemas["OrsecEntry"];

/** Tableau ORSEC du poste — chaque valeur sans source réelle vaut `null`. */
export interface LiveOrsecBoard {
  /** Niveau d'alerte national (API `/alert-level`). */
  planLevel: 1 | 2 | 3 | 4;
  /** Bilan consolidé, chaque personne comptée une fois (`lib/casualties.ts`). */
  casualties: Toll;
  units: { engaged: number; available: number };
  /** Effectifs déclarés des unités déployées / prêtes. */
  personnel: { engaged: number; available: number };
  /** Convois en route et prévus ; `null` quand le compte ne lit pas les mouvements. */
  convoys: { enRoute: number; planned: number } | null;
  /** Lits occupés / lits armés des établissements déclarés, en %, ou `null` sans déclaration. */
  hospitalLoad: number | null;
  sheltersActive: number;
  /** État du plan ORSEC, ou `null` quand le compte ne lit pas `/orsec` (ou pas encore). */
  plan: { active: boolean; since: string | null; byName: string | null } | null;
  org: { role: string; name: string }[];
  /** Décisions consignées, de la plus ancienne à la plus récente. */
  decisions: { time: string; author: string; decision: string }[];
  duty: { role: string; name: string }[];
}

/** Ce que le poste sait, tel que le magasin le tient. */
export interface OrsecSources {
  alertLevel: 1 | 2 | 3 | 4;
  dashStats: DashStats | null;
  incidents: Pick<Incident, "type" | "archived" | "casualties">[];
  units: Pick<Unit, "dispo" | "eff">[];
  hospitals: Pick<Hospital, "lits" | "occ" | "reportedAt">[];
  shelters: unknown[];
  /** Les mouvements de transport, ou `null` sans le droit de les lire. */
  movements?: Pick<TransportMovement, "status">[] | null;
  /** Le tableau servi par `/orsec`, s'il a été lu. */
  board?: OrsecBoardView | null;
}

/** Assemble le tableau ORSEC à partir des sources réelles. */
export function buildOrsecBoard(src: OrsecSources): LiveOrsecBoard {
  const cas = src.dashStats?.casualties ?? sumTolls(src.incidents.filter((i) => !i.archived));

  const deployed = src.units.filter((u) => u.dispo === "deployed");
  const ready = src.units.filter((u) => u.dispo === "ready");
  const eff = (list: Pick<Unit, "eff">[]) => list.reduce((n, u) => n + Math.max(0, u.eff ?? 0), 0);

  // Seuls les établissements qui ont déclaré leur occupation comptent : un
  // hôpital « non renseigné » n'est pas un hôpital vide.
  const declared = src.hospitals.filter((h) => h.reportedAt);
  const lits = declared.reduce((n, h) => n + Math.max(0, h.lits), 0);
  const occ = declared.reduce((n, h) => n + Math.max(0, h.occ), 0);

  const moves = (status: TransportMovement["status"]) => (src.movements ?? []).filter((m) => m.status === status).length;
  const o = src.board ?? null;
  // La main courante arrive la plus récente d'abord ; le résumé la lit dans
  // l'ordre du temps, comme on la lirait sur papier.
  const decisions = (o?.journal ?? [])
    .filter((e) => e.kind === "decision")
    .reverse()
    .map((e) => ({ time: formatDayTime(e.at, "fr"), author: e.authorName || e.author, decision: e.text }));
  return {
    planLevel: src.alertLevel,
    casualties: cas,
    units: { engaged: deployed.length, available: ready.length },
    personnel: { engaged: eff(deployed), available: eff(ready) },
    convoys: src.movements ? { enRoute: moves("en_route"), planned: moves("planned") } : null,
    hospitalLoad: lits > 0 ? Math.round((100 * occ) / lits) : null,
    sheltersActive: src.shelters.length,
    plan: o
      ? { active: o.activation.active, since: o.activation.since ?? null, byName: o.activation.byName ?? o.activation.by ?? null }
      : null,
    org: (o?.organisation ?? []).map(({ role, name }) => ({ role, name })),
    decisions,
    duty: (o?.duty ?? []).map(({ role, name }) => ({ role, name })),
  };
}
