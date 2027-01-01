// ============================================================================
// IRIS — le serveur répond dans la langue de l'écran (ADR 0079)
//
// Le code écrit ses phrases en français, là où la règle se lit. Une phrase qui
// part vers un écran en anglais ou en arabe est retrouvée dans le catalogue,
// avec ce qui y varie (`{0}`, `{1}`…) : un nom propre reste tel quel, un
// libellé connu (« Unité », « en cours ») se traduit à son tour.
// ============================================================================

import { ABRIS } from "@/common/i18n/catalogue/abris";
import { COMMUN } from "@/common/i18n/catalogue/commun";
import { COMMUNICATION } from "@/common/i18n/catalogue/communication";
import { COMPTES } from "@/common/i18n/catalogue/comptes";
import { DEMANDES } from "@/common/i18n/catalogue/demandes";
import { DOCUMENTS } from "@/common/i18n/catalogue/documents";
import { DOMAINE } from "@/common/i18n/catalogue/domaine";
import { HOPITAUX } from "@/common/i18n/catalogue/hopitaux";
import { SAISIE } from "@/common/i18n/catalogue/saisie";
import { SCENARIOS } from "@/common/i18n/catalogue/scenarios";
import { TERRAIN } from "@/common/i18n/catalogue/terrain";
import { LABELS, PHRASES } from "@/common/i18n/values";

/** Les langues d'IRIS ; le français est celle du code. */
export type Lang = "fr" | "en" | "ar";
/** Phrase française → `[anglais, arabe]`. */
export type Catalogue = Record<string, readonly [en: string, ar: string]>;

export const CATALOGUE: Catalogue = {
  ...COMMUN,
  ...COMPTES,
  ...COMMUNICATION,
  ...TERRAIN,
  ...DEMANDES,
  ...DOMAINE,
  ...ABRIS,
  ...HOPITAUX,
  ...DOCUMENTS,
  ...SAISIE,
  ...SCENARIOS,
};

/** La langue que l'écran demande ; toute autre, ou aucune : le français. */
export function langOf(acceptLanguage: string | undefined): Lang {
  const first = (acceptLanguage ?? "").trim().slice(0, 2).toLowerCase();
  return first === "en" || first === "ar" ? first : "fr";
}

const HOLE = /\{(\d+)\}/g;
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Pattern {
  re: RegExp;
  said: readonly [string, string];
}

/** Les phrases à trous, des plus précises aux plus générales : « {0} : {1}. » ne passe qu'en dernier. */
const PATTERNS: readonly Pattern[] = Object.entries(CATALOGUE)
  .filter(([fr]) => fr.search(HOLE) >= 0)
  .sort(([a], [b]) => b.replace(HOLE, "").length - a.replace(HOLE, "").length)
  .map(([fr, said]) => ({ re: new RegExp(`^${fr.split(/\{\d+\}/).map(literal).join("([^]*?)")}$`, "u"), said }));

const own = (table: Catalogue, key: string) => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);
const fill = (said: string, values: readonly string[]) => said.replace(HOLE, (_, i: string) => values[Number(i)] ?? "");

/** Ce qui tient la place d'un trou : un libellé, une liste de libellés, sinon le texte tel quel. */
function value(v: string, k: 0 | 1): string {
  const known = own(LABELS, v);
  if (known) return known[k];
  for (const { re, said } of PHRASES) {
    const m = re.exec(v);
    if (m) return fill(said[k], m.slice(1).map((x) => value(x ?? "", k)));
  }
  for (const sep of [" ; ", ", ", " ou "]) {
    if (v.includes(sep)) return v.split(sep).map((x) => value(x, k)).join(sep === " ou " ? [" or ", " أو "][k] : k === 1 ? sep.replace(",", "،").replace(";", "؛") : sep);
  }
  return v;
}

/** La phrase dans la langue de l'écran ; inconnue du catalogue, elle reste en français. */
export function translate(text: string, lang: Lang): string {
  if (lang === "fr") return text;
  const k = lang === "en" ? 0 : 1;
  const exact = own(CATALOGUE, text);
  if (exact) return exact[k];
  for (const { re, said } of PATTERNS) {
    const m = re.exec(text);
    if (m) return fill(said[k], m.slice(1).map((v) => value(v, k)));
  }
  return text;
}
