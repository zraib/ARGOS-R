// ============================================================================
// Lecture d'un incident pour l'affichage : instant de déclaration, âge, bilan
// humain et ordre de la mosaïque. Fonctions pures, partagées par la mosaïque,
// le registre et la fiche d'opération pour qu'un même incident se lise de la
// même façon sur les trois écrans.
// ============================================================================

import { casualtyKind, getIncidentDate, type CasualtyDim } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import type { ModulesDict } from "@/lib/i18n/modules";
import type { OperationsDict } from "@/lib/i18n/areas/operations.fr";
import type { Incident } from "@/lib/types";

/**
 * Instant de la déclaration. L'horodatage posé par le serveur passe d'abord :
 * le champ `time` ne porte souvent qu'une heure (« 07:12 »), qui se lirait
 * comme « aujourd'hui » pour un incident déclaré la veille.
 */
export function declaredAt(inc: Pick<Incident, "createdAt" | "time">): Date | null {
  if (inc.createdAt) {
    const d = new Date(inc.createdAt);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return getIncidentDate(inc);
}

/**
 * Durée écoulée depuis `from`, en clair : « 12 min », « 3 h 05 », « 2 j 4 h ».
 * `null` quand l'instant est inconnu ou à venir — un âge négatif ne se devine pas.
 */
export function ageLabel(from: Date | null, now: number, a: OperationsDict["age"]): string | null {
  if (!from) return null;
  const min = Math.floor((now - from.getTime()) / 60_000);
  if (min < 0) return null;
  if (min < 1) return a.now;
  if (min < 60) return tpl(a.min, { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return tpl(a.hours, { h, m: String(min % 60).padStart(2, "0") });
  return tpl(a.days, { d: Math.floor(h / 24), h: h % 24 });
}

export interface Toll {
  dead: number;
  /** Blessés — ou infectés (épidémie), contaminés (NRBC, chimique). */
  second: number;
  secondLabel: string;
  missing: number;
  /** Faux tant qu'aucun bilan n'a été déclaré : on affiche alors des tirets, pas des zéros. */
  declared: boolean;
}

/**
 * Bilan humain d'un incident, lu comme le fait la situation nationale : sur une
 * épidémie ou un incident chimique, les « blessés » saisis sont des infectés
 * ou des contaminés, sauf si le champ dédié est renseigné.
 */
export function tollOf(inc: Pick<Incident, "type" | "casualties">, w: ModulesDict["wizard"]): Toll {
  const c = inc.casualties;
  const kind = casualtyKind(inc.type);
  const injured = c?.injured ?? 0;
  const pick = (explicit: number | undefined) => (explicit && explicit > 0 ? explicit : injured);
  return {
    dead: c?.dead ?? 0,
    second: kind === "epidemic" ? pick(c?.infected) : kind === "hazmat" ? pick(c?.contaminated) : injured,
    secondLabel: kind === "epidemic" ? w.infected : kind === "hazmat" ? w.contaminated : w.injured,
    missing: c?.missing ?? 0,
    declared: c != null,
  };
}

/** Ordre de la mosaïque : les incidents critiques d'abord, puis du plus récent au plus ancien. */
export function mosaicOrder(a: Incident, b: Incident): number {
  const rang = (i: Incident) => (i.sev === "high" ? 0 : 1);
  if (rang(a) !== rang(b)) return rang(a) - rang(b);
  const ta = declaredAt(a)?.getTime();
  const tb = declaredAt(b)?.getTime();
  if (ta === undefined && tb === undefined) return 0;
  if (ta === undefined) return 1;
  if (tb === undefined) return -1;
  return tb - ta;
}

/** Texte de recherche sans casse ni accents : « seisme » trouve « Séisme ». */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Libellé de chaque dimension du bilan humain, par sa clé. */
export function casualtyLabels(m: ModulesDict): Record<CasualtyDim["key"], string> {
  return {
    dead: m.wizard.dead,
    injured: m.wizard.injured,
    missing: m.wizard.missing,
    infected: m.wizard.infected,
    contaminated: m.wizard.contaminated,
    exposed: m.operations.toll.exposed,
    rescued: m.operations.toll.rescued,
  };
}

// `lib/derive` rend certaines dimensions par leur libellé français, sans clé :
// on retrouve la clé ici pour les dire dans la langue de la session. Un libellé
// inconnu est affiché tel quel plutôt que perdu.
const DIM_BY_SOURCE_LABEL: Record<string, CasualtyDim["key"]> = {
  "Décès": "dead",
  "Blessés": "injured",
  "Disparus": "missing",
  "Infectés": "infected",
  "Contaminés": "contaminated",
  "Exposés": "exposed",
  "Secourus": "rescued",
};

/** Traduit un libellé de dimension rendu par `lib/derive`. */
export function casualtyLabelOf(source: string, labels: Record<CasualtyDim["key"], string>): string {
  const key = DIM_BY_SOURCE_LABEL[source];
  return key ? labels[key] : source;
}
