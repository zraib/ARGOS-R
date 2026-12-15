// ============================================================================
// Lecture d'un incident pour l'affichage : instant de déclaration, âge, bilan
// humain et ordre de la mosaïque. Fonctions pures, partagées par la mosaïque,
// le registre et la fiche d'opération pour qu'un même incident se lise de la
// même façon sur les trois écrans.
// ============================================================================

import { tollKeysOf, type Toll, type TollKey } from "@/lib/casualties";
import { getIncidentDate } from "@/lib/derive";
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

/** Un chiffre du bilan, avec son libellé dans la langue de la session. */
export interface TollFigure {
  key: TollKey;
  label: string;
  value: number;
}

/**
 * Les chiffres à montrer pour un bilan déjà lu : décès, la nature centrale du
 * type (blessés, infectés ou contaminés), toute autre nature présente, disparus.
 */
export function tollFigures(type: string, t: Toll, w: ModulesDict["wizard"]): TollFigure[] {
  return tollKeysOf(type, t).map((key) => ({ key, label: w[key], value: t[key] }));
}

/** Le bilan sur une ligne : « Décès 2 · Infectés 43 · Disparus 0 » ; un chiffre ne quitte pas son libellé. */
export function tollLine(type: string, t: Toll, w: ModulesDict["wizard"], n: (v: number) => string): string {
  return tollFigures(type, t, w).map((x) => `${x.label}\u00a0${n(x.value)}`).join(" · ");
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
