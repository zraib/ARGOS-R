// ============================================================================
// ARGOS — bilan des victimes et fiches de corps : ce que l'écran calcule
//
// Pur : le nom affiché d'une personne (ou « non identifié »), l'âge ou « non
// identifié », l'heure du décès ou « non connue », une date-heure ISO ↔ la
// valeur d'un champ `datetime-local`, le libellé d'un mode d'identification.
// L'API reste l'autorité sur les invariants ; ici on ne fait que lire.
// ============================================================================

import type { CreateVictimBody, UpdateVictimBody } from "@/lib/api-client";
import type { IdMethod, IncidentVictim, MortuaryRecord, PersonIdentity, Sex, VictimKind } from "@/lib/types";
import { formatDayTime } from "@/lib/i18n/format";

/** « Nom Prénom » quand l'un ou l'autre est connu, sinon `null`. */
export function personName(p: PersonIdentity): string | null {
  const s = [p.lastName?.trim(), p.firstName?.trim()].filter((x): x is string => !!x).join(" ");
  return s || null;
}

/**
 * Le nom à écrire pour un blessé, un disparu ou un corps. Un nom que ce compte
 * ne lit pas (`namesHidden`, ADR 0044) est « réservé » : l'écrire « non
 * identifié » ferait croire qu'on le cherche encore.
 */
export function namedAs(p: PersonIdentity & { identifiedAs?: string; namesHidden?: boolean; status?: string }, words: { reserved: string; unidentified: string }): string {
  // Un corps que personne n'a encore identifié n'a pas de nom à réserver.
  if (p.namesHidden) return p.status === "unidentified" ? words.unidentified : words.reserved;
  return p.identifiedAs?.trim() || personName(p) || words.unidentified;
}

/** Une victime est-elle encore anonyme (aucun nom, aucune CNI) ? Un nom réservé n'est pas un nom manquant. */
export function isAnonymous(p: PersonIdentity & { namesHidden?: boolean }): boolean {
  return !p.namesHidden && !personName(p) && !p.cni?.trim();
}

/** Jour et heure d'un instant ISO dans la langue de l'interface (« 15 sept., 06:30 »), ou `null` s'il est absent ou illisible. */
export function whenShort(iso: string | undefined | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return formatDayTime(d);
}

/** La valeur d'un champ `datetime-local` (heure locale, à la minute) pour un instant ISO ; « » s'il est absent. */
export function toLocalInput(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** L'instant ISO d'une valeur `datetime-local` ; `undefined` si elle est vide ou illisible. */
export function fromLocalInput(v: string): string | undefined {
  if (!v.trim()) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Les victimes nommées d'une nature, les décédés affectés en premier (ils ont un dossier à suivre). */
export function victimsOf(list: readonly IncidentVictim[], kind: VictimKind): IncidentVictim[] {
  return list.filter((v) => v.kind === kind).sort((a, b) => Number(!!b.recordId) - Number(!!a.recordId) || (a.createdAt < b.createdAt ? -1 : 1));
}

/** Ce que la préliminaire du terrain laisse à confirmer à la morgue : tout ce qui manque encore. */
export function missingFields(rec: MortuaryRecord): ("name" | "cni" | "sex" | "age" | "deathAt" | "method")[] {
  const out: ("name" | "cni" | "sex" | "age" | "deathAt" | "method")[] = [];
  if (!personName(rec)) out.push("name");
  if (!rec.cni?.trim()) out.push("cni");
  if (!rec.sex || rec.sex === "unknown") out.push("sex");
  if (rec.age === undefined) out.push("age");
  if (!rec.deathAt) out.push("deathAt");
  if (!rec.idMethod) out.push("method");
  return out;
}

export const SEXES: readonly Sex[] = ["unknown", "f", "m"];

/** Les champs d'identité, les mêmes sur le terrain et à la morgue : nom, prénom, CNI, sexe, âge (brouillon de saisie). */
export type IdentityDraft = { lastName: string; firstName: string; cni: string; sex: Sex; age: string };

export const EMPTY_IDENTITY: IdentityDraft = { lastName: "", firstName: "", cni: "", sex: "unknown", age: "" };

export function identityDraftOf(p: PersonIdentity): IdentityDraft {
  return { lastName: p.lastName ?? "", firstName: p.firstName ?? "", cni: p.cni ?? "", sex: p.sex ?? "unknown", age: p.age === undefined ? "" : String(p.age) };
}

/** Ce qui part à l'API : les champs vides restent absents (« non identifié »), jamais des chaînes vides. */
export function identityBody(d: IdentityDraft): PersonIdentity {
  const age = d.age.trim() === "" ? undefined : Math.max(0, Math.min(130, parseInt(d.age, 10) || 0));
  return {
    lastName: d.lastName.trim() || undefined,
    firstName: d.firstName.trim() || undefined,
    cni: d.cni.trim() || undefined,
    sex: d.sex,
    age,
  };
}
export const ID_METHOD_ORDER: readonly IdMethod[] = ["fingerprint", "dna", "dental", "body_mark"];

// --- une personne du bilan : la saisie, et ce qui part au serveur --------------

export type VictimDraft = IdentityDraft & { kind: VictimKind; military: boolean; note: string; /** Valeur d'un champ `datetime-local`. */ deathAt: string; hospitalId: string; lastSeen: string };

export function victimDraftOf(v: IncidentVictim | undefined, kind: VictimKind): VictimDraft {
  return { ...identityDraftOf(v ?? {}), kind: v?.kind ?? kind, military: !!v?.military, note: v?.note ?? "", deathAt: toLocalInput(v?.deathAt), hospitalId: v?.hospitalId ?? "", lastSeen: v?.lastSeen ?? "" };
}

/** Une personne ajoutée : seulement ce que sa situation demande (l'heure d'un décès, l'hôpital d'un blessé). */
export function victimBody(d: VictimDraft): CreateVictimBody {
  return {
    ...identityBody(d),
    kind: d.kind,
    ...(d.military ? { military: true } : {}),
    note: d.note.trim() || undefined,
    deathAt: d.kind === "dead" ? fromLocalInput(d.deathAt) : undefined,
    hospitalId: d.kind === "injured" ? d.hospitalId || undefined : undefined,
    lastSeen: d.kind === "missing" ? d.lastSeen.trim() || undefined : undefined,
  };
}

/** Une fiche corrigée : ce qui a changé, et rien d'autre ; un champ vidé part vide, le serveur l'efface. */
export function victimPatch(v: IncidentVictim, d: VictimDraft): UpdateVictimBody {
  const before = victimBody(victimDraftOf(v, v.kind));
  const after = victimBody(d);
  const out: UpdateVictimBody = {};
  for (const k of ["lastName", "firstName", "cni", "note", "deathAt", "hospitalId", "lastSeen"] as const) if (after[k] !== before[k]) out[k] = after[k] ?? "";
  if (after.sex !== before.sex) out.sex = after.sex;
  if (after.age !== before.age && after.age !== undefined) out.age = after.age;
  if (after.kind !== before.kind) out.kind = after.kind;
  if (d.military !== !!v.military) out.military = d.military;
  return out;
}
