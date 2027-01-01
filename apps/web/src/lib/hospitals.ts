// ============================================================================
// ARGOS — typologie des établissements de santé
// Source unique de vérité pour la différenciation militaire / civil sur toute
// la plateforme : symboles cartographiques, filtres Hospinet, légendes.
// Six catégories, lisibles d'un coup d'œil grâce à trois axes visuels :
//   • FORME   — hexagone = réseau militaire, cercle = réseau civil ;
//   • TRAIT   — plein = structure permanente, pointillé = hôpital de campagne ;
//   • COULEUR — or (militaire), violet (CHU), bleu (CHR), rouge (CHP/local).
// ============================================================================

import type { FieldHospital, Hospital, HospitalKind } from "@/lib/types";
import { SANTE_FR, type SanteDict } from "@/lib/i18n/areas/sante.fr";
import { MAP_GOLD } from "@/lib/map/palette";

/** Descripteur visuel et textuel d'une catégorie d'établissement. */
export interface HospitalKindDef {
  kind: HospitalKind;
  /**
   * Libellé court en français. Valeur de référence (données, invite du modèle
   * local) : à l'écran, le libellé vient de `kindLabel`, dans la langue de
   * l'interface.
   */
  label: string;
  /**
   * Libellé long en français, enregistré comme `type` d'un établissement à sa
   * création. À l'écran, le libellé vient de `kindLong` ou `hospitalTypeLabel`.
   */
  long: string;
  /** Couleur d'accentuation (bordure du marqueur, pastille de filtre). */
  color: string;
  /** Réseau de rattachement. */
  reseau: "militaire" | "civil";
  /** Structure déployée temporairement (hôpital de campagne). */
  campagne: boolean;
}

export const HOSPITAL_KINDS: HospitalKindDef[] = [
  { kind: "mil", label: "Militaire", long: "Hôpital militaire", color: MAP_GOLD, reseau: "militaire", campagne: false },
  { kind: "mil_field", label: "Campagne militaire", long: "Hôpital de campagne militaire", color: MAP_GOLD, reseau: "militaire", campagne: true },
  { kind: "civ_univ", label: "Universitaire (CHU)", long: "Hôpital universitaire civil", color: "#8B5CF6", reseau: "civil", campagne: false },
  { kind: "civ_reg", label: "Régional (CHR)", long: "Hôpital régional civil", color: "#3B82F6", reseau: "civil", campagne: false },
  { kind: "civ", label: "Civil (CHP)", long: "Hôpital civil", color: "#EF4444", reseau: "civil", campagne: false },
  { kind: "civ_field", label: "Campagne civil", long: "Hôpital de campagne civil", color: "#EF4444", reseau: "civil", campagne: true },
];

const BY_KIND = new Map(HOSPITAL_KINDS.map((d) => [d.kind, d]));

/** Descripteur d'une catégorie (retombe sur « civil » si inconnue). */
export function kindDef(k: HospitalKind | undefined): HospitalKindDef {
  return (k && BY_KIND.get(k)) || BY_KIND.get("civ")!;
}

/** Libellés traduits des catégories : l'aire « sante » du dictionnaire. */
export type KindWording = Pick<SanteDict, "kind_short" | "kind_long" | "echelon">;

/** Les échelons que le registre écrit en français : l'écran les lit dans sa langue. */
const ECHELONS = new Map(Object.entries(SANTE_FR.echelon).map(([key, label]) => [label, key as keyof SanteDict["echelon"]]));

/** Libellé court d'une catégorie (puces de filtre, légendes), dans la langue de l'interface. */
export function kindLabel(k: HospitalKind | undefined, d: KindWording): string {
  return d.kind_short[kindDef(k).kind];
}

/** Libellé long d'une catégorie (fiches, info-bulles), dans la langue de l'interface. */
export function kindLong(k: HospitalKind | undefined, d: KindWording): string {
  return d.kind_long[kindDef(k).kind];
}

/**
 * Type affiché d'un établissement fixe. Un `type` saisi librement est une
 * donnée : il s'affiche tel quel. Un `type` absent, un échelon du réseau ou le
 * libellé français d'une catégorie se lisent dans la langue de l'interface.
 */
export function hospitalTypeLabel(h: Pick<Hospital, "kind" | "nom" | "type">, d: KindWording): string {
  const type = h.type?.trim();
  if (!type) return kindLong(hospKind(h), d);
  const echelon = ECHELONS.get(type);
  if (echelon) return d.echelon[echelon];
  const known = HOSPITAL_KINDS.find((k) => k.long === type);
  return known ? d.kind_long[known.kind] : type;
}

/**
 * Catégorie d'un établissement fixe. Les enregistrements créés avant
 * l'introduction du champ n'ont pas de `kind` : on le déduit alors du nom
 * (« Militaire » → réseau militaire), sinon réseau civil.
 */
export function hospKind(h: Pick<Hospital, "kind" | "nom">): HospitalKind {
  if (h.kind) return h.kind;
  return /militaire/i.test(h.nom) ? "mil" : "civ";
}

/** La fiche d'un établissement ou d'un hôpital de campagne (`FH-1`), dans Hospinet. */
export const hospitalHref = (id: string): string => `/capacite/hospinet?hopital=${encodeURIComponent(id)}`;

/**
 * Identifiant d'une structure, quel que soit son réseau.
 *
 * Un établissement fixe porte `id` (`H4`) ; un hôpital de campagne porte son
 * propre identifiant (`FH-n`) et, dans `hid`, l'établissement qui l'a déployé.
 * Les deux réseaux ont donc un `id` unique : c'est lui qui sert de clé.
 */
export function hospId(h: Hospital | FieldHospital): string {
  return h.id;
}

// ----------------------------------------------------------------------------
// Occupation DÉCLARÉE. Un établissement n'a de lits libres, de taux
// d'occupation ou de réanimation disponible que s'il a déclaré ses chiffres
// (`reportedAt`, posé par l'API à chaque mise à jour de l'occupation, de
// l'effectif ou de la flotte). Sans déclaration, ses chiffres valent zéro et
// ne disent RIEN : les écrans affichent « non renseigné », et aucune
// proposition automatique ne le compte comme disponible.
// ----------------------------------------------------------------------------

type Occupation = Pick<Hospital, "reportedAt" | "lits" | "occ" | "rea" | "reaOcc" | "reserved">;

/** L'établissement a-t-il déclaré son occupation ? */
export function isReported(h: Pick<Hospital, "reportedAt">): boolean {
  return Boolean(h.reportedAt);
}

/** Lits libres déclarés (armés − occupés − réservés pour des blessés en route) ; `null` sans déclaration. */
export function freeBeds(h: Occupation): number | null {
  return isReported(h) ? Math.max(0, h.lits - h.occ - (h.reserved ?? 0)) : null;
}

/** Lits de réanimation libres déclarés ; `null` sans déclaration. */
export function freeIcuBeds(h: Occupation): number | null {
  return isReported(h) ? Math.max(0, h.rea - h.reaOcc) : null;
}

/** Taux d'occupation déclaré de la réanimation (0–100) ; `null` sans déclaration. */
export function icuOccupancyPct(h: Occupation): number | null {
  if (!isReported(h)) return null;
  return h.rea > 0 ? Math.round((h.reaOcc / h.rea) * 100) : 0;
}
