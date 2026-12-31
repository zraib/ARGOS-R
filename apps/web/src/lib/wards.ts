// ============================================================================
// ARGOS — lits par service, lus sur les services déclarés des établissements
//
// Les services de soins sont des sous-ressources de l'établissement
// (`/hospitals/:id/wards`). Ils remplacent l'ancienne répartition statistique
// (parts fixes des lits par service), qui affichait des chiffres inventés :
//   - chaque service déclaré est rattaché, par son nom, à une clé du
//     référentiel ARGOS (`ARGOS_WARD_REFERENCE`) ; un nom libre reste tel quel ;
//   - la réanimation de la fiche établissement (`rea` / `reaOcc`) sert quand
//     aucun service déclaré n'en tient lieu ;
//   - sans service déclaré, la liste est vide : aucun lit n'est inventé.
// Module pur : ni magasin ni API, testable seul.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { ARGOS_WARD_REFERENCE, type Hospital, type HospitalServiceKey } from "@/lib/types";

/** Service de soins tel que l'API le sert (contrat OpenAPI). */
export type ApiWard = components["schemas"]["HospitalWard"];
/** Ce qu'il faut d'un service pour compter ses lits. */
export type WardLike = Pick<ApiWard, "nom" | "lits" | "occ">;
/** Services déclarés par établissement ; une entrée absente = pas encore lue. */
export type WardsByHospital = Readonly<Record<string, readonly WardLike[] | undefined>>;

/** Lits d'un service, agrégés sur les services déclarés qui s'y rattachent. */
export interface ServiceBeds {
  /** Clé du référentiel, ou `null` pour un service nommé librement. */
  key: HospitalServiceKey | null;
  name: string;
  total: number;
  occ: number;
  free: number;
  pct: number;
  /** `wards` : services déclarés ; `hospital` : réanimation de la fiche établissement. */
  source: "wards" | "hospital";
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const BY_LABEL = new Map(ARGOS_WARD_REFERENCE.map((r) => [norm(r.label), r.key] as const));
const BY_KEY = new Map(ARGOS_WARD_REFERENCE.map((r) => [norm(String(r.key)), r.key] as const));
const REF_ORDER = new Map(ARGOS_WARD_REFERENCE.map((r, i) => [r.key, i] as const));

/** Noms libres qui désignent sans ambiguïté un service de référence. */
const KEYWORDS: [RegExp, HospitalServiceKey][] = [
  [/^(reanimation|rea|usic|soins intensifs)\b/, "rea"],
  [/^urgences?\b/, "urgences"],
  [/^pediatri/, "pediatrie"],
  [/^medecine( interne)?$/, "medecine"],
  [/^chirurgie( generale)?$/, "chirurgie"],
];

/** Clé du référentiel d'un service d'après son nom, ou `null` s'il est nommé librement. */
export function wardServiceKey(nom: string): HospitalServiceKey | null {
  const n = norm(nom ?? "");
  if (!n) return null;
  return BY_LABEL.get(n) ?? BY_KEY.get(n) ?? KEYWORDS.find(([re]) => re.test(n))?.[1] ?? null;
}

/** Clé du référentiel quand le nom est exactement celui du référentiel : lui seul se traduit. */
export const referenceService = (nom: string): HospitalServiceKey | null => BY_LABEL.get(norm(nom ?? "")) ?? null;

function row(key: HospitalServiceKey | null, name: string, total: number, occ: number, source: ServiceBeds["source"]): ServiceBeds {
  const t = Math.max(0, total);
  const o = Math.max(0, Math.min(t, occ));
  return { key, name, total: t, occ: o, free: t - o, pct: t > 0 ? Math.round((o / t) * 100) : 0, source };
}

const refLabel = (key: HospitalServiceKey) => ARGOS_WARD_REFERENCE.find((r) => r.key === key)?.label ?? String(key);

/**
 * Lits par service d'après les services déclarés : un service par clé du
 * référentiel (dans l'ordre du référentiel), puis les services nommés
 * librement, par nom.
 */
export function servicesFromWards(wards: readonly WardLike[]): ServiceBeds[] {
  const keyed = new Map<HospitalServiceKey, { total: number; occ: number }>();
  const free = new Map<string, { name: string; total: number; occ: number }>();
  for (const w of wards) {
    const total = Math.max(0, w.lits ?? 0);
    const occ = Math.max(0, Math.min(total, w.occ ?? 0));
    const key = wardServiceKey(w.nom);
    if (key) {
      const a = keyed.get(key) ?? { total: 0, occ: 0 };
      keyed.set(key, { total: a.total + total, occ: a.occ + occ });
    } else {
      const id = norm(w.nom ?? "") || "—";
      const a = free.get(id) ?? { name: w.nom?.trim() || "—", total: 0, occ: 0 };
      free.set(id, { name: a.name, total: a.total + total, occ: a.occ + occ });
    }
  }
  const fromRef = [...keyed.entries()]
    .sort(([a], [b]) => (REF_ORDER.get(a) ?? 99) - (REF_ORDER.get(b) ?? 99))
    .map(([key, a]) => row(key, refLabel(key), a.total, a.occ, "wards"));
  const named = [...free.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "fr"))
    .map((a) => row(null, a.name, a.total, a.occ, "wards"));
  return [...fromRef, ...named];
}

/**
 * Lits par service d'un établissement : ses services déclarés, plus la
 * réanimation de sa fiche quand aucun service déclaré n'en tient lieu.
 */
export function hospitalServices(h: Pick<Hospital, "rea" | "reaOcc">, wards: readonly WardLike[] | undefined): ServiceBeds[] {
  const list = servicesFromWards(wards ?? []);
  if (!list.some((s) => s.key === "rea") && (h.rea ?? 0) > 0) {
    list.unshift(row("rea", refLabel("rea"), h.rea, h.reaOcc ?? 0, "hospital"));
  }
  return list;
}

/** Agrège les lits par service de tout un réseau (même ordre que `servicesFromWards`). */
export function networkServices(hospitals: Pick<Hospital, "id" | "rea" | "reaOcc">[], wardsByHosp: WardsByHospital): ServiceBeds[] {
  const acc = new Map<string, ServiceBeds>();
  for (const h of hospitals) {
    for (const s of hospitalServices(h, wardsByHosp[h.id])) {
      const id = s.key ? `k:${s.key}` : `n:${norm(s.name)}`;
      const a = acc.get(id);
      acc.set(id, a ? row(s.key, a.name, a.total + s.total, a.occ + s.occ, a.source === "wards" ? a.source : s.source) : s);
    }
  }
  const all = [...acc.values()];
  const fromRef = all.filter((s) => s.key).sort((a, b) => (REF_ORDER.get(a.key!) ?? 99) - (REF_ORDER.get(b.key!) ?? 99));
  const named = all.filter((s) => !s.key).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return [...fromRef, ...named];
}
