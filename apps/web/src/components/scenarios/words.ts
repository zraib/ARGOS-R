// ============================================================================
// IRIS — les mots d'un scénario, dans la langue de l'écran
//
// Le serveur rend des clés (`magnitude`, `beds`, `atp45`) et l'écran les écrit.
// Une clé qu'il ne connaît pas s'affiche telle quelle plutôt que de disparaître :
// un modèle ajouté côté serveur reste lisible avant d'être traduit.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { localeOf, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Tone } from "@/components/ui/Pill";
import { ALL_FIELDS, currentModels } from "@/lib/scenarios";
import type {
  ParamField,
  Scenario,
  ScenarioEvent,
  ScenarioFigure,
  ScenarioHazard,
  ScenarioModel,
  ScenarioParams,
  ScenarioReach,
  ScenarioStatus,
  ScenarioToll,
  ScenarioZone,
  TrialNeedKey,
} from "@/lib/scenarios";

/** La teinte d'un état. Le calculé attend un geste, l'exploité est abouti. */
export const STATUS_TONE: Record<ScenarioStatus, Tone> = { draft: "gray", computed: "amber", used: "green", archived: "gray" };

export interface ScenarioWords {
  hazard: (h: ScenarioHazard) => string;
  status: (s: ScenarioStatus) => string;
  model: (m: ScenarioModel) => string;
  /** Le ou les modèles qu'un aléa emploie aujourd'hui (« ATP-45 (OTAN) · ERG 2024 »). */
  models: (h: ScenarioHazard) => string;
  /** Le nom d'un paramètre de l'hypothèse. */
  param: (key: keyof ScenarioParams) => string;
  /** Sa valeur, avec son unité (« 6,5 », « 15 km », « Rejet continu »). */
  paramValue: (key: keyof ScenarioParams, params: ScenarioParams, field?: ParamField) => string;
  /** Les paramètres d'un scénario, en une ligne. */
  params: (s: Pick<Scenario, "hazard" | "params">) => string;
  need: (k: TrialNeedKey) => string;
  figure: (f: ScenarioFigure) => string;
  /** La valeur d'un chiffre, avec son unité. */
  figureValue: (f: ScenarioFigure) => string;
  reach: (r: ScenarioReach) => string;
  /** Ce que le phénomène vaut là où il arrive (« 1,4 m », « intensité 6,4 ») ; vide quand le modèle ne le dit pas. */
  reachValue: (r: ScenarioReach) => string;
  zone: (z: ScenarioZone) => string;
  /** Le lieu, tel qu'on l'écrit sur une ligne (« Épicentre Al Haouz · Al Haouz »). */
  place: (s: Pick<Scenario, "place">) => string;
  /** Le bilan posé, en une ligne ; « Aucun bilan posé » quand il est vide. */
  toll: (t: ScenarioToll) => string;
  /** Un geste du journal. */
  event: (e: ScenarioEvent) => string;
  /** Une durée en minutes, telle qu'un résultat la porte. */
  minutes: (m: number | null) => string;
}

