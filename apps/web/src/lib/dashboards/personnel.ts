// ============================================================================
// IRIS — tableau de bord du Personnel : lectures pures
//
// Une liste de personnes libres ne dit pas ce qu'on peut en faire : une équipe
// chirurgicale demande un chirurgien, un anesthésiste ET un infirmier de bloc.
// Le tableau de bord compte les équipes, et nomme le maillon qui manque.
// ============================================================================

import { isFree, type EngagementView, type PersonCard, type VehicleCard } from "@/lib/registres";
import { careTeams, identificationTeams } from "@/lib/soins";
import { HOLDER_KINDS, type HolderKind, type PersonCategory } from "@/lib/roster";

export type TeamKey = "surgical" | "projectable" | "dvi";
export type TeamRole = "surgeon" | "anesthesia" | "bloc" | "doctor" | "nurse" | "vehicle" | "legiste" | "technician";

export interface FormableTeam {
  key: TeamKey;
  teams: number;
  /** Ce qu'il faut pour UNE équipe, et combien sont libres. */
  roles: { role: TeamRole; free: number }[];
  /** Le rôle qui borne le nombre d'équipes. */
  limit: TeamRole | null;
}

/** Les équipes que les personnes libres de la station permettent de former. Sans la lecture des véhicules, l'équipe projetable se tait. */
export function formableTeams(people: readonly PersonCard[], vehicles: readonly VehicleCard[] | null): FormableTeam[] {
  const care = careTeams(people, vehicles ?? []);
  const dvi = identificationTeams(people);
  const f = care.free;
  return [
    { key: "surgical", teams: care.surgical, limit: care.surgicalLimit, roles: [{ role: "surgeon", free: f.surgeon }, { role: "anesthesia", free: f.anesthesia }, { role: "bloc", free: f.bloc }] },
    ...(vehicles
      ? [{ key: "projectable" as const, teams: care.projectable, limit: care.projectableLimit, roles: [{ role: "doctor" as const, free: f.doctor }, { role: "nurse" as const, free: f.nurse }, { role: "vehicle" as const, free: f.vehicle }] }]
      : []),
    { key: "dvi", teams: dvi.teams, limit: dvi.limit, roles: [{ role: "legiste", free: dvi.free.legiste }, { role: "technician", free: dvi.free.technician }] },
  ];
}

export interface HeadCell {
  free: number;
  total: number;
}

/** Libres sur inscrits, par métier et par nature d'entité ; un métier que personne ne tient n'a pas de ligne. */
export function peopleMatrix(people: readonly PersonCard[], order: readonly PersonCategory[]): { category: PersonCategory; all: HeadCell; cells: Record<HolderKind, HeadCell> }[] {
  const cellOf = (list: readonly PersonCard[]): HeadCell => ({ free: list.filter(isFree).length, total: list.length });
  return order
    .map((category) => {
      const rows = people.filter((p) => p.category === category);
      return { category, all: cellOf(rows), cells: Object.fromEntries(HOLDER_KINDS.map((k) => [k, cellOf(rows.filter((p) => p.holderKind === k))])) as Record<HolderKind, HeadCell> };
    })
    .filter((r) => r.all.total > 0);
}

export interface FatigueBand {
  /** Bornes en heures ; `to` absent : au-delà. */
  from: number;
  to?: number;
  people: number;
  due: boolean;
}

/**
 * Depuis combien de temps chacun est engagé, en quatre tranches calées sur la
 * règle de relève (12 h) : les trois premières y mènent, la dernière l'a passée.
 */
export function fatigueBands(open: readonly EngagementView[], reliefHours: number): FatigueBand[] {
  const third = reliefHours / 3;
  const cuts = [0, third, 2 * third, reliefHours].map((h) => Math.round(h));
  const persons = open.filter((e) => e.kind === "person");
  return cuts.map((from, i) => {
    const to = cuts[i + 1];
    return { from, ...(to === undefined ? {} : { to }), people: persons.filter((e) => e.hours >= from && (to === undefined || e.hours < to)).length, due: to === undefined };
  });
}

/** Les personnes dont la relève tombe dans les `within` prochaines heures (déjà dues comprises). */
export const reliefWithin = (open: readonly EngagementView[], reliefHours: number, within: number): number =>
  open.filter((e) => e.kind === "person" && e.hours >= reliefHours - within).length;
