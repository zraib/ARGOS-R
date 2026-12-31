// ============================================================================
// ARGOS — écran Personnel : les comptes réels et leur déploiement courant
//
// Deux sources, selon ce que le rôle a le droit de lire :
//   1. `/iam/users` (administration) : la liste complète, statut et présence ;
//   2. sinon `/comms/directory` : les comptes joignables, sans statut — la
//      présence vient alors du flux temps réel.
// Le déploiement vient de l'affectation du compte (`assignments.incident`) ou,
// à défaut, des titulaires servis par `/comms/responsables` (poste déployé sur
// un incident). Aucune ligne n'est inventée : sans source, la liste est vide.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { DirectoryEntry, Responsible } from "@/lib/types";

/** Compte tel que `/iam/users` le renvoie (contrat OpenAPI). */
export type ManagedUser = components["schemas"]["ManagedUserPublic"];

/** Entité tenue par un compte (unité, hôpital, abri…) — hors déploiement sur incident. */
export interface HeldEntity {
  kind: Exclude<Responsible["kind"], "incident">;
  entityId: string;
}

/** Une ligne de l'écran Personnel. */
export interface PersonnelRow {
  matricule: string;
  grade: string;
  nom: string;
  roles: string[];
  /** Sous-cellule ORSEC tenue : son titre. */
  fonction: string | null;
  /** Incident sur lequel le compte est déployé, ou `null`. */
  deployedOn: string | null;
  /** Entités dont le compte est titulaire. */
  holds: HeldEntity[];
  /** Région de compétence (wali, place d'armes), si affectée. */
  region: string | null;
  /** En ligne : `null` quand la source ne le dit pas. */
  online: boolean | null;
  /** Compte actif : `null` quand la source ne le dit pas (annuaire). */
  active: boolean | null;
}

const KINDS = ["unit", "hospital", "field_hospital", "shelter", "morgue", "equipment"] as const satisfies readonly HeldEntity["kind"][];

/** Index matricule → incident de déploiement et entités tenues, depuis les titulaires. */
function indexResponsables(responsables: Responsible[]) {
  const deployed = new Map<string, string>();
  const holds = new Map<string, HeldEntity[]>();
  for (const r of responsables) {
    if (r.kind === "incident") {
      if (!deployed.has(r.matricule)) deployed.set(r.matricule, r.entityId);
      continue;
    }
    const list = holds.get(r.matricule) ?? [];
    if (!list.some((h) => h.kind === r.kind && h.entityId === r.entityId)) list.push({ kind: r.kind, entityId: r.entityId });
    holds.set(r.matricule, list);
  }
  return { deployed, holds };
}

const byName = (a: PersonnelRow, b: PersonnelRow) => a.nom.localeCompare(b.nom, "fr");

/** Lignes depuis la liste complète des comptes (`/iam/users`). */
export function personnelFromUsers(users: ManagedUser[], responsables: Responsible[]): PersonnelRow[] {
  const idx = indexResponsables(responsables);
  return users
    .map((u): PersonnelRow => {
      const a = u.assignments ?? {};
      const fromAssign: HeldEntity[] = KINDS.filter((k) => !!a[k]).map((k) => ({ kind: k, entityId: a[k] as string }));
      const fromResp = idx.holds.get(u.matricule) ?? [];
      const holds = [...fromAssign, ...fromResp.filter((h) => !fromAssign.some((x) => x.kind === h.kind && x.entityId === h.entityId))];
      return {
        matricule: u.matricule,
        grade: u.grade?.trim() || "—",
        nom: [u.nom, u.prenom].filter(Boolean).join(" ").trim() || u.matricule,
        roles: u.roles,
        fonction: u.fonction ?? null,
        deployedOn: a.incident ?? idx.deployed.get(u.matricule) ?? null,
        holds,
        region: a.region ?? null,
        online: u.online,
        active: u.status === "active",
      };
    })
    .sort(byName);
}

/** Lignes depuis l'annuaire (`/comms/directory`) ; la présence vient du flux temps réel. */
export function personnelFromDirectory(
  directory: DirectoryEntry[],
  responsables: Responsible[],
  onlineMatricules: ReadonlySet<string> | null,
): PersonnelRow[] {
  const idx = indexResponsables(responsables);
  return directory
    .map((d): PersonnelRow => ({
      matricule: d.matricule,
      grade: d.grade?.trim() || "—",
      nom: d.nom.trim() || d.matricule,
      roles: d.roles,
      fonction: d.fonction ?? null,
      deployedOn: idx.deployed.get(d.matricule) ?? null,
      holds: idx.holds.get(d.matricule) ?? [],
      region: null,
      online: onlineMatricules ? onlineMatricules.has(d.matricule) : null,
      active: null,
    }))
    .sort(byName);
}

/** Filtre de l'écran : recherche libre et état de déploiement. */
export function filterPersonnel(rows: PersonnelRow[], q: string, filter: "all" | "deployed" | "not_deployed"): PersonnelRow[] {
  const n = q.trim().toLowerCase();
  return rows.filter((p) => {
    if (filter === "deployed" && !p.deployedOn) return false;
    if (filter === "not_deployed" && p.deployedOn) return false;
    if (!n) return true;
    return `${p.nom} ${p.matricule} ${p.grade} ${p.roles.join(" ")} ${p.deployedOn ?? ""}`.toLowerCase().includes(n);
  });
}