export function useScenarioWords(): ScenarioWords {
  const m = useModules();
  const lang = useArgos((s) => s.lang);
  const substances = useArgos((s) => s.nrbcSubstances);
  const f = useFormat();
  return useMemo(() => {
    const d = m.simu.scen;
    const str = (table: Record<string, string>, key: string) => table[key] ?? key;
    const unit = (u: string, v: string) => (u && u in d.unit ? tpl((d.unit as Record<string, string>)[u], { v }) : v);
    const minutes = (mn: number | null) => (mn === null ? d.reach_undated : mn < 60 ? tpl(d.unit.min, { v: f.n(mn) }) : tpl(d.unit.h, { v: f.n(Math.round((mn / 60) * 10) / 10) }));

    /** Le champ d'un paramètre : son unité et ses bornes, telles que la fenêtre les demande. */
    const fieldOf = (key: string): ParamField | undefined => ALL_FIELDS.find((p) => p.key === key);
    const paramValue: ScenarioWords["paramValue"] = (key, params, field = fieldOf(String(key))) => {
      const raw = (params as Record<string, unknown>)[key];
      if (raw === undefined || raw === null) return "—";
      if (key === "spill") return str(d.spill_kind, String(raw));
      // Une substance du catalogue se lit dans la langue de l'écran ; sinon, telle qu'elle a été écrite.
      if (key === "substanceName") return substances.find((x) => x.id === params.substanceId)?.labels[lang] ?? String(raw);
      if (key === "source") return str(d.flood_source, String(raw));
      if (key === "fuel") return str(d.fuel_kind, String(raw));
      if (key === "night") return raw ? d.moment.night : d.moment.day;
      if (key === "fault") return str(d.fault_name, String(raw));
      if (key === "mechanism") return str(d.mechanism, String(raw));
      if (typeof raw !== "number") return String(raw);
      return unit(field?.unit ?? "", f.n(raw));
    };
    /** Un choix se lit sans son libellé (« de nuit », « rejet continu ») ; un nombre, avec (« magnitude 6,8 »). */
    const CHOICES = ["spill", "source", "fuel", "night", "substanceName", "fault", "mechanism"];
    const low = (word: string) => word.toLocaleLowerCase(localeOf(lang));

    return {
      hazard: (h) => d.hazard[h],
      status: (s) => d.status[s],
      model: (mo) => str(d.model, mo),
      models: (h) => currentModels(h).map((mo) => str(d.model, mo)).join(" · "),
      param: (key) => str(d.param, String(key)),
      paramValue,
      params: (s) =>
        PARAM_ORDER[s.hazard]
          .filter((k) => (s.params as Record<string, unknown>)[k] !== undefined && (s.params as Record<string, unknown>)[k] !== "")
          .map((k, i) => {
            const value = paramValue(k as keyof ScenarioParams, s.params);
            // Après le premier, on écrit en minuscules : un choix en entier, un nombre par son seul libellé (« 38 °C » garde sa majuscule).
            if (CHOICES.includes(k)) return i === 0 ? value : low(value);
            return `${i === 0 ? str(d.param, k) : low(str(d.param, k))} ${value}`;
          })
          .join(" · "),
      need: (k) => d.trial_need[k],
      figure: (fi) => str(d.figure, fi.key),
      // Une tuile porte déjà son nom (« Intensité maximale ») : l'intensité s'y lit seule.
      figureValue: (fi) => (fi.unit === "ems" ? f.n(fi.value) : unit(fi.unit, f.n(fi.value))),
      reach: (r) => `${str(d.reach_kind, r.kind)} · ${r.name}`,
      reachValue: (r) => (r.value === undefined ? "" : unit(r.unit ?? "", f.n(r.value))),
      zone: (z) => str(d.zone, z.key),
      place: (s) => [s.place.label, s.place.province].filter(Boolean).join(" · ") || d.place_missing,
      toll: (t) =>
        t.injured + t.urgent + t.dead + t.sheltered + t.units === 0
          ? d.toll_none
          : ([
              [d.toll_field.injured, t.injured],
              [d.toll_field.urgent, t.urgent],
              [d.toll_field.dead, t.dead],
              [d.toll_field.sheltered, t.sheltered],
              [d.toll_field.units, t.units],
            ] as const)
              .filter(([, v]) => v > 0)
              .map(([label, v]) => `${f.n(v)} ${low(label)}`)
              .join(" · "),
      event: (e) => d.event[e.kind],
      minutes,
    };
  }, [m, lang, f, substances]);
}

/** L'ordre dans lequel on écrit les paramètres d'un aléa sur une ligne. */
const PARAM_ORDER: Record<ScenarioHazard, readonly string[]> = {
  quake: ["magnitude", "depthKm", "night"],
  plume: ["substanceName", "spill", "windKmh", "windFromDeg", "night"],
  fire: ["fuel", "windKmh", "windFromDeg", "tempC", "humidityPct", "livePct", "horizonH"],
  flood: ["source", "flow", "volumeHm3", "damHeightM", "durationH", "horizonH"],
  tsunami: ["fault", "magnitude", "mechanism", "srcLat", "srcLng", "strikeDeg", "dipDeg", "topKm", "horizonH"],
};
