// ============================================================================
// lib/ai/whatif/texts.ts — mettre en mots ce que rend le moteur « Et si »
//
// Le moteur (incidentWhatif.ts) ne rédige rien : il rend des clés et des
// valeurs. Ce module les compose avec un dictionnaire et des formateurs REÇUS
// en argument. Il ne lit ni le magasin ni la langue courante : l'écran lui
// passe `useModules().simu.whatif` et `useFormat()`, un test lui passe le
// dictionnaire d'une langue et les formateurs de cette langue.
// ============================================================================

import { tpl } from "@/lib/i18n/format";
import type { SimulationDict } from "@/lib/i18n/areas/simulation.fr";
import { deltaMentions } from "./incidentWhatif";
import {
  DEFAULT_DELTAS,
  type WhatIfAction,
  type WhatIfDeltas,
  type WhatIfHorizon,
  type WhatIfImpact,
  type WhatIfMention,
  type WhatIfMentionKind,
  type WhatIfPreset,
  type WhatIfRegionImpact,
  type WhatIfSubMetric,
} from "./types";

/** Les chaînes du scénario « Et si », dans la langue de l'écran. */
export type WhatIfTexts = SimulationDict["whatif"];

/** Les deux formateurs dont la mise en mots a besoin (ceux de `useFormat()` conviennent). */
export interface WhatIfFormat {
  n: (v: number, opts?: Intl.NumberFormatOptions) => string;
  pct: (points: number) => string;
}

/**
 * Isole un nombre signé dans le sens gauche-droite (U+2066 … U+2069) : dans
 * une phrase en arabe, « +8 » et « ×1,80 » gardent leur signe devant le chiffre.
 */
const ltr = (s: string) => `⁦${s}⁩`;

/** Nom d'un facteur de risque. */
export function factorLabel(key: WhatIfSubMetric["key"], x: WhatIfTexts): string {
  return x.factor[key];
}

/** « Probabilité d'aggravation : 58 % », selon le sens de l'écart à cette échéance. */
export function probabilityText(h: WhatIfHorizon, x: WhatIfTexts, f: WhatIfFormat): string {
  return tpl(x.prob[h.probabilityKind], { p: f.pct(h.probability) });
}

/** Nom d'une zone : celui que porte le contexte, sinon la couronne de son rang. */
export function regionName(r: WhatIfRegionImpact, x: WhatIfTexts): string {
  return r.region ?? x.zones[r.rank] ?? x.zones[x.zones.length - 1];
}

/**
 * Valeur d'un levier telle qu'on la lit : « +8 », « ×1,80 », « −35 ». Les
 * décimales suivent la langue ; le signe est écrit ici pour rester le même
 * partout (« − » typographique, jamais le trait d'union).
 */
export function leverNumber(key: keyof WhatIfDeltas, v: number, f: WhatIfFormat): string {
  const abs = (digits: number) => f.n(Math.abs(v), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (key === "windMult") return ltr(`×${abs(2)}`);
  if (key === "seismicAddMag") return ltr(v > 0 ? `+${abs(1)}` : abs(0));
  if (key === "aggravationPct") return ltr(v === 0 ? abs(0) : `${v > 0 ? "+" : "−"}${abs(0)}`);
  return ltr(`+${abs(0)}`);
}

/** La même valeur avec son unité : « +120 lits », « +80 mm ». */
export function leverValue(key: keyof WhatIfDeltas, v: number, x: WhatIfTexts, f: WhatIfFormat): string {
  return tpl(x.lever_value[key], { v: leverNumber(key, v, f) });
}

/** Le levier que cite chaque mention ; la sévérité se dit sans signe, son sens est dans la phrase. */
const MENTION_LEVER: Partial<Record<WhatIfMentionKind, keyof WhatIfDeltas>> = {
  units: "addUnits",
  beds: "addHospitalBeds",
  wind: "windMult",
  rain: "rainAddMm",
  quake: "seismicAddMag",
  casualties: "addCasualties",
  affected: "addAffected",
};

/** Un levier modifié, cité dans une phrase : « vent ×1,80 », « sévérité atténuée de 20 pts ». */
export function mentionText(m: WhatIfMention, x: WhatIfTexts, f: WhatIfFormat): string {
  const lever = MENTION_LEVER[m.kind];
  return tpl(x.mention[m.kind], { v: lever ? leverNumber(lever, m.value, f) : f.n(m.value) });
}

/** Lecture d'ensemble d'un scénario : le constat, une précision éventuelle, puis les leviers modifiés. */
export function interpretText(impact: Pick<WhatIfImpact, "impactClass" | "interpret">, x: WhatIfTexts, f: WhatIfFormat): string {
  const { hint, mentions } = impact.interpret;
  const parts = [x.verdict[impact.impactClass]];
  if (hint) parts.push(x.hint[hint]);
  if (mentions.length > 0) parts.push(tpl(x.changed, { list: mentions.map((m) => mentionText(m, x, f)).join(x.list_sep) }));
  return parts.join(" ");
}

/** Libellé d'une action recommandée. */
export function actionLabel(a: WhatIfAction, x: WhatIfTexts): string {
  return x.action[a.key];
}

/** Nom d'un scénario prédéfini. */
export function presetName(p: WhatIfPreset, x: WhatIfTexts): string {
  return x.preset[p.id];
}

/** Résumé d'un scénario prédéfini, composé à partir de ses leviers : « Vent ×1,80 · pluie +80 mm ». */
export function presetSummary(p: WhatIfPreset, x: WhatIfTexts, f: WhatIfFormat): string {
  const s = deltaMentions({ ...DEFAULT_DELTAS, ...p.deltas })
    .map((m) => mentionText(m, x, f))
    .join(x.summary_sep);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
