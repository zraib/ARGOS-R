// ============================================================================
// IRIS — vers quel établissement évacuer une victime (ADR 0048)
//
// Règles pures. IRIS classe, l'équipe de tri choisit. Dans l'ordre :
//   1. un établissement qui n'a pas déjà refusé cette victime ;
//   2. un établissement qui a le service dont elle a besoin, ou n'a pas dit
//      lesquels il a ; jamais d'abord celui qui a déclaré ne pas l'avoir ;
//   3. pour un militaire, un hôpital militaire (réponse 69) ;
//   4. depuis un hôpital de campagne, son établissement de rattachement
//      (réponse 67) ;
//   5. pour une urgence absolue, un lit de réanimation libre ;
//   6. un service déclaré avant un service inconnu, puis le plus proche.
// Sans lit libre, ou sans déclaration d'occupation, un établissement n'est pas
// proposé.
// ============================================================================

import type { SiteRef, TriageVictim } from "@/modules/triage/domain/triage";

/** Un établissement qui peut recevoir des blessés, avec ce qu'il a déclaré. */
export interface BedSite extends SiteRef {
  ville: string;
  military: boolean;
  ll: [number, number];
  /** Lits libres : ni occupés, ni réservés. */
  free: number;
  /** Lits de réanimation libres ; `null` quand l'établissement n'en déclare pas. */
  icuFree: number | null;
  /** Services assurés ; vide quand l'établissement ne les a pas déclarés. */
  specialties: readonly string[];
  /** Un responsable y répond dans IRIS. */
  answers: boolean;
}

/** D'où part la victime. */
export interface BedOrigin {
  ll?: [number, number];
  /** L'établissement de rattachement de l'hôpital de campagne d'où elle part. */
  parentId?: string;
}

/** Une proposition, avec ce qui aide à choisir. */
export interface BedOption extends SiteRef {
  ville: string;
  military: boolean;
  free: number;
  icuFree: number | null;
  /** À vol d'oiseau ; `null` quand le point de départ n'est pas situé. */
  km: number | null;
  /** Le service demandé : assuré, non assuré, non déclaré ; absent quand aucun n'est demandé. */
  specialty?: "yes" | "no" | "unknown";
  /** L'établissement de rattachement de l'hôpital de campagne. */
  attached: boolean;
  answers: boolean;
  /** Le motif de son refus, s'il a déjà refusé cette victime. */
  refused?: string;
}

const RADIUS_KM = 6371;

export function distanceKm(a: readonly [number, number], b: readonly [number, number]): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * RADIUS_KM * Math.asin(Math.sqrt(h));
}

type Wounded = Pick<TriageVictim, "color" | "military" | "specialty" | "refusals" | "admitted">;

export function rankBeds(victim: Wounded, origin: BedOrigin, sites: readonly BedSite[]): BedOption[] {
  const option = (s: BedSite): BedOption => {
    const refused = victim.refusals?.find((r) => r.kind === s.kind && r.id === s.id)?.reason;
    return {
      kind: s.kind,
      id: s.id,
      nom: s.nom,
      ville: s.ville,
      military: s.military,
      free: s.free,
      icuFree: s.icuFree,
      km: origin.ll ? Math.round(distanceKm(origin.ll, s.ll)) : null,
      ...(victim.specialty ? { specialty: s.specialties.length === 0 ? "unknown" : s.specialties.includes(victim.specialty) ? "yes" : "no" } : {}),
      attached: s.kind === "hospital" && s.id === origin.parentId,
      answers: s.answers,
      ...(refused !== undefined ? { refused } : {}),
    };
  };
  const rank = (o: BedOption): number[] => [
    Number(o.refused !== undefined),
    Number(o.specialty === "no"),
    Number(victim.military === true && !o.military),
    Number(!o.attached),
    Number(victim.color === "red" && !o.icuFree),
    Number(o.specialty === "unknown"),
    o.km ?? 0,
  ];
  return sites
    .filter((s) => s.free > 0 && !(victim.admitted?.kind === s.kind && victim.admitted.id === s.id))
    .map((s) => ({ o: option(s), r: rank(option(s)) }))
    .sort((a, b) => {
      const i = a.r.findIndex((x, k) => x !== b.r[k]);
      return i < 0 ? a.o.nom.localeCompare(b.o.nom, "fr") : a.r[i] - b.r[i];
    })
    .map(({ o }) => o);
}
