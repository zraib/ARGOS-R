// ============================================================================
// IRIS — les noms des blessés et des morts : qui les lit (réponse 54, ADR 0044)
//
// Le droit est dans la matrice (`identities:view`). Un compte qui ne l'a pas lit
// la fiche sans le nom : la nature, l'âge, le lieu, l'étape. Trois exceptions,
// parce que le métier les impose : le responsable d'un hôpital ou d'une morgue
// lit les noms de SON site, et chacun lit ce qu'il a lui-même saisi.
//
// La fiche sans nom le dit (`namesHidden`) : l'écran écrit « nom réservé » au lieu
// de laisser croire que la personne n'est pas identifiée, et n'offre pas de la
// modifier.
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { IncidentVictim, MortuaryRecord, RecordChange } from "@/modules/domain/domain.types";

const VICTIM_FIELDS = ["lastName", "firstName", "cni", "note"] as const;
const RECORD_FIELDS = ["lastName", "firstName", "cni", "identifiedAs", "releasedTo", "note"] as const;

export function readsNames(user: AuthUser): boolean {
  return user.permissions === "*" || user.permissions.includes("identities:view");
}

/** Copie sans ces champs : une clé absente, pas une clé vide. */
function without<T extends object>(row: T, fields: readonly string[]): T {
  return Object.fromEntries(Object.entries(row).filter(([k]) => !fields.includes(k))) as T;
}

export function readsVictim(v: IncidentVictim, user: AuthUser): boolean {
  if (readsNames(user) || v.by === user.username) return true;
  const scope = user.scope ?? {};
  return (!!v.hospitalId && v.hospitalId === scope.hospital) || (!!v.morgueId && v.morgueId === scope.morgue);
}

/** `hospitalOfMorgue` : l'établissement auquel la morgue est rattachée, s'il y en a un. */
export function readsRecord(r: MortuaryRecord, user: AuthUser, hospitalOfMorgue: (mid: string) => string | undefined): boolean {
  if (readsNames(user)) return true;
  const scope = user.scope ?? {};
  if (scope.morgue && r.mid === scope.morgue) return true;
  if (leftFrom(r, scope)) return true;
  return !!scope.hospital && hospitalOfMorgue(r.mid) === scope.hospital;
}

/** Le corps est parti de l'établissement dont ce compte répond : c'était son patient. */
export function leftFrom(r: MortuaryRecord, scope: AuthUser["scope"]): boolean {
  if (!scope || !r.origin?.id || r.origin.kind === "field") return false;
  return r.origin.id === scope[r.origin.kind];
}

export function victimFor(v: IncidentVictim, user: AuthUser): IncidentVictim {
  return readsVictim(v, user) ? v : { ...without(v, VICTIM_FIELDS), namesHidden: true };
}

/** L'historique d'un dossier porte les noms, avant et après : les champs restent, leurs valeurs non. */
function changeWithoutNames(c: RecordChange): RecordChange {
  return { ...c, before: without(c.before, RECORD_FIELDS), after: without(c.after, RECORD_FIELDS) };
}

export function recordFor(r: MortuaryRecord, user: AuthUser, hospitalOfMorgue: (mid: string) => string | undefined): MortuaryRecord {
  if (readsRecord(r, user, hospitalOfMorgue)) return r;
  return {
    ...without(r, RECORD_FIELDS),
    // La remise du corps nomme la famille ; les notes de garde peuvent nommer le défunt.
    ...(r.custody ? { custody: r.custody.map((e) => (e.step === "released" ? without(e, ["to", "note"]) : without(e, ["note"]))) } : {}),
    ...(r.history ? { history: r.history.map(changeWithoutNames) } : {}),
    namesHidden: true,
  };
}
